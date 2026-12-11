"""
Authentication Utilities
Password hashing, JWT token creation/validation, and user authentication
"""

from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any
import jwt
from jwt import PyJWTError as JWTError
import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from bson import ObjectId
from backend.utils.api_contracts import error_payload

# JWT settings - import from config to avoid duplication
from backend.config import settings

SECRET_KEY = settings.SECRET_KEY
ALGORITHM = settings.ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES

# OAuth2 scheme
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")

def verify_password(plain_password: str, hashed_password: str, allow_legacy_truncation: bool = False) -> bool:
    """
    Verify a plain password against a hashed password
    
    Args:
        plain_password: Plain text password
        hashed_password: Hashed password from database
        
    Returns:
        True if password matches, False otherwise
    """
    if isinstance(plain_password, str):
        plain_password = plain_password.encode('utf-8')
    if isinstance(hashed_password, str):
        hashed_password = hashed_password.encode('utf-8')
    if len(plain_password) > 72:
        if not allow_legacy_truncation:
            return False
        plain_password = plain_password[:72]
    try:
        return bcrypt.checkpw(plain_password, hashed_password)
    except ValueError:
        return False

def get_password_hash(password: str) -> str:
    """
    Hash a password using bcrypt
    
    Args:
        password: Plain text password
        
    Returns:
        Hashed password (as string)
    """
    # Convert to bytes if string
    if isinstance(password, str):
        password_bytes = password.encode('utf-8')
    else:
        password_bytes = password
    
    # Bcrypt has a 72-byte limit, truncate if necessary
    if len(password_bytes) > 72:
        password_bytes = password_bytes[:72]
    
    # Generate salt and hash
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode('utf-8')

def create_access_token(data: Dict[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    """
    Create JWT access token
    
    Args:
        data: Data to encode in token (typically {"sub": username, "user_id": user_id})
        expires_delta: Optional custom expiration time
        
    Returns:
        Encoded JWT token
    """
    to_encode = data.copy()
    
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode.update({
        "exp": expire,
        "iat": datetime.now(timezone.utc)
    })
    
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def verify_token(token: str) -> Optional[Dict[str, Any]]:
    """
    Verify and decode JWT token
    
    Args:
        token: JWT token string
        
    Returns:
        Decoded token payload or None if invalid
    """
    for key in (settings.SECRET_KEY, *settings.SECRET_KEY_PREVIOUS):
        try:
            return jwt.decode(token, key, algorithms=[ALGORITHM])
        except JWTError:
            continue
    return None


async def get_current_user(token: str = Depends(oauth2_scheme)) -> Dict[str, Any]:
    """
    Get current user from JWT token
    
    Args:
        token: JWT token from Authorization header
        
    Returns:
        User data from token
        
    Raises:
        HTTPException: If token is invalid or expired
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=error_payload(
            error_code="auth_invalid_credentials",
            message="Could not validate credentials",
            retryable=False,
            loading_state="auth_error",
        ),
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    payload = verify_token(token)
    if payload is None:
        raise credentials_exception
    
    username: str = payload.get("sub")
    user_id: str = payload.get("user_id")
    
    session_id = payload.get("sid")
    if not isinstance(username, str) or not isinstance(user_id, str) or not ObjectId.is_valid(user_id):
        raise credentials_exception
    if not isinstance(session_id, str):
        raise credentials_exception

    from backend.database import get_database

    db = await get_database()
    session = await db.auth_sessions.find_one({
        "_id": session_id, "user_id": user_id, "revoked": False,
        "expires_at": {"$gt": datetime.now(timezone.utc)},
    })
    user = await db.users.find_one({"_id": ObjectId(user_id)}, {"session_version": 1, "is_active": 1})
    if not session or not user or not user.get("is_active", True) or user.get("session_version", 0) != session["version"]:
        raise credentials_exception

    return {
        "id": user_id,
        "username": username,
        "token_data": payload
    }

async def get_current_user_optional(token: Optional[str] = Depends(OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False))) -> Optional[Dict[str, Any]]:
    """
    Get current user if token is valid, otherwise return None.
    """
    if not token:
        return None
    try:
        return await get_current_user(token)
    except HTTPException:
        return None

async def get_current_active_user(
    current_user: Dict = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Get current active user (with database check)
    
    Args:
        current_user: User from get_current_user
        
    Returns:
        Active user data
        
    Raises:
        HTTPException: If user is inactive
    """
    # Import here to avoid circular imports
    from backend.database import get_database
    
    db = await get_database()
    
    # Fetch user from database
    token_user_id = current_user.get("id")
    if not token_user_id or not ObjectId.is_valid(token_user_id):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=error_payload(
                error_code="auth_invalid_user_id",
                message="Token user id is invalid.",
                retryable=False,
                loading_state="auth_error",
            ),
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = await db.users.find_one({"_id": ObjectId(token_user_id)})
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=error_payload(
                error_code="auth_user_not_found",
                message="User not found",
                retryable=False,
                loading_state="auth_error",
            ),
        )
    
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=error_payload(
                error_code="auth_user_inactive",
                message="Inactive user",
                retryable=False,
                loading_state="auth_error",
            ),
        )
    
    # Return user with string ID
    user["id"] = str(user.pop("_id"))
    return user