from datetime import date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_, func, update

from app.core.database import get_db
from app.core.security_middleware import sanitize_input
from app.models import Notification, PreBooking, User
from app.schemas import (
    NotificationCreate,
    NotificationResponse,
    NotificationUnreadCount,
)
from app.api.deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["Notifications Center"])


def _scope_conditions(user: User):
    if user.role == "SUPER_ADMIN":
        return [
            or_(Notification.tenant_id.is_(None), Notification.target_role == "SUPER_ADMIN"),
            Notification.target_role.in_(["ALL", "SUPER_ADMIN"]),
        ]
    return [
        Notification.tenant_id == user.tenant_id,
        Notification.target_role.in_(["ALL", user.role]),
    ]


@router.get("/", response_model=List[NotificationResponse])
async def list_notifications(
    unread_only: bool = False,
    category: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = _scope_conditions(current_user)
    if unread_only:
        conditions.append(Notification.is_read == False)
    if category and category.upper() != "ALL":
        conditions.append(Notification.category == category.upper())

    stmt = (
        select(Notification)
        .where(and_(*conditions))
        .order_by(Notification.is_read.asc(), Notification.created_at.desc(), Notification.id.desc())
        .limit(limit)
    )
    res = await db.execute(stmt)
    return res.scalars().all()


@router.get("/unread-count", response_model=NotificationUnreadCount)
async def get_unread_count(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = _scope_conditions(current_user) + [Notification.is_read == False]
    stmt = select(func.count(Notification.id)).where(and_(*conditions))
    res = await db.execute(stmt)
    return NotificationUnreadCount(unread_count=int(res.scalar() or 0))


@router.post("/sync-reminders", response_model=List[NotificationResponse])
async def sync_upcoming_booking_reminders(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Scans today's and tomorrow's active pre-bookings for this tenant and creates
    reminder notifications if not already generated.
    """
    if current_user.role == "SUPER_ADMIN" or not current_user.tenant_id:
        return []

    today = date.today()
    tomorrow = today + timedelta(days=1)

    bookings_res = await db.execute(
        select(PreBooking).where(
            PreBooking.tenant_id == current_user.tenant_id,
            PreBooking.booking_date.in_([today, tomorrow]),
            PreBooking.status.in_(["PENDING", "CONFIRMED"]),
        )
    )
    upcoming = bookings_res.scalars().all()
    if not upcoming:
        return []

    existing_res = await db.execute(
        select(Notification.related_booking_id).where(
            Notification.tenant_id == current_user.tenant_id,
            Notification.category == "REMINDER",
            Notification.related_booking_id.isnot(None),
        )
    )
    already_reminded = {row[0] for row in existing_res.all()}

    created = []
    for bk in upcoming:
        if bk.id in already_reminded:
            continue
        when_label = "Today" if bk.booking_date == today else "Tomorrow"
        n = Notification(
            tenant_id=current_user.tenant_id,
            target_role="ALL",
            category="REMINDER",
            priority="URGENT" if bk.booking_date == today else "HIGH",
            title=f"{when_label} Appointment: {bk.customer_name}",
            message=f"{bk.service_name} at {bk.booking_time} ({bk.booking_code})"
            + (f" • Stylist: {bk.stylist_name}" if bk.stylist_name else ""),
            link_tab="bookings",
            related_booking_id=bk.id,
        )
        db.add(n)
        created.append(n)

    if created:
        await db.commit()
        for n in created:
            await db.refresh(n)

    return created


@router.post("/", response_model=NotificationResponse, status_code=status.HTTP_201_CREATED)
async def create_notification(
    payload: NotificationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role not in ("SALON_OWNER", "SUPER_ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Salon Owner or Super Admin can broadcast notifications.",
        )

    tenant_id = None if current_user.role == "SUPER_ADMIN" else current_user.tenant_id
    clean_link = payload.link_tab.strip().lower() if payload.link_tab and payload.link_tab.strip() else None
    notif = Notification(
        tenant_id=tenant_id,
        target_role=payload.target_role.upper(),
        category=payload.category.upper(),
        priority=payload.priority.upper(),
        title=sanitize_input(payload.title.strip()),
        message=sanitize_input(payload.message.strip()),
        link_tab=sanitize_input(clean_link) if clean_link else None,
    )
    db.add(notif)
    await db.commit()
    await db.refresh(notif)
    return notif


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = _scope_conditions(current_user) + [Notification.id == notification_id]
    res = await db.execute(select(Notification).where(and_(*conditions)))
    notif = res.scalar_one_or_none()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    notif.is_read = True
    await db.commit()
    await db.refresh(notif)
    return notif


@router.post("/mark-all-read")
async def mark_all_notifications_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = _scope_conditions(current_user) + [Notification.is_read == False]
    await db.execute(
        update(Notification).where(and_(*conditions)).values(is_read=True)
    )
    await db.commit()
    return {"status": "ok"}


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_notification(
    notification_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conditions = _scope_conditions(current_user) + [Notification.id == notification_id]
    res = await db.execute(select(Notification).where(and_(*conditions)))
    notif = res.scalar_one_or_none()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    await db.delete(notif)
    await db.commit()
    return None
