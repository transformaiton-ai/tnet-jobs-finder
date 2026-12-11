param([string]$InstallRoot,[string]$ShortcutDirectory,[switch]$NoLaunch)
$ErrorActionPreference='Stop'
if (-not $InstallRoot) { $InstallRoot=Join-Path $env:LOCALAPPDATA 'Transformaiton\Apps\TNet-Jobs-Finder' }
if (-not $ShortcutDirectory) { $ShortcutDirectory=[Environment]::GetFolderPath('DesktopDirectory') }
$manifest=Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'tnet.json') | ConvertFrom-Json
if ($manifest.id -ne 'tnet-jobs-finder') { throw 'Run the installer from the TNet Jobs Finder repository.' }
$runtime=Get-Command node.exe -ErrorAction SilentlyContinue
function Test-Runtime($command) {
  if (-not $command) { return $false }
  $version=& $command.Source -p "process.versions.node"
  return [version]$version -ge [version]'22.13.0'
}
if (-not (Test-Runtime $runtime)) {
  Write-Host 'Jobs Finder uses Node.js 22.13 or newer. Setup will install the Node.js LTS runtime with Windows Package Manager.'
  if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) { throw 'Install Node.js LTS from https://nodejs.org, then launch Setup-Windows.cmd again.' }
  & winget.exe install --id OpenJS.NodeJS.LTS --exact --source winget
  $env:Path=[Environment]::GetEnvironmentVariable('Path','Machine')+';'+[Environment]::GetEnvironmentVariable('Path','User')
  $runtime=Get-Command node.exe -ErrorAction SilentlyContinue
  if (-not (Test-Runtime $runtime)) { throw 'Install Node.js LTS from https://nodejs.org and reopen Setup-Windows.cmd.' }
}
$dest=[IO.Path]::GetFullPath($InstallRoot)
New-Item -ItemType Directory -Path $dest,$ShortcutDirectory -Force | Out-Null
if ([IO.Path]::GetFullPath($PSScriptRoot) -ne $dest) {
  $include=@('start.mjs','updater.mjs','server.mjs','model.mjs','assistant.mjs','native.mjs','bridge.mjs','import.mjs','posting.mjs','action.schema.json','boards.json','tnet.json','package.json','public','scripts','workflows','README.md','THIRD-PARTY.md')
  foreach ($item in $include) { Copy-Item -LiteralPath (Join-Path $PSScriptRoot $item) -Destination $dest -Force -Recurse }
}
$launcher=Join-Path $dest 'scripts\launch.vbs'
$linkPath=Join-Path $ShortcutDirectory 'TNet Jobs Finder.lnk'
$shell=New-Object -ComObject WScript.Shell
$link=$shell.CreateShortcut($linkPath)
$link.TargetPath=Join-Path $env:SystemRoot 'System32\wscript.exe'
$link.Arguments='"'+$launcher+'" "'+$runtime.Source+'"'
$link.WorkingDirectory=$dest
$link.IconLocation=(Join-Path $dest 'public\assets\icon.ico')+',0'
$link.Description='Search employer job boards and track applications with ALO'
$link.Save()
Write-Host "Installed TNet Jobs Finder. Desktop shortcut: $linkPath"
if (-not $NoLaunch) { Start-Process -FilePath $link.TargetPath -ArgumentList $link.Arguments -WindowStyle Hidden }
