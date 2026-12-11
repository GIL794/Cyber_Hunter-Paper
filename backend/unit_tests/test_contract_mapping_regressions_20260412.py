import asyncio
import pytest
from bson import ObjectId
from fastapi import HTTPException

from backend.api import admin as admin_api
from backend.api import scenarios as scenarios_api
from backend.utils.api_contracts import parse_object_id_or_400


class _FakeCursor:
    def __init__(self, data):
        self._data = data

    async def to_list(self, length=None):
        return list(self._data)

    def sort(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self


class _FakeCollection:
    def __init__(self, find_data=None, aggregate_data=None, count=0):
        self._find_data = find_data or []
        self._aggregate_data = aggregate_data or []
        self._count = count
        self.last_query = None
        self.last_insert_doc = None

    def find(self, query=None, projection=None):
        self.last_query = query or {}
        return _FakeCursor(self._find_data)

    def aggregate(self, pipeline):
        return _FakeCursor(self._aggregate_data)

    async def count_documents(self, query):
        self.last_query = query
        return self._count

    async def find_one(self, query, projection=None):
        self.last_query = query
        return None

    async def insert_one(self, doc):
        self.last_insert_doc = doc

        class _R:
            inserted_id = ObjectId()

        return _R()


class _FakeScenariosCollection(_FakeCollection):
    async def find_one(self, query, projection=None):
        self.last_query = query
        return {"_id": "scenario_a", "title": "A", "difficulty": "beginner", "type": "phishing"}


class _FakeProgressCollection(_FakeCollection):
    async def find_one(self, query, projection=None):
        self.last_query = query
        return None


class _FakeGameSessionsCollection(_FakeCollection):
    pass


class _FakeDBForRecommend:
    def __init__(self, scenarios, progress):
        self.scenarios = _FakeCollection(find_data=scenarios)
        self.user_progress = _FakeCollection(find_data=progress)


class _FakeDBForStart:
    def __init__(self):
        self.scenarios = _FakeScenariosCollection()
        self.user_progress = _FakeProgressCollection()
        self.avatars = _FakeCollection()
        self.game_sessions = _FakeGameSessionsCollection()


class _FakeDBForAdmin:
    def __init__(self, safety_events):
        self.quiz_results = _FakeCollection(aggregate_data=[])
        self.users = _FakeCollection(find_data=[])
        self.user_progress = _FakeCollection(find_data=[])
        self.ai_safety_events = _FakeCollection(find_data=safety_events)


def test_invalid_user_id_returns_machine_readable_400():
    with pytest.raises(HTTPException) as exc:
        parse_object_id_or_400("not-a-valid-id", "user_id")

    assert exc.value.status_code == 400
    assert isinstance(exc.value.detail, dict)
    assert exc.value.detail["error_code"] == "invalid_user_id"
    assert exc.value.detail["loading_state"] == "validation_error"


def test_recommendation_excludes_completed_objectid_missions(monkeypatch):
    async def _noop_seed(_db):
        return None

    monkeypatch.setattr(scenarios_api, "lazy_seed_scenarios", _noop_seed)

    scenarios = [
        {"_id": "scenario_done", "title": "Done"},
        {"_id": "scenario_next", "title": "Next"},
    ]
    progress = [{"scenario_id": "scenario_done"}]
    db = _FakeDBForRecommend(scenarios=scenarios, progress=progress)
    user_id = str(ObjectId())

    result = asyncio.run(
        scenarios_api.recommend_scenario(
            db=db,
            current_user={"id": user_id, "role": "user"},
        )
    )

    assert result["scenario"]["scenario_id"] == "scenario_next"
    assert isinstance(db.user_progress.last_query.get("user_id"), ObjectId)


def test_start_scenario_writes_canonical_in_progress_status():
    db = _FakeDBForStart()
    user_id = str(ObjectId())

    asyncio.run(
        scenarios_api.start_scenario(
            scenario_id="scenario_a",
            db=db,
            current_user={"id": user_id, "role": "user"},
        )
    )

    assert db.user_progress.last_insert_doc is not None
    assert db.user_progress.last_insert_doc.get("status") == "in-progress"


def test_admin_kpi_attribution_null_vs_estimated_states():
    # Insufficient evidence => null value + insufficient_data
    db_empty = _FakeDBForAdmin(safety_events=[])
    result_empty = asyncio.run(admin_api.admin_kpi_report(db=db_empty, _admin={"role": "admin"}))
    conf_empty = result_empty["readiness_gates"]["attribution_confidence"]
    assert conf_empty["value"] is None
    assert conf_empty["data_state"] == "insufficient_data"
    assert conf_empty["pass"] is False

    # Partial evidence with enough events => estimated
    safety_events = [
        {"blocked": True, "reason_code": "policy_block", "policy_variant": "v1", "endpoint": "x"},
        {"blocked": True, "reason_code": "policy_block", "policy_variant": "v1", "endpoint": "x"},
        {"blocked": True, "reason_code": "policy_block", "policy_variant": "v1", "endpoint": "x"},
        {"blocked": True, "reason_code": None, "policy_variant": "v1", "endpoint": "x"},
        {"blocked": True, "reason_code": None, "policy_variant": "v1", "endpoint": "x"},
    ]
    db_partial = _FakeDBForAdmin(safety_events=safety_events)
    result_partial = asyncio.run(admin_api.admin_kpi_report(db=db_partial, _admin={"role": "admin"}))
    conf_partial = result_partial["readiness_gates"]["attribution_confidence"]
    prov_partial = result_partial["readiness_gates"]["attribution_provenance"]

    assert conf_partial["estimated"] is True
    assert conf_partial["data_state"] == "estimated"
    assert isinstance(conf_partial["value"], float)
    assert prov_partial["estimated"] is True
