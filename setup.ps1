$ErrorActionPreference='Stop'
$parent=[IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$leaf='tnet-jobs-setup-'+[Guid]::NewGuid().ToString('N')
$stage=Join-Path $parent $leaf
New-Item -Path $stage -ItemType Directory | Out-Null
try {
  $archive=Join-Path $stage 'source.zip'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/transformaiton-ai/tnet-jobs-finder/archive/refs/heads/main.zip' -OutFile $archive
  Expand-Archive -LiteralPath $archive -DestinationPath $stage
  $source=Join-Path $stage 'tnet-jobs-finder-main'
  $id=(Get-Content -Raw -LiteralPath (Join-Path $source 'tnet.json') | ConvertFrom-Json).id
  if($id -ne 'tnet-jobs-finder'){throw 'GitHub returned an unexpected project.'}
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $source 'install.ps1')
  if($LASTEXITCODE -ne 0){throw 'Jobs Finder setup did not finish.'}
} finally {
  $resolved=(Resolve-Path -LiteralPath $stage).Path
  if([IO.Path]::GetFullPath($resolved) -eq [IO.Path]::GetFullPath((Join-Path $parent $leaf))){Remove-Item -LiteralPath $resolved -Recurse -Force}
}
