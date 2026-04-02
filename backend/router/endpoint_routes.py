from fastapi import APIRouter, HTTPException

try:
    from backend.agent.endpoint_info import get_current_endpoint
    from backend.agent.endpoint_registry import get_endpoint_by_id, load_registry, upsert_endpoint
    from backend.schemas import EndpointHeartbeat, EndpointResponse
except ModuleNotFoundError:
    from agent.endpoint_info import get_current_endpoint
    from agent.endpoint_registry import get_endpoint_by_id, load_registry, upsert_endpoint
    from schemas import EndpointHeartbeat, EndpointResponse

router = APIRouter(prefix='/api/v1/endpoints', tags=['endpoints'])


@router.get('/', response_model=dict)
def list_endpoints():
    registry = load_registry()
    if not registry:
        current = get_current_endpoint()
        upsert_endpoint(current)
        registry = load_registry()
    return {'endpoints': registry}


@router.get('/{endpoint_id}', response_model=dict)
def get_endpoint(endpoint_id: str):
    endpoint = get_endpoint_by_id(endpoint_id)
    if endpoint is None:
        current = get_current_endpoint()
        if current['id'] == endpoint_id or current['name'] == endpoint_id:
            endpoint = upsert_endpoint(current)
        else:
            raise HTTPException(status_code=404, detail='Endpoint not found')
    return {'endpoint': endpoint}


@router.post('/heartbeat', response_model=dict)
def register_endpoint(payload: EndpointHeartbeat):
    endpoint = upsert_endpoint(payload.model_dump(mode='json'))
    return {'endpoint': endpoint}
