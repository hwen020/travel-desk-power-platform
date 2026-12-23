param([ValidateSet('Web','Database','Check')][string]$Mode='Web',
 [string]$HomePath=$env:TD_HOME,[string]$PostgresBin=$env:TD_BIN)
$ErrorActionPreference='Stop'
if(!$HomePath){$HomePath=Join-Path (Split-Path (Split-Path (Split-Path $PSScriptRoot))) '.td-private-standalone'}
$env:TD_HOME=(Resolve-Path -LiteralPath $HomePath).Path
if(!$PostgresBin){$PostgresBin=Join-Path $env:TD_HOME 'tools/node_modules/@embedded-postgres/windows-x64/native/bin'}
if($Mode -eq 'Database'){
 & (Join-Path $PostgresBin 'postgres.exe') -D (Join-Path $env:TD_HOME 'pgdata') -h 127.0.0.1 -p 56483
}elseif($Mode -eq 'Check'){
 $r=Invoke-RestMethod -Uri 'http://127.0.0.1:8788/travel-qa/health'
 if(!$r.ok -or $r.mode -ne 'postgres'){throw 'Unexpected service'}
 $r
}else{
 $env:PORT='8788'
 if(!$env:TD_DATABASE){$env:TD_DATABASE='td_lab'}
 node (Join-Path $PSScriptRoot 'start.mjs')
}
