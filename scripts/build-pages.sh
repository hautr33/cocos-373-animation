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
  echo "Missing build output at $BUILD_OUT/index.html" >&2
  exit 1
fi

rm -rf "$DOCS_DIR"
mkdir -p "$DOCS_DIR"
cp -R "$BUILD_OUT"/. "$DOCS_DIR"/
touch "$DOCS_DIR/.nojekyll"

echo "GitHub Pages build ready in $DOCS_DIR"
