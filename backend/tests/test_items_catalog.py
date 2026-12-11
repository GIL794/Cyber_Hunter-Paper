"""Unit tests for backend/api/items.py (catalog, seeding and collections).

These tests use a small in-memory fake of the database, so they do not need MongoDB.
They call the endpoint functions directly instead of going through HTTP.
"""

import pytest
from bson import ObjectId

from backend.api import items as items_module
from backend.api.items import (
    DEFAULT_ITEMS,
    DEFAULT_SETS,
    lazy_seed,
    list_collections,
    list_items,
)


class FakeCursor:
    def __init__(self, docs):
        self._docs = docs

    async def to_list(self, length):
        return list(self._docs)[:length]


class FakeCollection:
    def __init__(self, docs=None, count=None, fail=False):
        self.docs = list(docs or [])
        self.count = count
        self.fail = fail
        self.deleted = 0
        self.inserted = []

    async def count_documents(self, _filter):
        if self.fail:
            raise RuntimeError("db down")
        return len(self.docs) if self.count is None else self.count

    async def delete_many(self, _filter):
        self.deleted += 1
        self.docs = []

    async def insert_many(self, docs):
        self.inserted.extend(docs)
        self.docs = list(docs)

    def find(self, _filter):
        return FakeCursor(self.docs)

    async def find_one(self, _filter):
        return self.docs[0] if self.docs else None


class FakeDB:
    def __init__(self, items=None, sets=None, avatars=None, **kw):
        self.cosmetic_items = FakeCollection(items, **kw)
        self.cosmetic_sets = FakeCollection(sets, **kw)
        self.avatars = FakeCollection(avatars)


def _user():
    return {"id": str(ObjectId())}


def test_catalog_data_is_consistent():
    ids = [i["id"] for i in DEFAULT_ITEMS]
    assert len(ids) == len(set(ids)), "item ids must be unique"
    set_ids = {s["id"] for s in DEFAULT_SETS}
    assert len(set_ids) == len(DEFAULT_SETS), "set ids must be unique"
    for item in DEFAULT_ITEMS:
        for key in ("id", "name", "type", "slot", "rarity", "collection_id"):
            assert item.get(key), f"{item['id']} missing {key}"


def test_every_item_belongs_to_a_defined_collection():
    set_ids = {s["id"] for s in DEFAULT_SETS}
    orphans = [i["id"] for i in DEFAULT_ITEMS if i["collection_id"] not in set_ids]
    assert orphans == []


def test_every_default_collection_has_catalog_items():
    populated_collections = {item["collection_id"] for item in DEFAULT_ITEMS}
    assert {collection["id"] for collection in DEFAULT_SETS} <= populated_collections


@pytest.mark.asyncio
async def test_lazy_seed_replaces_incomplete_catalog():
    db = FakeDB(items=[{"id": "old"}], sets=[{"id": "old"}])
    await lazy_seed(db)
    assert db.cosmetic_items.deleted == 1
    assert len(db.cosmetic_items.inserted) == len(DEFAULT_ITEMS)
    assert db.cosmetic_sets.deleted == 1
    inserted_sets = db.cosmetic_sets.inserted
    assert len(inserted_sets) == len(DEFAULT_SETS)
    for s in inserted_sets:
        expected = [i["id"] for i in DEFAULT_ITEMS if i["collection_id"] == s["id"]]
        assert s["items"] == expected


@pytest.mark.asyncio
async def test_lazy_seed_refreshes_collections_when_catalog_grows():
    collections = [{"id": collection["id"], "items": []} for collection in DEFAULT_SETS]
    db = FakeDB(items=list(DEFAULT_ITEMS[:-9]), sets=collections)
    await lazy_seed(db)
    assert all(collection["items"] for collection in db.cosmetic_sets.inserted)
    assert len(db.cosmetic_sets.inserted) == len(DEFAULT_SETS)


@pytest.mark.asyncio
async def test_lazy_seed_does_nothing_when_catalog_complete():
    full_items = [{"id": i["id"]} for i in DEFAULT_ITEMS]
    full_sets = [{"id": s["id"]} for s in DEFAULT_SETS]
    db = FakeDB(items=full_items, sets=full_sets)
    await lazy_seed(db)
    assert db.cosmetic_items.deleted == 0
    assert db.cosmetic_items.inserted == []
    assert db.cosmetic_sets.deleted == 0
    assert db.cosmetic_sets.inserted == []


@pytest.mark.asyncio
async def test_lazy_seed_swallows_database_errors():
    db = FakeDB(fail=True)
    # Must not raise: seeding problems should not break the request.
    await lazy_seed(db)


@pytest.mark.asyncio
async def test_list_items_without_avatar_marks_everything_locked():
    full_sets = [{"id": s["id"], "items": []} for s in DEFAULT_SETS]
    db = FakeDB(items=list(DEFAULT_ITEMS), sets=full_sets)
    result = await list_items(db=db, current_user=_user())
    payload = result["items"]
    assert len(payload) == len(DEFAULT_ITEMS)
    assert all(p["owned"] is False and p["equipped"] is False for p in payload)
    assert all(p["locked_hint"] == "Unlock via gameplay" for p in payload)


@pytest.mark.asyncio
async def test_list_items_reflects_owned_and_equipped_items():
    avatar = {
        "owned_items": ["head_neural_link", "torso_rookie_jacket"],
        "equipped": {"head": "head_neural_link", "torso": None},
    }
    db = FakeDB(items=list(DEFAULT_ITEMS), avatars=[avatar])
    result = await list_items(db=db, current_user=_user())
    by_id = {p["id"]: p for p in result["items"]}
    assert by_id["head_neural_link"]["owned"] is True
    assert by_id["head_neural_link"]["equipped"] is True
    assert by_id["head_neural_link"]["locked_hint"] is None
    assert by_id["torso_rookie_jacket"]["owned"] is True
    assert by_id["torso_rookie_jacket"]["equipped"] is False
    assert by_id["head_oni_mask"]["owned"] is False


@pytest.mark.asyncio
async def test_list_items_reads_legacy_unlocked_and_equipment_fields():
    avatar = {
        "unlocked_items": ["head_glitch_visor"],
        "cosmetics": {"head": "head_glitch_visor", "bad": 5},
        "equipment": {"torso": "torso_bomber_neon"},
    }
    db = FakeDB(items=list(DEFAULT_ITEMS), avatars=[avatar])
    result = await list_items(db=db, current_user=_user())
    by_id = {p["id"]: p for p in result["items"]}
    assert by_id["head_glitch_visor"]["owned"] is True
    assert by_id["head_glitch_visor"]["equipped"] is True
    assert by_id["torso_bomber_neon"]["equipped"] is True
    assert by_id["torso_bomber_neon"]["owned"] is False


@pytest.mark.asyncio
async def test_list_collections_counts_owned_items():
    sets = [
        {"id": "rookie_ops", "name": "Rookie", "description": "d", "items": ["a", "b", "c"]},
        {"id": "empty_set", "name": "Empty", "description": "d"},
    ]
    avatar = {"owned_items": ["a", "c", "zzz"]}
    full_items = [{"id": i["id"]} for i in DEFAULT_ITEMS]
    db = FakeDB(items=full_items, sets=sets, avatars=[avatar])
    # Make the seeding check see a complete catalog so the fake sets are kept.
    db.cosmetic_sets.count = len(DEFAULT_SETS)
    result = await list_collections(db=db, current_user=_user())
    by_id = {c["id"]: c for c in result["collections"]}
    assert by_id["rookie_ops"]["owned_count"] == 2
    assert by_id["rookie_ops"]["total_count"] == 3
    assert by_id["empty_set"]["items"] == []
    assert by_id["empty_set"]["owned_count"] == 0
    assert by_id["empty_set"]["total_count"] == 0


@pytest.mark.asyncio
async def test_list_collections_without_avatar():
    sets = [{"id": "s1", "name": "S1", "description": "d", "items": ["a"]}]
    db = FakeDB(items=[{"id": i["id"]} for i in DEFAULT_ITEMS], sets=sets)
    db.cosmetic_sets.count = len(DEFAULT_SETS)
    result = await list_collections(db=db, current_user=_user())
    assert result["collections"][0]["owned_count"] == 0


def test_router_exposes_expected_paths():
    paths = {r.path for r in items_module.router.routes}
    assert "" in paths
    assert "/collections" in paths
