# Application Tracker for LinkedIn: install and update on Windows.
# Downloads the extension, unpacks it into your user folder and opens Chrome.
# Needs no administrator rights and does not touch system settings.
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $url = if ($env:APP_TRACKER_ZIP_URL) { $env:APP_TRACKER_ZIP_URL } else { 'https://boracomet.github.io/application-tracker-for-linkedin/application-tracker.zip' }
  $target = if ($env:APP_TRACKER_TARGET) { $env:APP_TRACKER_TARGET } else { Join-Path $HOME 'application-tracker' }
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('application-tracker-' + [guid]::NewGuid().ToString('N'))

  function Test-Extension($folder) {
    $m = Join-Path $folder 'manifest.json'
    if (-not (Test-Path -LiteralPath $m)) { return $false }
    return ([IO.File]::ReadAllText($m) -match '"name":\s*"Application Tracker for LinkedIn"')
  }

  try {
    if ((Test-Path -LiteralPath $target) -and -not (Test-Extension $target)) {
      Write-Host "Stopped: $target exists but does not look like this extension. Rename that folder and try again."
      return
    }
    New-Item -ItemType Directory -Path $tmp | Out-Null
    Write-Host 'Downloading...'
    $zip = Join-Path $tmp 'extension.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
    Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $tmp 'open')
    $source = Get-ChildItem -LiteralPath (Join-Path $tmp 'open') -Recurse -Depth 2 -Filter manifest.json | Select-Object -First 1 | ForEach-Object { $_.DirectoryName }
    if (-not $source -or -not (Test-Extension $source)) {
      Write-Host 'Stopped: the download does not contain the extension.'
      return
    }

    # Keeping the same folder matters: Chrome ties your saved results to its path.
    if (Test-Path -LiteralPath $target) { Get-ChildItem -LiteralPath $target -Force | Remove-Item -Recurse -Force }
    else { New-Item -ItemType Directory -Path $target | Out-Null }
    Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $target -Recurse -Force
    $version = (Get-Content -LiteralPath (Join-Path $target 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
    Write-Host "Ready: $target (version $version)"

    if (-not $env:APP_TRACKER_QUIET) {
      try { Set-Clipboard -Value 'chrome://extensions' } catch {}
      try { Start-Process chrome } catch { Write-Host 'Google Chrome was not found. Install Chrome first.' }
      try { Start-Process explorer.exe $target } catch {}
    }
    Write-Host @"

The last step is yours (Chrome does not allow it from outside):
  1. Paste this into Chrome's address bar and press Enter: chrome://extensions  (it is on your clipboard)
  2. Turn on "Developer mode" at the top right.
  3. Press "Load unpacked" and select this folder:
     $target

If you installed it before, just press the reload button on the extension card, then reload your LinkedIn tab.
"@
  }
  finally {
    if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
  }
}
