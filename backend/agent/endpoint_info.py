import json
import os
import platform
import socket
import subprocess
from typing import Any


def _run_powershell_json(script: str) -> dict[str, Any]:
    result = subprocess.run(
        ["powershell", "-NoProfile", "-Command", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )

    stdout = (result.stdout or "").strip()
    if result.returncode != 0 or not stdout:
        return {}

    try:
        data = json.loads(stdout)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _get_local_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return "127.0.0.1"


def get_current_endpoint() -> dict[str, Any]:
    script = r"""
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
$product = Get-CimInstance Win32_ComputerSystemProduct -ErrorAction SilentlyContinue
$ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254*' } |
  Select-Object -First 1 -ExpandProperty IPAddress

[PSCustomObject]@{
  id = if ($product -and $product.UUID) { $product.UUID } else { $env:COMPUTERNAME }
  name = if ($cs -and $cs.Name) { $cs.Name } else { $env:COMPUTERNAME }
  ip_address = if ($ip) { $ip } else { '' }
  group_name = if ($cs -and $cs.Domain) { $cs.Domain } else { 'default' }
  operating_system = if ($os -and $os.Caption) { $os.Caption } else { '' }
  cluster_node = $env:COMPUTERNAME
  version = if ($os -and $os.BuildNumber) { "$($os.Version) (Build $($os.BuildNumber))" } elseif ($os) { $os.Version } else { '' }
  status = 'active'
  os_version = if ($os) { $os.Version } else { '' }
  last_connected = (Get-Date).ToString('o')
  first_seen = if ($os -and $os.InstallDate) { $os.InstallDate.ToString('o') } else { '' }
}
| ConvertTo-Json -Depth 3
"""

    data = _run_powershell_json(script)
    hostname = data.get("name") or os.getenv("COMPUTERNAME") or socket.gethostname()
    os_name = data.get("operating_system") or f"{platform.system()} {platform.release()}".strip()
    os_version = data.get("os_version") or platform.version()
    version = data.get("version") or f"{platform.release()} ({platform.version()})"

    return {
        "id": str(data.get("id") or hostname),
        "name": hostname,
        "ip_address": data.get("ip_address") or _get_local_ip(),
        "group": data.get("group_name") or os.getenv("USERDOMAIN") or "default",
        "operating_system": os_name,
        "cluster_node": data.get("cluster_node") or hostname,
        "version": version,
        "status": data.get("status") or "active",
        "os_version": os_version,
        "last_connected": data.get("last_connected") or None,
        "first_seen": data.get("first_seen") or None,
    }
