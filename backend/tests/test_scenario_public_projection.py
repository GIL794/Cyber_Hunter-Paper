def test_scenario_catalog_routes_exclude_grading_payloads(client, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    public = client.get("/api/scenarios/")
    recommendation = client.get("/api/scenarios/recommend", headers=headers)
    assert public.status_code == recommendation.status_code == 200
    entries = [*public.json(), recommendation.json()["scenario"]]
    for entry in entries:
        assert {"title", "scenario_id"} <= set(entry)
        assert not {"chapters", "content", "story", "intro", "scoring", "answer_key"} & set(entry)
