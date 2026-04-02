import argparse
import json
import os
import platform
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

AGENT_VERSION = '2.0.0'
DEFAULT_SERVER_URL = os.getenv('KRISTELLAR_SERVER_URL', 'http://YOUR_SERVER_IP:8000')
DEFAULT_INTERVAL_SECONDS = int(os.getenv('KRISTELLAR_INTERVAL_SECONDS', '2'))
DEFAULT_MAX_EVENTS = int(os.getenv('KRISTELLAR_MAX_EVENTS', '50'))
DEFAULT_CONFIG_PATH = Path(os.getenv('KRISTELLAR_CONFIG_PATH', Path(__file__).with_name('agent_config.json')))
DEFAULT_STATE_PATH = Path(os.getenv('KRISTELLAR_STATE_PATH', Path(__file__).with_name('agent_state.json')))
REQUEST_TIMEOUT_SECONDS = 45

LOG_TYPES = {
    'application': 'Application',
    'system': 'System',
    'defender': 'Microsoft-Windows-Windows Defender/Operational',
}


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def load_json_file(path, default):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8'))
    except FileNotFoundError:
        return default
    except json.JSONDecodeError:
        return default


def save_json_file(path, payload):
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding='utf-8')


def parse_args():
    parser = argparse.ArgumentParser(description='Kristellar Windows log forwarder')
    parser.add_argument('--server', help='Backend server URL, for example http://192.168.1.20:8000')
    parser.add_argument('--interval', type=int, help='Sync interval in seconds')
    parser.add_argument('--max-events', type=int, help='Maximum events to collect per log type in each cycle')
    parser.add_argument('--config', default=str(DEFAULT_CONFIG_PATH), help='Path to agent config json file')
    parser.add_argument('--state', default=str(DEFAULT_STATE_PATH), help='Path to local state json file')
    parser.add_argument('--once', action='store_true', help='Run one collection cycle and exit')
    parser.add_argument('--register-only', action='store_true', help='Only send endpoint heartbeat and exit')
    parser.add_argument('--test-connection', action='store_true', help='Test backend connectivity and exit')
    return parser.parse_args()


def load_runtime_config(args):
    file_config = load_json_file(args.config, {})
    server_url = (args.server or file_config.get('server_url') or DEFAULT_SERVER_URL).rstrip('/')
    interval_seconds = int(args.interval or file_config.get('interval_seconds') or DEFAULT_INTERVAL_SECONDS)
    max_events = int(args.max_events or file_config.get('max_events_per_log') or DEFAULT_MAX_EVENTS)

    return {
        'server_url': server_url,
        'interval_seconds': max(2, interval_seconds),
        'max_events_per_log': max(1, max_events),
        'config_path': str(Path(args.config).resolve()),
        'state_path': str(Path(args.state).resolve()),
        'register_only': args.register_only,
        'once': args.once,
        'test_connection': args.test_connection,
    }


def post_json(server_url, path, payload):
    url = f"{server_url}{path}"
    data = json.dumps(payload).encode('utf-8')
    request = urllib.request.Request(
        url,
        data=data,
        headers={'Content-Type': 'application/json', 'Accept': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        return json.loads(response.read().decode('utf-8'))


def get_json(server_url, path):
    url = f"{server_url}{path}"
    request = urllib.request.Request(url, headers={'Accept': 'application/json'})
    with urllib.request.urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
        return json.loads(response.read().decode('utf-8'))


def run_powershell_json(script):
    result = subprocess.run(
        ['powershell', '-NoProfile', '-Command', script],
        capture_output=True,
        text=True,
        encoding='utf-8',
    )
    stdout = (result.stdout or '').strip()
    if result.returncode != 0 or not stdout:
        return None
    try:
        return json.loads(stdout)
    except json.JSONDecodeError:
        return None


def get_local_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(('8.8.8.8', 80))
            return sock.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return '127.0.0.1'


def collect_endpoint_info():
    script = r"""
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
$product = Get-CimInstance Win32_ComputerSystemProduct -ErrorAction SilentlyContinue
$bios = Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue
$ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254*' } |
  Select-Object -First 1 -ExpandProperty IPAddress

[PSCustomObject]@{
  id = if ($product -and $product.UUID) { $product.UUID } else { $env:COMPUTERNAME }
  name = if ($cs -and $cs.Name) { $cs.Name } else { $env:COMPUTERNAME }
  ip_address = if ($ip) { $ip } else { '' }
  group = if ($cs -and $cs.Domain) { $cs.Domain } else { 'default' }
  operating_system = if ($os -and $os.Caption) { $os.Caption } else { '' }
  cluster_node = $env:COMPUTERNAME
  version = if ($os -and $os.BuildNumber) { "$($os.Version) (Build $($os.BuildNumber))" } elseif ($os) { $os.Version } else { '' }
  status = 'active'
  os_version = if ($os) { $os.Version } else { '' }
  last_connected = (Get-Date).ToString('o')
  first_seen = if ($os -and $os.InstallDate) { $os.InstallDate.ToString('o') } else { '' }
  serial_number = if ($bios) { $bios.SerialNumber } else { '' }
}
| ConvertTo-Json -Depth 3
"""
    data = run_powershell_json(script) or {}
    hostname = data.get('name') or os.getenv('COMPUTERNAME') or socket.gethostname()
    return {
        'id': str(data.get('id') or hostname),
        'name': hostname,
        'ip_address': data.get('ip_address') or get_local_ip(),
        'group': data.get('group') or os.getenv('USERDOMAIN') or 'default',
        'operating_system': data.get('operating_system') or f"{platform.system()} {platform.release()}".strip(),
        'cluster_node': data.get('cluster_node') or hostname,
        'version': data.get('version') or f"{platform.release()} ({platform.version()})",
        'status': 'active',
        'os_version': data.get('os_version') or platform.version(),
        'last_connected': utc_now_iso(),
        'first_seen': data.get('first_seen') or None,
        'agent_version': AGENT_VERSION,
        'serial_number': data.get('serial_number') or None,
    }


def normalize_event(raw_event, log_type, endpoint):
    if not isinstance(raw_event, dict):
        return None

    time_created = raw_event.get('TimeCreated')
    message = raw_event.get('Message') or 'No description available.'
    event_id = raw_event.get('Id')
    source = raw_event.get('ProviderName') or LOG_TYPES[log_type]

    return {
        'event_id': event_id,
        'source': source,
        'level': raw_event.get('LevelDisplayName') or 'Information',
        'computer': endpoint['name'],
        'message': message,
        'time_created': time_created,
        'raw_payload': json.dumps(raw_event, ensure_ascii=False),
        'raw_data': {
            'agent_version': AGENT_VERSION,
            'endpoint_id': endpoint['id'],
            'endpoint_ip': endpoint['ip_address'],
            'endpoint_name': endpoint['name'],
            'log_type': log_type,
            'original_payload': raw_event,
        },
    }


def event_fingerprint(item):
    return '|'.join([
        str(item.get('event_id') or ''),
        str(item.get('source') or ''),
        str(item.get('computer') or ''),
        str(item.get('time_created') or ''),
        str(item.get('message') or ''),
    ])


def collect_logs(log_type, endpoint, max_events):
    log_name = LOG_TYPES[log_type]
    script = (
        f"Get-WinEvent -LogName '{log_name}' -MaxEvents {max_events} -ErrorAction SilentlyContinue | "
        "Select-Object Id, ProviderName, LevelDisplayName, MachineName, Message, "
        "@{Name='TimeCreated';Expression={$_.TimeCreated.ToString('o')}} | ConvertTo-Json -Depth 4"
    )
    parsed = run_powershell_json(script)
    if parsed is None:
        return []
    events = [parsed] if isinstance(parsed, dict) else parsed
    normalized = []
    for event in events:
        item = normalize_event(event, log_type, endpoint)
        if item is not None:
            normalized.append(item)
    return normalized


def load_state(state_path):
    state = load_json_file(state_path, {})
    if not isinstance(state, dict):
        return {'sent_fingerprints': {}, 'last_successful_sync': None}
    state.setdefault('sent_fingerprints', {})
    state.setdefault('last_successful_sync', None)
    return state


def save_state(state_path, state):
    save_json_file(state_path, state)


def filter_new_logs(log_type, items, state):
    sent = set(state['sent_fingerprints'].get(log_type, []))
    fresh = []
    for item in items:
        fingerprint = event_fingerprint(item)
        if fingerprint in sent:
            continue
        fresh.append(item)
        sent.add(fingerprint)

    state['sent_fingerprints'][log_type] = list(sorted(sent))[-500:]
    return fresh


def heartbeat(server_url, endpoint):
    return post_json(server_url, '/api/v1/endpoints/heartbeat', endpoint)


def send_logs(server_url, log_type, logs):
    if not logs:
        return {'inserted': 0}
    return post_json(server_url, f'/api/v1/logs/{log_type}/ingest', logs)


def test_connection(server_url):
    response = get_json(server_url, '/')
    message = response.get('message', 'No message returned')
    print(f"[agent] Connected to {server_url} -> {message}")


def run_cycle(config):
    endpoint = collect_endpoint_info()
    state = load_state(config['state_path'])

    print(f"[agent] Registering endpoint {endpoint['name']} ({endpoint['ip_address']}) to {config['server_url']}")
    heartbeat(config['server_url'], endpoint)

    if config['register_only']:
        print('[agent] Registration only mode completed')
        return

    total_sent = 0
    for log_type in LOG_TYPES:
        collected = collect_logs(log_type, endpoint, config['max_events_per_log'])
        fresh = filter_new_logs(log_type, collected, state)
        if not fresh:
            print(f"[agent] No new {log_type} events to send")
            continue

        result = send_logs(config['server_url'], log_type, fresh)
        inserted = int(result.get('inserted', len(fresh)))
        total_sent += inserted
        print(f"[agent] Sent {len(fresh)} {log_type} events, backend inserted {inserted}")

    state['last_successful_sync'] = utc_now_iso()
    save_state(config['state_path'], state)
    print(f"[agent] Sync completed, inserted total: {total_sent}")


def ensure_config_file(config):
    path = Path(config['config_path'])
    if path.exists():
        return
    save_json_file(path, {
        'server_url': config['server_url'],
        'interval_seconds': config['interval_seconds'],
        'max_events_per_log': config['max_events_per_log'],
    })


def main():
    args = parse_args()
    config = load_runtime_config(args)
    ensure_config_file(config)

    if config['server_url'].endswith('YOUR_SERVER_IP:8000'):
        print('[agent] Please set your backend IP in agent_config.json or pass --server http://YOUR_SERVER_IP:8000')
        sys.exit(1)

    if config['test_connection']:
        test_connection(config['server_url'])
        return

    while True:
        try:
            run_cycle(config)
        except urllib.error.URLError as error:
            print(f'[agent] Network error: {error}')
        except Exception as error:
            print(f'[agent] Unexpected error: {error}')

        if config['once'] or config['register_only']:
            break

        time.sleep(config['interval_seconds'])


if __name__ == '__main__':
    main()
