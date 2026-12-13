import React, { useEffect, useState, useCallback } from 'react';
import {
  CalendarClock,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  UserCheck,
  XCircle,
  Calendar,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
  RefreshCw
} from 'lucide-react';
import type {
  PreBooking,
  UpcomingBookingsSummary,
  BookingStylistOption,
  Customer,
  Service,
  BookingStatus,
  Role
} from '../../types';
import { api } from '../../services/api';
import { BentoCard } from '../bento/BentoCard';
import { formatLocalDate } from '../../utils/navigation';

interface PreBookingsSectionProps {
  role: Role;
  focusBookingId?: number | null;
  onClearFocusBooking?: () => void;
  onRefreshShellBadges?: () => void;
  onConvertToPOS?: (booking: PreBooking) => void;
}

const STATUS_BADGE: Record<BookingStatus, string> = {
  PENDING: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
  CONFIRMED: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
  CHECKED_IN: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/30',
  COMPLETED: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  CANCELLED: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
  NO_SHOW: 'bg-slate-500/12 text-slate-600 dark:text-slate-300 border-slate-500/30'
};

export const PreBookingsSection: React.FC<PreBookingsSectionProps> = ({
  role,
  focusBookingId,
  onClearFocusBooking,
  onRefreshShellBadges,
  onConvertToPOS
}) => {
  const [bookings, setBookings] = useState<PreBooking[]>([]);
  const [summary, setSummary] = useState<UpcomingBookingsSummary | null>(null);
  const [stylists, setStylists] = useState<BookingStylistOption[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create Booking Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [customerMode, setCustomerMode] = useState<'existing' | 'walkin'>('existing');
  const [form, setForm] = useState({
    customer_id: '',
    customer_name: '',
    customer_phone: '',
    service_id: '',
    stylist_id: '',
    booking_date: formatLocalDate(new Date(Date.now() + 86400000)),
    booking_time: '11:00',
    advance_paid: 0,
    status: 'CONFIRMED' as 'PENDING' | 'CONFIRMED',
    notes: ''
  });

  // Reschedule Modal
  const [rescheduleTarget, setRescheduleTarget] = useState<PreBooking | null>(null);
  const [rescheduleForm, setRescheduleForm] = useState({
    booking_date: '',
    booking_time: '',
    stylist_id: '',
    advance_paid: 0,
    notes: ''
  });

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [bkList, sumData, styData, custData, srvData] = await Promise.all([
        api.bookings.list({ status: statusFilter, search: searchQuery || undefined }),
        api.bookings.upcomingSummary(),
        api.bookings.stylists(),
        api.customers.list(),
        api.services.list()
      ]);
      setBookings(bkList);
      setSummary(sumData);
      setStylists(styData);
      setCustomers(custData);
      setServices(srvData);

      setForm((prev) => ({
        ...prev,
        customer_id: prev.customer_id || (custData[0] ? String(custData[0].id) : ''),
        service_id: prev.service_id || (srvData[0] ? String(srvData[0].id) : '')
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load bookings';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!focusBookingId) return;
    setStatusFilter('ALL');
    setSearchQuery('');
    const el = document.getElementById(`booking-card-${focusBookingId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusBookingId, bookings.length]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setFeedback(null);
      await api.bookings.create({
        ...(customerMode === 'existing'
          ? { customer_id: Number(form.customer_id) }
          : { customer_name: form.customer_name, customer_phone: form.customer_phone }),
        service_id: Number(form.service_id),
        stylist_id: form.stylist_id ? Number(form.stylist_id) : null,
        booking_date: form.booking_date,
        booking_time: form.booking_time,
        advance_paid: Number(form.advance_paid) || 0,
        status: form.status,
        notes: form.notes || undefined
      });
      setShowNewModal(false);
      setForm((prev) => ({
        ...prev,
        customer_name: '',
        customer_phone: '',
        advance_paid: 0,
        notes: ''
      }));
      setFeedback({ type: 'success', text: 'Advance pre-booking created and notification dispatched.' });
      await loadAll();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create booking' });
    }
  };

  const handleStatusChange = async (bookingId: number, status: BookingStatus) => {
    try {
      setFeedback(null);
      await api.bookings.update(bookingId, { status });
      await loadAll();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update status' });
    }
  };

  const handleSaveReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    try {
      setFeedback(null);
      await api.bookings.update(rescheduleTarget.id, {
        booking_date: rescheduleForm.booking_date,
        booking_time: rescheduleForm.booking_time,
        stylist_id: rescheduleForm.stylist_id ? Number(rescheduleForm.stylist_id) : undefined,
        advance_paid: Number(rescheduleForm.advance_paid),
        notes: rescheduleForm.notes
      });
      setRescheduleTarget(null);
      setFeedback({ type: 'success', text: 'Booking rescheduled successfully.' });
      await loadAll();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Reschedule failed' });
    }
  };

  const handleDelete = async (bookingId: number) => {
    try {
      await api.bookings.delete(bookingId);
      await loadAll();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleWhatsAppReminder = (bk: PreBooking) => {
    const cleanPhone = bk.customer_phone.replace(/[^0-9+]/g, '').replace(/^\+/, '');
    const text = `✨ LUX SALON & SPA ✨\nHello ${bk.customer_name},\nYour advance appointment (${bk.booking_code}) is confirmed!\n\n✂️ Service: ${bk.service_name}\n📅 Date: ${bk.booking_date}\n⏰ Time: ${bk.booking_time}${
      bk.stylist_name ? `\n💇 Stylist: ${bk.stylist_name}` : ''
    }${Number(bk.advance_paid) > 0 ? `\n💳 Advance Paid: ₹${Number(bk.advance_paid).toLocaleString()}` : ''}\n\nWe look forward to welcoming you!`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const todayStr = formatLocalDate();

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <CalendarClock className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--text-main)] font-['Outfit']">
              Advance Pre-Bookings
            </h1>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Reserve future client slots, assign stylists without overlaps, track advances, and check clients into POS.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadAll}
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-[var(--text-muted)] border border-[var(--bento-card-border)] transition cursor-pointer"
            title="Refresh Bookings"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/25 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Book in Advance
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <BentoCard variant="accent" className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">Today's Slots</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-white font-['Outfit']">
              {summary?.today_count ?? 0}
            </span>
            <span className="text-[11px] text-white/80 font-semibold">
              {summary?.checked_in_count ?? 0} Checked In
            </span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Next 7 Days</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 font-['Outfit']">
              {summary?.upcoming_7d_count ?? 0}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Upcoming</span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Confirmed / Pending</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-[var(--text-main)] font-['Outfit']">
              {summary?.confirmed_count ?? 0}
            </span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
              {summary?.pending_count ?? 0} Pending
            </span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Advance Deposits</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-['Outfit']">
              ₹{summary ? Number(summary.total_advance_held).toLocaleString() : '0'}
            </span>
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">Held</span>
          </div>
        </BentoCard>
      </div>

      {/* Filters & Search */}
      <div className="bento-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'CONFIRMED', 'PENDING', 'CHECKED_IN', 'COMPLETED', 'CANCELLED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search client, phone, code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {/* Bookings List */}
        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading pre-bookings...</div>
        ) : bookings.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Sparkles className="w-8 h-8 mx-auto text-sky-500/60" />
            <p className="text-sm font-bold text-[var(--text-main)]">No advance bookings match this filter</p>
            <p className="text-xs text-[var(--text-muted)]">
              Click "Book in Advance" to schedule upcoming client appointments.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {bookings.map((bk) => {
              const isFocused = focusBookingId === bk.id;
              return (
              <div
                key={bk.id}
                id={`booking-card-${bk.id}`}
                className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                  isFocused
                    ? 'bg-sky-500/[0.08] border-sky-500 ring-2 ring-sky-500/40 shadow-lg'
                    : 'bg-slate-50 dark:bg-white/[0.02] border-[var(--bento-card-border)] hover:border-sky-500/40'
                }`}
              >
                <div className="space-y-2">
                  {isFocused && (
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-sky-500/20">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-300">
                        Opened from Notification
                      </span>
                      {onClearFocusBooking && (
                        <button
                          type="button"
                          onClick={onClearFocusBooking}
                          className="text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                        >
                          Clear highlight
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                          {bk.booking_code}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_BADGE[bk.status]}`}>
                          {bk.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="text-sm font-extrabold text-[var(--text-main)] mt-1.5 truncate">
                        {bk.customer_name}
                      </h3>
                      <p className="text-[11px] font-mono text-[var(--text-muted)]">{bk.customer_phone}</p>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <span className="text-xs font-extrabold text-[var(--text-main)] block">
                        ₹{Number(bk.estimated_price).toLocaleString()}
                      </span>
                      {Number(bk.advance_paid) > 0 && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          Adv: ₹{Number(bk.advance_paid).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/50 border border-[var(--bento-card-border)] space-y-1 text-xs">
                    <div className="font-bold text-[var(--text-main)] flex items-center justify-between gap-2">
                      <span className="truncate">{bk.service_name}</span>
                      <span className="text-[10px] text-[var(--text-muted)] font-normal flex-shrink-0">
                        {bk.duration_minutes} mins
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
                        <Calendar className="w-3 h-3" />
                        {bk.booking_date}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-main)]">
                        <Clock className="w-3 h-3" />
                        {bk.booking_time}
                      </span>
                      {bk.stylist_name && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-emerald-500" />
                          {bk.stylist_name}
                        </span>
                      )}
                    </div>
                    {bk.notes && (
                      <p className="text-[11px] text-[var(--text-muted)] italic pt-1 border-t border-[var(--bento-card-border)]">
                        "{bk.notes}"
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-[var(--bento-card-border)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {bk.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(bk.id, 'CONFIRMED')}
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Confirm
                      </button>
                    )}
                    {(bk.status === 'PENDING' || bk.status === 'CONFIRMED') && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(bk.id, 'CHECKED_IN')}
                        className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <UserCheck className="w-3 h-3" />
                        Check In
                      </button>
                    )}
                    {role === 'STAFF' &&
                      onConvertToPOS &&
                      bk.status !== 'COMPLETED' &&
                      bk.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => onConvertToPOS(bk)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          Checkout POS
                        </button>
                      )}
                    {bk.status !== 'COMPLETED' && bk.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(bk);
                          setRescheduleForm({
                            booking_date: bk.booking_date,
                            booking_time: bk.booking_time,
                            stylist_id: bk.stylist_id ? String(bk.stylist_id) : '',
                            advance_paid: Number(bk.advance_paid),
                            notes: bk.notes || ''
                          });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-[var(--text-main)] text-[11px] font-bold cursor-pointer"
                      >
                        Reschedule
                      </button>
                    )}
                    {bk.status !== 'COMPLETED' && bk.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(bk.id, 'CANCELLED')}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3 h-3" />
                        Cancel
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleWhatsAppReminder(bk)}
                      title="Send WhatsApp Reminder"
                      className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 transition cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(bk.id)}
                      title="Delete Booking"
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {/* Create Advance Booking Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--bento-card-border)]">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
                  New Advance Pre-Booking
                </h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Schedule an upcoming appointment & trigger live alert.
                </p>
              </div>
              <button type="button" onClick={() => setShowNewModal(false)} className="p-1.5 text-[var(--text-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              {/* Existing vs New Walk-In Toggle */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
                <button
                  type="button"
                  onClick={() => setCustomerMode('existing')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    customerMode === 'existing' ? 'bg-sky-600 text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Existing Client
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('walkin')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    customerMode === 'walkin' ? 'bg-sky-600 text-white' : 'text-[var(--text-muted)]'
                  }`}
                >
                  Phone / Quick Guest
                </button>
              </div>

              {customerMode === 'existing' ? (
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Client *</label>
                  <select
                    required
                    value={form.customer_id}
                    onChange={(e) => setForm({ ...form, customer_id: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-muted)]">Guest Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ananya Deshmukh"
                      value={form.customer_name}
                      onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--text-muted)]">Phone Number *</label>
                    <input
                      type="text"
                      required
                      placeholder="+91 98765 43210"
                      value={form.customer_phone}
                      onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Service *</label>
                  <select
                    required
                    value={form.service_id}
                    onChange={(e) => setForm({ ...form, service_id: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} (₹{Number(s.base_price)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Preferred Stylist</label>
                  <select
                    value={form.stylist_id}
                    onChange={(e) => setForm({ ...form, stylist_id: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  >
                    <option value="">Any Available Specialist</option>
                    {stylists.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Booking Date *</label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={form.booking_date}
                    onChange={(e) => setForm({ ...form, booking_date: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Time Slot *</label>
                  <input
                    type="time"
                    required
                    value={form.booking_time}
                    onChange={(e) => setForm({ ...form, booking_time: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Advance Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.advance_paid}
                    onChange={(e) => setForm({ ...form, advance_paid: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Initial Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as 'PENDING' | 'CONFIRMED' })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  >
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="PENDING">Pending Confirmation</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Booking Notes</label>
                <textarea
                  rows={2}
                  placeholder="Special formula requests, bridal trial instructions..."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--bento-card-border)]">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-xs font-bold text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md shadow-sky-600/25 transition cursor-pointer"
                >
                  Confirm Pre-Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
              Reschedule {rescheduleTarget.booking_code}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {rescheduleTarget.customer_name} • {rescheduleTarget.service_name}
            </p>

            <form onSubmit={handleSaveReschedule} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">New Date *</label>
                  <input
                    type="date"
                    required
                    min={todayStr}
                    value={rescheduleForm.booking_date}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, booking_date: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">New Time *</label>
                  <input
                    type="time"
                    required
                    value={rescheduleForm.booking_time}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, booking_time: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Stylist</label>
                  <select
                    value={rescheduleForm.stylist_id}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, stylist_id: e.target.value })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  >
                    <option value="">Keep Unassigned</option>
                    {stylists.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.full_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Advance Paid (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={rescheduleForm.advance_paid}
                    onChange={(e) => setRescheduleForm({ ...rescheduleForm, advance_paid: Number(e.target.value) })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Notes</label>
                <textarea
                  rows={2}
                  value={rescheduleForm.notes}
                  onChange={(e) => setRescheduleForm({ ...rescheduleForm, notes: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--bento-card-border)]">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 text-xs font-bold text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
