from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Comment, Priority, Role, Status, User, WorkOrder
from app.schemas import (
    AssignUpdate,
    CommentCreate,
    CommentOut,
    StatusUpdate,
    WorkOrderCreate,
    WorkOrderOut,
)

router = APIRouter(prefix="/work-orders", tags=["work-orders"])

# Which statuses a work order is allowed to move to from its current status.
ALLOWED_TRANSITIONS = {
    Status.open: {Status.in_progress, Status.cancelled},
    Status.in_progress: {Status.completed, Status.cancelled},
    Status.completed: set(),
    Status.cancelled: set(),
}


def can_view(user: User, work_order: WorkOrder) -> bool:
    """Admins see everything, technicians see what is assigned to them, and
    requesters see what they created."""
    if user.role == Role.admin:
        return True
    if user.role == Role.technician:
        return work_order.assigned_to_id == user.id
    return work_order.created_by_id == user.id


def get_visible_work_order(work_order_id: int, user: User, db: Session) -> WorkOrder:
    """Load a work order the user is allowed to see. A hidden order returns 404
    rather than 403 so we do not leak that it exists."""
    work_order = db.get(WorkOrder, work_order_id)
    if work_order is None or not can_view(user, work_order):
        raise HTTPException(
            status_code=404,
            detail="Work order not found",
        )
    return work_order


def check_role_can_set_status(user: User, work_order: WorkOrder, new_status: Status):
    """Role rules that sit on top of ALLOWED_TRANSITIONS."""
    if user.role == Role.admin:
        return

    if user.role == Role.technician:
        if new_status == Status.cancelled:
            raise HTTPException(
                status_code=403,
                detail="Technicians cannot cancel work orders",
            )
        return

    # Requesters may only cancel their own work order, and only while it is open.
    if not (work_order.status == Status.open and new_status == Status.cancelled):
        raise HTTPException(
            status_code=403,
            detail="Requesters can only cancel their own open work orders",
        )


@router.get("", response_model=list[WorkOrderOut])
def list_work_orders(
    status: Status | None = None,
    priority: Priority | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List the work orders visible to the caller, newest first."""
    query = select(WorkOrder)

    if current_user.role == Role.technician:
        query = query.where(WorkOrder.assigned_to_id == current_user.id)
    elif current_user.role == Role.requester:
        query = query.where(WorkOrder.created_by_id == current_user.id)

    if status is not None:
        query = query.where(WorkOrder.status == status)
    if priority is not None:
        query = query.where(WorkOrder.priority == priority)

    query = query.order_by(WorkOrder.created_at.desc(), WorkOrder.id.desc())
    return list(db.scalars(query))


@router.post("", response_model=WorkOrderOut, status_code=201)
def create_work_order(
    payload: WorkOrderCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Requesters and admins can open a new work order."""
    if current_user.role == Role.technician:
        raise HTTPException(
            status_code=403,
            detail="Technicians cannot create work orders",
        )

    work_order = WorkOrder(
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        status=Status.open,
        created_by_id=current_user.id,
    )
    db.add(work_order)
    db.commit()
    db.refresh(work_order)
    return work_order


@router.get("/{work_order_id}", response_model=WorkOrderOut)
def get_work_order(
    work_order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_visible_work_order(work_order_id, current_user, db)


@router.patch("/{work_order_id}/status", response_model=WorkOrderOut)
def update_status(
    work_order_id: int,
    payload: StatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Move a work order to a new status. Checks run in this order:
    404 if not visible, 403 if the role may not do it, 400 if the transition
    itself is not allowed."""
    work_order = get_visible_work_order(work_order_id, current_user, db)

    check_role_can_set_status(current_user, work_order, payload.status)

    if payload.status not in ALLOWED_TRANSITIONS[work_order.status]:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Cannot change status from '{work_order.status.value}' "
                f"to '{payload.status.value}'"
            ),
        )

    work_order.status = payload.status
    db.commit()
    db.refresh(work_order)
    return work_order


@router.patch("/{work_order_id}/assign", response_model=WorkOrderOut)
def assign_work_order(
    work_order_id: int,
    payload: AssignUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Admins assign a work order to a technician, or pass null to unassign."""
    if current_user.role != Role.admin:
        raise HTTPException(status_code=403, detail="Admin access required")

    work_order = get_visible_work_order(work_order_id, current_user, db)

    if payload.assigned_to_id is not None:
        technician = db.get(User, payload.assigned_to_id)
        if technician is None or technician.role != Role.technician:
            raise HTTPException(
                status_code=400,
                detail="Work orders can only be assigned to a technician",
            )

    work_order.assigned_to_id = payload.assigned_to_id
    db.commit()
    db.refresh(work_order)
    return work_order


@router.get("/{work_order_id}/comments", response_model=list[CommentOut])
def list_comments(
    work_order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    work_order = get_visible_work_order(work_order_id, current_user, db)
    query = (
        select(Comment)
        .where(Comment.work_order_id == work_order.id)
        .order_by(Comment.created_at, Comment.id)
    )
    return list(db.scalars(query))


@router.post("/{work_order_id}/comments", response_model=CommentOut, status_code=201)
def create_comment(
    work_order_id: int,
    payload: CommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Anyone who can see the work order can comment on it."""
    work_order = get_visible_work_order(work_order_id, current_user, db)

    comment = Comment(
        work_order_id=work_order.id,
        author_id=current_user.id,
        body=payload.body,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment
