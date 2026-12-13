import React, { useState, useEffect, useCallback } from 'react';
import type { Role, NavSection, AppNotification } from './types';
import { api } from './services/api';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { SuperAdminDashboard } from './pages/SuperAdminDashboard';
import { SalonOwnerDashboard } from './pages/SalonOwnerDashboard';
import { StaffPOSDashboard } from './pages/StaffPOSDashboard';
import { RulesPage } from './pages/RulesPage';
import { PublicVerifyInvoicePage } from './pages/PublicVerifyInvoicePage';
import { ThemeProvider } from './context/ThemeContext';
import { Sparkles, Shield, Crown, Scissors, ArrowRight } from 'lucide-react';
import { resolveNotificationDestination } from './utils/navigation';

const getDefaultSectionForRole = (role: Role): NavSection => {
  if (role === 'SUPER_ADMIN') return 'salons';
  if (role === 'SALON_OWNER') return 'overview';
  return 'pos';
};

const AppContent: React.FC = () => {
  const [token, setToken] = useState<string | null>(localStorage.getItem('access_token'));
  const [currentRole, setCurrentRole] = useState<Role>('SALON_OWNER');
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('owner@luxeaura.com');
  const [currentSalonName, setCurrentSalonName] = useState<string | undefined>('Luxe Aura Hair & Spa');
  const [activeSection, setActiveSection] = useState<NavSection>('overview');

  // Responsive Sidebar state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Live Notification & Pre-Booking Shell Badges + Deep-Link Target State
  const [unreadCount, setUnreadCount] = useState(0);
  const [upcomingBookingsCount, setUpcomingBookingsCount] = useState(0);
  const [recentNotifications, setRecentNotifications] = useState<AppNotification[]>([]);
  const [inspectNotificationId, setInspectNotificationId] = useState<number | null>(null);
  const [focusBookingId, setFocusBookingId] = useState<number | null>(null);

  // Check if navigating directly to verify an invoice via QR link (?invoice=...)
  const [verifyInvoiceNumber, setVerifyInvoiceNumber] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invoice');
  });

  // Manual login modal state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState<boolean>(false);

  const refreshShellBadges = useCallback(async (roleOverride?: Role) => {
    const activeToken = localStorage.getItem('access_token');
    if (!activeToken) return;
    const targetRole = roleOverride || currentRole;
    try {
      const [cntRes, notifList] = await Promise.all([
        api.notifications.unreadCount(),
        api.notifications.list(false)
      ]);
      setUnreadCount(cntRes.unread_count);
      setRecentNotifications(notifList.slice(0, 6));

      if (targetRole !== 'SUPER_ADMIN') {
        const bkSum = await api.bookings.upcomingSummary();
        setUpcomingBookingsCount(bkSum.upcoming_7d_count);
      } else {
        setUpcomingBookingsCount(0);
      }
    } catch (err) {
      console.warn('Shell badge refresh skipped:', err);
    }
  }, [currentRole]);

  // Login handler
  const performLogin = async (email: string, pass: string) => {
    try {
      setLoggingIn(true);
      setLoginError(null);
      const res = await api.login(email, pass);
      localStorage.setItem('access_token', res.access_token);
      setToken(res.access_token);
      setCurrentRole(res.role);
      setCurrentUserEmail(res.email);
      setCurrentSalonName(res.salon_name);
      setActiveSection(getDefaultSectionForRole(res.role));
      if (res.role !== 'SUPER_ADMIN') {
        api.notifications.syncReminders().catch(() => {});
      }
      await refreshShellBadges(res.role);
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Login failed. Please verify credentials.';
      setLoginError(errorMsg);
    } finally {
      setLoggingIn(false);
    }
  };

  // Switch persona conveniently
  const handleSwitchPersona = async (role: Role) => {
    if (role === 'SUPER_ADMIN') {
      await performLogin('superadmin', 'superadmin');
    } else if (role === 'SALON_OWNER') {
      await performLogin('owner', 'owner');
    } else if (role === 'STAFF') {
      await performLogin('staff', 'staff');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    setToken(null);
    setUnreadCount(0);
    setUpcomingBookingsCount(0);
    setRecentNotifications([]);
  };

  // Initial auto-login to Demo Salon Owner for immediate presentation
  useEffect(() => {
    const initApp = async () => {
      try {
        await performLogin('owner', 'owner');
      } catch (e) {
        console.warn('Backend may still be starting up, waiting for user login...', e);
      }
    };
    initApp();
  }, []);

  // Refresh badges periodically when logged in
  useEffect(() => {
    if (!token) return;
    const timer = setInterval(() => {
      refreshShellBadges();
    }, 30000);
    return () => clearInterval(timer);
  }, [token, refreshShellBadges]);

  // Sanitize activeSection whenever role changes
  useEffect(() => {
    const resolved = resolveNotificationDestination(currentRole, activeSection);
    if (resolved.section !== activeSection) {
      setActiveSection(resolved.section);
    }
  }, [currentRole, activeSection]);

  const handleInspectNotification = async (notif: AppNotification) => {
    setInspectNotificationId(notif.id);
    setActiveSection('notifications');
  };

  const handleOpenNotificationTarget = async (notif: AppNotification) => {
    if (!notif.is_read) {
      try {
        await api.notifications.markRead(notif.id);
        await refreshShellBadges();
      } catch (err) {
        console.warn('Could not mark notification read:', err);
      }
    }
    const dest = resolveNotificationDestination(currentRole, notif.link_tab, notif.category);
    if (dest.section === 'bookings' && notif.related_booking_id) {
      setFocusBookingId(notif.related_booking_id);
    } else {
      setFocusBookingId(null);
    }
    setActiveSection(dest.section);
  };

  if (verifyInvoiceNumber) {
    return (
      <PublicVerifyInvoicePage
        invoiceNumber={verifyInvoiceNumber}
        onBack={() => {
          setVerifyInvoiceNumber(null);
          window.history.pushState({}, '', '/');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bento-bg)] text-[var(--text-main)] flex flex-col font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-300 overflow-x-hidden">
      {/* Ambient background glows */}
      <div className="fixed top-0 left-1/4 w-96 h-96 bg-sky-500/8 dark:bg-sky-400/8 rounded-full blur-3xl pointer-events-none" />
      <div className="fixed bottom-0 right-1/4 w-96 h-96 bg-blue-600/6 dark:bg-blue-500/8 rounded-full blur-3xl pointer-events-none" />

      {token ? (
        <div className="flex flex-1 min-h-screen relative z-10">
          <Sidebar
            currentRole={currentRole}
            currentUserEmail={currentUserEmail}
            currentSalonName={currentSalonName}
            activeSection={activeSection}
            onSelectSection={(sec) => setActiveSection(sec)}
            onLogout={handleLogout}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
            unreadNotifications={unreadCount}
            upcomingBookingsCount={upcomingBookingsCount}
          />

          <div className="flex-1 flex flex-col min-w-0">
            <Navbar
              currentRole={currentRole}
              currentUserEmail={currentUserEmail}
              currentSalonName={currentSalonName}
              activeSection={activeSection}
              onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
              onSelectSection={(sec) => setActiveSection(sec)}
              onInspectNotification={handleInspectNotification}
              onOpenNotificationTarget={handleOpenNotificationTarget}
              onLogout={handleLogout}
              unreadCount={unreadCount}
              recentNotifications={recentNotifications}
              onMarkAllRead={async () => {
                try {
                  await api.notifications.markAllRead();
                  await refreshShellBadges();
                } catch (err) {
                  console.warn('Mark all read failed:', err);
                }
              }}
            />

            <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 min-w-0">
              {activeSection === 'rules' ? (
                <RulesPage role={currentRole} />
              ) : (
                <>
                  {currentRole === 'SUPER_ADMIN' && (
                    <SuperAdminDashboard
                      activeSection={activeSection}
                      onSelectSection={setActiveSection}
                      onOpenNotificationTarget={handleOpenNotificationTarget}
                      inspectNotificationId={inspectNotificationId}
                      onClearInspectNotification={() => setInspectNotificationId(null)}
                      onRefreshShellBadges={() => refreshShellBadges()}
                    />
                  )}
                  {currentRole === 'SALON_OWNER' && (
                    <SalonOwnerDashboard
                      activeSection={activeSection}
                      onSelectSection={setActiveSection}
                      onOpenNotificationTarget={handleOpenNotificationTarget}
                      inspectNotificationId={inspectNotificationId}
                      onClearInspectNotification={() => setInspectNotificationId(null)}
                      focusBookingId={focusBookingId}
                      onClearFocusBooking={() => setFocusBookingId(null)}
                      onRefreshShellBadges={() => refreshShellBadges()}
                    />
                  )}
                  {currentRole === 'STAFF' && (
                    <StaffPOSDashboard
                      activeSection={activeSection}
                      onSelectSection={setActiveSection}
                      onOpenNotificationTarget={handleOpenNotificationTarget}
                      inspectNotificationId={inspectNotificationId}
                      onClearInspectNotification={() => setInspectNotificationId(null)}
                      focusBookingId={focusBookingId}
                      onClearFocusBooking={() => setFocusBookingId(null)}
                      onRefreshShellBadges={() => refreshShellBadges()}
                    />
                  )}
                </>
              )}
            </main>

            <footer className="w-full py-4 px-3 border-t border-[var(--bento-card-border)] text-center text-[11px] sm:text-xs text-[var(--text-muted)]">
              Lux Multi-Tenant CRM SaaS • Nordic Ice & Porcelain Minimalist • TiDB Cloud & FastAPI
            </footer>
          </div>
        </div>
      ) : (
        /* Login Screen */
        <div className="flex-1 flex flex-col justify-between relative z-10">
          <div className="flex-1 flex items-center justify-center p-4">
            <div className="w-full max-w-md bento-card p-6 sm:p-8 border border-[var(--bento-card-border)] shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-14 h-14 mx-auto rounded-3xl bg-gradient-to-tr from-sky-500 to-blue-600 p-0.5 shadow-xl shadow-sky-500/20 flex items-center justify-center mb-3">
                  <div className="w-full h-full bg-[var(--bento-bg)] rounded-[22px] flex items-center justify-center">
                    <Sparkles className="w-7 h-7 text-sky-600 dark:text-sky-400" />
                  </div>
                </div>
                <h1 className="text-2xl font-black text-[var(--text-main)] font-['Outfit']">Lux</h1>
                <p className="text-xs text-[var(--text-muted)] mt-1">Multi-Tenant Salon SaaS Platform</p>
              </div>

              {loginError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold">
                  {loginError}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  performLogin(emailInput, passwordInput);
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Username or Email</label>
                  <input
                    type="text"
                    required
                    placeholder="superadmin, owner, or staff"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 bg-sky-500/5 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500 transition"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--text-muted)]">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="superadmin, owner, or staff"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full mt-1 px-3.5 py-2.5 bg-sky-500/5 dark:bg-white/5 border border-[var(--bento-card-border)] rounded-xl text-xs text-[var(--text-main)] outline-none focus:border-sky-500 transition"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-lg shadow-sky-600/25 transition flex items-center justify-center gap-2 mt-4 cursor-pointer"
                >
                  {loggingIn ? 'Authenticating...' : 'Sign In to Workspace'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Quick Demo Credentials & 1-Click Access */}
              <div className="mt-6 pt-5 border-t border-[var(--bento-card-border)]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] text-center mb-3">
                  1-Click Instant Login (Credentials Ready)
                </p>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('SALON_OWNER')}
                    className="p-2.5 rounded-xl bg-sky-500/5 dark:bg-white/5 hover:bg-sky-500/15 border border-[var(--bento-card-border)] text-sky-700 dark:text-sky-300 font-bold text-center transition cursor-pointer"
                    title="Username: owner | Password: owner"
                  >
                    <Crown className="w-4 h-4 mx-auto mb-1 text-sky-600 dark:text-sky-400" />
                    Owner
                    <span className="block text-[9px] font-normal opacity-75 mt-0.5 font-mono">owner / owner</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('SUPER_ADMIN')}
                    className="p-2.5 rounded-xl bg-amber-500/5 dark:bg-white/5 hover:bg-amber-500/15 border border-[var(--bento-card-border)] text-amber-700 dark:text-amber-300 font-bold text-center transition cursor-pointer"
                    title="Username: superadmin | Password: superadmin"
                  >
                    <Shield className="w-4 h-4 mx-auto mb-1 text-amber-600 dark:text-amber-400" />
                    Super Admin
                    <span className="block text-[9px] font-normal opacity-75 mt-0.5 font-mono">superadmin</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchPersona('STAFF')}
                    className="p-2.5 rounded-xl bg-emerald-500/5 dark:bg-white/5 hover:bg-emerald-500/15 border border-[var(--bento-card-border)] text-emerald-700 dark:text-emerald-300 font-bold text-center transition cursor-pointer"
                    title="Username: staff | Password: staff"
                  >
                    <Scissors className="w-4 h-4 mx-auto mb-1 text-emerald-600 dark:text-emerald-400" />
                    Staff
                    <span className="block text-[9px] font-normal opacity-75 mt-0.5 font-mono">staff / staff</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <footer className="w-full py-4 px-3 border-t border-[var(--bento-card-border)] text-center text-[11px] sm:text-xs text-[var(--text-muted)]">
            Lux Multi-Tenant CRM SaaS • Nordic Ice & Porcelain Minimalist • TiDB Cloud & FastAPI
          </footer>
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
};

export default App;
