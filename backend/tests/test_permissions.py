def create_order(client, user, title="Broken printer", priority="medium"):
    """Small helper: create a work order as the given user and return its body."""
    response = client.post(
        "/work-orders",
        json={"title": title, "description": "Please fix", "priority": priority},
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
    return response.json()


# ---------- visibility ----------


def test_requester_only_sees_their_own_orders(client, requester, other_requester):
    mine = create_order(client, requester, title="Mine")
    create_order(client, other_requester, title="Theirs")

    response = client.get("/work-orders", headers=requester["headers"])

    assert response.status_code == 200
    orders = response.json()
    assert [order["id"] for order in orders] == [mine["id"]]


def test_requester_getting_someone_elses_order_returns_404(
    client, requester, other_requester
):
    theirs = create_order(client, other_requester, title="Theirs")

    response = client.get(
        f"/work-orders/{theirs['id']}", headers=requester["headers"]
    )

    assert response.status_code == 404


def test_technician_only_sees_assigned_orders(
    client, admin, requester, technician, other_technician
):
    assigned = create_order(client, requester, title="Assigned")
    create_order(client, requester, title="Unassigned")
    other = create_order(client, requester, title="Someone else's job")
    assign(client, admin, assigned["id"], technician["id"])
    assign(client, admin, other["id"], other_technician["id"])

    response = client.get("/work-orders", headers=technician["headers"])

    assert response.status_code == 200
    assert [order["id"] for order in response.json()] == [assigned["id"]]


def test_admin_sees_every_order(client, admin, requester, other_requester):
    first = create_order(client, requester, title="First")
    second = create_order(client, other_requester, title="Second")

    response = client.get("/work-orders", headers=admin["headers"])

    assert response.status_code == 200
    ids = {order["id"] for order in response.json()}
    assert ids == {first["id"], second["id"]}


def test_list_can_be_filtered_by_status_and_priority(client, requester):
    high = create_order(client, requester, title="High", priority="high")
    create_order(client, requester, title="Low", priority="low")

    response = client.get(
        "/work-orders?status=open&priority=high", headers=requester["headers"]
    )

    assert response.status_code == 200
    assert [order["id"] for order in response.json()] == [high["id"]]


# ---------- creating ----------


def test_technician_cannot_create_an_order(client, technician):
    response = client.post(
        "/work-orders",
        json={"title": "Nope", "description": "", "priority": "low"},
        headers=technician["headers"],
    )

    assert response.status_code == 403


def test_admin_can_create_an_order(client, admin):
    order = create_order(client, admin, title="Admin order")

    assert order["created_by"]["id"] == admin["id"]
    assert order["status"] == "open"
    assert order["assigned_to"] is None


# ---------- assigning ----------


def test_admin_can_assign_a_technician(client, admin, requester, technician):
    order = create_order(client, requester)

    updated = assign(client, admin, order["id"], technician["id"])

    assert updated["assigned_to"]["id"] == technician["id"]


def test_admin_can_unassign_by_passing_null(client, admin, requester, technician):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    response = client.patch(
        f"/work-orders/{order['id']}/assign",
        json={"assigned_to_id": None},
        headers=admin["headers"],
    )

    assert response.status_code == 200
    assert response.json()["assigned_to"] is None


def test_assigning_a_non_technician_returns_400(client, admin, requester):
    order = create_order(client, requester)

    response = client.patch(
        f"/work-orders/{order['id']}/assign",
        json={"assigned_to_id": requester["id"]},
        headers=admin["headers"],
    )

    assert response.status_code == 400


def test_non_admin_cannot_assign(client, admin, requester, technician):
    order = create_order(client, requester)

    response = client.patch(
        f"/work-orders/{order['id']}/assign",
        json={"assigned_to_id": technician["id"]},
        headers=requester["headers"],
    )

    assert response.status_code == 403


# ---------- user administration ----------


def test_non_admin_cannot_list_users(client, requester):
    response = client.get("/users", headers=requester["headers"])

    assert response.status_code == 403


def test_non_admin_cannot_change_a_role(client, requester, technician):
    response = client.patch(
        f"/users/{technician['id']}/role",
        json={"role": "admin"},
        headers=requester["headers"],
    )

    assert response.status_code == 403


def test_admin_can_list_users_and_technicians(client, admin, requester, technician):
    users = client.get("/users", headers=admin["headers"])
    technicians = client.get("/users/technicians", headers=admin["headers"])

    assert users.status_code == 200
    assert len(users.json()) == 3
    assert technicians.status_code == 200
    assert [user["id"] for user in technicians.json()] == [technician["id"]]


def test_admin_can_change_a_role(client, admin, requester):
    response = client.patch(
        f"/users/{requester['id']}/role",
        json={"role": "technician"},
        headers=admin["headers"],
    )

    assert response.status_code == 200
    assert response.json()["role"] == "technician"


# ---------- comments ----------


def test_requester_can_comment_on_their_own_order(client, requester):
    order = create_order(client, requester)

    response = client.post(
        f"/work-orders/{order['id']}/comments",
        json={"body": "Any update?"},
        headers=requester["headers"],
    )

    assert response.status_code == 201
    assert response.json()["body"] == "Any update?"
    assert response.json()["author"]["id"] == requester["id"]


def test_technician_can_comment_on_an_assigned_order(
    client, admin, requester, technician
):
    order = create_order(client, requester)
    assign(client, admin, order["id"], technician["id"])

    response = client.post(
        f"/work-orders/{order['id']}/comments",
        json={"body": "On my way"},
        headers=technician["headers"],
    )

    assert response.status_code == 201


def test_requester_cannot_comment_on_someone_elses_order(
    client, requester, other_requester
):
    theirs = create_order(client, other_requester)

    response = client.post(
        f"/work-orders/{theirs['id']}/comments",
        json={"body": "Sneaky"},
        headers=requester["headers"],
    )

    assert response.status_code == 404


def test_listing_comments_follows_the_same_visibility_rule(
    client, requester, other_requester
):
    theirs = create_order(client, other_requester)
    client.post(
        f"/work-orders/{theirs['id']}/comments",
        json={"body": "Owner note"},
        headers=other_requester["headers"],
    )

    owner_view = client.get(
        f"/work-orders/{theirs['id']}/comments", headers=other_requester["headers"]
    )
    outsider_view = client.get(
        f"/work-orders/{theirs['id']}/comments", headers=requester["headers"]
    )

    assert owner_view.status_code == 200
    assert len(owner_view.json()) == 1
    assert outsider_view.status_code == 404
