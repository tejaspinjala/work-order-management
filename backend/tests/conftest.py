import os

# The app reads DATABASE_URL when it is imported, so point it at an in-memory
# database before importing anything from app. This keeps the startup
# create_all() away from the real ./data file. The tests themselves talk to the
# separate engine built below.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["RUN_SEED"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Role, User  # noqa: E402

# StaticPool makes every connection reuse the same in-memory database, so the
# test client and the test itself see the same data.
engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


@pytest.fixture
def db():
    """A fresh, empty database for each test."""
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client(db):
    """TestClient wired to the test database."""

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def create_user(client, email, password, full_name, role, db):
    """Register a user through the API, promote it if needed, and return
    {"id", "email", "headers"} where headers carry the Bearer token."""
    response = client.post(
        "/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert response.status_code == 201, response.text
    user_id = response.json()["id"]

    if role != Role.requester:
        user = db.get(User, user_id)
        user.role = role
        db.commit()

    login = client.post("/auth/login", json={"email": email, "password": password})
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]

    return {
        "id": user_id,
        "email": email,
        "headers": {"Authorization": f"Bearer {token}"},
    }


@pytest.fixture
def admin(client, db):
    return create_user(
        client, "admin@test.com", "admin123", "Test Admin", Role.admin, db
    )


@pytest.fixture
def requester(client, db):
    return create_user(
        client, "requester@test.com", "pass123", "Rita Requester", Role.requester, db
    )


@pytest.fixture
def other_requester(client, db):
    return create_user(
        client, "other@test.com", "pass123", "Otto Requester", Role.requester, db
    )


@pytest.fixture
def technician(client, db):
    return create_user(
        client, "tech@test.com", "pass123", "Tina Technician", Role.technician, db
    )


@pytest.fixture
def other_technician(client, db):
    return create_user(
        client, "tech2@test.com", "pass123", "Tom Technician", Role.technician, db
    )
