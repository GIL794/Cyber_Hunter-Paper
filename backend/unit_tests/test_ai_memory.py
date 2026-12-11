import asyncio
from time import perf_counter

from backend.services.ai_memory import build_vector_search_pipeline, get_similar_game_states


class _FakeCursor:
    def __init__(self, payload):
        self.payload = payload

    async def to_list(self, length):
        return self.payload[:length]


class _FakeCollection:
    def __init__(self, payload):
        self.payload = payload
        self.pipeline = None

    def aggregate(self, pipeline):
        self.pipeline = pipeline
        return _FakeCursor(self.payload)


class _FakeDB(dict):
    def __getitem__(self, item):
        return super().__getitem__(item)


def test_build_vector_search_pipeline_contains_filter():
    pipeline = build_vector_search_pipeline(
        vector_embedding=[0.1, 0.2, 0.3],
        player_level="beginner",
        limit=5,
    )
    assert pipeline[0]["$vectorSearch"]["path"] == "embedding"
    assert pipeline[0]["$vectorSearch"]["limit"] == 5
    assert pipeline[0]["$vectorSearch"]["filter"]["metadata.difficulty"]["$eq"] == "beginner"
    assert pipeline[1]["$project"]["score"]["$meta"] == "vectorSearchScore"


def test_get_similar_game_states_executes_aggregate_with_limit():
    fake_collection = _FakeCollection(
        payload=[{"clue_text": "a"}, {"clue_text": "b"}, {"clue_text": "c"}]
    )
    fake_db = _FakeDB(game_memory=fake_collection)

    results = asyncio.run(
        get_similar_game_states(
            db=fake_db,  # type: ignore[arg-type]
            vector_embedding=[0.5, 0.4, 0.3],
            player_level="beginner",
            limit=2,
        )
    )

    assert len(results) == 2
    assert fake_collection.pipeline is not None
    assert fake_collection.pipeline[0]["$vectorSearch"]["queryVector"] == [0.5, 0.4, 0.3]


def test_get_similar_game_states_latency_budget_under_50ms_for_mock():
    fake_collection = _FakeCollection(payload=[{"clue_text": "fast"}])
    fake_db = _FakeDB(game_memory=fake_collection)

    start = perf_counter()
    _ = asyncio.run(
        get_similar_game_states(
            db=fake_db,  # type: ignore[arg-type]
            vector_embedding=[0.1, 0.2, 0.3],
            player_level=None,
            limit=1,
        )
    )
    elapsed_ms = (perf_counter() - start) * 1000

    assert elapsed_ms < 50

