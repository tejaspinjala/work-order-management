def test_register_creates_a_requester(client):
    response = client.post(
        "/auth/register",
        json={
            "email": "new@test.com",
            "password": "pass123",
            "full_name": "New Person",
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body["email"] == "new@test.com"
    assert body["full_name"] == "New Person"
    assert body["role"] == "requester"
    assert "id" in body
    assert "hashed_password" not in body


def test_register_with_a_taken_email_returns_400(client):
    payload = {"email": "dupe@test.com", "password": "pass123", "full_name": "Dupe"}
    first = client.post("/auth/register", json=payload)
    assert first.status_code == 201

    second = client.post("/auth/register", json=payload)
    assert second.status_code == 400
    assert "already registered" in second.json()["detail"]


def test_login_returns_a_token(client, requester):
    response = client.post(
        "/auth/login", json={"email": "requester@test.com", "password": "pass123"}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]


def test_login_with_the_wrong_password_returns_401(client, requester):
    response = client.post(
        "/auth/login", json={"email": "requester@test.com", "password": "wrong"}
    )

    assert response.status_code == 401


def test_login_with_an_unknown_email_returns_401(client):
    response = client.post(
        "/auth/login", json={"email": "nobody@test.com", "password": "pass123"}
    )

    assert response.status_code == 401


def test_me_returns_the_logged_in_user(client, requester):
    response = client.get("/auth/me", headers=requester["headers"])

    assert response.status_code == 200
    assert response.json()["email"] == "requester@test.com"
    assert response.json()["id"] == requester["id"]


def test_me_without_a_token_returns_401(client):
    response = client.get("/auth/me")

    assert response.status_code == 401


def test_me_with_a_garbage_token_returns_401(client):
    response = client.get(
        "/auth/me", headers={"Authorization": "Bearer not-a-real-token"}
    )

    assert response.status_code == 401
