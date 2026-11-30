import {
  LayoutDashboard, ScanBarcode, ShoppingCart, Boxes, ArrowLeftRight, Truck, CalendarClock, Wrench, Users, BarChart3, Settings, ClipboardList, Factory, Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/domain/types';
import type { SessionRole } from './session';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  group: 'Sell' | 'Stock' | 'Workshop' | 'Shop';
  key?: string; // desktop keyboard shortcut (Alt + key)
}

const ALL: Role[] = ['owner', 'cashier', 'advisor', 'mechanic', 'warehouse'];
const FRONT: Role[] = ['owner', 'cashier', 'advisor'];

export const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, roles: ['owner', 'cashier', 'advisor', 'warehouse'], group: 'Sell', key: '1' },
  { to: '/pos', label: 'POS Checkout', icon: ShoppingCart, roles: FRONT, group: 'Sell', key: '2' },
  { to: '/repairs', label: 'Estimates & Jobs', icon: Wrench, roles: FRONT, group: 'Workshop', key: '3' },
  { to: '/calendar', label: 'Repair Calendar', icon: CalendarClock, roles: ['owner', 'cashier', 'advisor', 'mechanic'], group: 'Workshop', key: '4' },
  { to: '/my-jobs', label: 'My Jobs', icon: ClipboardList, roles: ['mechanic', 'owner'], group: 'Workshop' },
  { to: '/inventory', label: 'Inventory', icon: Boxes, roles: ALL, group: 'Stock', key: '5' },
  { to: '/transfers', label: 'Transfers & Alerts', icon: ArrowLeftRight, roles: ['owner', 'warehouse', 'cashier'], group: 'Stock', key: '6' },
  { to: '/purchasing', label: 'Smart POs', icon: Truck, roles: ['owner', 'warehouse'], group: 'Stock', key: '7' },
  { to: '/suppliers', label: 'Suppliers', icon: Factory, roles: ['owner', 'warehouse'], group: 'Stock' },
  { to: '/customers', label: 'Customers & Bikes', icon: Users, roles: FRONT, group: 'Shop', key: '8' },
  { to: '/cashflow', label: 'Cash Flow', icon: Wallet, roles: ['owner'], group: 'Shop', key: '0' },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['owner'], group: 'Shop', key: '9' },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['owner'], group: 'Shop' },
];

/** Phone bottom bar: three tabs, the big centre Scan button, and More. */
export const MOBILE_TABS: Record<Role, string[]> = {
  owner: ['/', '/repairs', '/inventory'],
  cashier: ['/pos', '/repairs', '/inventory'],
  advisor: ['/repairs', '/calendar', '/customers'],
  mechanic: ['/my-jobs', '/calendar', '/inventory'],
  warehouse: ['/inventory', '/transfers', '/purchasing'],
};

export const SCAN_ICON = ScanBarcode;
export const navFor = (role: SessionRole) => (role === 'none' ? [] : NAV.filter((n) => n.roles.includes(role)));

/** Screens that are not in the menu but are opened from other screens. */
const EXTRA: { prefix: string; roles: Role[] }[] = [
  { prefix: '/repairs/estimate', roles: FRONT },
  { prefix: '/jobs', roles: ALL },
  { prefix: '/scan', roles: ALL },
];

/** Whether this role may open this path (a path from the router, e.g. `/cashflow`). Nobody signed in may open nothing. */
export function routeAllowed(role: SessionRole, pathname: string): boolean {
  if (role === 'none') return false;
  const path = pathname.replace(/\/+$/, '') || '/';
  const nav = NAV.find((n) => n.to === path);
  if (nav) return nav.roles.includes(role);
  const extra = EXTRA.find((e) => path === e.prefix || path.startsWith(e.prefix + '/'));
  return !!extra && extra.roles.includes(role);
}

/** Where a role lands when it is sent away from a screen it may not open. */
export const homeFor = (role: SessionRole): string => (role === 'none' ? '/' : MOBILE_TABS[role][0] ?? navFor(role)[0]?.to ?? '/');
