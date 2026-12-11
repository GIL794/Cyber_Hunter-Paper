"""
Main FastAPI Application
Entry point for the Cyber-Hunter backend server
"""

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.encoders import jsonable_encoder
from contextlib import asynccontextmanager
import logging
import time
from typing import Callable

from backend.config import settings
from backend.database import init_db, close_db, get_db
from backend.api import auth, users, scenarios, progress, avatars, ai_companion, analytics, skills, items, admin, leaderboard
from backend.utils.api_contracts import error_payload
from backend.utils.request_limits import RequestBodyLimit
from backend.utils.log_redaction import redact_text
from backend.auth.utils import verify_token
from backend.auth.sessions import LOCAL_ORIGIN
from backend.services.rate_limits import address, consume

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Lifespan context manager for startup/shutdown
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events"""
    # Startup
    logger.info("Starting Cyber-Hunter backend...")
    await init_db()
    logger.info("Database initialized")
    
    yield
    
    # Shutdown
    logger.info("Shutting down Cyber-Hunter backend...")
    await close_db()
    logger.info("Database connection closed")

# Create FastAPI app
app = FastAPI(
    title=settings.APP_NAME,
    description="Gamified cybersecurity training platform with AI-powered learning",
    version=settings.VERSION,
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    lifespan=lifespan
)

app.add_middleware(RequestBodyLimit, limit=settings.MAX_REQUEST_BODY_BYTES)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_origin_regex=(
        r"https?://(localhost|127\.0\.0\.1)(:\d+)?$"
        if settings.ENVIRONMENT == "development" else None
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# GZip Middleware for response compression
app.add_middleware(GZipMiddleware, minimum_size=1000)

def _browser_headers(request: Request) -> dict[str, str]:
    headers = {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
    }
    if request.scope.get("path") not in {"/docs", "/redoc", "/docs/oauth2-redirect"}:
        headers["Content-Security-Policy"] = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    if settings.ENVIRONMENT != "development":
        headers["Strict-Transport-Security"] = "max-age=31536000"
    return headers


def _error_headers(request: Request) -> dict[str, str]:
    origin = request.headers.get("origin", "")
    headers = _browser_headers(request)
    if origin in settings.ALLOWED_ORIGINS or (
        settings.ENVIRONMENT == "development" and LOCAL_ORIGIN.fullmatch(origin)
    ):
        headers.update({
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        })
    return headers


# Request logging middleware
@app.middleware("http")
async def log_requests(request: Request, call_next: Callable):
    """Log all requests with timing"""
    start_time = time.time()
    
    # Log request
    logger.info(f"Request: {request.method} {request.url.path}")
    
    path = request.url.path
    if (
        request.method in {"POST", "PATCH", "PUT", "DELETE"}
        and path.startswith("/api/")
        and not path.startswith("/api/auth/")
        and not path.endswith(("/hint", "/interact"))
    ):
        authorization = request.headers.get("authorization", "")
        token = authorization[7:] if authorization.lower().startswith("bearer ") else ""
        claims = verify_token(token) if token else None
        try:
            await consume(get_db(), "Write IP", address(request), settings.WRITE_IP_LIMIT, 60)
            user_id = (claims or {}).get("user_id")
            if isinstance(user_id, str):
                await consume(get_db(), "Write account", user_id, settings.WRITE_ACCOUNT_LIMIT, 60)
        except HTTPException as exc:
            return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail},
                                headers={**_error_headers(request), **(exc.headers or {})})

    # Process request
    try:
        response = await call_next(request)
        
        # Calculate duration
        duration = time.time() - start_time
        
        # Log response
        logger.info(
            f"Response: {request.method} {request.url.path} "
            f"Status: {response.status_code} Duration: {duration:.4f}s"
        )
        
        # Add custom headers
        response.headers["X-Process-Time"] = str(duration)

        for key, value in _browser_headers(request).items():
            response.headers.setdefault(key, value)

        # Cache-Control logic for high-frequency endpoints
        if request.method == "GET" and response.status_code == 200:
            path = request.url.path
            # Item catalog contains user-specific ownership flags
            if path.startswith("/api/items"):
                response.headers.setdefault("Cache-Control", "private, max-age=30")
        
        return response
        
    except Exception as e:
        duration = time.time() - start_time
        logger.error(f"Request failed: {request.method} {request.url.path} Error: {str(e)} Duration: {duration:.4f}s")
        raise

# Exception handlers
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Handle validation errors"""
    headers = _error_headers(request)
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content=jsonable_encoder(
            {
                "detail": error_payload(
                    error_code="request_validation_error",
                    message="Request validation failed.",
                    retryable=False,
                    loading_state="validation_error",
                    details={
                        "errors": [
                            {"loc": error["loc"], "type": error["type"]}
                            for error in exc.errors()
                        ]
                    },
                )
            }
        ),
        headers=headers,
    )

@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    """Handle general exceptions. Add CORS headers so browser shows real error instead of CORS."""
    logger.error(f"Unhandled exception: {str(exc)}", exc_info=True)
    headers = _error_headers(request)
    if settings.ENVIRONMENT == "development" and settings.DEBUG:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "detail": error_payload(
                    error_code="internal_server_error",
                    message=redact_text(str(exc)),
                    retryable=True,
                    loading_state="recoverable_error",
                    details={"type": type(exc).__name__},
                )
            },
            headers=headers,
        )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": error_payload(
                error_code="internal_server_error",
                message="Internal server error",
                retryable=True,
                loading_state="recoverable_error",
            )
        },
        headers=headers,
    )

# Health check endpoint
@app.get("/health", tags=["Health"])
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT
    }

# Root endpoint
@app.get("/", tags=["Root"])
async def root():
    """Root endpoint"""
    return {
        "message": "Cyber-Hunter API",
        "version": settings.VERSION,
        "docs": "/docs" if settings.DEBUG else None
    }

# API Routes
api_prefix = "/api"

# Authentication
app.include_router(
    auth.router,
    prefix=f"{api_prefix}/auth",
    tags=["Authentication"]
)

# Users
app.include_router(
    users.router,
    prefix=f"{api_prefix}/users",
    tags=["Users"]
)

# Scenarios
app.include_router(
    scenarios.router,
    prefix=f"{api_prefix}/scenarios",
    tags=["Scenarios"]
)

# Progress
app.include_router(
    progress.router,
    prefix=f"{api_prefix}/progress",
    tags=["Progress"]
)

# Avatars
app.include_router(
    avatars.router,
    prefix=f"{api_prefix}/avatars",
    tags=["Avatars"]
)

# Items
app.include_router(
    items.router,
    prefix=f"{api_prefix}/items",
    tags=["Items"]
)

# AI Companion
app.include_router(
    ai_companion.router,
    prefix=f"{api_prefix}/ai-companion",
    tags=["AI Companion"]
)

# Analytics
app.include_router(
    analytics.router,
    prefix=f"{api_prefix}/analytics",
    tags=["Analytics"]
)

# Skills
app.include_router(
    skills.router,
    prefix=f"{api_prefix}/skills",
    tags=["Skills"]
)

# Admin
app.include_router(
    admin.router,
    prefix=f"{api_prefix}/admin",
    tags=["Admin"]
)

# Leaderboard
app.include_router(
    leaderboard.router,
    prefix=f"{api_prefix}/leaderboard",
    tags=["Leaderboard"]
)

# Run with: uvicorn backend.app:app --reload --host 0.0.0.0 --port 8000
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "backend.app:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        log_level="info"
    )
