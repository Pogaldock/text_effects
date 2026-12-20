#!/bin/sh
# Stamp the cam page's script links with the current time so the app never runs an old cached copy after a push.
# Run before every commit that touches cam/ (or engine.js / finish.js).
v=$(date -u +%Y%m%d%H%M%S)
sed -i -E 's#(src="(\.\./)?[a-z]+\.js)(\?v=[0-9]+)?"#\1?v='"$v"'"#g' "$(dirname "$0")/../cam/index.html"
echo "cam scripts stamped v=$v"
