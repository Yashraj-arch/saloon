import type { NavSection, Role } from '../types';

export interface ResolvedDestination {
  section: NavSection;
  label: string;
}

const SECTION_TITLES: Record<NavSection, string> = {
  overview: 'Analytics & Revenue Calendar',
  pos: 'Live POS Checkout',
  bookings: 'Advance Pre-Bookings',
  notifications: 'Notifications Center',
  services: 'Services Catalog',
  staff: 'Staff & Payroll',
  customers: 'Customer CRM',
  history: 'Recent Invoices',
  expenses: 'Expenses & P&L',
  audit: 'Deletion Audit Vault',
  salons: 'Tenant Salons Registry',
  rules: 'Operating Rules'
};

/**
 * Resolves any notification link_tab cleanly to a valid section for the signed-in role
 * so clicking an alert never lands on a blank or unauthorized screen.
 */
export function resolveNotificationDestination(
  role: Role,
  requestedTab?: string | null,
  category?: string | null
): ResolvedDestination {
  const raw = (requestedTab || '').trim().toLowerCase();
  const cat = (category || '').trim().toUpperCase();

  let target: NavSection = 'notifications';

  if (role === 'SUPER_ADMIN') {
    if (raw === 'salons' || raw === 'overview') target = 'salons';
    else if (raw === 'rules') target = 'rules';
    else if (raw === 'notifications' || !raw) target = 'notifications';
    else target = 'salons';
  } else if (role === 'SALON_OWNER') {
    if (raw === 'bookings' || cat === 'BOOKING' || cat === 'REMINDER') target = 'bookings';
    else if (raw === 'overview' || raw === 'history' || raw === 'pos' || cat === 'BILLING') target = 'overview';
    else if (raw === 'services') target = 'services';
    else if (raw === 'staff') target = 'staff';
    else if (raw === 'expenses') target = 'expenses';
    else if (raw === 'audit') target = 'audit';
    else if (raw === 'rules') target = 'rules';
    else target = 'notifications';
  } else {
    // STAFF
    if (raw === 'bookings' || cat === 'BOOKING' || cat === 'REMINDER') target = 'bookings';
    else if (raw === 'history' || raw === 'overview' || cat === 'BILLING') target = 'history';
    else if (raw === 'customers') target = 'customers';
    else if (raw === 'pos') target = 'pos';
    else target = 'notifications';
  }

  return {
    section: target,
    label: SECTION_TITLES[target]
  };
}

/**
 * Returns local YYYY-MM-DD (avoids UTC off-by-one between midnight and 05:30 IST).
 */
export function formatLocalDate(d: Date = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString();
}
