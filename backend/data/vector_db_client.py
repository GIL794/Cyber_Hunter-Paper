"""
MongoDB Atlas vector-search client utilities.
"""
from typing import Any, Dict, List, Optional

from pymongo import MongoClient

from backend.config import settings


class VectorDBClient:
    def __init__(self, db_type: Optional[str] = None, config: Optional[Dict[str, Any]] = None):
        _ = (db_type, config)
        self.client = MongoClient(settings.MONGODB_URL)
        self.db = self.client[settings.MONGODB_DB_NAME]
        self.index_name = settings.ATLAS_VECTOR_INDEX_NAME

    def upsert_vectors(
        self,
        collection_name: str,
        ids: List[str],
        embeddings: List[List[float]],
        metadatas: List[Dict[str, Any]],
    ) -> None:
        collection = self.db[collection_name]
        for doc_id, embedding, metadata in zip(ids, embeddings, metadatas):
            collection.update_one(
                {"id": doc_id},
                {"$set": {"id": doc_id, "embedding": embedding, "metadata": metadata}},
                upsert=True,
            )

    def query_vectors(
        self,
        collection_name: str,
        query_embeddings: Optional[List[List[float]]] = None,
        n_results: Optional[int] = None,
        query_vector: Optional[List[float]] = None,
        top_k: Optional[int] = None,
    ) -> Dict[str, Any]:
        effective_embeddings = query_embeddings
        if effective_embeddings is None and query_vector is not None:
            effective_embeddings = [query_vector]
        if effective_embeddings is None:
            raise ValueError("query_embeddings or query_vector must be provided")

        effective_limit = n_results if n_results is not None else top_k
        if effective_limit is None:
            effective_limit = 5

        pipeline = [
            {
                "$vectorSearch": {
                    "index": self.index_name,
                    "path": "embedding",
                    "queryVector": effective_embeddings[0],
                    "numCandidates": max(effective_limit * 20, 100),
                    "limit": effective_limit,
                }
            },
            {"$project": {"_id": 0, "id": 1, "metadata": 1, "score": {"$meta": "vectorSearchScore"}}},
        ]
        rows = list(self.db[collection_name].aggregate(pipeline))
        return {
            "ids": [[r.get("id") for r in rows]],
            "metadatas": [[r.get("metadata", {}) for r in rows]],
            "distances": [[r.get("score", 0.0) for r in rows]],
            "documents": [[]],
        }