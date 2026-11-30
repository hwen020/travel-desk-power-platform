[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$EnvironmentUrl,
  [string]$SolutionZip = (Join-Path $PSScriptRoot '..\artifacts\TravelDeskPowerPlatform_1_0_0_0_unmanaged.zip'),
  [switch]$ActivateFlows
)
$ErrorActionPreference = 'Stop'
$pac = Join-Path $env:LOCALAPPDATA 'Microsoft\PowerAppsCLI\pac.cmd'
if (-not (Test-Path $pac)) { throw 'PAC CLI is required. Install it from https://aka.ms/PowerAppsCLI.' }
& $pac auth select --environment $EnvironmentUrl
if ($LASTEXITCODE -ne 0) { throw 'Select/create a PAC auth profile first with pac auth create --environment <developer environment URL>.' }
& $pac solution import --path $SolutionZip --publish-changes --activate-plugins --async
if ($LASTEXITCODE -ne 0) { throw 'Solution import failed. No success is inferred from the command output.' }
Write-Host 'Solution import submitted. In a free Developer environment, bind all connection references and enable flows after reviewing permissions.'
if ($ActivateFlows) {
  Write-Host 'Flows remain solution-authority OFF in source. Enable only after connection references and approver identities have been configured.'
}
