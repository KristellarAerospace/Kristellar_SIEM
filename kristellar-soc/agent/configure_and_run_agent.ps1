param(
  [string]$ServerUrl = "http://YOUR_SERVER_IP:8000"
)

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$configPath = Join-Path $scriptDir 'agent_config.json'
$examplePath = Join-Path $scriptDir 'agent_config.json.example'

if (-not (Test-Path $configPath)) {
  Copy-Item $examplePath $configPath -Force
}

$config = Get-Content $configPath | ConvertFrom-Json
$config.server_url = $ServerUrl
$config | ConvertTo-Json | Set-Content $configPath

Write-Host "Kristellar agent configured for $ServerUrl"
Write-Host "Testing backend connection..."
python "$scriptDir\windows_log_agent.py" --config "$configPath" --test-connection
Write-Host "Starting one sync cycle..."
python "$scriptDir\windows_log_agent.py" --config "$configPath" --once
