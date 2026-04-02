from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, model_validator


class LogCreate(BaseModel):
    event_id: int | None = None
    source: str | None = None
    level: str | None = None
    computer: str | None = None
    ip_address: str | None = None
    message: str | None = None
    time_created: datetime | None = None
    raw_payload: str | None = None
    raw_data: dict[str, Any] | None = None

    @model_validator(mode='before')
    @classmethod
    def normalize_kristellar_payload(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data

        normalized = dict(data)
        details = normalized.get('details')
        raw_payload = details.get('raw_payload') if isinstance(details, dict) else None
        raw_data = normalized.get('raw_data') if isinstance(normalized.get('raw_data'), dict) else {}
        original_payload = raw_data.get('original_payload') if isinstance(raw_data, dict) else None

        if normalized.get('event_id') is None and normalized.get('eventId') is not None:
            legacy_event_id = normalized.get('eventId')
            if isinstance(legacy_event_id, str) and legacy_event_id.upper().startswith('E'):
                legacy_event_id = legacy_event_id[1:]
            try:
                normalized['event_id'] = int(legacy_event_id)
            except (TypeError, ValueError):
                normalized['event_id'] = None

        if normalized.get('source') is None:
            normalized['source'] = normalized.get('eventType')

        if normalized.get('computer') is None:
            normalized['computer'] = normalized.get('host') or raw_data.get('endpoint_name')

        if normalized.get('message') is None and isinstance(details, dict):
            normalized['message'] = details.get('summary')

        if normalized.get('time_created') is None:
            normalized['time_created'] = normalized.get('timestamp')

        if normalized.get('ip_address') is None:
            normalized['ip_address'] = (
                normalized.get('ipAddress')
                or raw_data.get('endpoint_ip')
                or raw_data.get('ip_address')
                or (original_payload.get('ip_address') if isinstance(original_payload, dict) else None)
            )

        if normalized.get('raw_payload') is None:
            if isinstance(raw_payload, str):
                normalized['raw_payload'] = raw_payload
            elif isinstance(raw_data, dict):
                if isinstance(original_payload, dict):
                    details_payload = original_payload.get('details')
                    if isinstance(details_payload, dict) and isinstance(details_payload.get('raw_payload'), str):
                        normalized['raw_payload'] = details_payload.get('raw_payload')

        if normalized.get('raw_data') is None:
            normalized['raw_data'] = {'original_payload': data}

        return normalized


class LogResponse(BaseModel):
    id: int
    event_id: int | None = None
    source: str | None = None
    level: str | None = None
    computer: str | None = None
    ip_address: str | None = None
    message: str | None = None
    time_created: datetime | None = None
    raw_payload: str | None = None
    raw_data: dict[str, Any] | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class EndpointHeartbeat(BaseModel):
    id: str
    name: str
    ip_address: str | None = None
    group: str | None = None
    operating_system: str | None = None
    cluster_node: str | None = None
    version: str | None = None
    status: str | None = 'active'
    os_version: str | None = None
    last_connected: datetime | None = None
    first_seen: datetime | None = None
    agent_version: str | None = None
    serial_number: str | None = None


class EndpointResponse(BaseModel):
    id: str
    name: str
    ip_address: str | None = None
    group: str | None = None
    operating_system: str | None = None
    cluster_node: str | None = None
    version: str | None = None
    status: str | None = None
    os_version: str | None = None
    last_connected: datetime | None = None
    first_seen: datetime | None = None
    agent_version: str | None = None
    serial_number: str | None = None


class BrowserHistoryCreate(BaseModel):
    endpoint_id: str | None = None
    endpoint_name: str | None = None
    ip_address: str | None = None
    browser: str | None = None
    profile: str | None = None
    url: str | None = None
    title: str | None = None
    visit_time: datetime | None = None
    visit_time_unix_us: int | None = None
    raw_data: dict[str, Any] | None = None

    @model_validator(mode='before')
    @classmethod
    def normalize_browser_history_payload(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data

        normalized = dict(data)
        raw_data = normalized.get('raw_data') if isinstance(normalized.get('raw_data'), dict) else {}

        if normalized.get('endpoint_id') is None:
            normalized['endpoint_id'] = raw_data.get('endpoint_id')

        if normalized.get('endpoint_name') is None:
            normalized['endpoint_name'] = (
                raw_data.get('endpoint_name')
                or normalized.get('computer')
            )

        if normalized.get('ip_address') is None:
            normalized['ip_address'] = raw_data.get('endpoint_ip') or raw_data.get('ip_address')

        if normalized.get('visit_time') is None:
            normalized['visit_time'] = normalized.get('time_created') or normalized.get('timestamp')

        if normalized.get('visit_time_unix_us') is None:
            normalized['visit_time_unix_us'] = raw_data.get('visit_time_unix_us')

        if normalized.get('raw_data') is None:
            normalized['raw_data'] = raw_data or {'original_payload': data}

        return normalized


class BrowserHistoryResponse(BaseModel):
    id: int
    endpoint_id: str | None = None
    endpoint_name: str | None = None
    ip_address: str | None = None
    browser: str | None = None
    profile: str | None = None
    url: str | None = None
    title: str | None = None
    visit_time: datetime | None = None
    visit_time_unix_us: int | None = None
    raw_data: dict[str, Any] | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CpuUsage(BaseModel):
    percent: float


class MemoryUsage(BaseModel):
    total_gb: float
    used_gb: float
    free_gb: float
    percent: float


class DiskUsage(BaseModel):
    drive: str
    total_gb: float
    used_gb: float
    free_gb: float
    percent: float


class SystemStatusResponse(BaseModel):
    cpu: CpuUsage
    memory: MemoryUsage
    disks: list[DiskUsage]
