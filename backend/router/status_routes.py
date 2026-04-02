from fastapi import APIRouter

try:
    from backend.schemas import SystemStatusResponse
    from backend.services.system_status import get_system_status
except ModuleNotFoundError:
    from schemas import SystemStatusResponse
    from services.system_status import get_system_status


router = APIRouter(prefix='/api/v1/status', tags=['status'])


@router.get('', response_model=SystemStatusResponse)
def read_system_status():
    return get_system_status()
