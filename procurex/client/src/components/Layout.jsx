import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  CheckSquare,
  Scale,
  ShoppingCart,
  PackageCheck,
  Receipt,
  Building2,
  Package,
  Users,
  Network,
  BarChart3,
  Activity,
  ShieldCheck,
  Settings,
  Bell,
  LogOut,
  Menu,
  X,
  CreditCard,
  Layers,
  Server,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../api';
import { daysUntil, fmtDateTime, hasRole, roleLabel } from '../utils';
import SubscriptionBlocked from './SubscriptionBlocked';

const SUPER_ADMIN_LINKS = [
  { to: '/admin', label: 'Platform Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/companies', label: 'Companies', icon: Building2 },
  { to: '/admin/plans', label: 'Subscription Plans', icon: Layers },
  { to: '/admin/payments', label: 'Payments & Renewals', icon: CreditCard },
  { to: '/audit', label: 'Platform Audit Log', icon: ShieldCheck },
  { to: '/admin/settings', label: 'Platform Settings', icon: Server },
];

const COMPANY_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    label: 'Procurement',
    items: [
      { to: '/requisitions', label: 'Requisitions', icon: FileText, roles: ['requester', 'approver', 'procurement_officer', 'finance_manager', 'company_admin'] },
      { to: '/approvals', label: 'Approvals', icon: CheckSquare, roles: ['approver', 'finance_manager', 'company_admin'] },
      { to: '/quotations', label: 'Quotations', icon: Scale, roles: ['procurement_officer', 'finance_manager', 'approver', 'company_admin'] },
      { to: '/purchase-orders', label: 'Purchase Orders', icon: ShoppingCart, roles: ['requester', 'approver', 'procurement_officer', 'storekeeper', 'finance_manager', 'company_admin'] },
      { to: '/grns', label: 'Goods Receipts', icon: PackageCheck, roles: ['storekeeper', 'procurement_officer', 'finance_manager', 'approver', 'company_admin'] },
      { to: '/invoices', label: 'Invoices & Matching', icon: Receipt, roles: ['finance_manager', 'approver', 'company_admin'] },
    ],
  },
  {
    label: 'Directory & Catalog',
    items: [
      { to: '/vendors', label: 'Vendors', icon: Building2, roles: ['procurement_officer', 'finance_manager', 'approver', 'company_admin'] },
      { to: '/products', label: 'Product Catalog', icon: Package, roles: ['procurement_officer', 'finance_manager', 'company_admin'] },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/employees', label: 'Employees & Roles', icon: Users, roles: ['company_admin'] },
      { to: '/departments', label: 'Departments', icon: Network, roles: ['company_admin'] },
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, roles: ['approver', 'procurement_officer', 'finance_manager', 'company_admin'] },
      { to: '/activity', label: 'Activity Feed', icon: Activity },
      { to: '/audit', label: 'Audit Trail', icon: ShieldCheck, roles: ['approver', 'finance_manager', 'company_admin'] },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['company_admin'] },
    ],
  },
];

export default function Layout() {
  const { user, logout, subscriptionBlock } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const notifRef = useRef(null);

  const isSuperAdmin = Boolean(user?.isPlatformAdmin || user?.role === 'super_admin');

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.items || []);
      setUnread(data.unreadCount || 0);
    } catch {
      // silent fallback
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    const timer = window.setInterval(fetchNotifications, 45000);
    return () => window.clearInterval(timer);
  }, [user]);

  useEffect(() => {
    const closeOnClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', closeOnClick);
    return () => document.removeEventListener('mousedown', closeOnClick);
  }, []);

  const markRead = async (n) => {
    if (!n.read) {
      await api.patch(`/notifications/${n._id}/read`).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      setUnread((c) => Math.max(0, c - 1));
    }
    setNotifOpen(false);
    if (n.link) navigate(n.link);
  };

  const markAllRead = async () => {
    await api.post('/notifications/read-all').catch(() => {});
    setNotifications((prev) => prev.map((x) => ({ ...x, read: true })));
    setUnread(0);
  };

  if (subscriptionBlock && !isSuperAdmin) {
    return <SubscriptionBlocked info={subscriptionBlock} />;
  }

  const remainingDays = user?.company?.licenseExpiry ? daysUntil(user.company.licenseExpiry) : null;

  return (
    <div className="min-h-screen bg-[#f4f6f9]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          className="no-print fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#0f1f3d] text-slate-200 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563eb] text-sm font-extrabold text-white shadow">
              LP
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">Ledger ProcureX</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-blue-300">
                {isSuperAdmin ? 'Platform Admin' : 'Procurement SaaS'}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {isSuperAdmin ? (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                SaaS Control Plane
              </p>
              {SUPER_ADMIN_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                        isActive
                          ? 'bg-[#2563eb] text-white shadow-sm'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ) : (
            COMPANY_GROUPS.map((group) => {
              const visibleItems = group.items.filter(
                (item) => !item.roles || hasRole(user, item.roles)
              );
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.label} className="space-y-1">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    {group.label}
                  </p>
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                            isActive
                              ? 'bg-[#2563eb] text-white shadow-sm'
                              : 'text-slate-300 hover:bg-white/10 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              );
            })
          )}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-white/5 px-3 py-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/90 text-xs font-bold text-white">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[11px] text-blue-200">{roleLabel(user?.role)}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen min-w-0 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            {isSuperAdmin ? (
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#0f1f3d] px-2 py-0.5 text-[11px] font-semibold text-white">
                  SUPER ADMIN
                </span>
                <span className="hidden text-sm font-medium text-slate-600 sm:inline">
                  Global SaaS Management Console
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-slate-900">{user?.company?.name}</span>
                {user?.company?.slug && (
                  <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono text-slate-500 sm:inline">
                    {user.company.slug}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {!isSuperAdmin && user?.company && (
              <div
                className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium md:flex ${
                  remainingDays !== null && remainingDays <= 7
                    ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                    : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                }`}
              >
                <span className="capitalize">{user.company.planName}</span>
                <span className="opacity-50">·</span>
                <span>
                  {remainingDays !== null ? `${Math.max(0, remainingDays)}d left` : user.company.subscriptionStatus}
                </span>
              </div>
            )}

            {/* Notification Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) fetchNotifications();
                }}
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-semibold text-slate-900">Notifications</span>
                    {unread > 0 && (
                      <button type="button" onClick={markAllRead} className="text-xs font-medium text-blue-600 hover:underline">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-xs text-slate-400">You are all caught up.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n._id}
                          type="button"
                          onClick={() => markRead(n)}
                          className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                            !n.read ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                            {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                          <p className="mt-1 text-[10px] text-slate-400">{fmtDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto min-w-0 w-full max-w-[1380px] flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
