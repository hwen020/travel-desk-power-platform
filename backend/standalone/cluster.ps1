param([Parameter(Mandatory)][ValidateSet('init','start','stop','status')][string]$Action)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $env:TD_HOME).Path
$bin=(Resolve-Path -LiteralPath $env:TD_BIN).Path
$db=Join-Path $dir 'pgdata'
$ctl=Join-Path $bin 'pg_ctl.exe'
if($dir -match '\s' -or $dir.StartsWith((Split-Path $PSScriptRoot),[StringComparison]::OrdinalIgnoreCase)){throw 'Choose a private path without spaces outside source'}
if($Action -eq 'init'){
 $file=Join-Path $dir 'cluster.secret'
 if((Test-Path $db) -or (Test-Path $file)){throw 'Existing cluster or secret'}
 $bytes=New-Object byte[] 36
 [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
 [IO.File]::WriteAllText($file,[Convert]::ToBase64String($bytes)+[char]10)
 & (Join-Path $bin 'initdb.exe') -D $db -U td_provision -A scram-sha-256 --pwfile=$file -E UTF8 --locale=C
 if($LASTEXITCODE){throw 'Initialisation failed'}
 Add-Content -Path "$db/postgresql.conf" -Encoding ascii -Value @"
listen_addresses='127.0.0.1'
port=56483
shared_buffers='32MB'
max_connections=25
"@
 $Action='start'
}
& $ctl -D $db -l "$dir/pg.log" -w $Action
if($LASTEXITCODE){throw 'Check cluster status'}
