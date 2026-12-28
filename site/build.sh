#!/bin/bash
# Prepares _site, the folder that is published as the install page.
set -euo pipefail
cd "$(dirname "$0")/.."
node install/build-console.mjs
rm -rf _site
mkdir -p _site
cp -R site/index.html site/walkthrough.js site/counter.js site/img fonts _site/
bash install/package.sh _site/application-tracker.zip
cp icons/logo.svg icons/icon32.png assets/promo.mp4 assets/video-cover.jpg install/console.js _site/
