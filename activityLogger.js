const { AdminActivity } = require('./models');
const { sendAdminNotificationEmail } = require('./mailer');

function normalizeIp(rawIp) {
  if (!rawIp || typeof rawIp !== 'string') return '';
  let ip = rawIp.trim();
  if (!ip) return '';
  if (ip.includes(',')) {
    ip = ip.split(',')[0].trim();
  }
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (ip === '::1') {
    return '127.0.0.1';
  }
  return ip;
}

function extractClientIp(req) {
  if (!req) return '';
  const headers = req.headers || {};
  const candidates = [
    headers['cf-connecting-ip'],
    headers['x-vercel-forwarded-for'],
    headers['x-real-ip'],
    headers['x-forwarded-for'],
    req.ip,
    req.socket?.remoteAddress,
    req.connection?.remoteAddress,
  ];
  for (const c of candidates) {
    const cleaned = normalizeIp(typeof c === 'string' ? c : Array.isArray(c) ? c[0] : '');
    if (cleaned) return cleaned;
  }
  return '';
}

function actorFromReq(req, fallback = {}) {
  const ipAddress = extractClientIp(req) || fallback.ipAddress || '';
  return {
    name: req?.user?.name || fallback.name || 'Administrator',
    email: req?.user?.email || fallback.email || '',
    role: req?.user?.role || fallback.role || 'admin',
    ipAddress,
  };
}

async function recordAdminActivity({
  actionType,
  category = 'General',
  title,
  description,
  actor = {},
  target = {},
  details = {},
  ipAddress = '',
  req = null,
  sendEmail = true,
}) {
  const resolvedIp =
    normalizeIp(ipAddress) ||
    normalizeIp(actor?.ipAddress) ||
    extractClientIp(req) ||
    normalizeIp(details?.ipAddress) ||
    '';

  const normalizedActor = {
    name: actor?.name || 'Administrator',
    email: actor?.email || '',
    role: actor?.role || 'admin',
    ipAddress: resolvedIp,
  };

  const activity = new AdminActivity({
    actionType,
    category,
    title,
    description,
    actor: normalizedActor,
    ipAddress: resolvedIp,
    target,
    details: resolvedIp ? { ...details, ipAddress: details?.ipAddress || resolvedIp } : details,
    isRead: false,
  });

  if (sendEmail) {
    activity.emailNotification = await sendAdminNotificationEmail(activity);
  } else {
    activity.emailNotification = {
      sent: false,
      status: 'skipped',
      recipient: '',
      resendId: '',
      error: '',
      sentAt: null,
    };
  }

  await activity.save();
  return activity;
}

module.exports = {
  extractClientIp,
  actorFromReq,
  recordAdminActivity,
};
