# Kristellar Windows Agent

This folder contains a shareable Windows log agent that can be copied to any Windows device.

## What it does
- Registers the device with your backend using `/api/v1/endpoints/heartbeat`
- Collects Application, System, and Defender logs
- Sends logs to `/api/v1/logs/{log_type}/ingest`
- Saves a small local state file so it does not resend the same events every cycle

## Files
- `windows_log_agent.py`: main agent script
- `agent_config.json.example`: config template
- `configure_and_run_agent.ps1`: quick setup helper

## Quick setup on another Windows device
1. Copy this whole `agent` folder to the target device.
2. Install Python 3 if it is not already available.
3. Open PowerShell in the agent folder.
4. Run:
   `powershell -ExecutionPolicy Bypass -File .\configure_and_run_agent.ps1 -ServerUrl http://YOUR_SERVER_IP:8000`

## Manual setup
1. Copy `agent_config.json.example` to `agent_config.json`
2. Change:
   `server_url` to your backend IP, for example `http://192.168.1.20:8000`
3. Test connection:
   `python .\windows_log_agent.py --test-connection`
4. Run once:
   `python .\windows_log_agent.py --once`
5. Run continuously:
   `python .\windows_log_agent.py`

## Notes
- Your backend must be reachable from the target device on port `8000`
- If the frontend is opened from another machine, your backend CORS may also need that frontend origin added
- Windows Defender Operational logs may require appropriate permissions on some devices
