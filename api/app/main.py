import os
import sys
import uuid
import logging
import traceback
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

_current = os.path.dirname(os.path.abspath(__file__))
_parent_dir = os.path.dirname(_current)
_root_dir = os.path.dirname(_parent_dir)
for _p in [_parent_dir, _current, _root_dir, "/var/task/backend", "/var/task/api", "/var/task"]:
    if _p and _p not in sys.path:
        sys.path.insert(0, _p)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("salon_crm")

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Lux Multi-Tenant API initialized.")
    yield

app = FastAPI(
    title="Lux Multi-Tenant CRM SaaS",
    description="Multi-tenant Salon CRM SaaS Backend with Hardened RBAC, Rate Limiting, and Bento Analytics",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

_init_error = None
try:
    from app.core.config import settings
    from app.core.security_middleware import SecurityHeadersMiddleware, security_logger
    from app.api.v1.router import api_router

    app.title = settings.PROJECT_NAME
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.get_cors_origins(),
        allow_origin_regex=r"^https://.*\.vercel\.app$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        max_age=86400
    )

    @app.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        err_id = uuid.uuid4().hex[:8]
        security_logger.error(
            f"INTERNAL SERVER ERROR [ID: {err_id}] | Method: {request.method} | Path: {request.url.path} | Error: {str(exc)}",
            exc_info=True
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "An internal server error occurred.", "error_id": err_id, "debug_message": str(exc)}
        )

    app.include_router(api_router, prefix=settings.API_V1_STR)
except Exception:
    _init_error = traceback.format_exc()
    logger.error(f"Startup import failure:\n{_init_error}")

@app.get("/api", tags=["Health"])
@app.get("/api/", tags=["Health"])
@app.get("/api/index", tags=["Health"])
@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
@app.get("/api/v1/health", tags=["Health"])
async def health_check():
    if _init_error:
        return JSONResponse(
            status_code=500,
            content={"status": "error", "traceback": _init_error, "sys_path": sys.path}
        )
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "database_target": settings.MYSQL_DB,
        "environment": settings.ENVIRONMENT
    }
