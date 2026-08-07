from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.models import Role, User
from app.schemas import RoleUpdate, UserOut

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
def list_users(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Every account. Admin only."""
    return list(db.scalars(select(User).order_by(User.id)))


# Declared before /{user_id} routes so "technicians" is not read as an id.
@router.get("/technicians", response_model=list[UserOut])
def list_technicians(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Accounts that work orders can be assigned to. Admin only."""
    query = select(User).where(User.role == Role.technician).order_by(User.id)
    return list(db.scalars(query))


@router.patch("/{user_id}/role", response_model=UserOut)
def update_user_role(
    user_id: int,
    payload: RoleUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Change someone's role. Admin only."""
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    user.role = payload.role
    db.commit()
    db.refresh(user)
    return user
