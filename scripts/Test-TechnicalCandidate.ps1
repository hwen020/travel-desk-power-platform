# Local only. Use a fresh folder outside Git. The supplied PAC source stays private.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$Output,
      [Parameter(Mandatory)][string]$SigningKey,[Parameter(Mandatory)][string]$SdkDll,
      [string]$YamlPython='python')
$ErrorActionPreference='Stop'
$homeDir=[IO.Path]::GetFullPath("$env:LOCALAPPDATA\DevelopmentEvidencePrivate")+'\'
$Output=[IO.Path]::GetFullPath($Output)
foreach($item in @($Source,$Output,$SigningKey)){
    if(![IO.Path]::GetFullPath($item).StartsWith($homeDir,[StringComparison]::OrdinalIgnoreCase)){throw 'Protected paths only'}
}
if((Test-Path -LiteralPath $Output) -or [IO.Path]::GetFullPath($SigningKey).StartsWith($Output,[StringComparison]::OrdinalIgnoreCase)){throw 'Fresh output and separate signing key required'}
New-Item -ItemType Directory -Path $Output | Out-Null
function Invoke-TravelDeskBuildStep {
    param([string]$Tool,[string[]]$Arguments)
    & $Tool @Arguments
    if($LASTEXITCODE -ne 0){throw "Failed $Tool"}
}
Push-Location (Join-Path $PSScriptRoot '..')
try {
    Invoke-TravelDeskBuildStep $YamlPython @('-B','scripts/qa_bound_pages.py',$Source,"$Output\pages")
    Invoke-TravelDeskBuildStep 'pac' @('canvas','pack','--sources',"$Output\pages",'--msapp',"$Output\bound.msapp")
    Invoke-TravelDeskBuildStep 'pac' @('canvas','unpack','--msapp',"$Output\bound.msapp",'--sources',"$Output\readback",'--layout','SourceCode')
    Invoke-TravelDeskBuildStep 'py' @('-3.12','-B','scripts/qa_scoped_roles.py',"$Output\roles")
    Invoke-TravelDeskBuildStep 'pac' @('solution','pack','--folder',"$Output\roles",'--zipfile',"$Output\TravelDeskScopedQA.zip",'--packagetype','Unmanaged')
    Invoke-TravelDeskBuildStep 'pac' @('solution','unpack','--zipfile',"$Output\TravelDeskScopedQA.zip",'--folder',"$Output\role-readback")
    Invoke-TravelDeskBuildStep $YamlPython @('-B','scripts/verify_qa_candidate.py',"$Output\pages","$Output\readback","$Output\bound.msapp","$Output\roles","$Output\role-readback")
    Invoke-TravelDeskBuildStep 'node' @('scripts/qa-host.mjs',"$Output\templates")
    Invoke-TravelDeskBuildStep "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" @('/nologo','/target:library',"/keyfile:$SigningKey","/reference:$SdkDll",'/reference:System.Runtime.Serialization.dll',"/out:$Output\TravelDeskGuard.dll",'.\scripts\TravelDeskGuard.cs')
    New-Item -ItemType Directory -Path "$Output\service" | Out-Null
    foreach($module in 'host','runtime','assignments','dispatch','submit-transaction','policy-contract','policy-service','access-contract','operation-key','notification-worker'){
        Copy-Item -LiteralPath "scripts\qa-$module.mjs" -Destination "$Output\service"
    }
    $files=Get-ChildItem -LiteralPath $Output -Recurse -File
    $files | Get-FileHash -Algorithm SHA256 |
        Select-Object Hash,@{Name='File';Expression={$_.Path.Substring($Output.Length+1)}} |
        Export-Csv "$Output\hashes.csv" -NoTypeInformation
} finally {Pop-Location}
