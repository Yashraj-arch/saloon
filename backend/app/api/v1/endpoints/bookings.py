import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, or_

from app.core.database import get_db
from app.core.security_middleware import sanitize_input
from app.models import PreBooking, Customer, Service, User, Notification
from app.schemas import (
    PreBookingCreate,
    PreBookingUpdate,
    PreBookingResponse,
    BookingStylistOption,
    UpcomingBookingsSummary,
)
from app.api.deps import require_staff_or_owner

router = APIRouter(prefix="/bookings", tags=["Advance Pre-Bookings"])


def _generate_booking_code() -> str:
    today_part = datetime.now(timezone.utc).strftime("%Y%m%d")
    return f"BK-{today_part}-{uuid.uuid4().hex[:4].upper()}"


def _to_minutes(hhmm: str) -> int:
    hh, mm = hhmm.split(":")
    return int(hh) * 60 + int(mm)


@router.get("/stylists", response_model=List[BookingStylistOption])
async def list_booking_stylists(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    """
    Safe non-financial stylist list accessible to Staff and Owner for booking assignment.
    """
    stmt = (
        select(User)
        .where(
            User.tenant_id == current_user.tenant_id,
            User.is_active == True,
            User.role.in_(["STAFF", "SALON_OWNER"]),
        )
        .order_by(User.full_name.asc())
    )
    res = await db.execute(stmt)
    return res.scalars().all()


@router.get("/upcoming-summary", response_model=UpcomingBookingsSummary)
async def get_upcoming_summary(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    today = date.today()
    horizon = today + timedelta(days=7)
    active_statuses = ["PENDING", "CONFIRMED", "CHECKED_IN"]

    stmt = (
        select(PreBooking)
        .where(
            PreBooking.tenant_id == current_user.tenant_id,
            PreBooking.booking_date >= today,
            PreBooking.status.in_(active_statuses),
        )
        .order_by(PreBooking.booking_date.asc(), PreBooking.booking_time.asc())
    )
    res = await db.execute(stmt)
    rows = res.scalars().all()

    today_count = sum(1 for r in rows if r.booking_date == today)
    upcoming_7d_count = sum(1 for r in rows if today <= r.booking_date <= horizon)
    pending_count = sum(1 for r in rows if r.status == "PENDING")
    confirmed_count = sum(1 for r in rows if r.status == "CONFIRMED")
    checked_in_count = sum(1 for r in rows if r.status == "CHECKED_IN")
    total_advance = sum((Decimal(str(r.advance_paid or 0)) for r in rows), Decimal("0.00"))

    return UpcomingBookingsSummary(
        today_count=today_count,
        upcoming_7d_count=upcoming_7d_count,
        pending_count=pending_count,
        confirmed_count=confirmed_count,
        checked_in_count=checked_in_count,
        total_advance_held=total_advance,
        next_bookings=rows[:5],
    )


@router.get("/", response_model=List[PreBookingResponse])
async def list_pre_bookings(
    status_filter: Optional[str] = Query(None, alias="status"),
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    stylist_id: Optional[int] = None,
    search: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    conditions = [PreBooking.tenant_id == current_user.tenant_id]

    if status_filter and status_filter.upper() != "ALL":
        conditions.append(PreBooking.status == status_filter.upper())
    if date_from:
        conditions.append(PreBooking.booking_date >= date_from)
    if date_to:
        conditions.append(PreBooking.booking_date <= date_to)
    if stylist_id:
        conditions.append(PreBooking.stylist_id == stylist_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        conditions.append(
            or_(
                PreBooking.customer_name.ilike(term),
                PreBooking.customer_phone.ilike(term),
                PreBooking.booking_code.ilike(term),
                PreBooking.service_name.ilike(term),
            )
        )

    stmt = (
        select(PreBooking)
        .where(and_(*conditions))
        .order_by(PreBooking.booking_date.asc(), PreBooking.booking_time.asc(), PreBooking.id.desc())
    )
    res = await db.execute(stmt)
    return res.scalars().all()


@router.post("/", response_model=PreBookingResponse, status_code=status.HTTP_201_CREATED)
async def create_pre_booking(
    payload: PreBookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    tenant_id = current_user.tenant_id

    if payload.booking_date < date.today():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Advance booking date cannot be in the past.",
        )

    # 1. Resolve Customer (existing customer_id OR provided name + phone)
    customer_id = payload.customer_id
    cust_name = sanitize_input(payload.customer_name.strip()) if payload.customer_name else None
    cust_phone = sanitize_input(payload.customer_phone.strip()) if payload.customer_phone else None

    if customer_id:
        c_res = await db.execute(
            select(Customer).where(
                Customer.id == customer_id,
                Customer.tenant_id == tenant_id,
                Customer.is_deleted == False,
            )
        )
        cust = c_res.scalar_one_or_none()
        if not cust:
            raise HTTPException(status_code=404, detail="Selected customer not found in this salon")
        cust_name = cust.full_name
        cust_phone = cust.phone
    else:
        if not cust_name or not cust_phone:
            raise HTTPException(
                status_code=400,
                detail="Either customer_id or both customer_name and customer_phone are required",
            )
        # Auto-match existing non-deleted customer by phone if present
        match_res = await db.execute(
            select(Customer).where(
                Customer.tenant_id == tenant_id,
                Customer.phone == cust_phone,
                Customer.is_deleted == False,
            )
        )
        matched = match_res.scalar_one_or_none()
        if matched:
            customer_id = matched.id

    # 2. Verify Service in Tenant
    s_res = await db.execute(
        select(Service).where(
            Service.id == payload.service_id,
            Service.tenant_id == tenant_id,
            Service.is_active == True,
        )
    )
    service = s_res.scalar_one_or_none()
    if not service:
        raise HTTPException(status_code=404, detail="Active service not found in this salon")

    # 3. Verify Stylist & Check Slot Overlap if Assigned
    stylist_name = None
    if payload.stylist_id:
        u_res = await db.execute(
            select(User).where(
                User.id == payload.stylist_id,
                User.tenant_id == tenant_id,
                User.is_active == True,
            )
        )
        stylist = u_res.scalar_one_or_none()
        if not stylist:
            raise HTTPException(status_code=404, detail="Assigned stylist not found in this salon")
        stylist_name = stylist.full_name

        new_start = _to_minutes(payload.booking_time)
        new_end = new_start + (service.duration_minutes or 30)
        slot_res = await db.execute(
            select(PreBooking).where(
                PreBooking.tenant_id == tenant_id,
                PreBooking.stylist_id == stylist.id,
                PreBooking.booking_date == payload.booking_date,
                PreBooking.status.in_(["PENDING", "CONFIRMED", "CHECKED_IN"]),
            )
        )
        for existing in slot_res.scalars().all():
            ex_start = _to_minutes(existing.booking_time)
            ex_end = ex_start + (existing.duration_minutes or 30)
            if ex_start < new_end and new_start < ex_end:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Stylist {stylist_name} already has booking {existing.booking_code} at {existing.booking_time}.",
                )

    booking = PreBooking(
        tenant_id=tenant_id,
        booking_code=_generate_booking_code(),
        customer_id=customer_id,
        customer_name=cust_name,
        customer_phone=cust_phone,
        service_id=service.id,
        service_name=service.name,
        stylist_id=payload.stylist_id,
        stylist_name=stylist_name,
        booking_date=payload.booking_date,
        booking_time=payload.booking_time,
        duration_minutes=service.duration_minutes or 45,
        estimated_price=service.base_price,
        advance_paid=payload.advance_paid,
        status=payload.status.upper(),
        notes=sanitize_input(payload.notes),
        created_by_user_id=current_user.id,
    )
    db.add(booking)
    await db.flush()

    # Automatically emit notification to Salon Owner & Staff
    notif = Notification(
        tenant_id=tenant_id,
        target_role="ALL",
        category="BOOKING",
        priority="HIGH" if payload.booking_date == date.today() else "NORMAL",
        title=f"Advance Booking: {cust_name}",
        message=(
            f"{service.name} scheduled for {payload.booking_date.isoformat()} at {payload.booking_time}"
            + (f" with {stylist_name}" if stylist_name else "")
            + (f" (Advance ₹{payload.advance_paid})" if payload.advance_paid > 0 else "")
        ),
        link_tab="bookings",
        related_booking_id=booking.id,
    )
    db.add(notif)
    await db.commit()
    await db.refresh(booking)
    return booking


@router.patch("/{booking_id}", response_model=PreBookingResponse)
async def update_pre_booking(
    booking_id: int,
    payload: PreBookingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    tenant_id = current_user.tenant_id
    res = await db.execute(
        select(PreBooking).where(
            PreBooking.id == booking_id,
            PreBooking.tenant_id == tenant_id,
        )
    )
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    old_status = booking.status
    target_date = payload.booking_date or booking.booking_date
    target_time = payload.booking_time or booking.booking_time
    target_stylist_id = payload.stylist_id if payload.stylist_id is not None else booking.stylist_id

    if payload.stylist_id is not None:
        u_res = await db.execute(
            select(User).where(
                User.id == payload.stylist_id,
                User.tenant_id == tenant_id,
                User.is_active == True,
            )
        )
        stylist = u_res.scalar_one_or_none()
        if not stylist:
            raise HTTPException(status_code=404, detail="Assigned stylist not found")
        booking.stylist_id = stylist.id
        booking.stylist_name = stylist.full_name

    if payload.booking_date is not None:
        booking.booking_date = payload.booking_date
    if payload.booking_time is not None:
        booking.booking_time = payload.booking_time

    # Check stylist overlap if active status & date/time/stylist changed
    next_status = payload.status.upper() if payload.status else booking.status
    if target_stylist_id and next_status in ("PENDING", "CONFIRMED", "CHECKED_IN") and (
        payload.booking_date or payload.booking_time or payload.stylist_id
    ):
        new_start = _to_minutes(target_time)
        new_end = new_start + (booking.duration_minutes or 30)
        slot_res = await db.execute(
            select(PreBooking).where(
                PreBooking.tenant_id == tenant_id,
                PreBooking.stylist_id == target_stylist_id,
                PreBooking.booking_date == target_date,
                PreBooking.id != booking.id,
                PreBooking.status.in_(["PENDING", "CONFIRMED", "CHECKED_IN"]),
            )
        )
        for existing in slot_res.scalars().all():
            ex_start = _to_minutes(existing.booking_time)
            ex_end = ex_start + (existing.duration_minutes or 30)
            if ex_start < new_end and new_start < ex_end:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Slot conflict with existing booking {existing.booking_code} at {existing.booking_time}.",
                )

    if payload.advance_paid is not None:
        booking.advance_paid = payload.advance_paid
    if payload.status is not None:
        booking.status = next_status
    if payload.notes is not None:
        booking.notes = sanitize_input(payload.notes)

    # Emit notification on meaningful status transition or reschedule
    if payload.status and next_status != old_status:
        notif = Notification(
            tenant_id=tenant_id,
            target_role="ALL",
            category="BOOKING",
            priority="HIGH" if next_status in ("CHECKED_IN", "CANCELLED") else "NORMAL",
            title=f"Booking {next_status.replace('_', ' ').title()}: {booking.customer_name}",
            message=f"{booking.booking_code} ({booking.service_name}) on {booking.booking_date} at {booking.booking_time} is now {next_status.replace('_', ' ')}.",
            link_tab="bookings",
            related_booking_id=booking.id,
        )
        db.add(notif)
    elif payload.booking_date or payload.booking_time:
        notif = Notification(
            tenant_id=tenant_id,
            target_role="ALL",
            category="BOOKING",
            priority="NORMAL",
            title=f"Booking Rescheduled: {booking.customer_name}",
            message=f"{booking.booking_code} moved to {booking.booking_date} at {booking.booking_time}.",
            link_tab="bookings",
            related_booking_id=booking.id,
        )
        db.add(notif)

    await db.commit()
    await db.refresh(booking)
    return booking


@router.delete("/{booking_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_pre_booking(
    booking_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_staff_or_owner),
):
    res = await db.execute(
        select(PreBooking).where(
            PreBooking.id == booking_id,
            PreBooking.tenant_id == current_user.tenant_id,
        )
    )
    booking = res.scalar_one_or_none()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    await db.delete(booking)
    await db.commit()
    return None
