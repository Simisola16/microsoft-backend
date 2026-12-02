const { AdminActivity } = require('./models');
const { sendAdminNotificationEmail } = require('./mailer');

function actorFromReq(req, fallback = {}) {
  return {
    name: req?.user?.name || fallback.name || 'Administrator',
    email: req?.user?.email || fallback.email || '',
    role: req?.user?.role || fallback.role || 'admin',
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
  sendEmail = true,
}) {
  const activity = new AdminActivity({
    actionType,
    category,
    title,
    description,
    actor,
    target,
    details,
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
  actorFromReq,
  recordAdminActivity,
};
