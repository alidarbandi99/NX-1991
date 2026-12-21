#!/bin/sh
set -eu
cd "$(dirname "$0")"
npm ci --prefix ../owners --no-audit --no-fund
npm ci --no-audit --no-fund
node prepare.cjs
test -s ../../frontend/app/climate/vendor/inference/infer.js
test -s ../../frontend/app/climate/vendor/inference/wllama.wasm
