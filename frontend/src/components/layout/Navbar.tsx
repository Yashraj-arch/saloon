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
  ArrowRight
} from 'lucide-react';
import type { Role, NavSection, AppNotification } from '../../types';
import { useTheme } from '../../context/ThemeContext';

interface NavbarProps {
  currentRole: Role;
  currentUserEmail: string;
  currentSalonName?: string;
  activeSection: NavSection;
  onOpenMobileSidebar: () => void;
  onSelectSection: (section: NavSection) => void;
  onLogout: () => void;
  unreadCount: number;
  recentNotifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkOneRead: (id: number) => void;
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
  onLogout,
  unreadCount,
  recentNotifications,
  onMarkAllRead,
  onMarkOneRead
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
              <span className="text-[10px] text-[var(--text-muted)] font-medium truncate block max-w-[135px] sm:max-w-[220px]">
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
        <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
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
              <div className="fixed sm:absolute right-3 sm:right-0 left-3 sm:left-auto top-16 sm:top-full sm:mt-2 sm:w-80 bg-white dark:bg-[#0c121e] border border-[var(--bento-card-border)] rounded-2xl shadow-2xl p-3.5 z-50">
                <div className="flex items-center justify-between pb-2.5 border-b border-[var(--bento-card-border)]">
                  <div>
                    <h4 className="text-xs font-extrabold text-[var(--text-main)] font-['Outfit']">
                      Live Alerts ({unreadCount} unread)
                    </h4>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkAllRead()}
                      className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto divide-y divide-[var(--bento-card-border)] my-1">
                  {recentNotifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                      No notifications yet.
                    </p>
                  ) : (
                    recentNotifications.slice(0, 5).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.is_read) onMarkOneRead(n.id);
                          setBellOpen(false);
                          if (n.link_tab) {
                            onSelectSection(n.link_tab as NavSection);
                          } else {
                            onSelectSection('notifications');
                          }
                        }}
                        className={`w-full text-left py-2.5 px-2 rounded-xl transition cursor-pointer ${
                          n.is_read ? 'opacity-70 hover:opacity-100' : 'bg-sky-500/5 hover:bg-sky-500/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-main)] line-clamp-1">
                            {n.title}
                          </span>
                          {!n.is_read && (
                            <span className="w-2 h-2 rounded-full bg-sky-500 flex-shrink-0 mt-1" />
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">
                          {n.message}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBellOpen(false);
                    onSelectSection('notifications');
                  }}
                  className="w-full mt-1 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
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
