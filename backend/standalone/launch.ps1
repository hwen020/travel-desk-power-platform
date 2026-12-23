param([Parameter(Mandatory)][ValidateSet('Start','Stop')][string]$Action,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$node=(Get-Command node.exe -ErrorAction Stop).Source
if([int](& $node -p 'parseInt(process.versions.node)') -lt 20){throw 'Node.js 20+ required'}
if(!$env:TD_HOME){$env:TD_HOME=Join-Path (Split-Path $repo) '.td-private-standalone'}
$path=[IO.Path]::GetFullPath($env:TD_HOME)
if($path.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase)){throw 'TD_HOME must be outside the repository'}
if(!(Test-Path -LiteralPath $path)){
 if($Action -eq 'Stop'){Write-Output 'No managed instance.';return}
 $dir=New-Item -ItemType Directory -Path $path
 $acl=Get-Acl -LiteralPath $dir.FullName
 $acl.SetAccessRuleProtection($true,$false)
 foreach($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User,[Security.Principal.SecurityIdentifier]::new('S-1-5-18'))){
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
 }
 Set-Acl -LiteralPath $dir.FullName -AclObject $acl
}
$env:TD_HOME=(Resolve-Path -LiteralPath $path).Path
$trusted=@([Security.Principal.WindowsIdentity]::GetCurrent().User.Value,'S-1-5-18','S-1-5-32-544')
foreach($rule in (Get-Acl -LiteralPath $path).Access){
 if($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $trusted){throw 'TD_HOME requires private permissions. See setup guide.'}
}
if($Action -eq 'Start'){
 if(!$env:TD_BIN){$env:TD_BIN=Join-Path $path 'tools/node_modules/@embedded-postgres/windows-x64/native/bin'}
 if(!(Test-Path -LiteralPath "$env:TD_BIN/postgres.exe")){$env:TD_BIN=Split-Path (Get-Command postgres.exe -ErrorAction Stop).Source}
 foreach($name in 'postgres.exe','pg_ctl.exe','initdb.exe'){if(!(Test-Path -LiteralPath (Join-Path $env:TD_BIN $name))){throw "Missing $name"}}
 if(!(Test-Path -LiteralPath "$repo/backend/node_modules")){
   & npm.cmd ci --prefix "$repo/backend" --ignore-scripts --no-audit --no-fund
   if($LASTEXITCODE){throw 'Dependency installation failed'}
 }
}
$env:TD_DATABASE='td_lab'
$env:TD_OPEN_BROWSER=if($NoBrowser){'0'}else{'1'}
& $node "$PSScriptRoot/launcher.mjs" $Action
if($LASTEXITCODE){throw 'See launcher diagnostics above'}
