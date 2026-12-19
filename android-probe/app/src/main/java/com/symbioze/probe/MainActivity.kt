package com.symbioze.probe

// SYMBIOZE probe: reads everything the phone's camera interface (Camera2) exposes to an outside app, for every camera and
// every hidden physical lens, then runs two live tests on the logical back camera:
//   zoom: asks for 0.6 / 1 / 2 / 3 / 5 / 10x and records the zoom and the physical lens the phone actually used
//   noise: the same view with noise reduction + sharpening on (HIGH_QUALITY) and off, measuring the grain that comes through
// "Send report" opens a page in Chrome that uploads the report to clip-fetch (the key saved there by the wall app).

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.ImageFormat
import android.graphics.Rect
import android.hardware.camera2.*
import android.media.ImageReader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.Range
import android.util.Size
import android.util.SizeF
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPOutputStream
import kotlin.concurrent.thread
import kotlin.math.sqrt

class MainActivity : Activity() {
    private lateinit var tv: TextView
    private lateinit var sendBtn: Button
    private val log = StringBuilder()
    private val report = JSONObject()

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        tv = TextView(this).apply { textSize = 12f; setPadding(32, 32, 32, 32); setTextIsSelectable(true) }
        sendBtn = Button(this).apply { text = "Working…"; isEnabled = false; setOnClickListener { send() } }
        val sv = ScrollView(this).apply { addView(tv) }
        setContentView(LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(0, 80, 0, 0); addView(sendBtn); addView(sv) })
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.CAMERA), 1) else start()
    }

    override fun onRequestPermissionsResult(rc: Int, p: Array<out String>, g: IntArray) {
        if (g.isNotEmpty() && g[0] == PackageManager.PERMISSION_GRANTED) start() else say("Camera permission refused.")
    }

    private fun say(s: String) = runOnUiThread { log.append(s).append('\n'); tv.text = log }

    private fun start() = thread {
        report.put("when", System.currentTimeMillis()).put("model", Build.MODEL).put("device", Build.DEVICE)
            .put("android", Build.VERSION.RELEASE).put("sdk", Build.VERSION.SDK_INT)
        try { staticInfo() } catch (e: Throwable) { say("static: $e"); report.put("staticError", e.toString()) }
        try { liveTests() } catch (e: Throwable) { say("live: $e"); report.put("liveError", e.toString()) }
        runOnUiThread { sendBtn.text = "Send report"; sendBtn.isEnabled = true }
        say("\nDone. Tap Send report.")
    }

    // ---------- every characteristic of every camera, including physical lenses behind logical ones ----------
    private fun v(x: Any?): Any = when (x) {
        null -> JSONObject.NULL
        is IntArray -> JSONArray(x.toList())
        is FloatArray -> JSONArray(x.map { if (it.isNaN() || it.isInfinite()) JSONObject.NULL else it.toDouble() })
        is LongArray -> JSONArray(x.toList())
        is BooleanArray -> JSONArray(x.toList())
        is ByteArray -> x.size
        is Array<*> -> JSONArray(x.map { v(it) })
        is Range<*> -> "${x.lower}..${x.upper}"
        is Size -> "${x.width}x${x.height}"
        is SizeF -> "${x.width}x${x.height}mm"
        is Rect -> "${x.left},${x.top},${x.right},${x.bottom}"
        // valid JSON only: fractions (Rational) as text, impossible numbers (NaN, Infinity) as null
        is android.util.Rational -> x.toString()
        is Float -> if (x.isNaN() || x.isInfinite()) JSONObject.NULL else x.toDouble()
        is Double -> if (x.isNaN() || x.isInfinite()) JSONObject.NULL else x
        is Int, is Long, is Short, is Byte -> x
        is Number -> x.toString()
        is Boolean, is String -> x
        else -> x.toString()
    }

    private fun describe(cm: CameraManager, id: String): JSONObject {
        val ch = cm.getCameraCharacteristics(id)
        val o = JSONObject()
        for (k in ch.keys) try { o.put(k.name, v(ch.get(k))) } catch (e: Throwable) { o.put(k.name, "err $e") }
        val map = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        if (map != null) {
            val f = JSONObject()
            for ((n, fmt) in listOf("YUV_420_888" to ImageFormat.YUV_420_888, "RAW_SENSOR" to ImageFormat.RAW_SENSOR, "RAW10" to ImageFormat.RAW10,
                    "JPEG" to ImageFormat.JPEG, "PRIVATE" to ImageFormat.PRIVATE, "YCBCR_P010" to 0x36, "HEIC" to 0x48454946)) {
                val s = try { map.getOutputSizes(fmt) } catch (e: Throwable) { null }
                if (s != null) f.put(n, JSONArray(s.map { "${it.width}x${it.height}" }))
            }
            try { f.put("highSpeedVideo", JSONArray(map.highSpeedVideoSizes.map { sz -> "${sz.width}x${sz.height}@" + map.getHighSpeedVideoFpsRangesFor(sz).joinToString("/") { "${it.lower}-${it.upper}" } })) } catch (e: Throwable) {}
            o.put("_outputSizes", f)
        }
        o.put("_physicalIds", JSONArray(ch.physicalCameraIds.toList()))
        return o
    }

    private fun staticInfo() {
        val cm = getSystemService(CAMERA_SERVICE) as CameraManager
        val cams = JSONObject()
        val ids = cm.cameraIdList.toMutableList()
        say("Cameras the phone lists: ${ids.joinToString()}")
        val seen = ids.toMutableSet()
        for (id in ids.toList()) {
            val d = describe(cm, id); cams.put(id, d)
            val ch = cm.getCameraCharacteristics(id)
            val face = when (ch.get(CameraCharacteristics.LENS_FACING)) { CameraCharacteristics.LENS_FACING_BACK -> "back"; CameraCharacteristics.LENS_FACING_FRONT -> "front"; else -> "?" }
            val fl = ch.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.joinToString() ?: ""
            val zr = if (Build.VERSION.SDK_INT >= 30) ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE)?.toString() ?: "-" else "-"
            say("camera $id ($face) focal $fl mm, zoom ratio $zr, physical lenses: ${ch.physicalCameraIds.joinToString()}")
            for (pid in ch.physicalCameraIds) if (seen.add(pid)) {
                try { cams.put("physical_$pid", describe(cm, pid)); say("   physical $pid: focal ${cm.getCameraCharacteristics(pid).get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.joinToString()} mm") }
                catch (e: Throwable) { say("   physical $pid: $e") }
            }
        }
        report.put("cameras", cams)
        // camera extensions (night, HDR, bokeh…) offered to outside apps
        if (Build.VERSION.SDK_INT >= 31) {
            val ext = JSONObject()
            for (id in ids) try { ext.put(id, JSONArray(cm.getCameraExtensionCharacteristics(id).supportedExtensions)) } catch (e: Throwable) {}
            report.put("extensions", ext)
        }
    }

    // ---------- live tests on the logical back camera ----------
    private fun liveTests() {
        val cm = getSystemService(CAMERA_SERVICE) as CameraManager
        val id = cm.cameraIdList.firstOrNull { cid ->
            val ch = cm.getCameraCharacteristics(cid)
            ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK &&
                (ch.get(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES)?.contains(CameraCharacteristics.REQUEST_AVAILABLE_CAPABILITIES_LOGICAL_MULTI_CAMERA) == true)
        } ?: cm.cameraIdList.first { cm.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK }
        say("\nLive tests on camera $id. Point at something detailed, keep still.")
        val ch = cm.getCameraCharacteristics(id)
        val ht = HandlerThread("cam").apply { start() }; val h = Handler(ht.looper)
        val reader = ImageReader.newInstance(1280, 720, ImageFormat.YUV_420_888, 4)
        var lastY: ByteArray? = null; var rowStride = 0
        reader.setOnImageAvailableListener({ r ->
            val img = r.acquireLatestImage() ?: return@setOnImageAvailableListener
            val p = img.planes[0]; val buf = p.buffer; val arr = ByteArray(buf.remaining()); buf.get(arr); lastY = arr; rowStride = p.rowStride; img.close()
        }, h)
        val opened = CountDownLatch(1); var dev: CameraDevice? = null
        cm.openCamera(id, object : CameraDevice.StateCallback() {
            override fun onOpened(c: CameraDevice) { dev = c; opened.countDown() }
            override fun onDisconnected(c: CameraDevice) { c.close() }
            override fun onError(c: CameraDevice, e: Int) { say("open error $e"); opened.countDown() }
        }, h)
        opened.await(5, TimeUnit.SECONDS)
        val d = dev ?: run { report.put("live", "could not open $id"); return }
        val made = CountDownLatch(1); var sess: CameraCaptureSession? = null
        @Suppress("DEPRECATION")
        d.createCaptureSession(listOf(reader.surface), object : CameraCaptureSession.StateCallback() {
            override fun onConfigured(s: CameraCaptureSession) { sess = s; made.countDown() }
            override fun onConfigureFailed(s: CameraCaptureSession) { say("session failed"); made.countDown() }
        }, h)
        made.await(5, TimeUnit.SECONDS)
        val s = sess ?: run { d.close(); return }
        var lastResult: TotalCaptureResult? = null
        val cb = object : CameraCaptureSession.CaptureCallback() {
            override fun onCaptureCompleted(ss: CameraCaptureSession, r: CaptureRequest, res: TotalCaptureResult) { lastResult = res }
        }
        fun capture(z: Float, nr: Int, edge: Int): Pair<TotalCaptureResult?, ByteArray?> {
            val rb = d.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                addTarget(reader.surface)
                if (Build.VERSION.SDK_INT >= 30) set(CaptureRequest.CONTROL_ZOOM_RATIO, z)
                set(CaptureRequest.NOISE_REDUCTION_MODE, nr); set(CaptureRequest.EDGE_MODE, edge)
            }
            s.setRepeatingRequest(rb.build(), cb, h); Thread.sleep(1600)
            return lastResult to lastY
        }
        // zoom: which physical lens answers each ratio
        val zr = if (Build.VERSION.SDK_INT >= 30) ch.get(CameraCharacteristics.CONTROL_ZOOM_RATIO_RANGE) else null
        val zooms = JSONArray()
        for (z in listOf(0.6f, 1f, 2f, 3f, 5f, 10f)) {
            val zz = if (zr != null) z.coerceIn(zr.lower, zr.upper) else z
            val (res, _) = capture(zz, CaptureRequest.NOISE_REDUCTION_MODE_HIGH_QUALITY, CaptureRequest.EDGE_MODE_HIGH_QUALITY)
            val o = JSONObject().put("asked", z.toDouble()).put("sent", zz.toDouble())
            if (res != null) {
                if (Build.VERSION.SDK_INT >= 30) o.put("zoomRatio", v(res.get(CaptureResult.CONTROL_ZOOM_RATIO)))
                o.put("activePhysicalId", v(res.get(CaptureResult.LOGICAL_MULTI_CAMERA_ACTIVE_PHYSICAL_ID)))
                o.put("focalLength", v(res.get(CaptureResult.LENS_FOCAL_LENGTH))).put("exposureNs", v(res.get(CaptureResult.SENSOR_EXPOSURE_TIME)))
                    .put("iso", v(res.get(CaptureResult.SENSOR_SENSITIVITY))).put("aperture", v(res.get(CaptureResult.LENS_APERTURE)))
            }
            zooms.put(o); say("zoom ${z}x -> ratio ${o.opt("zoomRatio")}, lens ${o.opt("activePhysicalId")}, focal ${o.opt("focalLength")} mm")
        }
        report.put("zoomTest", zooms)
        // noise: processing on vs off, measured on a 128x128 centre crop of the luma plane
        val noise = JSONObject()
        for ((name, nr, edge) in listOf(Triple("processingOn", CaptureRequest.NOISE_REDUCTION_MODE_HIGH_QUALITY, CaptureRequest.EDGE_MODE_HIGH_QUALITY),
                Triple("processingOff", CaptureRequest.NOISE_REDUCTION_MODE_OFF, CaptureRequest.EDGE_MODE_OFF))) {
            val (res, y) = capture(1f, nr, edge)
            val o = JSONObject()
            if (res != null) o.put("nrApplied", v(res.get(CaptureResult.NOISE_REDUCTION_MODE))).put("edgeApplied", v(res.get(CaptureResult.EDGE_MODE)))
                .put("exposureNs", v(res.get(CaptureResult.SENSOR_EXPOSURE_TIME))).put("iso", v(res.get(CaptureResult.SENSOR_SENSITIVITY)))
            if (y != null) {
                val N = 128; val x0 = 640 - N / 2; val y0 = 360 - N / 2; val crop = ByteArray(N * N)
                for (r in 0 until N) for (c in 0 until N) crop[r * N + c] = y[(y0 + r) * rowStride + x0 + c]
                // high-pass residual (pixel minus 3x3 mean): its spread and neighbour correlation = grain strength and size
                var sum = 0.0; var sq = 0.0; var ac = 0.0; var n = 0
                val res2 = DoubleArray(N * N)
                for (r in 1 until N - 1) for (c in 1 until N - 1) {
                    var m = 0.0; for (dr in -1..1) for (dc in -1..1) m += (crop[(r + dr) * N + c + dc].toInt() and 255)
                    res2[r * N + c] = (crop[r * N + c].toInt() and 255) - m / 9
                }
                for (r in 1 until N - 1) for (c in 1 until N - 2) { val a = res2[r * N + c]; sum += a; sq += a * a; ac += a * res2[r * N + c + 1]; n++ }
                o.put("residualStd", v(sqrt(sq / n - (sum / n) * (sum / n)))).put("lag1", v(ac / sq))
                o.put("crop128", Base64.encodeToString(crop, Base64.NO_WRAP))
            }
            noise.put(name, o); say("$name: grain ${"%.2f".format(o.optDouble("residualStd"))}, NR applied ${o.opt("nrApplied")}, edge ${o.opt("edgeApplied")}")
        }
        report.put("noiseTest", noise)
        s.stopRepeating(); s.close(); d.close(); reader.close(); ht.quitSafely()
    }

    // ---------- hand the report to Chrome, which uploads it with the key saved there ----------
    private fun send() {
        val bos = ByteArrayOutputStream(); GZIPOutputStream(bos).use { it.write(report.toString().toByteArray()) }
        val b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP or Base64.URL_SAFE)
        val uri = Uri.parse("https://pogaldock.github.io/text_effects/cam/probe.html#$b64")
        val i = Intent(Intent.ACTION_VIEW, uri).apply { setPackage("com.android.chrome") }
        try { startActivity(i) } catch (e: Throwable) { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
        say("Opened Chrome to upload (${b64.length / 1024} KB).")
    }
}
