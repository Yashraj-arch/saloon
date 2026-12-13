import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Bell,
  CheckCheck,
  Sparkles,
  CalendarClock,
  Receipt,
  Megaphone,
  Trash2,
  ArrowRight,
  RefreshCw,
  X,
  Clock,
  UserCheck,
  Calendar
} from 'lucide-react';
import type { AppNotification, NavSection, Role, PreBooking } from '../../types';
import { api } from '../../services/api';
import { BentoCard } from '../bento/BentoCard';
import { resolveNotificationDestination, formatRelativeTime } from '../../utils/navigation';

interface NotificationsSectionProps {
  role: Role;
  onNavigateSection: (section: NavSection) => void;
  onOpenNotificationTarget?: (notif: AppNotification) => void;
  initialNotificationId?: number | null;
  onClearInitialNotification?: () => void;
  onRefreshShellBadges?: () => void;
}

const PRIORITY_BADGE: Record<string, string> = {
  URGENT: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  HIGH: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  NORMAL: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  LOW: 'bg-slate-500/10 text-[var(--text-muted)] border-[var(--bento-card-border)]'
};

export const NotificationsSection: React.FC<NotificationsSectionProps> = ({
  role,
  onNavigateSection,
  onOpenNotificationTarget,
  initialNotificationId,
  onClearInitialNotification,
  onRefreshShellBadges
}) => {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [category, setCategory] = useState<string>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Notification Reader Detail Modal + linked booking preview
  const [selectedNotif, setSelectedNotif] = useState<AppNotification | null>(null);
  const [linkedBooking, setLinkedBooking] = useState<PreBooking | null>(null);
  const [loadingBooking, setLoadingBooking] = useState(false);

  // Broadcast Modal
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcast, setBroadcast] = useState({
    target_role: 'ALL' as 'ALL' | 'SALON_OWNER' | 'STAFF',
    priority: 'HIGH' as 'NORMAL' | 'HIGH' | 'URGENT',
    link_tab: '',
    title: '',
    message: ''
  });

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.notifications.list(unreadOnly, category);
      setItems(data);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load notifications.'
      });
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, category]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Open a notification neatly in the Detail Modal (e.g., when clicked from Navbar bell)
  const openDetailModal = useCallback(
    async (notif: AppNotification) => {
      setSelectedNotif(notif);
      setLinkedBooking(null);

      if (!notif.is_read) {
        try {
          await api.notifications.markRead(notif.id);
          setItems((prev) => prev.map((it) => (it.id === notif.id ? { ...it, is_read: true } : it)));
          setSelectedNotif((prev) => (prev && prev.id === notif.id ? { ...prev, is_read: true } : prev));
          onRefreshShellBadges?.();
        } catch (err) {
          console.error('Mark read failed:', err);
        }
      }

      if (notif.related_booking_id && role !== 'SUPER_ADMIN') {
        try {
          setLoadingBooking(true);
          const bookings = await api.bookings.list();
          const match = bookings.find((b) => b.id === notif.related_booking_id) || null;
          setLinkedBooking(match);
        } catch (err) {
          console.error('Linked booking lookup failed:', err);
        } finally {
          setLoadingBooking(false);
        }
      }
    },
    [role, onRefreshShellBadges]
  );

  // Automatically open notification if passed via Navbar bell inspection
  useEffect(() => {
    if (!initialNotificationId || items.length === 0) return;
    const target = items.find((it) => it.id === initialNotificationId);
    if (target) {
      openDetailModal(target);
      onClearInitialNotification?.();
    }
  }, [initialNotificationId, items, openDetailModal, onClearInitialNotification]);

  const handleMarkRead = async (id: number) => {
    try {
      await api.notifications.markRead(id);
      await loadNotifications();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update status.' });
    }
  };

  const handleMarkAll = async () => {
    try {
      await api.notifications.markAllRead();
      setFeedback({ type: 'success', text: 'All notifications marked as read.' });
      await loadNotifications();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to mark all as read.' });
    }
  };

  const handleSyncReminders = async () => {
    try {
      setSyncing(true);
      const created = await api.notifications.syncReminders();
      setFeedback({
        type: 'success',
        text:
          created.length > 0
            ? `Synced ${created.length} new appointment reminder${created.length > 1 ? 's' : ''}.`
            : 'All upcoming appointment reminders are already up to date.'
      });
      await loadNotifications();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to sync reminders.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.notifications.delete(id);
      if (selectedNotif?.id === id) setSelectedNotif(null);
      await loadNotifications();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to dismiss notification.' });
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.notifications.create({
        target_role: broadcast.target_role,
        category: 'SYSTEM',
        priority: broadcast.priority,
        link_tab: broadcast.link_tab || undefined,
        title: broadcast.title,
        message: broadcast.message
      });
      setShowBroadcast(false);
      setBroadcast({ target_role: 'ALL', priority: 'HIGH', link_tab: '', title: '', message: '' });
      setFeedback({ type: 'success', text: 'Team alert broadcasted successfully.' });
      await loadNotifications();
      onRefreshShellBadges?.();
    } catch (err: unknown) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to send broadcast.' });
    }
  };

  const handleRedirectFromNotification = async (n: AppNotification) => {
    if (!n.is_read) {
      await handleMarkRead(n.id);
    }
    setSelectedNotif(null);
    if (onOpenNotificationTarget) {
      onOpenNotificationTarget(n);
    } else {
      const dest = resolveNotificationDestination(role, n.link_tab, n.category);
      onNavigateSection(dest.section);
    }
  };

  const categoryIcon = (cat: string) => {
    if (cat === 'BOOKING' || cat === 'REMINDER') {
      return <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    }
    if (cat === 'BILLING') {
      return <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    }
    return <Sparkles className="w-4 h-4 text-amber-500" />;
  };

  const stats = useMemo(() => {
    const unread = items.filter((n) => !n.is_read).length;
    const bookings = items.filter((n) => n.category === 'BOOKING' || n.category === 'REMINDER').length;
    const billing = items.filter((n) => n.category === 'BILLING').length;
    return { total: items.length, unread, bookings, billing };
  }, [items]);

  const broadcastLinkOptions =
    role === 'SUPER_ADMIN'
      ? [
          { value: '', label: 'Stay in Notifications Center' },
          { value: 'salons', label: 'Tenant Salons Registry' },
          { value: 'rules', label: 'Operating Rules' }
        ]
      : [
          { value: '', label: 'Stay in Notifications Center' },
          { value: 'bookings', label: 'Advance Pre-Bookings' },
          { value: 'overview', label: 'Analytics / Front Desk Overview' },
          { value: 'services', label: 'Services Catalog' },
          { value: 'staff', label: 'Staff & Payroll' },
          { value: 'expenses', label: 'Expenses & P&L' }
        ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20">
              <Bell className="w-5 h-5" />
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--text-main)] font-['Outfit']">
              Notifications Center
            </h1>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Click any alert to inspect full details cleanly or jump directly to the linked workspace page.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role !== 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={handleSyncReminders}
              disabled={syncing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/25 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Reminders'}
            </button>
          )}
          <button
            type="button"
            onClick={handleMarkAll}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-[var(--text-main)] border border-[var(--bento-card-border)] text-xs font-bold transition cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
            Mark All Read
          </button>
          {(role === 'SALON_OWNER' || role === 'SUPER_ADMIN') && (
            <button
              type="button"
              onClick={() => setShowBroadcast(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-600/25 transition cursor-pointer"
            >
              <Megaphone className="w-3.5 h-3.5" />
              Broadcast Alert
            </button>
          )}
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

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <BentoCard variant="accent" className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">Unread Alerts</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-white font-['Outfit']">{stats.unread}</span>
            <span className="text-[11px] text-white/80 font-semibold">Pending Review</span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Bookings & Reminders</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-sky-600 dark:text-sky-400 font-['Outfit']">
              {stats.bookings}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Schedule</span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">POS & Billing</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 font-['Outfit']">
              {stats.billing}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">Invoices</span>
          </div>
        </BentoCard>

        <BentoCard className="p-4 sm:p-5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Filtered Feed</span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl sm:text-3xl font-black text-[var(--text-main)] font-['Outfit']">
              {stats.total}
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">{category}</span>
          </div>
        </BentoCard>
      </div>

      {/* Filters & List Card */}
      <div className="bento-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--bento-card-border)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'BOOKING', 'REMINDER', 'BILLING', 'SYSTEM'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                  category === cat
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-muted)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded accent-sky-600"
            />
            Unread only
          </label>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center space-y-1.5">
            <Bell className="w-8 h-8 mx-auto text-sky-500/50" />
            <p className="text-sm font-bold text-[var(--text-main)]">All caught up!</p>
            <p className="text-xs text-[var(--text-muted)]">No notifications in this category right now.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((n) => {
              const dest = resolveNotificationDestination(role, n.link_tab, n.category);
              return (
                <div
                  key={n.id}
                  onClick={() => openDetailModal(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openDetailModal(n);
                    }
                  }}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                    n.is_read
                      ? 'bg-slate-50/70 dark:bg-white/[0.01] border-[var(--bento-card-border)] hover:border-sky-500/35 opacity-85 hover:opacity-100'
                      : 'bg-sky-500/[0.06] border-sky-500/30 hover:border-sky-500/60 shadow-sm'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-white/5 border border-[var(--bento-card-border)] flex items-center justify-center flex-shrink-0 mt-0.5">
                      {categoryIcon(n.category)}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!n.is_read && <span className="w-2 h-2 rounded-full bg-sky-500 flex-shrink-0" />}
                        <h3 className="text-xs sm:text-sm font-bold text-[var(--text-main)]">{n.title}</h3>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            PRIORITY_BADGE[n.priority] || PRIORITY_BADGE.NORMAL
                          }`}
                        >
                          {n.priority}
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-subtle)]">{n.category}</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">{n.message}</p>
                      <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-[var(--text-subtle)]">
                        <span>{formatRelativeTime(n.created_at)}</span>
                        <span>•</span>
                        <span>{new Date(n.created_at).toLocaleString()}</span>
                        {dest.section !== 'notifications' && (
                          <>
                            <span>•</span>
                            <span className="text-sky-600 dark:text-sky-400 font-semibold">
                              Links to {dest.label}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {dest.section !== 'notifications' && (
                      <button
                        type="button"
                        onClick={() => handleRedirectFromNotification(n)}
                        className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
                      >
                        Go to {dest.label.split(' ')[0]}
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-[var(--bento-card-border)] text-[var(--text-main)] text-[11px] font-bold cursor-pointer hover:border-sky-500/40"
                      >
                        Mark Read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      title="Dismiss notification"
                      className="p-1.5 rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Neat Notification Detail Reader Modal */}
      {selectedNotif && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-lg bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--bento-card-border)]">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center flex-shrink-0">
                  {categoryIcon(selectedNotif.category)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        PRIORITY_BADGE[selectedNotif.priority] || PRIORITY_BADGE.NORMAL
                      }`}
                    >
                      {selectedNotif.priority}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 text-[var(--text-muted)]">
                      {selectedNotif.category}
                    </span>
                    <span className="text-[10px] text-[var(--text-subtle)]">
                      Audience: {selectedNotif.target_role}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-[var(--text-main)] font-['Outfit'] mt-1.5 leading-snug">
                    {selectedNotif.title}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {new Date(selectedNotif.created_at).toLocaleString()} ({formatRelativeTime(selectedNotif.created_at)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotif(null)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Full Notification Body */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-[var(--bento-card-border)]">
              <p className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed whitespace-pre-line">
                {selectedNotif.message}
              </p>
            </div>

            {/* Linked Pre-Booking Preview Card (if applicable) */}
            {selectedNotif.related_booking_id && role !== 'SUPER_ADMIN' && (
              <div className="p-4 rounded-2xl bg-sky-500/[0.06] border border-sky-500/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    Linked Appointment Details
                  </span>
                  {linkedBooking && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg bg-sky-600 text-white">
                      {linkedBooking.booking_code}
                    </span>
                  )}
                </div>

                {loadingBooking ? (
                  <p className="text-xs text-[var(--text-muted)]">Loading appointment details...</p>
                ) : linkedBooking ? (
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-[var(--text-main)]">{linkedBooking.customer_name}</strong>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {linkedBooking.customer_phone}
                      </span>
                    </div>
                    <p className="text-[var(--text-muted)] font-semibold">{linkedBooking.service_name}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 font-semibold">
                        <Calendar className="w-3 h-3" />
                        {linkedBooking.booking_date}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-main)]">
                        <Clock className="w-3 h-3" />
                        {linkedBooking.booking_time}
                      </span>
                      {linkedBooking.stylist_name && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-emerald-500" />
                          {linkedBooking.stylist_name}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    This booking record was archived or removed.
                  </p>
                )}
              </div>
            )}

            {/* Footer Redirect & Actions */}
            {(() => {
              const dest = resolveNotificationDestination(
                role,
                selectedNotif.link_tab,
                selectedNotif.category
              );
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--bento-card-border)]">
                  <button
                    type="button"
                    onClick={() => handleDelete(selectedNotif.id)}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Dismiss Alert
                  </button>

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setSelectedNotif(null)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                    >
                      Close
                    </button>
                    {dest.section !== 'notifications' && (
                      <button
                        type="button"
                        onClick={() => handleRedirectFromNotification(selectedNotif)}
                        className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-md shadow-sky-600/25 flex items-center gap-1.5 cursor-pointer"
                      >
                        Go to {dest.label}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Broadcast Modal */}
      {showBroadcast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--bento-card-border)]">
              <h3 className="text-lg font-bold text-[var(--text-main)] font-['Outfit']">
                Broadcast Team Notification
              </h3>
              <button type="button" onClick={() => setShowBroadcast(false)} className="p-1 text-[var(--text-muted)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendBroadcast} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Audience</label>
                  <select
                    value={broadcast.target_role}
                    onChange={(e) => setBroadcast({ ...broadcast, target_role: e.target.value as 'ALL' | 'SALON_OWNER' | 'STAFF' })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none"
                  >
                    <option value="ALL">Everyone in Salon</option>
                    <option value="STAFF">Stylists & Front Desk</option>
                    <option value="SALON_OWNER">Salon Owners</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Priority</label>
                  <select
                    value={broadcast.priority}
                    onChange={(e) => setBroadcast({ ...broadcast, priority: e.target.value as 'NORMAL' | 'HIGH' | 'URGENT' })}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none"
                  >
                    <option value="NORMAL">Normal</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Action Redirect Page</label>
                <select
                  value={broadcast.link_tab}
                  onChange={(e) => setBroadcast({ ...broadcast, link_tab: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-[#131b2e] border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none"
                >
                  {broadcastLinkOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Weekend Bridal Rush Prep"
                  value={broadcast.title}
                  onChange={(e) => setBroadcast({ ...broadcast, title: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--text-muted)]">Message *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Write announcement details..."
                  value={broadcast.message}
                  onChange={(e) => setBroadcast({ ...broadcast, message: e.target.value })}
                  className="w-full mt-1 px-3 py-2 bg-slate-50 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--bento-card-border)]">
                <button type="button" onClick={() => setShowBroadcast(false)} className="px-4 py-2 text-xs font-bold text-[var(--text-muted)] cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-md cursor-pointer">
                  Send Alert
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
