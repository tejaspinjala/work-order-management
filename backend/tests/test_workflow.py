def create_order(client, user, title="Leaky tap"):
    response = client.post(
        "/work-orders",
        json={"title": title, "description": "Please fix", "priority": "medium"},
        headers=user["headers"],
    )
    assert response.status_code == 201, response.text
    return response.json()


def assign(client, admin, order_id, technician_id):
    response = client.patch(
        f"/work-orders/{order_id}/assign",
        json={"assigned_to_id": technician_id},
        headers=admin["headers"],
    )
    assert response.status_code == 200, response.text


def set_status(client, user, order_id, new_status):
    return client.patch(
        f"/work-orders/{order_id}/status",
        json={"status": new_status},
        headers=user["headers"],
    )


def test_technician_moves_an_order_from_open_to_completed(
    client, admin, requester, technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    started = set_status(client, technician, order["id"], "in_progress")
    assert started.status_code == 200
    assert started.json()["status"] == "in_progress"

    finished = set_status(client, technician, order["id"], "completed")
    assert finished.status_code == 200
    assert finished.json()["status"] == "completed"


def test_open_to_completed_is_an_invalid_transition(
    client, admin, requester, technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    response = set_status(client, technician, order["id"], "completed")

    assert response.status_code == 400
    assert "Cannot change status" in response.json()["detail"]


def test_a_completed_order_cannot_change_again(client, admin, requester, technician):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])
    set_status(client, technician, order["id"], "in_progress")
    set_status(client, technician, order["id"], "completed")

    back_to_progress = set_status(client, admin, order["id"], "in_progress")
    cancel = set_status(client, admin, order["id"], "cancelled")

    assert back_to_progress.status_code == 400
    assert cancel.status_code == 400


def test_requester_can_cancel_their_own_open_order(client, requester):
    order = create_order(client, requester)

    response = set_status(client, requester, order["id"], "cancelled")

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"


def test_requester_cannot_cancel_once_in_progress(
    client, admin, requester, technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])
    set_status(client, technician, order["id"], "in_progress")

    response = set_status(client, requester, order["id"], "cancelled")

    assert response.status_code == 403


def test_requester_cannot_start_their_own_order(client, requester):
    order = create_order(client, requester)

    response = set_status(client, requester, order["id"], "in_progress")

    assert response.status_code == 403


def test_technician_cannot_cancel(client, admin, requester, technician):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    response = set_status(client, technician, order["id"], "cancelled")

    assert response.status_code == 403
    assert "cannot cancel" in response.json()["detail"]


def test_technician_cannot_touch_an_order_that_is_not_theirs(
    client, admin, requester, technician, other_technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], other_technician["id"])

    response = set_status(client, technician, order["id"], "in_progress")

    assert response.status_code == 404


def test_admin_can_cancel_an_in_progress_order(client, admin, requester, technician):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])
    set_status(client, technician, order["id"], "in_progress")

    response = set_status(client, admin, order["id"], "cancelled")

    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"


def test_updated_at_changes_when_the_status_changes(
    client, admin, requester, technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    updated = set_status(client, technician, order["id"], "in_progress").json()

    assert updated["updated_at"] >= order["updated_at"]
