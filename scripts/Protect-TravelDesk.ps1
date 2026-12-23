[CmdletBinding()]
param(
 [Parameter(Mandatory)][ValidateSet('seal','verify','restore')][string]$Mode,
 [Parameter(Mandatory)][string]$Source,
 [Parameter(Mandatory)][string]$KeyFile,
 [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{64}$')][string]$ExpectedHash,
 [string]$OutputFile
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$prefix=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'DevelopmentEvidencePrivate'))+'\'
foreach($p in @($KeyFile,$Source,$OutputFile)){
 if($p -and !([IO.Path]::GetFullPath($p).StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase))){throw 'Use a protected local path'}
}
if($Mode -ne 'verify' -and (!$OutputFile -or (Test-Path -LiteralPath $OutputFile))){throw 'New output required'}
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$key=$null
try{
 if($Mode -eq 'seal'){
  $key=[byte[]]::new(32)
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
  try{$rng.GetBytes($key)}finally{$rng.Dispose()}
  $wrapped=[Security.Cryptography.ProtectedData]::Protect($key,$null,$scope)
  $stream=[IO.File]::Open($KeyFile,[IO.FileMode]::CreateNew)
  try{$stream.Write($wrapped,0,$wrapped.Length)}finally{$stream.Dispose()}
 }else{
  $key=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($KeyFile),$null,$scope)
 }
 [Convert]::ToBase64String($key) | node "$PSScriptRoot/protect-qa-backup.mjs" $Mode $Source $ExpectedHash $OutputFile
 if($LASTEXITCODE){throw 'Backup operation failed'}
}finally{if($key){[Array]::Clear($key,0,$key.Length)}}
