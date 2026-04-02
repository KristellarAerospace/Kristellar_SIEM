import time
from collections.abc import Callable
from contextlib import contextmanager
from threading import RLock
from typing import TypeVar

from sqlalchemy.exc import OperationalError


_WRITE_LOCK = RLock()
_RETRYABLE_ERROR_CODES = {1205, 1213}
_T = TypeVar('_T')


def _is_retryable_db_error(exc: OperationalError) -> bool:
    error_code = None
    if getattr(exc, 'orig', None) and getattr(exc.orig, 'args', None):
        error_code = exc.orig.args[0]
    return error_code in _RETRYABLE_ERROR_CODES


def run_with_db_retry(operation: Callable[[], _T], *, attempts: int = 3, delay_seconds: float = 0.2) -> _T:
    last_error: OperationalError | None = None

    for attempt in range(1, attempts + 1):
        try:
            return operation()
        except OperationalError as exc:
            if not _is_retryable_db_error(exc) or attempt == attempts:
                raise
            last_error = exc
            time.sleep(delay_seconds * attempt)

    if last_error is not None:
        raise last_error
    raise RuntimeError('Database operation failed without raising an OperationalError.')


@contextmanager
def write_lock():
    with _WRITE_LOCK:
        yield
