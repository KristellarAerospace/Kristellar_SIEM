import json
from pathlib import Path
import subprocess
import socket
from typing import Any


def _parse_event_id(value: Any) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _normalize_event(event: dict[str, Any], category: str) -> dict[str, Any]:
    ip_address = _get_local_ip()
    return {
        "event_id": _parse_event_id(event.get("Id")),
        "source": event.get("ProviderName") or f"{category} Logs",
        "level": event.get("LevelDisplayName") or "Information",
        "computer": event.get("MachineName") or "UNKNOWN",
        "ip_address": ip_address,
        "message": event.get("Message") or "No Description",
        "time_created": event.get("TimeCreated"),
        "raw_payload": json.dumps(event, ensure_ascii=False),
        "raw_data": {
            "category": category,
            "ip_address": ip_address,
            "provider": event.get("ProviderName"),
            "original_payload": event,
        },
    }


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


def collect_windows_logs(log_name: str, max_events: int = 1) -> list[dict[str, Any]]:
    ps_cmd = (
        f"Get-WinEvent -LogName '{log_name}' -MaxEvents {max_events} -ErrorAction SilentlyContinue | "
        "Select-Object Id, ProviderName, LevelDisplayName, MachineName, Message, "
        "@{Name='TimeCreated';Expression={$_.TimeCreated.ToString('o')}} | "
        "ConvertTo-Json"
    )

    result = subprocess.run(
        ["powershell", "-NoProfile", "-Command", ps_cmd],
        capture_output=True,
        text=True,
        encoding="utf-8",
    )

    stdout = (result.stdout or "").strip()
    if result.returncode != 0 or not stdout:
        return []

    try:
        parsed: Any = json.loads(stdout)
        events = [parsed] if isinstance(parsed, dict) else parsed
        category_label = log_name.split("/")[-1]
        return [_normalize_event(event, category_label) for event in events]
    except json.JSONDecodeError:
        print(f"[ERROR] Could not decode JSON for {log_name}")
        return []


def save_logs_to_json(
    logs: list[dict[str, Any]],
    filename: str,
    output_dir: str | Path | None = None,
) -> str:
    base_dir = Path(output_dir) if output_dir else Path(__file__).resolve().parents[1] / "exports"
    base_dir.mkdir(parents=True, exist_ok=True)

    file_path = base_dir / filename
    with file_path.open("w", encoding="utf-8") as file_obj:
        json.dump(logs, file_obj, indent=4, ensure_ascii=False)

    return str(file_path)


def load_logs_from_json(
    filename: str,
    output_dir: str | Path | None = None,
) -> list[dict[str, Any]]:
    base_dir = Path(output_dir) if output_dir else Path(__file__).resolve().parents[1] / "exports"
    file_path = base_dir / filename

    if not file_path.exists():
        return []

    with file_path.open("r", encoding="utf-8") as file_obj:
        parsed: Any = json.load(file_obj)

    if isinstance(parsed, dict):
        return [parsed]
    if isinstance(parsed, list):
        return [item for item in parsed if isinstance(item, dict)]
    return []
