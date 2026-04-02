try:
    from backend.agent.common import collect_windows_logs, load_logs_from_json, save_logs_to_json
except ModuleNotFoundError:
    from agent.common import collect_windows_logs, load_logs_from_json, save_logs_to_json


def collect(max_events: int = 1):
    return collect_windows_logs(
        "Microsoft-Windows-Windows Defender/Operational",
        max_events=max_events,
    )


def save_to_json(max_events: int = 1, output_dir: str | None = None):
    logs = collect(max_events=max_events)
    return save_logs_to_json(logs, "defender_logs.json", output_dir=output_dir)


def load_from_json(output_dir: str | None = None):
    return load_logs_from_json("defender_logs.json", output_dir=output_dir)
