import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REGISTRY_FILE = Path(__file__).resolve().parents[1] / 'exports' / 'endpoints_registry.json'
DEFAULT_HEARTBEAT_TIMEOUT_SECONDS = int(os.getenv('ENDPOINT_HEARTBEAT_TIMEOUT_SECONDS', '10'))


def _is_blank(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, str) and not value.strip():
        return True
    return False


def load_registry() -> list[dict[str, Any]]:
    if not REGISTRY_FILE.exists():
        return []

    try:
        data = json.loads(REGISTRY_FILE.read_text(encoding='utf-8'))
    except json.JSONDecodeError:
        return []

    if isinstance(data, list):
        return [_normalize_endpoint_record(item) for item in data if isinstance(item, dict)]
    return []


def save_registry(items: list[dict[str, Any]]) -> None:
    REGISTRY_FILE.parent.mkdir(parents=True, exist_ok=True)
    REGISTRY_FILE.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding='utf-8')


def _parse_datetime(value: Any) -> datetime | None:
    if not value:
        return None

    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        except ValueError:
            return None

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)

    return parsed.astimezone(timezone.utc)


def _compute_status(endpoint: dict[str, Any]) -> str:
    current_status = str(endpoint.get('status') or '').strip().lower()
    last_connected = _parse_datetime(endpoint.get('last_connected'))

    if last_connected is None:
        return current_status or 'never connected'

    cutoff = datetime.now(timezone.utc) - timedelta(seconds=DEFAULT_HEARTBEAT_TIMEOUT_SECONDS)
    if last_connected >= cutoff:
        return 'active'

    return 'disconnected'


def _normalize_endpoint_record(endpoint: dict[str, Any]) -> dict[str, Any]:
    normalized = dict(endpoint)
    normalized['status'] = _compute_status(normalized)
    return normalized


def upsert_endpoint(endpoint: dict[str, Any]) -> dict[str, Any]:
    items = load_registry()
    endpoint_id = str(endpoint.get('id') or endpoint.get('name') or '').strip()

    if not endpoint_id:
        raise ValueError('Endpoint id is required')

    normalized = dict(endpoint)
    normalized['id'] = endpoint_id
    normalized['status'] = 'active'

    if _is_blank(normalized.get('last_connected')):
        normalized['last_connected'] = datetime.now(timezone.utc).isoformat()

    updated = False
    for index, existing in enumerate(items):
        if str(existing.get('id')) == endpoint_id:
            merged = dict(existing)
            for key, value in normalized.items():
                if _is_blank(value) and not _is_blank(existing.get(key)):
                    continue
                merged[key] = value

            if _is_blank(merged.get('first_seen')):
                merged['first_seen'] = normalized.get('first_seen') or normalized['last_connected']

            merged['status'] = 'active'
            items[index] = merged
            normalized = items[index]
            updated = True
            break

    if not updated:
        if _is_blank(normalized.get('first_seen')):
            normalized['first_seen'] = normalized['last_connected']
        items.append(normalized)

    save_registry(items)
    return _normalize_endpoint_record(normalized)


def get_endpoint_by_id(endpoint_id: str) -> dict[str, Any] | None:
    for item in load_registry():
        if str(item.get('id')) == endpoint_id or str(item.get('name')) == endpoint_id:
            return item
    return None
