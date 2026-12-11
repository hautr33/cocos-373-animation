#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CREATOR_BIN="${COCOS_CREATOR_BIN:-/Applications/Cocos/Creator/3.7.3/CocosCreator.app/Contents/MacOS/CocosCreator}"
START_SCENE_UUID="2fb1857c-4afb-4e30-8797-7d26316bbb39"
BUILD_OUT="$PROJECT_DIR/build/web-mobile"
DOCS_DIR="$PROJECT_DIR/docs"

if [[ ! -x "$CREATOR_BIN" ]]; then
  echo "Cocos Creator 3.7.3 binary not found at: $CREATOR_BIN" >&2
  exit 1
fi

unset ELECTRON_RUN_AS_NODE

# Builder 3.7.3 không dọn thư mục output: file cũ còn sót sẽ bị md5Cache hash chồng (*.abcde.fghij.json).
rm -rf "$BUILD_OUT"

set +e
"$CREATOR_BIN" \
  --project "$PROJECT_DIR" \
  --build "platform=web-mobile;buildPath=project://build;outputName=web-mobile;startScene=$START_SCENE_UUID;debug=false;md5Cache=true"
STATUS=$?
set -e

# Cocos Creator CLI returns exit code 36 on build success
if [[ $STATUS -ne 0 && $STATUS -ne 36 ]]; then
  echo "Cocos Creator build failed with exit code $STATUS" >&2
  exit $STATUS
fi

if [[ ! -f "$BUILD_OUT/index.html" ]]; then
  # Hook web-mobile:onAfterBuild không chạy (gặp ở CLI trên một số máy) → tự render
  # index.js / style.css / index.html y hệt hook gốc của Creator 3.7.3.
  ENGINE_DIR="$(cd "$(dirname "$CREATOR_BIN")/../Resources/resources/3d/engine" && pwd)"
  echo "web-mobile template hook did not run; rendering build-templates/web-mobile/index.ejs manually"
  node "$PROJECT_DIR/scripts/render-web-template.js" "$BUILD_OUT" "$PROJECT_DIR" "$ENGINE_DIR" "cocos-373-animation"
fi

if [[ ! -f "$BUILD_OUT/index.html" ]]; then
  echo "Missing build output at $BUILD_OUT/index.html" >&2
  exit 1
fi

# Hybrid shell: Cocos canvas nằm trong khung Stage (#GameDiv) chứ không chiếm toàn cửa sổ.
# Với exactFitScreen=true, engine 3.7.3 đo window.innerWidth/innerHeight và ép #GameDiv
# bằng kích thước cửa sổ; tắt đi để engine đo theo clientWidth/clientHeight của #GameDiv.
SETTINGS_FILE="$(ls "$BUILD_OUT"/src/settings*.json 2>/dev/null | head -n 1 || true)"
if [[ -z "$SETTINGS_FILE" ]]; then
  echo "Missing settings json in $BUILD_OUT/src" >&2
  exit 1
fi
node -e '
const fs = require("fs");
const file = process.argv[1];
const s = JSON.parse(fs.readFileSync(file, "utf8"));
s.screen = s.screen || {};
s.screen.exactFitScreen = false;
fs.writeFileSync(file, JSON.stringify(s));
console.log("Patched screen.exactFitScreen=false in " + file);
' "$SETTINGS_FILE"

rm -rf "$DOCS_DIR"
mkdir -p "$DOCS_DIR"
cp -R "$BUILD_OUT"/. "$DOCS_DIR"/
touch "$DOCS_DIR/.nojekyll"

echo "GitHub Pages build ready in $DOCS_DIR"
