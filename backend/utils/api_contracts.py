"""Shared API contracts for machine-readable errors and ID validation."""

from __future__ import annotations

from typing import Any

from bson import ObjectId
from fastapi import HTTPException

ERROR_INVALID_USER_ID = "invalid_user_id"
ERROR_UNAUTHORIZED = "unauthorized"
ERROR_INSUFFICIENT_DATA = "insufficient_data"
ERROR_TRANSIENT_UPSTREAM_FAILURE = "transient_upstream_failure"


def error_payload(
    *,
    error_code: str,
    message: str,
    retryable: bool,
    loading_state: str,
    request_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Return a stable, frontend-friendly error payload."""
    payload: dict[str, Any] = {
        "error_code": error_code,
        "message": message,
        "retryable": retryable,
        "loading_state": loading_state,
        "request_id": request_id,
    }
    if details:
        payload["details"] = details
    return payload


def raise_api_error(
    *,
    status_code: int,
    error_code: str,
    message: str,
    retryable: bool = False,
    loading_state: str = "error",
    request_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Raise HTTPException with structured machine-readable detail payload."""
    raise HTTPException(
        status_code=status_code,
        detail=error_payload(
            error_code=error_code,
            message=message,
            retryable=retryable,
            loading_state=loading_state,
            request_id=request_id,
            details=details,
        ),
    )


def parse_object_id_or_400(value: str, field_name: str = "id") -> ObjectId:
    """Parse ObjectId or raise a stable 400 payload for frontend handling."""
    if not value or not ObjectId.is_valid(value):
        error_code = ERROR_INVALID_USER_ID if field_name == "user_id" else "invalid_object_id"
        raise_api_error(
            status_code=400,
            error_code=error_code,
            message=f"Invalid {field_name} format.",
            retryable=False,
            loading_state="validation_error",
            details={"field": field_name},
        )
    return ObjectId(value)


def raise_unauthorized(message: str = "Not authorized") -> None:
    """Raise a standardized 403 payload for authz failures."""
    raise_api_error(
        status_code=403,
        error_code=ERROR_UNAUTHORIZED,
        message=message,
        retryable=False,
        loading_state="auth_error",
    )


def raise_insufficient_data(message: str = "Insufficient data") -> None:
    """Raise a standardized 422 payload for data insufficiency."""
    raise_api_error(
        status_code=422,
        error_code=ERROR_INSUFFICIENT_DATA,
        message=message,
        retryable=False,
        loading_state="inline_error",
    )


def raise_transient_upstream_failure(message: str = "Temporary upstream failure") -> None:
    """Raise a standardized 503 payload for transient upstream failures."""
    raise_api_error(
        status_code=503,
        error_code=ERROR_TRANSIENT_UPSTREAM_FAILURE,
        message=message,
        retryable=True,
        loading_state="retry_prompt",
    )
