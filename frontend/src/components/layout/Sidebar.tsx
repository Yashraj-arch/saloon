import React from 'react';
import {
  LayoutDashboard,
  CalendarClock,
  Bell,
  Sparkles,
  Scissors,
  Users,
  Receipt,
  Wallet,
  ShieldCheck,
  BookOpen,
  Building2,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  X,
  Crown,
  Shield,
  LogOut
} from 'lucide-react';
import type { NavSection, Role } from '../../types';

export interface SidebarItem {
  id: NavSection;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  group: string;
}

interface SidebarProps {
  currentRole: Role;
  currentUserEmail: string;
  currentSalonName?: string;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onLogout: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unreadNotifications: number;
  upcomingBookingsCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentRole,
  currentUserEmail,
  currentSalonName,
  activeSection,
  onSelectSection,
  onLogout,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  unreadNotifications,
  upcomingBookingsCount
}) => {
  const getItems = (): SidebarItem[] => {
    if (currentRole === 'SUPER_ADMIN') {
      return [
        { id: 'salons', label: 'Tenant Salons', icon: <Building2 className="w-4 h-4" />, group: 'Platform' },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: <Bell className="w-4 h-4" />,
          badge: unreadNotifications,
          group: 'Platform'
        },
        { id: 'rules', label: 'Operating Rules', icon: <BookOpen className="w-4 h-4" />, group: 'Governance' }
      ];
    }

    if (currentRole === 'SALON_OWNER') {
      return [
        { id: 'overview', label: 'Analytics & Calendar', icon: <LayoutDashboard className="w-4 h-4" />, group: 'Command' },
        {
          id: 'bookings',
          label: 'Advance Pre-Bookings',
          icon: <CalendarClock className="w-4 h-4" />,
          badge: upcomingBookingsCount,
          group: 'Operations'
        },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: <Bell className="w-4 h-4" />,
          badge: unreadNotifications,
          group: 'Operations'
        },
        { id: 'services', label: 'Services Catalog', icon: <Scissors className="w-4 h-4" />, group: 'Management' },
        { id: 'staff', label: 'Staff & Payroll', icon: <Users className="w-4 h-4" />, group: 'Management' },
        { id: 'expenses', label: 'Expenses & P&L', icon: <Wallet className="w-4 h-4" />, group: 'Finance' },
        { id: 'audit', label: 'Deletion Audit Vault', icon: <ShieldCheck className="w-4 h-4" />, group: 'Governance' },
        { id: 'rules', label: 'Operating Rules', icon: <BookOpen className="w-4 h-4" />, group: 'Governance' }
      ];
    }

    return [
      { id: 'pos', label: 'Live POS Checkout', icon: <ShoppingBag className="w-4 h-4" />, group: 'Front Desk' },
      {
        id: 'bookings',
        label: 'Advance Pre-Bookings',
        icon: <CalendarClock className="w-4 h-4" />,
        badge: upcomingBookingsCount,
        group: 'Front Desk'
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: <Bell className="w-4 h-4" />,
        badge: unreadNotifications,
        group: 'Front Desk'
      },
      { id: 'customers', label: 'Customer CRM', icon: <Users className="w-4 h-4" />, group: 'Records' },
      { id: 'history', label: 'Recent Invoices', icon: <Receipt className="w-4 h-4" />, group: 'Records' }
    ];
  };

  const items = getItems();
  const groups = Array.from(new Set(items.map((i) => i.group)));

  const roleMeta =
    currentRole === 'SUPER_ADMIN'
      ? { label: 'Super Admin', icon: <Shield className="w-3.5 h-3.5 text-amber-500" />, cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25' }
      : currentRole === 'SALON_OWNER'
      ? { label: 'Salon Owner', icon: <Crown className="w-3.5 h-3.5 text-sky-500" />, cls: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25' }
      : { label: 'Staff Stylist', icon: <Scissors className="w-3.5 h-3.5 text-emerald-500" />, cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25' };

  const handleSelect = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full justify-between p-3.5">
      <div className="space-y-4 overflow-y-auto pr-0.5">
        {/* Brand Header inside Sidebar */}
        <div className="flex items-center justify-between px-1.5 pt-1 pb-3 border-b border-[var(--bento-card-border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-sky-500 to-blue-600 p-0.5 shadow-md shadow-sky-500/20 flex-shrink-0">
              <div className="w-full h-full bg-[var(--bento-bg)] rounded-[14px] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </div>
            </div>
            {(!collapsed || isMobileDrawer) && (
              <div className="min-w-0">
                <span className="text-lg font-black tracking-tight text-[var(--text-main)] font-['Outfit'] block leading-none">
                  Lux CRM
                </span>
                <span className="text-[11px] text-sky-700 dark:text-sky-300/80 font-medium truncate block mt-0.5">
                  {currentRole === 'SUPER_ADMIN' ? 'SaaS Control Plane' : currentSalonName || 'Salon Workspace'}
                </span>
              </div>
            )}
          </div>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:flex p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-sky-500/15 text-[var(--text-muted)] hover:text-[var(--text-main)] transition cursor-pointer"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Grouped Navigation Items */}
        <nav className="space-y-4">
          {groups.map((grp) => (
            <div key={grp} className="space-y-1">
              {(!collapsed || isMobileDrawer) && (
                <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-subtle)]">
                  {grp}
                </p>
              )}
              {items
                .filter((item) => item.group === grp)
                .map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelect(item.id)}
                      title={collapsed && !isMobileDrawer ? item.label : undefined}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-bold transition cursor-pointer ${
                        isActive
                          ? 'bg-sky-600 text-white shadow-md shadow-sky-600/25'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-sky-500/8 dark:hover:bg-white/5'
                      } ${collapsed && !isMobileDrawer ? 'justify-center px-2' : ''}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="flex-shrink-0">{item.icon}</span>
                        {(!collapsed || isMobileDrawer) && (
                          <span className="truncate">{item.label}</span>
                        )}
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none flex-shrink-0 ${
                            isActive
                              ? 'bg-white/25 text-white'
                              : item.id === 'notifications'
                              ? 'bg-rose-500 text-white'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
      </div>

      {/* Footer Account Card */}
      <div className="pt-3 border-t border-[var(--bento-card-border)] space-y-2.5">
        {(!collapsed || isMobileDrawer) && (
          <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-[var(--bento-card-border)] space-y-1.5">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${roleMeta.cls}`}>
              {roleMeta.icon}
              {roleMeta.label}
            </span>
            <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">
              {currentUserEmail}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onLogout();
          }}
          className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-300 bg-rose-500/8 hover:bg-rose-500/15 border border-rose-500/20 transition cursor-pointer ${
            collapsed && !isMobileDrawer ? 'justify-center px-2' : 'justify-center'
          }`}
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          {(!collapsed || isMobileDrawer) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex flex-col flex-shrink-0 sticky top-0 h-screen bg-[var(--nav-bg)] backdrop-blur-xl border-r border-[var(--bento-card-border)] transition-all duration-300 z-30 ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[84vw] h-full bg-[var(--bento-bg)] border-r border-[var(--bento-card-border)] shadow-2xl z-10">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};
