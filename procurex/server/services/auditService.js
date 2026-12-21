const { AuditLog } = require('../models');

const SENSITIVE_KEYS = new Set(['password', 'passwordHash', 'token', 'setupToken', 'setupTokenHash', 'authorization']);

function sanitize(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(sanitize);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k)) continue;
    out[k] = typeof v === 'object' && v !== null && !(v instanceof Date) ? sanitize(v) : v;
  }
  return out;
}

async function logAudit({ req, company = null, actor = null, action, entity, entityId = '', entityLabel = '', summary = '', changes = null }) {
  try {
    const resolvedActor = actor || req?.user || null;
    const resolvedCompany = company !== undefined && company !== null ? company : resolvedActor?.companyId || null;
    await AuditLog.create({
      company: resolvedCompany || null,
      actor: resolvedActor?.id || null,
      actorName: resolvedActor?.name || 'System',
      actorRole: resolvedActor?.role || 'system',
      action,
      entity,
      entityId: entityId ? String(entityId) : '',
      entityLabel: String(entityLabel || ''),
      summary: String(summary || ''),
      changes: changes ? sanitize(changes) : null,
      ip: req?.ip || req?.headers?.['x-forwarded-for'] || '',
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { logAudit };
