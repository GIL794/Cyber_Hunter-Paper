"""
Async MongoDB Atlas vector-search utilities.
"""

from __future__ import annotations

import hashlib
import math
from time import perf_counter
from typing import Any, Dict, List, Optional

from motor.motor_asyncio import AsyncIOMotorDatabase


DEFAULT_COLLECTION = "game_memory"
DEFAULT_VECTOR_INDEX = "vector_index"
DEFAULT_VECTOR_PATH = "embedding"
DEFAULT_EMBEDDING_DIMS = 384


def embed_text_for_vector_search(text: str, dimensions: int = DEFAULT_EMBEDDING_DIMS) -> List[float]:
    """
    Deterministic lightweight embedding for Atlas vector search fallback.

    This avoids local heavy ML dependencies while preserving a consistent vector
    representation for retrieval flows.
    """
    source = (text or "").strip().lower()
    if not source:
        return [0.0] * dimensions

    vec = [0.0] * dimensions
    for token in source.split():
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        for i in range(0, len(digest), 2):
            idx = digest[i] % dimensions
            val = (digest[i + 1] / 255.0) - 0.5
            vec[idx] += val

    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0:
        return vec
    return [v / norm for v in vec]


def build_vector_search_pipeline(
    vector_embedding: List[float],
    player_level: Optional[str],
    limit: int,
    num_candidates: int = 100,
    index_name: str = DEFAULT_VECTOR_INDEX,
    vector_path: str = DEFAULT_VECTOR_PATH,
) -> List[Dict[str, Any]]:
    vector_stage: Dict[str, Any] = {
        "index": index_name,
        "path": vector_path,
        "queryVector": vector_embedding,
        "numCandidates": num_candidates,
        "limit": limit,
    }
    if player_level:
        vector_stage["filter"] = {"metadata.difficulty": {"$eq": player_level}}

    return [
        {"$vectorSearch": vector_stage},
        {
            "$project": {
                "clue_text": 1,
                "metadata": 1,
                "score": {"$meta": "vectorSearchScore"},
                "_id": 0,
            }
        },
    ]


async def get_similar_game_states(
    db: AsyncIOMotorDatabase,
    vector_embedding: List[float],
    player_level: Optional[str],
    limit: int = 5,
    collection_name: str = DEFAULT_COLLECTION,
    index_name: str = DEFAULT_VECTOR_INDEX,
) -> List[Dict[str, Any]]:
    pipeline = build_vector_search_pipeline(
        vector_embedding=vector_embedding,
        player_level=player_level,
        limit=limit,
        index_name=index_name,
    )
    cursor = db[collection_name].aggregate(pipeline)
    return await cursor.to_list(length=limit)


async def timed_similar_game_states(
    db: AsyncIOMotorDatabase,
    vector_embedding: List[float],
    player_level: Optional[str],
    limit: int = 5,
    collection_name: str = DEFAULT_COLLECTION,
    index_name: str = DEFAULT_VECTOR_INDEX,
) -> Dict[str, Any]:
    start = perf_counter()
    results = await get_similar_game_states(
        db=db,
        vector_embedding=vector_embedding,
        player_level=player_level,
        limit=limit,
        collection_name=collection_name,
        index_name=index_name,
    )
    elapsed_ms = (perf_counter() - start) * 1000
    return {"results": results, "elapsed_ms": elapsed_ms}

