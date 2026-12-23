[CmdletBinding(SupportsShouldProcess=$true,ConfirmImpact='High')]
param(
 [Parameter(Mandatory)][ValidateSet('Prepare','Create','Bind')][string]$Step,
 [Parameter(Mandatory)][string]$ScopeFile,
 [Parameter(Mandatory)][string]$PrivateDirectory,
 [Parameter(Mandatory)][ValidatePattern('^[a-z0-9.-]+\.[a-z]{2,}$')][string]$HostName,
 [Parameter(Mandatory)][guid]$Tenant,
 [Parameter(Mandatory)][guid]$Api,
 [Parameter(Mandatory)][guid]$Client,
 [string]$ConnectorId,[string]$ConnectionId,[string]$TargetSolution
)
$ErrorActionPreference='Stop'
$s=Get-Content -LiteralPath $ScopeFile -Raw | ConvertFrom-Json
foreach($field in 'approved','isolated','roleReviewComplete','connectorApproved','dlpReviewed','licenseReviewed'){
 if($s.$field -isnot [bool] -or !$s.$field){throw "Missing approval $field"}
}
foreach($field in 'source','org','environment'){
 if([guid]$s.$field -eq [guid]::Empty){throw 'Missing target identity'}
}
if([guid]$s.source -eq [guid]$s.org -or $s.apiHost -cne $HostName -or $HostName.EndsWith('.invalid') -or
   $s.origin -notmatch '^https://[a-z0-9-]+\.crm[0-9]*\.dynamics\.com$' -or
   $s.connectorSolution -notmatch '^td_QA[A-Za-z0-9_]+$' -or
   $s.tenant -ne $Tenant.ToString() -or $s.apiId -ne $Api.ToString() -or $s.client -ne $Client.ToString()){
 throw 'Unapproved target or application'
}
$dir=(Resolve-Path -LiteralPath $PrivateDirectory).Path
if($dir.StartsWith((Split-Path $PSScriptRoot),[StringComparison]::OrdinalIgnoreCase)){throw 'Use private directory outside repository'}
function Write-TravelConnectorFile([string]$Name,[string]$Content){
 $path=Join-Path $dir $Name
 if(Test-Path -LiteralPath $path){
   if([IO.File]::ReadAllText($path) -cne $Content){throw 'Output mismatch. Use a fresh private directory.'}
 }else{[IO.File]::WriteAllText($path,$Content,[Text.UTF8Encoding]::new($false))}
}
foreach($n in 'apiDefinition.json','apiProperties.json'){
 $content=[IO.File]::ReadAllText((Join-Path $PSScriptRoot "connector/$n"))
 Write-TravelConnectorFile $n $content.Replace('replace.invalid',$HostName).Replace('TENANT_ID',$Tenant.ToString()).Replace('CONNECTOR_APP_ID',$Client.ToString()).Replace('API_APP_ID',$Api.ToString())
}
if($Step -eq 'Prepare'){return}
# Require independent organization readback using the already approved target account.
$who=Invoke-RestMethod -Uri ($s.origin+'/api/data/v9.2/WhoAmI') -Headers @{Authorization="Bearer $env:TD_TARGET_TOKEN"} -MaximumRedirection 0
if($who.OrganizationId -ne $s.org -or !$s.operator -or $who.UserId -ne $s.operator){throw 'Wrong organization or operator'}
if($Step -eq 'Create'){
 if($PSCmdlet.ShouldProcess($s.origin,'Create QA connector once')){
  pac connector create --environment $s.origin --solution-unique-name $s.connectorSolution --api-definition-file (Join-Path $dir apiDefinition.json) --api-properties-file (Join-Path $dir apiProperties.json)
  if($LASTEXITCODE){throw 'Reconcile connector inventory before retry'}
 }
 return
}
if($ConnectorId -notmatch '^(shared_)?[a-z0-9_-]*traveldeskqa[a-z0-9_-]*$' -or $ConnectorId -match 'outlook|office365' -or
   $ConnectionId -notmatch '^[a-z0-9_-]{12,128}$' -or $s.connectorId -cne $ConnectorId -or $s.connectionId -cne $ConnectionId -or
   $s.targetSolutionHash -ne (Get-FileHash -LiteralPath $TargetSolution).Hash){throw 'Unreviewed connector, connection or solution'}
$content=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'connector/settings.template.json'))
Write-TravelConnectorFile 'settings.json' $content.Replace('replace.invalid',$HostName).Replace('CUSTOM_CONNECTOR_ID',$ConnectorId).Replace('CONNECTION_ID',$ConnectionId)
if($PSCmdlet.ShouldProcess($s.origin,'Import reviewed isolated consumer solution with QA settings')){
 pac solution import --environment $s.origin --path $TargetSolution --settings-file (Join-Path $dir settings.json)
 if($LASTEXITCODE){throw 'Check import history before retry'}
}
