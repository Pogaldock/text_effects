# Models used by Reel Studio's smart tools (all run in the browser, nothing is uploaded)
- yunet.onnx: face finder, OpenCV Zoo (MIT)
- rvm.onnx: people cut out of video, Robust Video Matting, unmodified from https://github.com/PeterL1n/RobustVideoMatting (GPL-3.0)
- sam_enc.onnx, sam_dec.onnx: click an object, SlimSAM-77 from huggingface.co/Xenova/slimsam-77-uniform (Apache-2.0)
- beats.onnx: music beats, Beat This! small, https://github.com/CPJKU/beat_this (MIT)
- subject.onnx: the subject of a still picture, huggingface.co/onnx-community/ormbg-ONNX (Apache-2.0)
- fill.onnx.part00 + part01: fills in what was removed, LaMa, from huggingface.co/opencv/inpainting_lama (LaMa is Apache-2.0), cut in two for GitHub's file size limit
- depth.onnx: how near everything in a picture is, Depth Anything V2 small, huggingface.co/onnx-community/depth-anything-v2-small (Apache-2.0)
