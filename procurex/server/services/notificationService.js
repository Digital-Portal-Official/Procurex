const { Notification, User } = require('../models');
const { emitToUser } = require('../realtime');

async function notifyUsers({ companyId = null, userIds = [], type, title, message, link = '', entity = '', entityId = '' }) {
  try {
    const uniqueIds = [...new Set(userIds.filter(Boolean).map(String))];
    if (uniqueIds.length === 0) return [];

    const docs = await Notification.insertMany(
      uniqueIds.map((recipient) => ({
        company: companyId || null,
        recipient,
        type,
        title,
        message,
        link,
        entity,
        entityId: entityId ? String(entityId) : '',
      }))
    );

    for (const doc of docs) {
      emitToUser(doc.recipient, 'notification:new', {
        _id: doc._id,
        type: doc.type,
        title: doc.title,
        message: doc.message,
        link: doc.link,
        read: false,
        createdAt: doc.createdAt,
      });
    }
    return docs;
  } catch (err) {
    console.error('Notification error:', err.message);
    return [];
  }
}

async function notifyRoles({ companyId, roles, excludeUserId = null, type, title, message, link = '', entity = '', entityId = '' }) {
  try {
    const queryRoles = [...new Set(roles.flatMap((r) => (r === 'finance_manager' ? ['finance_manager', 'finance'] : [r])))];
    const users = await User.find({
      company: companyId,
      active: true,
      deletedAt: null,
      $or: [
        { role: { $in: queryRoles } },
        { additionalRoles: { $in: roles } },
        ...(roles.includes('company_admin') ? [{ isOrganizationOwner: true }] : []),
      ],
    }).select('_id');

    const ids = users.map((u) => String(u._id)).filter((id) => id !== String(excludeUserId || ''));
    return notifyUsers({ companyId, userIds: ids, type, title, message, link, entity, entityId });
  } catch (err) {
    console.error('Notify roles error:', err.message);
    return [];
  }
}

module.exports = { notifyUsers, notifyRoles };
