import csv
import ctypes
import shutil
import subprocess
from io import StringIO


class _MemoryStatusEx(ctypes.Structure):
    _fields_ = [
        ('dwLength', ctypes.c_ulong),
        ('dwMemoryLoad', ctypes.c_ulong),
        ('ullTotalPhys', ctypes.c_ulonglong),
        ('ullAvailPhys', ctypes.c_ulonglong),
        ('ullTotalPageFile', ctypes.c_ulonglong),
        ('ullAvailPageFile', ctypes.c_ulonglong),
        ('ullTotalVirtual', ctypes.c_ulonglong),
        ('ullAvailVirtual', ctypes.c_ulonglong),
        ('ullAvailExtendedVirtual', ctypes.c_ulonglong),
    ]


def _round_gb(value: int) -> float:
    return round(value / (1024 ** 3), 2)


def get_cpu_usage() -> float:
    # typeperf is available on Windows and provides a simple single-sample CPU percentage.
    command = ['typeperf', r'\Processor(_Total)\% Processor Time', '-sc', '1']
    completed = subprocess.run(command, capture_output=True, text=True, check=True)
    rows = list(csv.reader(StringIO(completed.stdout.strip())))
    for row in reversed(rows):
        if len(row) < 2:
            continue
        try:
            return round(float(row[1]), 2)
        except ValueError:
            continue
    raise RuntimeError('Unable to parse CPU usage sample')


def get_memory_usage() -> dict[str, float]:
    memory_status = _MemoryStatusEx()
    memory_status.dwLength = ctypes.sizeof(_MemoryStatusEx)

    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(memory_status)):
        raise ctypes.WinError()

    total = int(memory_status.ullTotalPhys)
    free = int(memory_status.ullAvailPhys)
    used = total - free

    return {
        'total_gb': _round_gb(total),
        'used_gb': _round_gb(used),
        'free_gb': _round_gb(free),
        'percent': round((used / total) * 100, 2) if total else 0.0,
    }


def get_disk_usage() -> list[dict[str, float | str]]:
    drives = []
    drive_mask = ctypes.windll.kernel32.GetLogicalDrives()

    for index in range(26):
        if drive_mask & (1 << index):
            drive_letter = f'{chr(65 + index)}:\\'
            try:
                usage = shutil.disk_usage(drive_letter)
            except OSError:
                continue

            used = usage.total - usage.free
            drives.append(
                {
                    'drive': drive_letter,
                    'total_gb': _round_gb(usage.total),
                    'used_gb': _round_gb(used),
                    'free_gb': _round_gb(usage.free),
                    'percent': round((used / usage.total) * 100, 2) if usage.total else 0.0,
                }
            )

    return drives


def get_system_status() -> dict[str, object]:
    return {
        'cpu': {'percent': get_cpu_usage()},
        'memory': get_memory_usage(),
        'disks': get_disk_usage(),
    }
