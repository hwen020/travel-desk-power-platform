$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
node '.\scripts\generate-source.mjs'
$pac = Join-Path $env:LOCALAPPDATA 'Microsoft\PowerAppsCLI\pac.cmd'
& $pac solution pack --zipfile '.\artifacts\TravelDeskPowerPlatform_1_0_0_0_unmanaged.zip' --folder '.\src\solution\src' --packagetype Unmanaged --log '.\artifacts\solution-pack.log' --errorlevel Info
if (-not (Test-Path '.\artifacts\TravelDeskPowerPlatform_1_0_0_0_unmanaged.zip')) { throw 'PAC solution pack did not create the solution artifact.' }
node '.\tests\acceptance.mjs'
Write-Host 'Local source and PAC packaging verification completed.'
