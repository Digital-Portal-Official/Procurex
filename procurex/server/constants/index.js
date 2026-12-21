const COMPANY_ROLES = [
  'company_admin',
  'requester',
  'approver',
  'procurement_officer',
  'storekeeper',
  'finance_manager',
];

const LEGACY_ROLE_MAP = {
  finance: 'finance_manager',
};

const ALL_STORED_ROLES = ['super_admin', ...COMPANY_ROLES, 'finance'];

const ROLE_LABELS = {
  super_admin: 'Super Admin',
  company_admin: 'Company Admin',
  requester: 'Requester',
  approver: 'Approver',
  procurement_officer: 'Procurement Officer',
  storekeeper: 'Storekeeper / Receiver',
  finance_manager: 'Finance Manager',
  finance: 'Finance Manager',
};

const SUBSCRIPTION_STATUSES = ['trial', 'active', 'expired', 'suspended', 'cancelled'];

const DEFAULT_PLANS = [
  {
    code: 'starter',
    name: 'Starter',
    description: 'Essential procurement workflows for small teams.',
    monthlyPrice: 15000,
    yearlyPrice: 150000,
    currency: 'PKR',
    maxUsers: 10,
    features: ['requisitions', 'approvals', 'vendors', 'purchase_orders', 'grn', 'invoices', 'basic_reports'],
    isActive: true,
    sortOrder: 1,
  },
  {
    code: 'professional',
    name: 'Professional',
    description: 'Multi-level approvals, quotations, 3-way matching and analytics.',
    monthlyPrice: 35000,
    yearlyPrice: 350000,
    currency: 'PKR',
    maxUsers: 35,
    features: [
      'requisitions',
      'approvals',
      'vendors',
      'quotations',
      'purchase_orders',
      'grn',
      'invoices',
      'three_way_match',
      'payments',
      'reports',
      'audit_logs',
      'notifications',
    ],
    isActive: true,
    sortOrder: 2,
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    description: 'Unlimited-scale workflows, custom industry fields and governance.',
    monthlyPrice: 75000,
    yearlyPrice: 750000,
    currency: 'PKR',
    maxUsers: 250,
    features: [
      'requisitions',
      'approvals',
      'vendors',
      'quotations',
      'purchase_orders',
      'grn',
      'invoices',
      'three_way_match',
      'payments',
      'reports',
      'audit_logs',
      'notifications',
      'custom_fields',
      'priority_support',
    ],
    isActive: true,
    sortOrder: 3,
  },
];

const DEFAULT_APPROVAL_POLICIES = [
  {
    name: 'Standard (up to 50,000)',
    minAmount: 0,
    maxAmount: 50000,
    levels: [{ level: 1, label: 'Manager Approval', role: 'approver' }],
    active: true,
    isDefault: true,
  },
  {
    name: 'Mid-Value (50,001 - 500,000)',
    minAmount: 50000.01,
    maxAmount: 500000,
    levels: [
      { level: 1, label: 'Manager Approval', role: 'approver' },
      { level: 2, label: 'Finance Review', role: 'finance_manager' },
    ],
    active: true,
    isDefault: true,
  },
  {
    name: 'High-Value (above 500,000)',
    minAmount: 500000.01,
    maxAmount: null,
    levels: [
      { level: 1, label: 'Department Approver', role: 'approver' },
      { level: 2, label: 'Senior Approver', role: 'approver' },
      { level: 3, label: 'Finance Sign-off', role: 'finance_manager' },
    ],
    active: true,
    isDefault: true,
  },
];

const INDUSTRY_PRESETS = {
  general: { label: 'General Business', fields: [] },
  pharmaceutical: {
    label: 'Pharmaceutical / Hospital',
    fields: [
      { key: 'batchNumber', label: 'Batch Number', type: 'text' },
      { key: 'expiryDate', label: 'Expiry Date', type: 'date' },
      { key: 'temperatureSensitive', label: 'Temperature Sensitive', type: 'checkbox' },
    ],
  },
  it: {
    label: 'IT & Computer',
    fields: [
      { key: 'serialNumber', label: 'Serial Number', type: 'text' },
      { key: 'warranty', label: 'Warranty Period', type: 'text' },
      { key: 'assetTag', label: 'Asset Tag', type: 'text' },
    ],
  },
  manufacturing: {
    label: 'Manufacturing',
    fields: [
      { key: 'partNumber', label: 'Part Number', type: 'text' },
      { key: 'machineCode', label: 'Machine / Line Code', type: 'text' },
      { key: 'materialGrade', label: 'Material Grade', type: 'text' },
    ],
  },
  construction: {
    label: 'Construction',
    fields: [
      { key: 'projectCode', label: 'Project Code', type: 'text' },
      { key: 'siteLocation', label: 'Delivery Site', type: 'text' },
      { key: 'boqRef', label: 'BOQ Reference', type: 'text' },
    ],
  },
};

function normalizeRole(role) {
  return LEGACY_ROLE_MAP[role] || role;
}

function getEffectiveRoles(userDoc) {
  if (!userDoc) return [];
  const roles = new Set();
  if (userDoc.role === 'super_admin' || userDoc.isPlatformAdmin) {
    roles.add('super_admin');
    return Array.from(roles);
  }
  roles.add(normalizeRole(userDoc.role));
  if (Array.isArray(userDoc.additionalRoles)) {
    for (const r of userDoc.additionalRoles) roles.add(normalizeRole(r));
  }
  if (userDoc.isOrganizationOwner) {
    roles.add('company_admin');
  }
  return Array.from(roles);
}

function hasAnyRole(user, allowedRoles) {
  if (!user) return false;
  const userRoles = Array.isArray(user.roles) ? user.roles : [normalizeRole(user.role)];
  if (userRoles.includes('super_admin') && allowedRoles.includes('super_admin')) return true;
  return allowedRoles.some((r) => userRoles.includes(r));
}

module.exports = {
  COMPANY_ROLES,
  LEGACY_ROLE_MAP,
  ALL_STORED_ROLES,
  ROLE_LABELS,
  SUBSCRIPTION_STATUSES,
  DEFAULT_PLANS,
  DEFAULT_APPROVAL_POLICIES,
  INDUSTRY_PRESETS,
  normalizeRole,
  getEffectiveRoles,
  hasAnyRole,
};
