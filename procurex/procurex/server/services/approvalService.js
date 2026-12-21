// Amount ke hisaab se kitne approval levels chahiye:
//   up to 50,000        -> 1 level  (approver)
//   up to 500,000       -> 2 levels (approver -> finance)
//   above 500,000       -> 3 levels (approver -> finance -> finance)
const ROLE_BY_LEVEL = ['approver', 'finance', 'finance'];

function requiredLevels(total) {
  if (total <= 50000) return 1;
  if (total <= 500000) return 2;
  return 3;
}

function buildApprovalChain(total) {
  const levels = requiredLevels(total);
  return Array.from({ length: levels }, (_, i) => ({
    level: i + 1,
    role: ROLE_BY_LEVEL[i],
    status: 'pending',
  }));
}

module.exports = { requiredLevels, buildApprovalChain };
