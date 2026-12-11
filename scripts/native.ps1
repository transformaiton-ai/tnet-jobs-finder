$ErrorActionPreference = 'Stop'
try {
  Set-Location -LiteralPath $env:TNET_SESSION_DIR
  if ($env:TNET_PROVIDER -eq 'login') { & codex login }
  elseif ($env:TNET_PROVIDER -eq 'claude') { & claude $env:TNET_NATIVE_PROMPT }
  else { & codex $env:TNET_NATIVE_PROMPT }
  if ($LASTEXITCODE -ne 0) { throw "The AI client exited with code $LASTEXITCODE." }
} catch { Write-Host $_.Exception.Message; Read-Host 'Press Enter to close' }
