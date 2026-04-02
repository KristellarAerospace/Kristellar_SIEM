from collections import Counter, defaultdict
import math
import re
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

try:
    from backend.agent.application_logs import load_from_json as load_application_logs_from_json
    from backend.agent.application_logs import save_to_json as save_application_logs_to_json
    from backend.agent.defender_logs import load_from_json as load_defender_logs_from_json
    from backend.agent.defender_logs import save_to_json as save_defender_logs_to_json
    from backend.agent.system_logs import load_from_json as load_system_logs_from_json
    from backend.agent.system_logs import save_to_json as save_system_logs_to_json
    from backend.database import get_db
    from backend.model.applicationModel import ApplicationLog
    from backend.model.browserModel import BrowserHistoryLog
    from backend.model.defenderModel import DefenderLog
    from backend.model.systemModel import SystemLog
    from backend.services.write_guard import run_with_db_retry, write_lock
    from backend.schemas import BrowserHistoryCreate, BrowserHistoryResponse, LogCreate, LogResponse
except ModuleNotFoundError:
    from agent.application_logs import load_from_json as load_application_logs_from_json
    from agent.application_logs import save_to_json as save_application_logs_to_json
    from agent.defender_logs import load_from_json as load_defender_logs_from_json
    from agent.defender_logs import save_to_json as save_defender_logs_to_json
    from agent.system_logs import load_from_json as load_system_logs_from_json
    from agent.system_logs import save_to_json as save_system_logs_to_json
    from database import get_db
    from model.applicationModel import ApplicationLog
    from model.browserModel import BrowserHistoryLog
    from model.defenderModel import DefenderLog
    from model.systemModel import SystemLog
    from services.write_guard import run_with_db_retry, write_lock
    from schemas import BrowserHistoryCreate, BrowserHistoryResponse, LogCreate, LogResponse


router = APIRouter(prefix='/api/v1/logs', tags=['logs'])
MAX_LIVE_LOGS_PER_AGENT = 100

LOG_MODEL_MAP = {
    'application': ApplicationLog,
    'system': SystemLog,
    'defender': DefenderLog,
}

TRAINING_SAMPLES = {
    'high': [
        'defender malware detected trojan ransomware infected host quarantine failed critical threat',
        'virus attack blocked by antivirus high severity endpoint compromised unauthorized tamper',
        'credential theft suspected privilege escalation malicious payload defender alert critical',
        'remote access malware execution severe security incident host isolation required',
    ],
    'medium': [
        'multiple failed login attempts suspicious warning account lockout unusual behavior',
        'service stopped unexpectedly application error repeated warning review required',
        'network scan detected suspicious connection blocked medium severity anomaly',
        'policy violation warning unrecognized process failed operation needs analyst review',
    ],
    'low': [
        'heartbeat successful informational event routine system message normal activity',
        'scan completed successfully informational update service started expected operation',
        'application log created normal user activity audit success low risk event',
        'endpoint connected healthy status stable telemetry collected without issues',
    ],
}


def _tokenize_text(value: str) -> list[str]:
    return re.findall(r"[a-z0-9_]{2,}", value.lower())


def _build_classifier_model() -> dict[str, Any]:
    vocabulary: set[str] = set()
    token_counts: dict[str, Counter[str]] = {}
    total_tokens: dict[str, int] = {}
    document_counts: dict[str, int] = {}

    for label, samples in TRAINING_SAMPLES.items():
        counter: Counter[str] = Counter()
        documents = 0
        for sample in samples:
            tokens = _tokenize_text(sample)
            if not tokens:
                continue
            counter.update(tokens)
            vocabulary.update(tokens)
            documents += 1

        token_counts[label] = counter
        total_tokens[label] = sum(counter.values())
        document_counts[label] = max(documents, 1)

    return {
        'labels': list(TRAINING_SAMPLES.keys()),
        'vocabulary': sorted(vocabulary),
        'token_counts': token_counts,
        'total_tokens': total_tokens,
        'document_counts': document_counts,
        'total_documents': sum(document_counts.values()),
    }


THREAT_CLASSIFIER = _build_classifier_model()


def _log_identity(payload: LogCreate) -> tuple[Any, ...]:
    return (
        payload.event_id,
        payload.source,
        payload.computer,
        payload.ip_address,
        payload.time_created.isoformat() if payload.time_created else None,
        payload.message,
    )


def _record_exists(db: Session, model_class, payload: LogCreate) -> bool:
    query = db.query(model_class).filter(
        model_class.event_id == payload.event_id,
        model_class.source == payload.source,
        model_class.computer == payload.computer,
        model_class.ip_address == payload.ip_address,
        model_class.time_created == payload.time_created,
        model_class.message == payload.message,
    )
    return db.query(query.exists()).scalar()


def _save_logs(
    db: Session,
    model_class: type[ApplicationLog] | type[SystemLog] | type[DefenderLog],
    payload: LogCreate | Sequence[LogCreate],
):
    items = payload if isinstance(payload, Sequence) else [payload]

    def _operation():
        normalized_items: list[LogCreate] = []
        seen: set[tuple[Any, ...]] = set()

        for item in items:
            identity = _log_identity(item)
            if identity in seen:
                continue
            seen.add(identity)
            normalized_items.append(item)

        records = []
        try:
            for item in normalized_items:
                if _record_exists(db, model_class, item):
                    continue
                records.append(model_class(**item.model_dump()))

            if not records:
                db.rollback()
                return []

            db.add_all(records)
            db.commit()
            for record in records:
                db.refresh(record)
            return records
        except OperationalError:
            db.rollback()
            raise

    with write_lock():
        return run_with_db_retry(_operation)


def _browser_history_identity(payload: BrowserHistoryCreate) -> tuple[Any, ...]:
    return (
        payload.endpoint_id,
        payload.endpoint_name,
        payload.ip_address,
        payload.browser,
        payload.profile,
        payload.url,
        payload.visit_time_unix_us,
    )


def _browser_history_record_exists(db: Session, payload: BrowserHistoryCreate) -> bool:
    query = db.query(BrowserHistoryLog).filter(
        BrowserHistoryLog.endpoint_id == payload.endpoint_id,
        BrowserHistoryLog.endpoint_name == payload.endpoint_name,
        BrowserHistoryLog.ip_address == payload.ip_address,
        BrowserHistoryLog.browser == payload.browser,
        BrowserHistoryLog.profile == payload.profile,
        BrowserHistoryLog.url == payload.url,
        BrowserHistoryLog.visit_time_unix_us == payload.visit_time_unix_us,
    )
    return db.query(query.exists()).scalar()


def _save_browser_history(
    db: Session,
    payload: BrowserHistoryCreate | Sequence[BrowserHistoryCreate],
):
    items = payload if isinstance(payload, Sequence) else [payload]

    def _operation():
        normalized_items: list[BrowserHistoryCreate] = []
        seen: set[tuple[Any, ...]] = set()

        for item in items:
            identity = _browser_history_identity(item)
            if identity in seen:
                continue
            seen.add(identity)
            normalized_items.append(item)

        records = []
        try:
            for item in normalized_items:
                if _browser_history_record_exists(db, item):
                    continue
                records.append(BrowserHistoryLog(**item.model_dump()))

            if not records:
                db.rollback()
                return []

            db.add_all(records)
            db.commit()
            for record in records:
                db.refresh(record)
            return records
        except OperationalError:
            db.rollback()
            raise

    with write_lock():
        return run_with_db_retry(_operation)


def _record_order_expression(model_class):
    return (
        func.coalesce(model_class.time_created, model_class.created_at),
        model_class.created_at,
        model_class.id,
    )


def _prune_logs_to_limit(
    db: Session,
    keep_latest: int = MAX_LIVE_LOGS_PER_AGENT,
):
    def _operation():
        ranked_records_by_agent: dict[str, list[tuple[str, datetime, datetime, int]]] = defaultdict(list)

        for log_type, model_class in LOG_MODEL_MAP.items():
            timestamp_expr, created_at_expr, id_expr = _record_order_expression(model_class)
            rows = db.query(
                model_class.id,
                model_class.computer,
                model_class.ip_address,
                timestamp_expr.label('sort_time'),
                created_at_expr.label('created_at'),
            ).all()

            for row in rows:
                sort_time = row.sort_time or datetime.min
                created_at = row.created_at or datetime.min
                agent_identity = _agent_identity_from_values(row.computer, row.ip_address)
                ranked_records_by_agent[agent_identity].append((log_type, sort_time, created_at, row.id))

        obsolete_records: list[tuple[str, datetime, datetime, int]] = []
        for ranked_records in ranked_records_by_agent.values():
            ranked_records.sort(key=lambda item: (item[1], item[2], item[3]), reverse=True)
            obsolete_records.extend(ranked_records[keep_latest:])

        if not obsolete_records:
            db.rollback()
            return 0

        ids_to_delete: dict[str, list[int]] = defaultdict(list)
        for log_type, _, _, record_id in obsolete_records:
            ids_to_delete[log_type].append(record_id)

        deleted_count = 0
        try:
            for log_type, record_ids in ids_to_delete.items():
                model_class = LOG_MODEL_MAP[log_type]
                deleted_count += db.query(model_class).filter(model_class.id.in_(record_ids)).delete(synchronize_session=False)

            db.commit()
            return deleted_count
        except OperationalError:
            db.rollback()
            raise

    with write_lock():
        return run_with_db_retry(_operation)


def _load_and_save_logs(
    db: Session,
    model_class: type[ApplicationLog] | type[SystemLog] | type[DefenderLog],
    loader,
):
    payload = [LogCreate.model_validate(item) for item in loader()]
    if not payload:
        return []
    return _save_logs(db, model_class, payload)


def _serialize_record(record: ApplicationLog | SystemLog | DefenderLog, log_type: str) -> dict[str, Any]:
    item = LogResponse.model_validate(record).model_dump(mode='json')
    item['log_type'] = log_type
    return item


def _agent_identity_from_values(computer: Any, ip_address: Any) -> str:
    computer_value = str(computer or '').strip().lower()
    ip_value = str(ip_address or '').strip().lower()
    return computer_value or ip_value or 'unknown-agent'


def _agent_identity_from_item(item: dict[str, Any]) -> str:
    return _agent_identity_from_values(item.get('computer'), item.get('ip_address'))


def _browser_history_matches_endpoint(record: BrowserHistoryLog, endpoint_id: str) -> bool:
    endpoint_value = str(endpoint_id or '').strip().lower()
    if not endpoint_value:
        return False

    raw_data = record.raw_data if isinstance(record.raw_data, dict) else {}
    candidates = {
        str(record.endpoint_id or '').strip().lower(),
        str(record.endpoint_name or '').strip().lower(),
        str(record.ip_address or '').strip().lower(),
        str(raw_data.get('endpoint_id') or '').strip().lower(),
        str(raw_data.get('endpoint_name') or '').strip().lower(),
        str(raw_data.get('endpoint_ip') or '').strip().lower(),
    }
    candidates.discard('')
    return endpoint_value in candidates


def _record_sort_key(item: dict[str, Any]) -> tuple[datetime, datetime]:
    time_created = item.get('time_created')
    created_at = item.get('created_at')

    parsed_time_created = datetime.min
    parsed_created_at = datetime.min

    if isinstance(time_created, str):
        parsed_time_created = datetime.fromisoformat(time_created.replace('Z', '+00:00'))
    if isinstance(created_at, str):
        parsed_created_at = datetime.fromisoformat(created_at.replace('Z', '+00:00'))

    return (parsed_time_created, parsed_created_at)


def _parse_log_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if isinstance(value, str):
        return datetime.fromisoformat(value.replace('Z', '+00:00'))
    return None


def _serialize_browser_history(record: BrowserHistoryLog) -> dict[str, Any]:
    return BrowserHistoryResponse.model_validate(record).model_dump(mode='json')


def _limit_logs_per_agent(logs: list[dict[str, Any]], per_agent_limit: int | None) -> list[dict[str, Any]]:
    if per_agent_limit is None:
        return logs

    counts_by_agent: dict[str, int] = defaultdict(int)
    limited_logs: list[dict[str, Any]] = []

    for item in logs:
        agent_identity = _agent_identity_from_item(item)
        if counts_by_agent[agent_identity] >= per_agent_limit:
            continue
        counts_by_agent[agent_identity] += 1
        limited_logs.append(item)

    return limited_logs


def _score_log_for_threat(item: dict[str, Any]) -> tuple[str, int]:
    feature_text = ' '.join(
        [
            str(item.get('level') or ''),
            str(item.get('log_type') or ''),
            str(item.get('source') or ''),
            str(item.get('message') or ''),
            str(item.get('computer') or ''),
        ]
    )
    tokens = _tokenize_text(feature_text)
    if not tokens:
        return ('low', 0)

    vocabulary_size = max(len(THREAT_CLASSIFIER['vocabulary']), 1)
    log_scores: dict[str, float] = {}

    for label in THREAT_CLASSIFIER['labels']:
        prior = THREAT_CLASSIFIER['document_counts'][label] / THREAT_CLASSIFIER['total_documents']
        score = math.log(prior)
        token_counter = THREAT_CLASSIFIER['token_counts'][label]
        total_tokens = THREAT_CLASSIFIER['total_tokens'][label]

        for token in tokens:
            token_frequency = token_counter.get(token, 0)
            score += math.log((token_frequency + 1) / (total_tokens + vocabulary_size))

        log_scores[label] = score

    predicted_label = max(log_scores, key=log_scores.get)
    max_score = log_scores[predicted_label]
    exp_scores = {label: math.exp(score - max_score) for label, score in log_scores.items()}
    confidence = exp_scores[predicted_label] / sum(exp_scores.values())
    severity_score = int(round(confidence * 100))
    return (predicted_label, severity_score)


def _build_threat_detection_summary(logs: list[dict[str, Any]]) -> dict[str, Any]:
    now = datetime.now(UTC)
    last_24h_start = now - timedelta(hours=24)

    severity_counts = Counter({'high': 0, 'medium': 0, 'low': 0})
    log_type_counts = Counter()
    timeline_buckets: dict[str, int] = defaultdict(int)
    incidents: list[dict[str, Any]] = []

    for item in logs:
        severity, score = _score_log_for_threat(item)
        severity_counts[severity] += 1
        log_type_counts[str(item.get('log_type') or 'unknown')] += 1

        timestamp = _parse_log_datetime(item.get('time_created')) or _parse_log_datetime(item.get('created_at'))
        if timestamp is not None:
            normalized_time = timestamp.astimezone(UTC) if timestamp.tzinfo else timestamp.replace(tzinfo=UTC)
            if normalized_time >= last_24h_start:
                timeline_buckets[normalized_time.strftime('%Y-%m-%d %H:00')] += 1

        if score >= 4:
            incidents.append(
                {
                    'id': item.get('id'),
                    'log_type': item.get('log_type'),
                    'severity': severity,
                    'score': score,
                    'source': item.get('source'),
                    'computer': item.get('computer'),
                    'ip_address': item.get('ip_address'),
                    'message': item.get('message'),
                    'time_created': item.get('time_created'),
                }
            )

    incidents.sort(
        key=lambda incident: (
            {'high': 3, 'medium': 2, 'low': 1}.get(str(incident.get('severity')), 0),
            str(incident.get('time_created') or ''),
        ),
        reverse=True,
    )

    timeline = [
        {'time': timestamp, 'count': timeline_buckets[timestamp]}
        for timestamp in sorted(timeline_buckets)
    ]

    total_threats = severity_counts['high'] + severity_counts['medium']
    if severity_counts['high'] > 0:
        summary = f"{severity_counts['high']} high-risk events detected in recent logs."
    elif total_threats > 0:
        summary = f"{total_threats} suspicious events detected. Review medium-risk activity."
    else:
        summary = 'Recent logs are mostly low-risk informational activity.'

    return {
        'summary': summary,
        'totals': {
            'logs_analyzed': len(logs),
            'high_risk': severity_counts['high'],
            'medium_risk': severity_counts['medium'],
            'low_risk': severity_counts['low'],
        },
        'by_log_type': [
            {'name': log_type, 'count': count}
            for log_type, count in log_type_counts.most_common()
        ],
        'timeline': timeline,
        'recent_incidents': incidents[:10],
    }


def _get_logs_for_type(db: Session, log_type: str, limit: int | None = None):
    model_class = LOG_MODEL_MAP[log_type]
    timestamp_expr, created_at_expr, id_expr = _record_order_expression(model_class)
    query = db.query(model_class).order_by(
        timestamp_expr.desc(),
        created_at_expr.desc(),
        id_expr.desc(),
    )
    if limit is not None:
        query = query.limit(limit)
    records = query.all()
    logs = [_serialize_record(record, log_type) for record in records]
    return logs


def _get_browser_history(db: Session, limit: int | None = None, endpoint_id: str | None = None):
    query = db.query(BrowserHistoryLog).order_by(
        func.coalesce(BrowserHistoryLog.visit_time, BrowserHistoryLog.created_at).desc(),
        BrowserHistoryLog.created_at.desc(),
        BrowserHistoryLog.id.desc(),
    )

    records = query.all()
    if endpoint_id:
        records = [record for record in records if _browser_history_matches_endpoint(record, endpoint_id)]
    if limit is not None:
        records = records[:limit]
    return [_serialize_browser_history(record) for record in records]


@router.get('')
def list_all_logs(limit: int | None = None, per_agent_limit: int | None = None, db: Session = Depends(get_db)):
    combined_logs = []
    for log_type in LOG_MODEL_MAP:
        combined_logs.extend(_get_logs_for_type(db, log_type))

    combined_logs.sort(key=_record_sort_key, reverse=True)
    combined_logs = _limit_logs_per_agent(combined_logs, per_agent_limit)
    if limit is not None:
        combined_logs = combined_logs[:limit]
    return {'logs': combined_logs}


@router.get('/dashboard/threat-detection')
def threat_detection_dashboard(limit: int | None = None, per_agent_limit: int | None = None, db: Session = Depends(get_db)):
    combined_logs = []
    for log_type in LOG_MODEL_MAP:
        combined_logs.extend(_get_logs_for_type(db, log_type))

    combined_logs.sort(key=_record_sort_key, reverse=True)
    combined_logs = _limit_logs_per_agent(combined_logs, per_agent_limit)
    if limit is not None:
        combined_logs = combined_logs[:limit]
    return _build_threat_detection_summary(combined_logs)


@router.post('/browser_history/ingest')
def ingest_browser_history(payload: BrowserHistoryCreate | list[BrowserHistoryCreate], db: Session = Depends(get_db)):
    records = _save_browser_history(db, payload)
    return {'inserted': len(records)}


@router.get('/browser_history')
def list_browser_history(limit: int | None = None, endpoint_id: str | None = None, db: Session = Depends(get_db)):
    return {'items': _get_browser_history(db, limit=limit, endpoint_id=endpoint_id)}


@router.post('/{log_type}/ingest')
def ingest_logs(log_type: str, payload: LogCreate | list[LogCreate], db: Session = Depends(get_db)):
    if log_type not in LOG_MODEL_MAP:
        raise HTTPException(status_code=404, detail='Unknown log type')

    records = _save_logs(db, LOG_MODEL_MAP[log_type], payload)
    deleted = _prune_logs_to_limit(db, MAX_LIVE_LOGS_PER_AGENT)
    return {'inserted': len(records), 'deleted_old_logs': deleted, 'max_live_logs_per_agent': MAX_LIVE_LOGS_PER_AGENT}


@router.get('/{log_type}')
def list_logs_by_type(log_type: str, limit: int | None = None, per_agent_limit: int | None = None, db: Session = Depends(get_db)):
    if log_type not in LOG_MODEL_MAP:
        raise HTTPException(status_code=404, detail='Unknown log type')
    logs = _get_logs_for_type(db, log_type)
    logs = _limit_logs_per_agent(logs, per_agent_limit)
    if limit is not None:
        logs = logs[:limit]
    return {'logs': logs}


@router.get('/detail/{log_type}/{log_id}')
def get_log_detail(log_type: str, log_id: int, db: Session = Depends(get_db)):
    if log_type not in LOG_MODEL_MAP:
        raise HTTPException(status_code=404, detail='Unknown log type')

    model_class = LOG_MODEL_MAP[log_type]
    record = db.query(model_class).filter(model_class.id == log_id).first()
    if record is None:
        raise HTTPException(status_code=404, detail='Log not found')

    return {'log': _serialize_record(record, log_type)}


@router.post('/export')
def export_logs_to_json(max_events: int = 10):
    return {
        'application': save_application_logs_to_json(max_events=max_events),
        'system': save_system_logs_to_json(max_events=max_events),
        'defender': save_defender_logs_to_json(max_events=max_events),
    }


@router.post('/import')
def import_logs_from_json(db: Session = Depends(get_db)):
    application_count = len(_load_and_save_logs(db, ApplicationLog, load_application_logs_from_json))
    system_count = len(_load_and_save_logs(db, SystemLog, load_system_logs_from_json))
    defender_count = len(_load_and_save_logs(db, DefenderLog, load_defender_logs_from_json))
    deleted = _prune_logs_to_limit(db, MAX_LIVE_LOGS_PER_AGENT)

    return {
        'application': application_count,
        'system': system_count,
        'defender': defender_count,
        'deleted_old_logs': deleted,
        'max_live_logs_per_agent': MAX_LIVE_LOGS_PER_AGENT,
    }

