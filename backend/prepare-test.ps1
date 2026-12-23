# Materialize dummy files only. No PAC, target token, external URL or cloud operation.
param([Parameter(Mandatory)][string]$PrivateDirectory)
$ErrorActionPreference='Stop'
$target=New-Item -ItemType Directory -Path (Join-Path $PrivateDirectory ([guid]::NewGuid().ToString()))
$scope=@{source=[guid]::NewGuid();org=[guid]::NewGuid();environment=[guid]::NewGuid()
 tenant=[guid]::NewGuid();apiId=[guid]::NewGuid();client=[guid]::NewGuid()
 origin='https://lab.crm.dynamics.com';apiHost='local.example.test';connectorSolution='td_QAService'
 approved=$true;isolated=$true;roleReviewComplete=$true;connectorApproved=$true;dlpReviewed=$true;licenseReviewed=$true}
$path=Join-Path $target.FullName scope.json
function Test-LocalTemplate {
 $scope | ConvertTo-Json | Set-Content -LiteralPath $path -Encoding ascii
 & "$PSScriptRoot/Bind-Connector.ps1" -Step Prepare -ScopeFile $path -PrivateDirectory $target.FullName -HostName $scope.apiHost -Tenant $scope.tenant -Api $scope.apiId -Client $scope.client
}
Test-LocalTemplate
foreach($file in 'apiDefinition.json','apiProperties.json'){
 $text=Get-Content -LiteralPath (Join-Path $target.FullName $file) -Raw
 if($text -match 'replace.invalid|TENANT_ID|API_APP_ID|CONNECTOR_APP_ID'){throw 'Substitution failed'}
 $null=$text | ConvertFrom-Json
}
$scope.org=$scope.source
$rejected=$false
try {Test-LocalTemplate} catch {if($_.Exception.Message -eq 'Unapproved target or application'){$rejected=$true}else{throw}}
if(!$rejected){throw 'Source guard failed'}
'Prepare OK. Same organization denied. No PAC execution.'
