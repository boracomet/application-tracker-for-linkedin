#!/bin/bash
# Builds the download ZIP: bash install/package.sh <output.zip>
# Only files Chrome uses go in. They sit at the root of the ZIP, so Mac and Windows both
# unpack it into one folder named after the ZIP. That is the folder to select.
set -euo pipefail
out="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")/.."
rm -f "$out"
zip -qX -r "$out" manifest.json ./*.js ./*.css ./*.html icons/icon*.png fonts LICENSE
echo "$out"
