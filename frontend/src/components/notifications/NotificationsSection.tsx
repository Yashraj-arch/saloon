import React, { useEffect, useState, useCallback } from 'react';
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
  X
} from 'lucide-react';
import type { AppNotification, NavSection, Role } from '../../types';
import { api } from '../../services/api';

interface NotificationsSectionProps {
  role: Role;
  onNavigateSection: (section: NavSection) => void;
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
  onRefreshShellBadges
}) => {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [category, setCategory] = useState<string>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showBroadcast, setShowBroadcast] = useState(false);
  const [broadcast, setBroadcast] = useState({
    target_role: 'ALL' as 'ALL' | 'SALON_OWNER' | 'STAFF',
    priority: 'HIGH' as 'NORMAL' | 'HIGH' | 'URGENT',
    title: '',
    message: ''
  });

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.notifications.list(unreadOnly, category);
      setItems(data);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, category]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: number) => {
    await api.notifications.markRead(id);
    await loadNotifications();
    onRefreshShellBadges?.();
  };

  const handleMarkAll = async () => {
    await api.notifications.markAllRead();
    await loadNotifications();
    onRefreshShellBadges?.();
  };

  const handleSyncReminders = async () => {
    await api.notifications.syncReminders();
    await loadNotifications();
    onRefreshShellBadges?.();
  };

  const handleDelete = async (id: number) => {
    await api.notifications.delete(id);
    await loadNotifications();
    onRefreshShellBadges?.();
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.notifications.create({
      target_role: broadcast.target_role,
      category: 'SYSTEM',
      priority: broadcast.priority,
      title: broadcast.title,
      message: broadcast.message
    });
    setShowBroadcast(false);
    setBroadcast({ target_role: 'ALL', priority: 'HIGH', title: '', message: '' });
    await loadNotifications();
    onRefreshShellBadges?.();
  };

  const categoryIcon = (cat: string) => {
    if (cat === 'BOOKING' || cat === 'REMINDER') return <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    if (cat === 'BILLING') return <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    return <Sparkles className="w-4 h-4 text-amber-500" />;
  };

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
            Real-time appointment reminders, advance booking alerts, POS billing updates, and team announcements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role !== 'SUPER_ADMIN' && (
            <button
              type="button"
              onClick={handleSyncReminders}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/25 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Booking Reminders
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
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-3.5 sm:p-4 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  n.is_read
                    ? 'bg-slate-50/70 dark:bg-white/[0.01] border-[var(--bento-card-border)] opacity-80'
                    : 'bg-sky-500/[0.06] border-sky-500/30 shadow-sm'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white dark:bg-white/5 border border-[var(--bento-card-border)] flex items-center justify-center flex-shrink-0">
                    {categoryIcon(n.category)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!n.is_read && <span className="w-2 h-2 rounded-full bg-sky-500 flex-shrink-0" />}
                      <h3 className="text-xs sm:text-sm font-bold text-[var(--text-main)]">{n.title}</h3>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${PRIORITY_BADGE[n.priority] || PRIORITY_BADGE.NORMAL}`}>
                        {n.priority}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-subtle)]">
                        {n.category}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{n.message}</p>
                    <p className="text-[10px] text-[var(--text-subtle)]">
                      {new Date(n.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center">
                  {n.link_tab && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.is_read) handleMarkRead(n.id);
                        onNavigateSection(n.link_tab as NavSection);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      Open
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-[var(--bento-card-border)] text-[var(--text-main)] text-[11px] font-bold cursor-pointer"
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
            ))}
          </div>
        )}
      </div>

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
