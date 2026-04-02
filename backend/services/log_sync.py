import asyncio
import os
from contextlib import suppress
from datetime import datetime
from typing import Any

from sqlalchemy.orm import Session
from sqlalchemy.exc import OperationalError

try:
    from backend.agent.application_logs import collect as collect_application_logs
    from backend.agent.common import load_logs_from_json, save_logs_to_json
    from backend.agent.defender_logs import collect as collect_defender_logs
    from backend.agent.system_logs import collect as collect_system_logs
    from backend.database import SessionLocal
    from backend.model.applicationModel import ApplicationLog
    from backend.model.defenderModel import DefenderLog
    from backend.model.systemModel import SystemLog
    from backend.services.write_guard import run_with_db_retry, write_lock
    from backend.schemas import LogCreate
except ModuleNotFoundError:
    from agent.application_logs import collect as collect_application_logs
    from agent.common import load_logs_from_json, save_logs_to_json
    from agent.defender_logs import collect as collect_defender_logs
    from agent.system_logs import collect as collect_system_logs
    from database import SessionLocal
    from model.applicationModel import ApplicationLog
    from model.defenderModel import DefenderLog
    from model.systemModel import SystemLog
    from services.write_guard import run_with_db_retry, write_lock
    from schemas import LogCreate


LOG_SYNC_INTERVAL_SECONDS = int(os.getenv("LOG_SYNC_INTERVAL_SECONDS", "10"))
LOG_SYNC_MAX_EVENTS = int(os.getenv("LOG_SYNC_MAX_EVENTS", "10"))

LOG_SYNC_CONFIG = {
    "application": {
        "collector": collect_application_logs,
        "filename": "application_logs.json",
        "model": ApplicationLog,
    },
    "system": {
        "collector": collect_system_logs,
        "filename": "system_logs.json",
        "model": SystemLog,
    },
    "defender": {
        "collector": collect_defender_logs,
        "filename": "defender_logs.json",
        "model": DefenderLog,
    },
}


def _normalize_datetime(value: Any) -> str | None:
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, str):
        return value
    return None


def _fingerprint(log: dict[str, Any]) -> tuple[Any, ...]:
    return (
        log.get("event_id"),
        log.get("source"),
        log.get("computer"),
        log.get("ip_address"),
        _normalize_datetime(log.get("time_created")),
        log.get("message"),
    )


def _sort_key(log: dict[str, Any]) -> tuple[str, Any]:
    return (_normalize_datetime(log.get("time_created")) or "", log.get("event_id"))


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


def _insert_new_records(db: Session, model_class, logs: list[dict[str, Any]]) -> int:
    def _operation() -> int:
        inserted = 0
        try:
            for item in logs:
                payload = LogCreate.model_validate(item)
                if _record_exists(db, model_class, payload):
                    continue
                db.add(model_class(**payload.model_dump()))
                inserted += 1

            if inserted:
                db.commit()
            else:
                db.rollback()
            return inserted
        except OperationalError:
            db.rollback()
            raise

    return run_with_db_retry(_operation)


def _merge_json_logs(filename: str, fresh_logs: list[dict[str, Any]]) -> int:
    existing_logs = load_logs_from_json(filename)
    merged_logs: list[dict[str, Any]] = []
    seen: set[tuple[Any, ...]] = set()

    for item in [*fresh_logs, *existing_logs]:
        marker = _fingerprint(item)
        if marker in seen:
            continue
        seen.add(marker)
        merged_logs.append(item)

    merged_logs.sort(key=_sort_key, reverse=True)
    save_logs_to_json(merged_logs, filename)
    return len(merged_logs)


def run_log_sync_cycle(max_events: int = LOG_SYNC_MAX_EVENTS) -> dict[str, dict[str, int]]:
    db = SessionLocal()
    summary: dict[str, dict[str, int]] = {}

    try:
        with write_lock():
            for log_type, config in LOG_SYNC_CONFIG.items():
                fresh_logs = config["collector"](max_events=max_events)
                file_total = _merge_json_logs(config["filename"], fresh_logs)
                inserted = _insert_new_records(db, config["model"], fresh_logs)
                summary[log_type] = {
                    "fetched": len(fresh_logs),
                    "inserted": inserted,
                    "json_total": file_total,
                }
        return summary
    finally:
        db.close()


async def _sync_loop(interval_seconds: int, max_events: int) -> None:
    while True:
        try:
            await asyncio.to_thread(run_log_sync_cycle, max_events)
        except Exception as exc:
            print(f"[log_sync] sync cycle failed: {exc}")
        await asyncio.sleep(interval_seconds)


def start_log_sync_task() -> asyncio.Task:
    return asyncio.create_task(
        _sync_loop(
            interval_seconds=LOG_SYNC_INTERVAL_SECONDS,
            max_events=LOG_SYNC_MAX_EVENTS,
        )
    )


async def stop_log_sync_task(task: asyncio.Task | None) -> None:
    if task is None:
        return

    task.cancel()
    with suppress(asyncio.CancelledError):
        await task
