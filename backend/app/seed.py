from sqlalchemy import select

from app.auth import hash_password
from app.database import SessionLocal
from app.models import Role, User

DEMO_USERS = [
    {
        "email": "admin@demo.com",
        "password": "admin123",
        "full_name": "Demo Admin",
        "role": Role.admin,
    },
    {
        "email": "tech1@demo.com",
        "password": "tech123",
        "full_name": "Taylor Technician",
        "role": Role.technician,
    },
    {
        "email": "tech2@demo.com",
        "password": "tech123",
        "full_name": "Tessa Technician",
        "role": Role.technician,
    },
    {
        "email": "alice@demo.com",
        "password": "alice123",
        "full_name": "Alice Requester",
        "role": Role.requester,
    },
]


def seed_demo_users() -> None:
    """Create the demo accounts. Safe to run on every startup: any email that
    already exists is skipped."""
    db = SessionLocal()
    try:
        for demo_user in DEMO_USERS:
            existing = db.scalar(select(User).where(User.email == demo_user["email"]))
            if existing is not None:
                continue

            db.add(
                User(
                    email=demo_user["email"],
                    hashed_password=hash_password(demo_user["password"]),
                    full_name=demo_user["full_name"],
                    role=demo_user["role"],
                )
            )
        db.commit()
    finally:
        db.close()
