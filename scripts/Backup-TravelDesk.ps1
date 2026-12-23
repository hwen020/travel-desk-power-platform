# Requires the explicit source URL and the prior verified private package as allowlist.
[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$Baseline,
 [Parameter(Mandatory)][string]$Destination,
 [Parameter(Mandatory)][string]$SourceUrl
)
$ErrorActionPreference='Stop'
$privateRoot=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'DevelopmentEvidencePrivate'))+'\'
$Destination=[IO.Path]::GetFullPath($Destination)
if(!$Destination.StartsWith($privateRoot,[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $Destination)){throw 'Fresh protected project directory required'}
& py -3.12 -B "$PSScriptRoot/travel_recovery.py" verify $Baseline
if($LASTEXITCODE){throw 'Invalid baseline'}
$source=Get-Content "$Baseline/index/source.json" -Raw -Encoding utf8|ConvertFrom-Json
if($SourceUrl.TrimEnd('/') -ne $source.url){throw 'Source does not match allowlist'}
$who=pac org who
if($LASTEXITCODE -or !(($who -join ' ').Contains($source.organization)) -or !(($who -join ' ').Contains($source.url))){throw 'Select the source PAC profile first'}
$coverage=Get-Content "$Baseline/index/coverage.json" -Raw -Encoding utf8|ConvertFrom-Json
foreach($sub in @('solutions','apps','data','index','sharepoint','settings','logs')){
 New-Item -ItemType Directory -Path (Join-Path $Destination $sub) -Force|Out-Null
}
function Invoke-ProjectPac([string]$Label,[string[]]$Arguments){
 & pac @Arguments *> "$Destination/logs/$Label.log"
 if($LASTEXITCODE){throw "PAC failed at $Label. Inspect private log."}
}
foreach($name in $coverage.solutions.PSObject.Properties.Name){
 if($name -notmatch '^TravelDesk[A-Za-z]+$'){throw 'Unknown solution'}
 $zip="$Destination/solutions/$name.zip"
 Invoke-ProjectPac $name @('solution','export','--environment',$SourceUrl,'--name',$name,'--path',$zip)
 Invoke-ProjectPac "settings-$name" @('solution','create-settings','--solution-zip',$zip,'--settings-file',"$Destination/settings/$name.json")
 Invoke-ProjectPac "unpack-$name" @('solution','unpack','--zipfile',$zip,'--folder',"$Destination/unpacked/$name")
}
foreach($name in $coverage.apps.PSObject.Properties.Name){
 if($name -notmatch '^Travel Desk[ A-Za-z0-9]*$'){throw 'Unknown app'}
 $selector=$name
 if($name -eq 'Travel Desk'){
  $xml="<fetch><entity name='canvasapp'><attribute name='canvasappid'/><filter><condition attribute='name' operator='eq' value='td_traveldesk_00001'/></filter></entity></fetch>"
  $output=pac org fetch --xml $xml
  $ids=[regex]::Matches(($output -join ' '),'(?i)[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}')
  if($LASTEXITCODE -or $ids.Count -ne 1){throw 'Original app must resolve uniquely'}
  $selector=$ids[0].Value
 }
 $msapp="$Destination/apps/$name.msapp"
 Invoke-ProjectPac $name @('canvas','download','--environment',$SourceUrl,'--name',$selector,'--file-name',$msapp)
 if(!(Test-Path -LiteralPath $msapp)){throw 'Missing download despite CLI result'}
 $layout=if($name -eq 'Travel Desk'){'Experimental'}else{'SourceCode'}
 Invoke-ProjectPac "unpack-$name" @('canvas','unpack','--msapp',$msapp,'--sources',"$Destination/app-src/$name",'--layout',$layout)
}
function Get-ProjectCount([string]$Table,[string]$Filter) {
 $xml="<fetch aggregate='true'><entity name='$Table'><attribute name='${Table}id' alias='total' aggregate='count'/>$Filter</entity></fetch>"
 $numbers=@(pac org fetch --xml $xml|Where-Object {$_ -match '^\s*\d+\s*$'})
 if($LASTEXITCODE -or $numbers.Count -ne 1){throw 'Count unavailable'}
 return [int]$numbers[0]
}
$counts=foreach($name in @('td_department','td_employee','td_travelpolicy','td_travelrequest','td_expenseitem','td_approvalrecord','td_auditlog')){
 $mine=Get-ProjectCount $name "<filter><condition attribute='createdby' operator='eq-userid'/></filter>"
 if($mine -ne (Get-ProjectCount $name '')){throw "Unexpected creator in $name. Stop before export."}
 if((Get-ProjectCount ($name.Replace('td_','td_qasec')) '') -ne 0){throw 'New pilot data requires a scope review'}
 "$name $mine"
}
$counts|Set-Content "$Destination/data/creator-counts.txt" -Encoding utf8
Copy-Item "$Baseline/data/full-schema.xml" "$Destination/data"
Copy-Item "$Baseline/index/source.json" "$Destination/index"
Invoke-ProjectPac 'data' @('data','export','--environment',$SourceUrl,'--schemaFile',"$Destination/data/full-schema.xml",'--dataFile',"$Destination/data/synthetic.zip")
Write-Output 'Cloud snapshot captured. Reconcile current SharePoint bytes, Power BI, evidence, source and documentation separately before indexing and sealing.'
