# Offline unless ApplyData is specified. Import the reviewed schema in Maker first.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$Archive,
 [string]$TargetConfig,
 [string]$Journal,
 [switch]$ApplyData
)
$ErrorActionPreference='Stop'
$Archive=(Resolve-Path -LiteralPath $Archive).Path
& py -3.12 -B "$PSScriptRoot/restore_travel.py" $Archive
if($LASTEXITCODE){throw 'Invalid package or restore plan'}
if(!$ApplyData){return}
if(!$TargetConfig -or !$Journal){throw 'Approved target config and new protected journal required'}
foreach($path in @($TargetConfig,$Journal)){
 $full=[IO.Path]::GetFullPath($path)
 $prefix=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'DevelopmentEvidencePrivate'))+'\'
 if(!$full.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw 'Private target files required'}
}
& py -3.12 -B "$PSScriptRoot/restore_travel.py" $Archive --apply $TargetConfig --journal $Journal
if($LASTEXITCODE){throw 'Stopped. Inspect the journal and target before any further writes.'}
