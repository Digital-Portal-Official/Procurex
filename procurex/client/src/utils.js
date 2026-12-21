export const fmtMoney = (n, currency = 'PKR') => {
  const num = Number(n || 0);
  return `${currency} ${num.toLocaleString('en-PK', { maximumFractionDigits: 2 })}`;
};

export const fmt = (n) => fmtMoney(n, 'PKR');

export const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (d) =>
  d
    ? new Date(d).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export const daysUntil = (d) => {
  if (!d) return null;
  const diff = new Date(d).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  company_admin: 'Company Admin',
  requester: 'Requester',
  approver: 'Approver',
  procurement_officer: 'Procurement Officer',
  storekeeper: 'Storekeeper',
  finance_manager: 'Finance Manager',
  finance: 'Finance Manager',
};

export const COMPANY_ROLES = [
  { value: 'company_admin', label: 'Company Admin' },
  { value: 'requester', label: 'Requester' },
  { value: 'approver', label: 'Approver' },
  { value: 'procurement_officer', label: 'Procurement Officer' },
  { value: 'storekeeper', label: 'Storekeeper / Receiver' },
  { value: 'finance_manager', label: 'Finance Manager' },
];

export const hasRole = (user, allowed) => {
  if (!user) return false;
  const roles = Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role];
  return allowed.some((r) => roles.includes(r));
};

export const roleLabel = (role) => ROLE_LABELS[role] || String(role || '').replace(/_/g, ' ');
