
def test_get_avatar_me(client, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    response = client.get("/api/avatars/me", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "equipped" in data
    assert "owned_items" in data
    assert data["name"] == "Cyber Guardian"

def test_equip_item_success(client, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    
    # First get the avatar to see what we own
    client.get("/api/avatars/me", headers=headers)
    
    # We know default avatar has 'head_neural_link'
    item_id = "head_neural_link"
    slot = "head"
    
    payload = {"slot": slot, "item_id": item_id}
    response = client.post("/api/avatars/equip", json=payload, headers=headers)
    
    assert response.status_code == 200
    data = response.json()
    assert data["equipped"][slot] == item_id

def test_equip_item_fail_not_owned(client, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    
    # Try to equip a legendary item we don't own
    item_id = "head_oni_mask"
    slot = "head"
    
    payload = {"slot": slot, "item_id": item_id}
    response = client.post("/api/avatars/equip", json=payload, headers=headers)
    
    assert response.status_code == 400
    assert "not unlocked" in response.json()["detail"]

def test_equip_item_fail_wrong_slot(client, user_token):
    headers = {"Authorization": f"Bearer {user_token}"}
    
    # Try to equip boots on head
    # We own boots: feet_rookie_boots
    item_id = "feet_rookie_boots"
    slot = "head"
    
    payload = {"slot": slot, "item_id": item_id}
    response = client.post("/api/avatars/equip", json=payload, headers=headers)
    
    assert response.status_code == 400
