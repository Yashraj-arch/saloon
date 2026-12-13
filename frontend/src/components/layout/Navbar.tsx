import React, { useState, useRef, useEffect } from 'react';
import {
  Shield,
  Sparkles,
  Scissors,
  Crown,
  LogOut,
  Sun,
  Moon,
  Menu,
  Bell,
  CheckCheck,
  ArrowRight,
  CalendarClock,
  Receipt
} from 'lucide-react';
import type { Role, NavSection, AppNotification } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { resolveNotificationDestination, formatRelativeTime } from '../../utils/navigation';

interface NavbarProps {
  currentRole: Role;
  currentUserEmail: string;
  currentSalonName?: string;
  activeSection: NavSection;
  onOpenMobileSidebar: () => void;
  onSelectSection: (section: NavSection) => void;
  onInspectNotification: (notif: AppNotification) => void;
  onOpenNotificationTarget: (notif: AppNotification) => void;
  onLogout: () => void;
  unreadCount: number;
  recentNotifications: AppNotification[];
  onMarkAllRead: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Analytics & Revenue Calendar',
  pos: 'Live POS Checkout',
  bookings: 'Advance Pre-Bookings',
  notifications: 'Notifications Center',
  services: 'Services & Add-Ons',
  staff: 'Staff & Payroll',
  customers: 'Customer CRM',
  history: 'Recent Invoices',
  expenses: 'Expenses & True P&L',
  audit: 'Deletion Audit Vault',
  salons: 'Tenant Salons Registry',
  rules: 'Rules & Governance'
};

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  currentUserEmail,
  currentSalonName,
  activeSection,
  onOpenMobileSidebar,
  onSelectSection,
  onInspectNotification,
  onOpenNotificationTarget,
  onLogout,
  unreadCount,
  recentNotifications,
  onMarkAllRead
}) => {
  const { theme, toggleTheme } = useTheme();
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const renderRoleBadge = () => {
    if (currentRole === 'SUPER_ADMIN') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-bold">
          <Shield className="w-3.5 h-3.5 text-amber-500" />
          Super Admin
        </span>
      );
    }
    if (currentRole === 'SALON_OWNER') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 text-xs font-bold">
          <Crown className="w-3.5 h-3.5 text-sky-500" />
          Owner
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-bold">
        <Scissors className="w-3.5 h-3.5 text-emerald-500" />
        Staff
      </span>
    );
  };

  const renderCategoryIcon = (cat: string) => {
    if (cat === 'BOOKING' || cat === 'REMINDER') {
      return <CalendarClock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />;
    }
    if (cat === 'BILLING') {
      return <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
    }
    return <Sparkles className="w-3.5 h-3.5 text-amber-500" />;
  };

  return (
    <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-[var(--nav-bg)] border-b border-[var(--bento-card-border)] transition-colors duration-300">
      <div className="px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        {/* Left: Mobile Sidebar Toggle + Brand / Current Section */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 rounded-xl bg-sky-500/10 dark:bg-white/5 hover:bg-sky-500/20 text-[var(--text-main)] border border-[var(--bento-card-border)] transition cursor-pointer flex-shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 lg:hidden min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-sky-500 to-blue-600 p-0.5 flex-shrink-0">
              <div className="w-full h-full bg-[var(--bento-bg)] rounded-[10px] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </div>
            </div>
            <div className="min-w-0">
              <span className="text-base font-black tracking-tight text-[var(--text-main)] font-['Outfit'] block leading-none">
                Lux
              </span>
              <span className="text-[10px] text-[var(--text-muted)] font-medium truncate block max-w-[145px] sm:max-w-[240px]">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-3 min-w-0">
            <h2 className="text-base font-extrabold text-[var(--text-main)] font-['Outfit'] truncate">
              {SECTION_LABELS[activeSection]}
            </h2>
            {currentRole !== 'SUPER_ADMIN' && currentSalonName && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 font-semibold truncate max-w-[220px]">
                {currentSalonName}
              </span>
            )}
          </div>
        </div>

        {/* Right: Role Badge + Notification Bell + Theme + Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          <div className="hidden sm:block">{renderRoleBadge()}</div>

          {/* Notification Bell Popover */}
          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              aria-label="Notifications"
              className="relative p-2.5 rounded-xl bg-sky-500/10 dark:bg-white/5 hover:bg-sky-500/20 dark:hover:bg-white/10 text-sky-700 dark:text-sky-300 border border-[var(--bento-card-border)] transition cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-[68px] sm:top-full sm:mt-2 sm:w-96 bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-2xl shadow-2xl p-3.5 z-50">
                <div className="flex items-center justify-between pb-2.5 border-b border-[var(--bento-card-border)]">
                  <div>
                    <h4 className="text-xs font-extrabold text-[var(--text-main)] font-['Outfit']">
                      Notifications ({unreadCount} unread)
                    </h4>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Tap an alert to inspect or jump straight to its page
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkAllRead()}
                      className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer flex-shrink-0"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto space-y-1.5 my-2 pr-0.5">
                  {recentNotifications.length === 0 ? (
                    <div className="py-7 text-center space-y-1">
                      <Bell className="w-6 h-6 mx-auto text-sky-500/50" />
                      <p className="text-xs font-semibold text-[var(--text-main)]">All caught up!</p>
                      <p className="text-[11px] text-[var(--text-muted)]">No notifications right now.</p>
                    </div>
                  ) : (
                    recentNotifications.slice(0, 5).map((n) => {
                      const dest = resolveNotificationDestination(currentRole, n.link_tab, n.category);
                      return (
                        <div
                          key={n.id}
                          className={`p-2.5 rounded-xl border transition ${
                            n.is_read
                              ? 'bg-slate-50/70 dark:bg-white/[0.02] border-[var(--bento-card-border)] opacity-80 hover:opacity-100'
                              : 'bg-sky-500/[0.07] border-sky-500/25 shadow-xs'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-white dark:bg-white/5 border border-[var(--bento-card-border)] flex items-center justify-center flex-shrink-0 mt-0.5">
                              {renderCategoryIcon(n.category)}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setBellOpen(false);
                                onInspectNotification(n);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[var(--text-main)] truncate">
                                  {n.title}
                                </span>
                                <span className="text-[10px] text-[var(--text-subtle)] flex-shrink-0">
                                  {formatRelativeTime(n.created_at)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5 leading-snug">
                                {n.message}
                              </p>
                            </button>
                          </div>

                          <div className="mt-2 pt-1.5 border-t border-[var(--bento-card-border)]/70 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setBellOpen(false);
                                onInspectNotification(n);
                              }}
                              className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                            >
                              View details
                            </button>

                            {dest.section !== 'notifications' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setBellOpen(false);
                                  onOpenNotificationTarget(n);
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-600/12 hover:bg-sky-600 text-sky-700 dark:text-sky-300 hover:text-white text-[10px] font-bold transition cursor-pointer"
                              >
                                Go to {dest.label}
                                <ArrowRight className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBellOpen(false);
                    onSelectSection('notifications');
                  }}
                  className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-sm"
                >
                  Open Notifications Center
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="p-2.5 rounded-xl bg-sky-500/10 dark:bg-white/5 hover:bg-sky-500/20 dark:hover:bg-white/10 text-sky-700 dark:text-sky-300 border border-[var(--bento-card-border)] transition cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-sky-700" />
            )}
          </button>

          <div className="text-right hidden md:block">
            <p className="text-xs font-bold text-[var(--text-main)] leading-tight max-w-[160px] truncate">
              {currentUserEmail}
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Log Out"
            className="p-2.5 rounded-xl bg-sky-500/5 dark:bg-white/5 hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-300 border border-[var(--bento-card-border)] hover:border-rose-500/30 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
