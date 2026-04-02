import os
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

try:
    from backend.env import load_backend_env
    from backend.agent.endpoint_info import get_current_endpoint
    from backend.agent.endpoint_registry import upsert_endpoint
    from backend.services.log_sync import start_log_sync_task, stop_log_sync_task
    from backend.database import sync_schema
    from backend.router.endpoint_routes import router as endpoint_router
    from backend.router.log_routes import router as log_router
    from backend.router.status_routes import router as status_router
except ModuleNotFoundError:
    from env import load_backend_env
    from agent.endpoint_info import get_current_endpoint
    from agent.endpoint_registry import upsert_endpoint
    from services.log_sync import start_log_sync_task, stop_log_sync_task
    from database import sync_schema
    from router.endpoint_routes import router as endpoint_router
    from router.log_routes import router as log_router
    from router.status_routes import router as status_router


load_backend_env()


def _allowed_origins() -> list[str]:
    configured = os.getenv('CORS_ALLOWED_ORIGINS', '').strip()
    if configured:
        return [origin.strip() for origin in configured.split(',') if origin.strip()]

    return [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://172.30.3.100:5173',
    ]


def _allowed_origin_regex() -> str:
    return os.getenv(
        'CORS_ALLOWED_ORIGIN_REGEX',
        r'^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$',
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    sync_schema()
    upsert_endpoint(get_current_endpoint())
    log_sync_task = start_log_sync_task()
    app.state.log_sync_task = log_sync_task
    try:
        yield
    finally:
        await stop_log_sync_task(log_sync_task)


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_origin_regex=_allowed_origin_regex(),
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

app.include_router(log_router)
app.include_router(endpoint_router)
app.include_router(status_router)


@app.get('/')
def root():
    return {'message': 'Backend is Alive'}


if __name__ == '__main__':
    host = os.getenv('HOST', '127.0.0.1')
    port = int(os.getenv('PORT', '8000'))
    uvicorn.run(app, host=host, port=port)
