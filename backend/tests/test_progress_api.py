"""Integration tests for backend/api/progress.py (needs the MongoDB test database fixtures)."""


SCENARIO = "phishing_email_investigation_2026"


def _h(token):
    return {"Authorization": f"Bearer {token}"}


def test_progress_list_starts_empty_for_new_user(client, user_token):
    r = client.get("/api/progress/me", headers=_h(user_token))
    assert r.status_code == 200
    assert r.json() == []


def test_progress_requires_authentication(client):
    r = client.get("/api/progress/me")
    assert r.status_code in (401, 403)


def test_progress_forbidden_for_another_users_id(client, user_token):
    other = "0123456789abcdef01234567"
    assert client.get(f"/api/progress/{other}", headers=_h(user_token)).status_code == 403
    r = client.post(f"/api/progress/{other}/{SCENARIO}/record-choice", json={}, headers=_h(user_token))
    assert r.status_code == 403
    r = client.put(f"/api/progress/{other}/{SCENARIO}", json={}, headers=_h(user_token))
    assert r.status_code == 403
    r = client.post(f"/api/progress/{other}/{SCENARIO}/complete", json={}, headers=_h(user_token))
    assert r.status_code == 403


def test_record_choice_then_list_shows_in_progress(client, user_token):
    h = _h(user_token)
    body = {"choice_text": "Correct action", "points_awarded": 10, "is_correct": True}
    r = client.post(f"/api/progress/me/{SCENARIO}/record-choice", json=body, headers=h)
    assert r.status_code == 200
    assert r.json() == {"status": "recorded", "scenario_id": SCENARIO, "message": None}
    # a second choice is appended to the same progress document
    r = client.post(f"/api/progress/me/{SCENARIO}/record-choice", json={"choice_text": "Wrong action"}, headers=h)
    assert r.status_code == 200
    items = client.get("/api/progress/me", headers=h).json()
    assert len(items) == 1
    assert items[0]["scenario_id"] == SCENARIO
    assert items[0]["status"] == "in-progress"
    assert items[0]["overall_progress"] == 0


def test_update_progress_stores_partial_fields(client, user_token):
    h = _h(user_token)
    r = client.put(f"/api/progress/me/{SCENARIO}", json={"pre_quiz_score": 3, "overall_progress": 40}, headers=h)
    assert r.status_code == 200
    assert r.json()["status"] == "updated"
    items = client.get("/api/progress/me", headers=h).json()
    assert items[0]["overall_progress"] == 40


def test_complete_scenario_awards_xp_and_marks_completed(client, user_token):
    h = _h(user_token)
    client.post(f"/api/progress/me/{SCENARIO}/record-choice",
                json={"choice_text": "Correct action", "points_awarded": 10, "is_correct": True}, headers=h)
    body = {
        "score": 80,
        "decision_accuracy": 0.9,
        "total_chapters": 1,
        "chapters_completed": 1,
        "hints_used": 0,
        "total_duration": 5,
        "all_evidence_found": True,
        "quiz_score": 4,
        "hard_mode": False,
        "outcome": "success",
    }
    r = client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["experience_earned"] >= 80
    assert data["bonus_xp"] >= 25  # no-hints bonus is awarded at minimum
    assert "adaptation_summary" in data
    items = client.get("/api/progress/me", headers=h).json()
    assert items[0]["status"] == "completed"
    assert items[0]["overall_progress"] == 100


def test_complete_scenario_without_prior_progress_and_with_hints(client, user_token):
    h = _h(user_token)
    body = {"score": 20, "decision_accuracy": 0.2, "hints_used": 3, "total_duration": 500, "hard_mode": True}
    r = client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["bonus_xp"] == 0  # hints used, evidence not found, too slow
    assert "frag_002" in data["fragments_earned"]
    assert "frag_005" not in data["fragments_earned"]


def test_complete_scenario_unknown_scenario_returns_404(client, user_token):
    r = client.post("/api/progress/me/does-not-exist/complete", json={"score": 1}, headers=_h(user_token))
    assert r.status_code == 404


def test_complete_twice_after_recording_a_choice_succeeds(client, user_token):
    h = _h(user_token)
    client.post(f"/api/progress/me/{SCENARIO}/record-choice", json={"choice_text": "Correct action"}, headers=h)
    body = {"score": 50, "decision_accuracy": 0.6, "hints_used": 1, "total_duration": 10}
    assert client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h).status_code == 200
    assert client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h).status_code == 200


def test_complete_twice_without_prior_progress_succeeds(client, user_token):
    h = _h(user_token)
    body = {"score": 50, "decision_accuracy": 0.6, "hints_used": 1, "total_duration": 10}
    assert client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h).status_code == 200
    assert client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h).status_code == 200


def test_complete_scenario_xp_stored_matches_xp_reported(client, user_token):
    h = _h(user_token)
    client.post(f"/api/progress/me/{SCENARIO}/record-choice", json={"choice_text": "Correct action"}, headers=h)
    before = client.get("/api/users/me", headers=h).json()["game_stats"]["experience_points"]
    body = {"score": 10, "decision_accuracy": 0.5, "hints_used": 2, "total_duration": 999}
    earned = client.post(f"/api/progress/me/{SCENARIO}/complete", json=body, headers=h).json()["experience_earned"]
    after = client.get("/api/users/me", headers=h).json()["game_stats"]["experience_points"]
    assert after - before == earned
