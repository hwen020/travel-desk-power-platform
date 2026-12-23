# Use only after storage approval. No network calls. Keep key media separate from the encrypted archive.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][ValidateSet('export','import')][string]$Mode,
 [Parameter(Mandatory)][string]$LocalKey,
 [Parameter(Mandatory)][string]$WrappedKey,
 [Security.SecureString]$Passphrase,
 [Security.SecureString]$ConfirmPassphrase
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$prefix=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'DevelopmentEvidencePrivate'))+'\'
if(![IO.Path]::GetFullPath($LocalKey).StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw 'Local protected directory required'}
if($WrappedKey -notmatch '^[A-Za-z]:[\\/]' -or (Get-PSDrive $WrappedKey[0]).DisplayRoot){throw 'Local or removable key media only'}
if(!$Passphrase){$Passphrase=Read-Host 'Recovery passphrase (at least 16 characters)' -AsSecureString}
if($Passphrase.Length -lt 16){throw 'Passphrase too short'}
function Get-SecretBytes([Security.SecureString]$Value){
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
 try{
  $bytes=[byte[]]::new($Value.Length*2)
  [Runtime.InteropServices.Marshal]::Copy($ptr,$bytes,0,$bytes.Length)
  return ,$bytes
 }finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
}
$scope=[Security.Cryptography.DataProtectionScope]::CurrentUser
$pass=$null
$check=$null
$key=$null
try{
 $pass=Get-SecretBytes $Passphrase
 if($Mode -eq 'export'){
  if(!$ConfirmPassphrase){$ConfirmPassphrase=Read-Host 'Repeat passphrase' -AsSecureString}
  $check=Get-SecretBytes $ConfirmPassphrase
  if(![Collections.StructuralComparisons]::StructuralEqualityComparer.Equals($pass,$check)){throw 'Mismatch'}
  $key=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($LocalKey),$null,$scope)
  ([Convert]::ToBase64String($pass)+' '+[Convert]::ToBase64String($key)) | node "$PSScriptRoot/portable-qa-key.mjs" export $WrappedKey
  if($LASTEXITCODE){throw 'Export failed'}
 }else{
  $encoded=[Convert]::ToBase64String($pass) | node "$PSScriptRoot/portable-qa-key.mjs" import $WrappedKey
  if($LASTEXITCODE -or !$encoded){throw 'Key import failed'}
  $key=[Convert]::FromBase64String($encoded)
  if($key.Length -ne 32){throw 'Key length'}
  $wrapped=[Security.Cryptography.ProtectedData]::Protect($key,$null,$scope)
  $stream=[IO.File]::Open($LocalKey,[IO.FileMode]::CreateNew)
  try{$stream.Write($wrapped,0,$wrapped.Length)}finally{$stream.Dispose()}
 }
}finally{
 foreach($buf in @($pass,$check,$key)){if($buf){[Array]::Clear($buf,0,$buf.Length)}}
 $encoded=$null
}
