"""
Database Connection and Management
MongoDB async connection using Motor
"""

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from typing import Optional
import logging

from backend.config import settings

logger = logging.getLogger(__name__)

# Global database client
_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None

async def init_db():
    """Initialize database connection"""
    global _client, _db
    
    try:
        # Create MongoDB client
        _client = AsyncIOMotorClient(
            settings.MONGODB_URL,
            maxPoolSize=settings.MONGODB_MAX_POOL_SIZE,
            minPoolSize=settings.MONGODB_MIN_POOL_SIZE,
            serverSelectionTimeoutMS=30000,  # Increased timeout for slower connections
            connectTimeoutMS=30000
        )
        
        # Get database
        _db = _client[settings.MONGODB_DB_NAME]
        
        # Test connection
        await _client.admin.command('ping')
        
        logger.info(f"Successfully connected to MongoDB: {settings.MONGODB_DB_NAME}")
        
        # Create indexes
        await create_indexes()
        
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {str(e)}")
        raise

async def close_db():
    """Close database connection"""
    global _client
    
    if _client:
        _client.close()
        logger.info("MongoDB connection closed")

def get_db() -> AsyncIOMotorDatabase:
    """
    Get database instance
    
    Returns:
        AsyncIOMotorDatabase instance
    """
    if _db is None:
        raise RuntimeError("Database not initialized. Call init_db() first.")
    return _db

async def get_database() -> AsyncIOMotorDatabase:
    """
    Async function to get database (for FastAPI dependency injection)
    
    Returns:
        AsyncIOMotorDatabase instance
    """
    return get_db()

async def _safe_create_index(collection, keys, **kwargs):
    """
    Safely create an index, handling conflicts gracefully.
    
    Args:
        collection: Motor collection object
        keys: Index keys (string or list of tuples)
        **kwargs: Additional options (unique, expireAfterSeconds, index_name, etc.)
    """
    try:
        await collection.create_index(keys, **kwargs)
    except Exception as exc:
        # Check if it's an index conflict or already exists (error code 85 or "already exists" message)
        error_msg = str(exc)
        if "already exists" in error_msg.lower() or "indexoptionsconflict" in str(type(exc).__name__).lower():
            logger.debug(f"Index already exists or has conflicting options (non-fatal): {error_msg}")
        else:
            logger.warning(f"Index creation warning (continuing): {error_msg}")

async def _retention_index(db, collection_name: str, retention_days: int):
    collection = db[collection_name]
    indexes = await collection.index_information()
    seconds = retention_days * 86400
    existing = indexes.get("timestamp_1")
    if existing and existing.get("expireAfterSeconds") != seconds:
        await db.command({
            "collMod": collection_name,
            "index": {"name": "timestamp_1", "expireAfterSeconds": seconds},
        })
    elif not existing:
        await collection.create_index("timestamp", expireAfterSeconds=seconds)


async def create_indexes():
    """Create database indexes for optimal performance"""
    db = get_db()
    
    try:
        # Users collection indexes
        await _safe_create_index(db.users, "username", unique=True)
        await _safe_create_index(db.users, "email", unique=True)
        await _safe_create_index(db.users, "game_stats.experience_points")
        await _safe_create_index(db.users, "profile.level")
        await _safe_create_index(db.users, "xp")
        await _safe_create_index(db.users, "level")
        await _safe_create_index(db.users, "last_active")
        await _safe_create_index(db.users, "created_at")
        
        # Scenarios collection indexes
        await _safe_create_index(db.scenarios, "type")
        await _safe_create_index(db.scenarios, "difficulty")
        await _safe_create_index(db.scenarios, "is_published")
        await _safe_create_index(db.scenarios, "tags")
        await _safe_create_index(db.scenarios, [("title", "text"), ("description", "text")])
        
        # User progress collection indexes
        await _safe_create_index(db.user_progress, [("user_id", 1), ("scenario_id", 1)], unique=True)
        await _safe_create_index(db.user_progress, "user_id")
        await _safe_create_index(db.user_progress, "scenario_id")
        await _safe_create_index(db.user_progress, "status")
        await _safe_create_index(db.user_progress, "created_at")
        
        # Avatars collection indexes
        await _safe_create_index(db.avatars, "user_id", unique=True)
        
        # AI Companions collection indexes
        await _safe_create_index(db.ai_companions, "user_id", unique=True)
        
        # xAPI Statements collection indexes
        await _safe_create_index(db.xapi_statements, "actor.account.name")
        await _safe_create_index(db.xapi_statements, "verb.id")
        await _safe_create_index(db.xapi_statements, "object.id")
        await _retention_index(db, "xapi_statements", settings.XAPI_RETENTION_DAYS)
        await _retention_index(db, "ai_safety_events", settings.TUTOR_RETENTION_DAYS)

        # Sessions collection indexes (session engagement tracking)
        await _safe_create_index(db.sessions, [("user_id", 1), ("start_time", -1)])
        await _safe_create_index(db.sessions, "user_id")
        await _safe_create_index(db.sessions, [("start_time", 1)], expireAfterSeconds=5184000, name="sessions_start_time_ttl")

        # Vector memory (Atlas-ready)
        await _safe_create_index(db.game_memory, "metadata.difficulty")
        await _safe_create_index(db.game_memory, "metadata.topic")

        # Best-effort Atlas vector index creation.
        # On local Mongo or unsupported tiers this may fail; we log and continue.
        try:
            await db.command(
                {
                    "createSearchIndexes": "game_memory",
                    "indexes": [
                        {
                            "name": "vector_index",
                            "definition": {
                                "mappings": {
                                    "dynamic": True,
                                    "fields": {
                                        "embedding": {
                                            "type": "knnVector",
                                            "dimensions": 384,
                                            "similarity": "cosine",
                                        }
                                    },
                                }
                            },
                        }
                    ],
                }
            )
        except Exception as index_error:
            logger.warning(f"Vector search index not created (non-fatal): {index_error}")
        
        logger.info("Database indexes created successfully")
        
    except Exception as e:
        logger.error(f"Error creating indexes: {str(e)}")
        # Don't raise - indexes are optimization, not critical