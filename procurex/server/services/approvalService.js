const { ApprovalPolicy } = require('../models');
const { DEFAULT_APPROVAL_POLICIES, normalizeRole } = require('../constants');

async function getCompanyPolicies(companyId) {
  if (!companyId) return DEFAULT_APPROVAL_POLICIES;
  const policies = await ApprovalPolicy.find({ company: companyId, active: true }).sort({ minAmount: 1 });
  return policies.length > 0 ? policies : DEFAULT_APPROVAL_POLICIES;
}

async function ensureDefaultPolicies(companyId) {
  const count = await ApprovalPolicy.countDocuments({ company: companyId });
  if (count === 0) {
    await ApprovalPolicy.insertMany(
      DEFAULT_APPROVAL_POLICIES.map((p) => ({ ...p, company: companyId }))
    );
  }
}

async function buildApprovalChainForCompany(companyId, total) {
  const policies = await getCompanyPolicies(companyId);
  const amount = Number(total || 0);

  let matched = policies.find(
    (p) => amount >= Number(p.minAmount) && (p.maxAmount === null || p.maxAmount === undefined || amount <= Number(p.maxAmount))
  );
  if (!matched) {
    matched = policies[policies.length - 1] || DEFAULT_APPROVAL_POLICIES[DEFAULT_APPROVAL_POLICIES.length - 1];
  }

  return matched.levels
    .slice()
    .sort((a, b) => a.level - b.level)
    .map((lvl, idx) => ({
      level: idx + 1,
      label: lvl.label || `Level ${idx + 1} Approval`,
      role: normalizeRole(lvl.role),
      status: 'pending',
    }));
}

// Backward-compatible sync helper
function requiredLevels(total) {
  if (total <= 50000) return 1;
  if (total <= 500000) return 2;
  return 3;
}

function buildApprovalChain(total) {
  const levels = requiredLevels(total);
  const roleByLevel = ['approver', 'finance_manager', 'finance_manager'];
  return Array.from({ length: levels }, (_, i) => ({
    level: i + 1,
    label: `Level ${i + 1} Approval`,
    role: roleByLevel[i],
    status: 'pending',
  }));
}

module.exports = {
  getCompanyPolicies,
  ensureDefaultPolicies,
  buildApprovalChainForCompany,
  requiredLevels,
  buildApprovalChain,
};
