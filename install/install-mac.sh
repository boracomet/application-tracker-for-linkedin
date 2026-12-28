#!/bin/bash
# Application Tracker for LinkedIn: install and update on Mac.
# Downloads the extension, unpacks it into your home folder and tries to open Chrome's extensions page.
# Never asks for an administrator password and does not touch system settings.
main() {
  set -euo pipefail
  local url="${APP_TRACKER_ZIP_URL:-https://boracomet.github.io/application-tracker-for-linkedin/application-tracker.zip}"
  local target="${APP_TRACKER_TARGET:-$HOME/application-tracker}"
  local tmp source
  tmp="$(mktemp -d)"
  trap 'rm -rf "'"$tmp"'"' EXIT

  if [ -e "$target" ] && ! grep -qs '"Application Tracker for LinkedIn"' "$target/manifest.json"; then
    echo "Stopped: $target exists but does not look like this extension. Rename that folder and try again."
    exit 1
  fi

  echo "Downloading…"
  curl -fsSL "$url" -o "$tmp/extension.zip"
  unzip -q "$tmp/extension.zip" -d "$tmp/open"
  source="$(dirname "$(find "$tmp/open" -maxdepth 3 -name manifest.json | head -1)")"
  if ! grep -qs '"Application Tracker for LinkedIn"' "$source/manifest.json"; then
    echo "Stopped: the download does not contain the extension."
    exit 1
  fi

  # Keeping the same folder matters: Chrome ties your saved results to its path.
  mkdir -p "$target"
  rsync -a --delete "$source/" "$target/"
  echo "Ready: $target (version $(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$target/manifest.json"))"

  if [ -z "${APP_TRACKER_QUIET:-}" ]; then
    printf '%s' 'chrome://extensions' | pbcopy || true
    open -a "Google Chrome" "chrome://extensions" 2>/dev/null || echo "Google Chrome was not found. Install Chrome first."
    open -R "$target/manifest.json" || true
  fi
  cat <<END

The last step is yours (Chrome does not allow it from outside):
  1. Go to chrome://extensions in Chrome. If it did not open, paste the address, it is on your clipboard.
  2. Turn on "Developer mode" at the top right.
  3. Press "Load unpacked" and select this folder:
     $target

If you installed it before, just press the reload button on the extension card, then reload your LinkedIn tab.
END
}
main "$@"
