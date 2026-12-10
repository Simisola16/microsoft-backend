const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const path = require('path');
const mongoose = require('mongoose');
const morgan = require('morgan');
require('dotenv').config();

const { Ticket, ManagedUser, AdminActivity, AdminConfig, AdminAccount, SupportChat, UserPresence } = require('./models');
let ensureUsersSeeded = async () => {};
let ensureAdminAccountsSeeded = async () => {};
try {
  ({ ensureUsersSeeded, ensureAdminAccountsSeeded } = require('./seedData'));
} catch {
  // seedData.js is gitignored; MongoDB Atlas already holds seeded users and admin accounts.
}
const { getEffectiveMailConfig, sendAdminNotificationEmail } = require('./mailer');
const { extractClientIp, actorFromReq, recordAdminActivity } = require('./activityLogger');

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 5000;
const ONLINE_WINDOW_MS = 70 * 1000;

async function upsertUserPresence({
  email,
  name = '',
  role = 'user',
  roles = [],
  isAdmin = false,
  isSupportAdmin = false,
  ipAddress = '',
  currentPage = '',
  userAgent = '',
  isOnline = true,
  markLogin = false,
}) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  const now = new Date();
  const updateFields = {
    name: name || cleanEmail.split('@')[0],
    role: role || 'user',
    roles: Array.isArray(roles) ? roles : [],
    isAdmin: Boolean(isAdmin),
    isSupportAdmin: Boolean(isSupportAdmin),
    isOnline: Boolean(isOnline),
    lastSeenAt: now,
  };
  if (ipAddress) updateFields.ipAddress = ipAddress;
  if (currentPage) updateFields.currentPage = currentPage;
  if (userAgent) updateFields.userAgent = userAgent;
  if (markLogin) updateFields.lastLoginAt = now;

  return UserPresence.findOneAndUpdate(
    { email: cleanEmail },
    { $set: updateFields },
    { upsert: true, returnDocument: 'after' }
  );
}

app.use(cors());
app.use(morgan('dev'));
app.use(express.json());
app.use('/invoice', express.static(path.join(__dirname, 'invoice'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.pdf')) {
      res.setHeader('Content-Disposition', 'attachment');
    }
  }
}));

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('Successfully connected to MongoDB Atlas');
    await ensureUsersSeeded();
    await ensureAdminAccountsSeeded();
  })
  .catch(err => console.error('MongoDB connection error:', err));

const billingAccounts = [
  { id: 1, name: 'Halal Food Authority', location: 'London, LONDON GB', status: 'Active', type: 'Microsoft Customer Agreement' },
  { id: 2, name: 'Halal Food Foundation', location: 'London, LONDON GB', status: 'Active', type: 'Microsoft Online Subscription Agreement' }
];

const products = {
  smb: [
    { id: 1, title: 'Microsoft 365 Business Basic', desc: 'Best for businesses that need professional email, cloud file storage, and online meetings & chat. Desktop versions of Office apps like Excel, Word,...', price: 'From £104.60 licenses/month' },
    { id: 2, title: 'Microsoft 365 Business Basic (Month to Month)', desc: 'Best for businesses that need professional email, cloud file storage, and online meetings & chat. Desktop versions of Office apps like Excel, Word,...', price: 'From £105.50 licenses/month' },
    { id: 3, title: 'Microsoft 365 Business Premium', desc: 'Best for businesses that need all the apps and services included in Business Standard plus advanced cyber threat protection and device...', price: 'From £116.90 licenses/month' },
    { id: 4, title: 'Microsoft 365 Business Premium (Month to Month)', desc: 'Best for businesses that need all the apps and services included in Business Standard plus advanced cyber threat protection and device...', price: 'From £120.30 licenses/month' },
  ],
  enterprise: [
    { id: 5, title: 'Office 365 E1 (Month to Month)', desc: 'The online versions of Office with email, instant messaging, HD video conferencing, plus 1 TB personal file storage and sharing. Does not includ...', price: 'From £110.80 licenses/month' },
    { id: 6, title: 'Office 365 E3', desc: 'The Office suite for PC and Mac with apps for tablets and phones, plus email, instant messaging, HD video conferencing, 1 TB personal file storage...', price: 'From £120.60 licenses/month' },
    { id: 7, title: 'Office 365 E3 ', desc: 'The Office suite for PC and Mac with apps for tablets and phones, plus email, instant messaging, MS Teams for Business, HD video conferencing, 1 TB personal file storage for each user. Provides personal cloud storage, offline access and sharing along with convenient online companions to Microsoft Word, Excel, PowerPoint', price: 'From £143.00 licenses/month' },
    { id: 8, title: 'Microsoft Windows 11 Pro', desc: 'Designed for the world of hybrid work, Windows 11 can help you work more simply and seamlessly from anywhere. Buy and download Windows 11 for Professionals, Free Updates, Free software, free Upgrades', price: 'From £74.00 licenses/month' },
  ],
  standalone: [
    { id: 9, title: 'Exchange Online (Plan 1)', desc: 'Messaging, calendaring, and email archiving plan accessible from Outlook on PCs, the Web and mobile devices.', price: 'From £103.10 licenses/month' },
    { id: 10, title: 'OneDrive for business (Plan 2)', desc: 'Provides personal cloud storage, offline access and sharing along with convenient online companions to Microsoft Word, Excel, PowerPoint, and OneNo...', price: 'From £107.70 licenses/month' },
    { id: 11, title: 'Visio Plan 1 (Month to Month)', desc: 'A lightweight web-based diagramming solution that gives users an opportunity to create, share and store basic diagrams anywhere.', price: 'From £104.60 licenses/month' },
    { id: 12, title: 'Visio Plan 2 (Month to Month)', desc: 'Makes it easier than ever for individuals and teams to create data-linked diagrams that simplify complex information. It includes support for BPM...', price: 'From £113.80 licenses/month' },
  ],
  nonprofit: {
    remoteWork: [
      { id: 13, title: 'Microsoft 365 Business Premium (Nonprofit Staff Pricing)', desc: 'Best for businesses that need all the apps and services included in Business Standard plus advanced cyber threat protection and device...', price: 'Free licenses' },
      { id: 14, title: 'Microsoft 365 E3 (Nonprofit Staff Pricing)', desc: 'Office 365 E3, Enterprise Mobility + Security E3, and Windows 10/11 Enterprise E3. This per-user licensed suite of products offers users best-in-cla...', price: 'Free licenses' },
      { id: 15, title: 'Planner and Project Plan 3 (Nonprofit Staff Pricing)', desc: 'Achieve comprehensive project management with our solution that keeps your projects, resources, and teams organized and on track. Plan, track, an...', price: 'Free licenses' },
      { id: 16, title: 'Microsoft 365 E5 (Nonprofit Staff Pricing)', desc: 'Office 365 E5, Enterprise Mobility + Security E5, and Windows 10/11 Enterprise E5. This per-user licensed suite of products offers customers the...', price: 'Free licenses' },
    ],
    analytics: [
      { id: 17, title: 'Microsoft Fabric (Free) (Nonprofit Staff Pricing)', desc: 'A cloud-based business analytics service that enables anyone to visualize and analyze data with greater speed, efficiency, and understanding. It...', price: 'Free licenses' },
      { id: 18, title: 'Power BI Pro (Nonprofit Staff Pricing)', desc: 'A cloud-based business analytics service that enables anyone to visualize and analyze data with greater speed, efficiency, and understanding. Pow...', price: 'Free licenses' },
    ]
  }
};

const invoices = [
  { id: 'E0724UC1L', date: '19/05/2026', amount: '£4580.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'E0724UC1L_storage3.pdf' },
  { id: 'E0930MN6Y', date: '19/05/2026', amount: '£3840.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'E0930MN6Y_storage1.pdf' },
  { id: 'EO3903HFAG8', date: '11/05/2026', amount: '£3432.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 365.pdf' },
  { id: 'EO9274HFAY3', date: '11/05/2026', amount: '£1776.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice windows 11 pro.pdf' },
  { id: 'EO489YUP4K', date: '03/09/2024', amount: '£3840.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 1.pdf' },
  { id: 'EO890DBU6', date: '11/01/2024', amount: '£1728.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 2.pdf' },
  { id: 'EO839AFF3U', date: '12/02/2024', amount: '£22857.19', status: 'Refund pending', pay: 'Refund pending', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 3.pdf' },
  { id: 'EO890DBU6', date: '11/01/2024', amount: '£1728.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 4.pdf' },
  { id: 'EO785YOP', date: '14/11/2023', amount: '£1400.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 5.pdf' },
  { id: 'EO8392PLE9N', date: '03/11/2023', amount: '£3895.70', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 6.pdf' },
  { id: 'EO89ODBU6', date: '05/06/2022', amount: '£1728.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 7.pdf' },
  { id: 'EO895HFA4L', date: '27/03/2023', amount: '£2301.12', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 8.pdf' },
  { id: 'EO932HFAP5', date: '21/07/2022', amount: '£3999.00', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 9.pdf' },
  { id: 'EO7051HFA50', date: '24/03/2025', amount: '£8553.06', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 10.pdf' },
  { id: 'EO893HFA9W6+1', date: '03/10/2023', amount: '£217.44', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 11.pdf' },
  { id: 'EO378HFA3R5+1', date: '03/10/2023', amount: '£217.44', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 12.pdf' },
  { id: 'EO378HFA3R5+2', date: '22/02/2022', amount: '£434.88', status: 'Paid', pay: 'Paid', account: 'Halal Food Foundation', billin: 'N/A', pdf: 'invoice 13.pdf' },
];

let globalSettings = {
  accountType: 'Nonprofit'
};

const NO_ADMIN_ROLE = 'User (no administrator access)';

function hasAdminRole(roles) {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  return roles.some((r) => {
    const normalized = String(r || '').trim().toLowerCase();
    return normalized && normalized !== NO_ADMIN_ROLE.toLowerCase();
  });
}

const JWT_SECRET = process.env.JWT_SECRET || 'microsoft_admin_secret_key';

const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Access denied. Invalid token format.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (ex) {
    res.status(401).json({ message: 'Invalid or expired token.' });
  }
};

async function resolveCurrentUserAccess(reqUser) {
  const email = String(reqUser?.email || '').trim().toLowerCase();
  if (!email) {
    return {
      isAdmin: false,
      isSupportAdmin: false,
      role: 'user',
      roles: [NO_ADMIN_ROLE],
      name: reqUser?.name || '',
    };
  }

  try {
    const adminAcct = await AdminAccount.findOne({ email, active: true }).lean();
    if (adminAcct) {
      return {
        isAdmin: Boolean(adminAcct.isAdmin || adminAcct.role === 'admin'),
        isSupportAdmin: Boolean(adminAcct.isSupportAdmin && adminAcct.role === 'support'),
        role: adminAcct.role,
        roles: Array.isArray(adminAcct.roles) && adminAcct.roles.length
          ? adminAcct.roles
          : adminAcct.role === 'support'
            ? ['Support Administrator']
            : ['Global Administrator'],
        name: adminAcct.name,
      };
    }

    const dbUser = await ManagedUser.findOne({
      username: new RegExp(`^${escapeRegex(email)}$`, 'i'),
      status: 'Active',
    }).lean();
    if (dbUser && dbUser.signInStatus !== 'Blocked') {
      const roles = Array.isArray(dbUser.roles) && dbUser.roles.length ? dbUser.roles : [NO_ADMIN_ROLE];
      const isAdmin = hasAdminRole(roles);
      return {
        isAdmin,
        isSupportAdmin: false,
        role: isAdmin ? 'admin' : 'user',
        roles,
        name: dbUser.name,
      };
    }
  } catch (err) {
    console.error('Resolve user access error:', err);
  }

  const fallbackAdmin = Boolean(reqUser?.isAdmin || reqUser?.role === 'admin');
  return {
    isAdmin: fallbackAdmin,
    isSupportAdmin: false,
    role: fallbackAdmin ? 'admin' : (reqUser?.role || 'user'),
    roles: Array.isArray(reqUser?.roles) && reqUser.roles.length ? reqUser.roles : [NO_ADMIN_ROLE],
    name: reqUser?.name || '',
  };
}

const requireSupportAdmin = async (req, res, next) => {
  try {
    const access = await resolveCurrentUserAccess(req.user);
    if (!access.isSupportAdmin) {
      return res.status(403).json({
        message: 'Access denied. Only the authorized Support Administrator can access this resource.',
      });
    }
    req.user = { ...req.user, ...access };
    next();
  } catch (err) {
    res.status(500).json({ message: 'Error verifying support administrator permissions.' });
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    const access = await resolveCurrentUserAccess(req.user);
    if (!access.isAdmin) {
      return res.status(403).json({
        message: 'Access denied. Administrator role is required to perform this action.',
      });
    }
    req.user = { ...req.user, ...access };
    next();
  } catch (err) {
    res.status(500).json({ message: 'Error verifying administrator permissions.' });
  }
};

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function findUserByAnyId(id) {
  if (!id) return null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    const byObjId = await ManagedUser.findById(id);
    if (byObjId) return byObjId;
  }
  const numId = Number(id);
  if (!Number.isNaN(numId)) {
    return ManagedUser.findOne({ legacyId: numId });
  }
  return null;
}

function generatePlainPassword(length = 12) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  let pw =
    upper[Math.floor(Math.random() * upper.length)] +
    lower[Math.floor(Math.random() * lower.length)] +
    digits[Math.floor(Math.random() * digits.length)] +
    symbols[Math.floor(Math.random() * symbols.length)];
  for (let i = pw.length; i < length; i++) {
    pw += all[Math.floor(Math.random() * all.length)];
  }
  return pw;
}

// Routes
app.post('/api/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  let matched = null;

  if (email && password) {
    try {
      await ensureAdminAccountsSeeded();
      const adminAcct = await AdminAccount.findOne({ email, active: true }).lean();
      if (adminAcct && adminAcct.password === password) {
        matched = {
          email: adminAcct.email,
          name: adminAcct.name,
          role: adminAcct.role,
          roles: Array.isArray(adminAcct.roles) && adminAcct.roles.length
            ? adminAcct.roles
            : adminAcct.role === 'support'
              ? ['Support Administrator']
              : ['Global Administrator'],
          isAdmin: Boolean(adminAcct.isAdmin || adminAcct.role === 'admin'),
          isSupportAdmin: Boolean(adminAcct.isSupportAdmin && adminAcct.role === 'support'),
        };
      }

      if (!matched) {
        await ensureUsersSeeded();
        const dbUser = await ManagedUser.findOne({
          username: new RegExp(`^${escapeRegex(email)}$`, 'i'),
        });
        if (dbUser && dbUser.password && dbUser.password === password) {
          if (dbUser.status === 'Deleted') {
            return res.status(403).json({ message: 'This account has been deleted. Contact your administrator.' });
          }
          if (dbUser.signInStatus === 'Blocked') {
            return res.status(403).json({ message: 'Sign-in is blocked for this account. Contact your administrator.' });
          }
          const userRoles = Array.isArray(dbUser.roles) && dbUser.roles.length ? dbUser.roles : [NO_ADMIN_ROLE];
          const isAdmin = hasAdminRole(userRoles);
          matched = {
            email: dbUser.username,
            name: dbUser.name,
            role: isAdmin ? 'admin' : 'user',
            roles: userRoles,
            isAdmin,
            isSupportAdmin: false,
          };
        }
      }
    } catch (err) {
      console.error('DB login check error:', err);
    }
  }

  if (!matched) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  const roles = matched.roles;
  const isAdmin = Boolean(matched.isAdmin);
  const isSupportAdmin = Boolean(matched.isSupportAdmin);

  const clientIp = extractClientIp(req);
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);

  const token = jwt.sign(
    { email: matched.email, name: matched.name, role: matched.role, roles, isAdmin, isSupportAdmin },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  try {
    await upsertUserPresence({
      email: matched.email,
      name: matched.name,
      role: matched.role,
      roles,
      isAdmin,
      isSupportAdmin,
      ipAddress: clientIp,
      currentPage: isSupportAdmin ? '/administrator' : '/dashboard',
      userAgent,
      isOnline: true,
      markLogin: true,
    });
  } catch (err) {
    console.error('Presence upsert login error:', err);
  }

  try {
    await recordAdminActivity({
      actionType: 'USER_LOGIN',
      category: 'Auth',
      title: isSupportAdmin ? 'Support Administrator sign-in' : isAdmin ? 'Admin sign-in' : 'User sign-in',
      description: `${matched.name} (${matched.email}) signed in to Microsoft 365 Admin Center.`,
      actor: { name: matched.name, email: matched.email, role: matched.role, ipAddress: clientIp },
      ipAddress: clientIp,
      req,
      target: { displayName: matched.name, username: matched.email },
      details: {
        email: matched.email,
        name: matched.name,
        role: matched.role,
        roles: roles.join(', '),
        ipAddress: clientIp,
      },
    });
  } catch (err) {
    console.error('Activity log login error:', err);
  }

  return res.json({
    token,
    user: {
      email: matched.email,
      name: matched.name,
      role: matched.role,
      roles,
      isAdmin,
      isSupportAdmin,
    }
  });
});

app.get('/api/me', verifyToken, async (req, res) => {
  const access = await resolveCurrentUserAccess(req.user);
  res.json({
    email: req.user.email,
    name: access.name || req.user.name,
    role: access.role,
    roles: access.roles,
    isAdmin: access.isAdmin,
    isSupportAdmin: access.isSupportAdmin,
  });
});

app.post('/api/presence/heartbeat', verifyToken, async (req, res) => {
  try {
    const access = await resolveCurrentUserAccess(req.user);
    const ipAddress = extractClientIp(req);
    const currentPage = String(req.body?.currentPage || '/dashboard').slice(0, 120);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 240);

    await upsertUserPresence({
      email: req.user.email,
      name: access.name || req.user.name,
      role: access.role,
      roles: access.roles,
      isAdmin: access.isAdmin,
      isSupportAdmin: access.isSupportAdmin,
      ipAddress,
      currentPage,
      userAgent,
      isOnline: true,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Presence heartbeat error:', err);
    res.status(500).json({ message: 'Error updating presence' });
  }
});

app.post('/api/logout', verifyToken, async (req, res) => {
  try {
    const cleanEmail = String(req.user?.email || '').trim().toLowerCase();
    if (cleanEmail) {
      await UserPresence.findOneAndUpdate(
        { email: cleanEmail },
        { $set: { isOnline: false, lastSeenAt: new Date() } }
      );
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout presence error:', err);
    res.status(500).json({ message: 'Error recording logout' });
  }
});

// Active Users
app.get('/api/users', verifyToken, async (req, res) => {
  try {
    await ensureUsersSeeded();
    const activeUsers = await ManagedUser.find({ status: 'Active' }).sort({ createdAt: -1, legacyId: 1 });
    res.json(activeUsers);
  } catch (err) {
    console.error('Fetch active users error:', err);
    res.status(500).json({ message: 'Error fetching active users', error: err.message });
  }
});

// Deleted Users
app.get('/api/users/deleted', verifyToken, async (req, res) => {
  try {
    await ensureUsersSeeded();
    const deletedUsers = await ManagedUser.find({ status: 'Deleted' }).sort({ deletedAt: -1, updatedAt: -1 });
    res.json(deletedUsers);
  } catch (err) {
    console.error('Fetch deleted users error:', err);
    res.status(500).json({ message: 'Error fetching deleted users', error: err.message });
  }
});

// Add a User
app.post('/api/users', verifyToken, requireAdmin, async (req, res) => {
  try {
    await ensureUsersSeeded();
    const firstName = String(req.body?.firstName || '').trim();
    const lastName = String(req.body?.lastName || '').trim();
    const displayName = String(req.body?.displayName || '').trim() || `${firstName} ${lastName}`.trim();
    const domain = String(req.body?.domain || 'halalfoodauthority.com').trim();
    const alias = String(req.body?.alias || '').trim();
    const username = String(req.body?.username || (alias ? `${alias}@${domain}` : '')).trim();
    const productLicense = String(req.body?.productLicense || req.body?.license || 'Unlicensed').trim();
    const password = String(req.body?.password || '').trim() || generatePlainPassword();
    const requireChangePassword = Boolean(req.body?.requireChangePassword);

    if (!displayName || !username) {
      return res.status(400).json({ message: 'Display name and username are required.' });
    }

    const existing = await ManagedUser.findOne({
      username: new RegExp(`^${escapeRegex(username)}$`, 'i'),
    });
    if (existing) {
      return res.status(409).json({ message: `A user with username "${username}" already exists.` });
    }

    const clientIp = extractClientIp(req);
    const created = new ManagedUser({
      firstName,
      lastName,
      name: displayName,
      username,
      domain,
      licenses: productLicense,
      password, // Stored as explicitly requested
      requireChangePassword,
      signInStatus: 'Allowed',
      location: 'United Kingdom',
      groups: ['Halal Food Authority'],
      roles: ['User (no administrator access)'],
      status: 'Active',
      createdFromIp: clientIp,
    });

    await created.save();

    const activity = await recordAdminActivity({
      actionType: 'USER_ADDED',
      category: 'Users',
      title: 'New user added',
      description: `User ${displayName} (${username}) was created with ${productLicense}.`,
      actor: actorFromReq(req),
      ipAddress: clientIp,
      req,
      target: {
        userId: created.id,
        firstName,
        lastName,
        displayName,
        username,
        domain,
        licenses: productLicense,
      },
      details: {
        firstName,
        lastName,
        displayName,
        username,
        domain,
        productLicense,
        password, // plaintext password for admin visibility & email
        requireChangePassword,
        ipAddress: clientIp,
      },
    });

    res.status(201).json({ user: created, activity });
  } catch (err) {
    console.error('Create user error:', err);
    res.status(500).json({ message: 'Error creating user', error: err.message });
  }
});

// Reset / Update User Password
app.patch('/api/users/:id/password', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const autoGenerated = Boolean(req.body?.autoGenerated);
    const providedPw = String(req.body?.password || req.body?.newPassword || '').trim();
    const newPassword = providedPw || generatePlainPassword();
    const requireChangePassword = Boolean(req.body?.requireChangePassword);

    user.password = newPassword; // Stored as requested
    user.requireChangePassword = requireChangePassword;
    await user.save();

    // Keep matching AdminAccount password in sync if this user is also an AdminAccount
    await AdminAccount.updateOne(
      { email: String(user.username || '').trim().toLowerCase() },
      { $set: { password: newPassword } }
    );

    const activity = await recordAdminActivity({
      actionType: 'PASSWORD_UPDATED',
      category: 'Security',
      title: 'Password updated',
      description: `Password was updated for ${user.name} (${user.username}).`,
      actor: actorFromReq(req),
      target: {
        userId: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        displayName: user.name,
        username: user.username,
        domain: user.domain,
        licenses: user.licenses,
      },
      details: {
        displayName: user.name,
        username: user.username,
        newPassword, // plaintext password
        autoGenerated,
        requireChangePassword,
      },
    });

    res.json({ user, activity });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'Error updating password', error: err.message });
  }
});

// Delete Users (Soft delete -> moves to Deleted Users page)
app.post('/api/users/delete', verifyToken, requireAdmin, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (ids.length === 0) {
      return res.status(400).json({ message: 'Provide at least one user ID to delete.' });
    }

    const currentEmail = String(req.user?.email || '').trim().toLowerCase();
    const usersToDelete = [];
    for (const id of ids) {
      const user = await findUserByAnyId(id);
      if (!user || user.status === 'Deleted') continue;
      if (currentEmail && String(user.username || '').trim().toLowerCase() === currentEmail) {
        return res.status(403).json({ message: 'You cannot delete your own account.' });
      }
      usersToDelete.push(user);
    }

    const deletedUsers = [];
    const activities = [];
    const now = new Date();

    for (const user of usersToDelete) {

      user.status = 'Deleted';
      user.deletedAt = now;
      user.deletedBy = req.user?.email || 'Administrator';
      await user.save();
      deletedUsers.push(user);

      const activity = await recordAdminActivity({
        actionType: 'USER_DELETED',
        category: 'Users',
        title: 'User deleted',
        description: `${user.name} (${user.username}) was deleted and moved to Deleted users.`,
        actor: actorFromReq(req),
        target: {
          userId: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          displayName: user.name,
          username: user.username,
          domain: user.domain,
          licenses: user.licenses,
        },
        details: {
          displayName: user.name,
          username: user.username,
          domain: user.domain,
          licenses: user.licenses,
          deletedAt: now.toISOString(),
          movedToDeletedUsers: true,
        },
      });
      activities.push(activity);
    }

    res.json({ deletedUsers, activities });
  } catch (err) {
    console.error('Delete users error:', err);
    res.status(500).json({ message: 'Error deleting users', error: err.message });
  }
});

// Restore Deleted User
app.post('/api/users/:id/restore', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.status = 'Active';
    user.deletedAt = null;
    user.deletedBy = '';
    await user.save();

    const activity = await recordAdminActivity({
      actionType: 'USER_RESTORED',
      category: 'Users',
      title: 'User restored',
      description: `${user.name} (${user.username}) was restored from Deleted users back to Active users.`,
      actor: actorFromReq(req),
      target: {
        userId: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        displayName: user.name,
        username: user.username,
        domain: user.domain,
        licenses: user.licenses,
      },
      details: {
        displayName: user.name,
        username: user.username,
        domain: user.domain,
        licenses: user.licenses,
      },
    });

    res.json({ user, activity });
  } catch (err) {
    console.error('Restore user error:', err);
    res.status(500).json({ message: 'Error restoring user', error: err.message });
  }
});

// Permanently Delete User
app.delete('/api/users/:id/permanent', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const currentEmail = String(req.user?.email || '').trim().toLowerCase();
    if (currentEmail && String(user.username || '').trim().toLowerCase() === currentEmail) {
      return res.status(403).json({ message: 'You cannot delete your own account.' });
    }

    const snapshot = {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: user.name,
      username: user.username,
      domain: user.domain,
      licenses: user.licenses,
    };

    await ManagedUser.deleteOne({ _id: user._id });

    const activity = await recordAdminActivity({
      actionType: 'USER_PERMANENTLY_DELETED',
      category: 'Users',
      title: 'User permanently deleted',
      description: `${snapshot.name} (${snapshot.username}) was permanently deleted.`,
      actor: actorFromReq(req),
      target: {
        userId: snapshot.id,
        firstName: snapshot.firstName,
        lastName: snapshot.lastName,
        displayName: snapshot.name,
        username: snapshot.username,
        domain: snapshot.domain,
        licenses: snapshot.licenses,
      },
      details: {
        displayName: snapshot.name,
        username: snapshot.username,
        domain: snapshot.domain,
        licenses: snapshot.licenses,
        permanent: true,
      },
    });

    res.json({ message: 'User permanently deleted', activity });
  } catch (err) {
    console.error('Permanent delete user error:', err);
    res.status(500).json({ message: 'Error permanently deleting user', error: err.message });
  }
});

// Toggle Sign-in Status (Block / Unblock)
app.patch('/api/users/:id/signin-status', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const nextStatus = req.body?.signInStatus === 'Blocked' ? 'Blocked' : 'Allowed';
    const prevStatus = user.signInStatus;
    user.signInStatus = nextStatus;
    await user.save();

    await AdminAccount.updateOne(
      { email: String(user.username || '').trim().toLowerCase() },
      { $set: { active: nextStatus !== 'Blocked' } }
    );

    const activity = await recordAdminActivity({
      actionType: 'USER_SIGNIN_UPDATED',
      category: 'Security',
      title: nextStatus === 'Blocked' ? 'User sign-in blocked' : 'User sign-in allowed',
      description: `Sign-in status for ${user.name} (${user.username}) changed from ${prevStatus} to ${nextStatus}.`,
      actor: actorFromReq(req),
      target: {
        userId: user.id,
        displayName: user.name,
        username: user.username,
        domain: user.domain,
      },
      details: {
        displayName: user.name,
        username: user.username,
        previousStatus: prevStatus,
        signInStatus: nextStatus,
      },
    });

    res.json({ user, activity });
  } catch (err) {
    console.error('Update sign-in status error:', err);
    res.status(500).json({ message: 'Error updating sign-in status', error: err.message });
  }
});

// Update User Licenses
app.patch('/api/users/:id/licenses', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const prevLicenses = user.licenses;
    const nextLicenses = String(req.body?.licenses || 'Unlicensed').trim() || 'Unlicensed';
    user.licenses = nextLicenses;
    await user.save();

    const activity = await recordAdminActivity({
      actionType: 'USER_LICENSE_UPDATED',
      category: 'Billing',
      title: 'User licenses updated',
      description: `Licenses updated for ${user.name} (${user.username}).`,
      actor: actorFromReq(req),
      target: {
        userId: user.id,
        displayName: user.name,
        username: user.username,
        domain: user.domain,
        licenses: nextLicenses,
      },
      details: {
        displayName: user.name,
        username: user.username,
        previousLicenses: prevLicenses,
        newLicenses: nextLicenses,
      },
    });

    res.json({ user, activity });
  } catch (err) {
    console.error('Update user licenses error:', err);
    res.status(500).json({ message: 'Error updating licenses', error: err.message });
  }
});

// Update User Roles (Manage roles)
app.patch('/api/users/:id/roles', verifyToken, requireAdmin, async (req, res) => {
  try {
    const user = await findUserByAnyId(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const prevRoles = Array.isArray(user.roles) && user.roles.length ? user.roles : [NO_ADMIN_ROLE];
    const incoming = Array.isArray(req.body?.roles) ? req.body.roles : [];
    const cleanedAdminRoles = [...new Set(
      incoming
        .map((r) => String(r || '').trim())
        .filter((r) => r && r.toLowerCase() !== NO_ADMIN_ROLE.toLowerCase())
    )];

    const nextRoles = cleanedAdminRoles.length > 0 ? cleanedAdminRoles : [NO_ADMIN_ROLE];
    user.roles = nextRoles;
    user.extraRolesCount = 0;
    await user.save();

    await AdminAccount.updateOne(
      { email: String(user.username || '').trim().toLowerCase(), role: 'admin' },
      { $set: { roles: nextRoles, isAdmin: hasAdminRole(nextRoles) } }
    );

    const activity = await recordAdminActivity({
      actionType: 'USER_ROLES_UPDATED',
      category: 'Security',
      title: 'User roles updated',
      description: `Roles updated for ${user.name} (${user.username}).`,
      actor: actorFromReq(req),
      target: {
        userId: user.id,
        displayName: user.name,
        username: user.username,
        domain: user.domain,
      },
      details: {
        displayName: user.name,
        username: user.username,
        previousRoles: prevRoles.join(', '),
        newRoles: nextRoles.join(', '),
      },
    });

    res.json({ user, activity });
  } catch (err) {
    console.error('Update user roles error:', err);
    res.status(500).json({ message: 'Error updating user roles', error: err.message });
  }
});

// Admin Activity & Notification Feed (/administrator) - Support Administrator ONLY
app.get('/api/admin/activities', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const { actionType, category, unreadOnly, limit } = req.query;
    const query = {};
    if (actionType && actionType !== 'ALL') query.actionType = actionType;
    if (category && category !== 'ALL') query.category = category;
    if (unreadOnly === 'true') query.isRead = false;

    const maxItems = Math.min(Number(limit) || 500, 1000);
    const [activities, unreadCount, totalCount] = await Promise.all([
      AdminActivity.find(query).sort({ createdAt: -1 }).limit(maxItems),
      AdminActivity.countDocuments({ isRead: false }),
      AdminActivity.countDocuments(),
    ]);

    res.json({ activities, unreadCount, totalCount });
  } catch (err) {
    console.error('Fetch admin activities error:', err);
    res.status(500).json({ message: 'Error fetching admin activities', error: err.message });
  }
});

// Live Online Users (/administrator) - Support Administrator ONLY
app.get('/api/admin/online-users', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const docs = await UserPresence.find().sort({ isOnline: -1, lastSeenAt: -1 }).limit(500).lean();
    const nowMs = Date.now();
    const users = docs
      .map((doc) => {
        const lastSeenMs = doc.lastSeenAt ? new Date(doc.lastSeenAt).getTime() : 0;
        const online = Boolean(doc.isOnline && nowMs - lastSeenMs <= ONLINE_WINDOW_MS);
        return {
          id: doc._id.toString(),
          email: doc.email,
          name: doc.name || doc.email,
          role: doc.role || 'user',
          roles: Array.isArray(doc.roles) ? doc.roles : [],
          isAdmin: Boolean(doc.isAdmin),
          isSupportAdmin: Boolean(doc.isSupportAdmin),
          ipAddress: doc.ipAddress || '',
          currentPage: doc.currentPage || '/dashboard',
          userAgent: doc.userAgent || '',
          online,
          lastLoginAt: doc.lastLoginAt || null,
          lastSeenAt: doc.lastSeenAt || doc.updatedAt || null,
        };
      })
      .sort((a, b) => {
        if (a.online !== b.online) return a.online ? -1 : 1;
        return new Date(b.lastSeenAt || 0).getTime() - new Date(a.lastSeenAt || 0).getTime();
      });

    const onlineCount = users.filter((u) => u.online).length;
    res.json({ users, onlineCount, totalCount: users.length });
  } catch (err) {
    console.error('Fetch online users error:', err);
    res.status(500).json({ message: 'Error fetching online users', error: err.message });
  }
});

app.post('/api/admin/activities', verifyToken, requireAdmin, async (req, res) => {
  try {
    const { actionType, category, title, description, target, details } = req.body || {};
    if (!actionType || !title || !description) {
      return res.status(400).json({ message: 'actionType, title, and description are required.' });
    }
    const activity = await recordAdminActivity({
      actionType,
      category: category || 'General',
      title,
      description,
      actor: actorFromReq(req),
      target: target || {},
      details: details || {},
    });
    res.status(201).json(activity);
  } catch (err) {
    console.error('Record activity error:', err);
    res.status(500).json({ message: 'Error recording activity', error: err.message });
  }
});

app.patch('/api/admin/activities/read-all', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    await AdminActivity.updateMany({ isRead: false }, { $set: { isRead: true } });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ message: 'Error marking notifications as read' });
  }
});

app.patch('/api/admin/activities/:id/read', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const activity = await AdminActivity.findByIdAndUpdate(
      req.params.id,
      { $set: { isRead: true } },
      { new: true }
    );
    if (!activity) return res.status(404).json({ message: 'Activity not found' });
    res.json(activity);
  } catch (err) {
    res.status(500).json({ message: 'Error updating notification' });
  }
});

app.post('/api/admin/activities/:id/resend-email', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const activity = await AdminActivity.findById(req.params.id);
    if (!activity) return res.status(404).json({ message: 'Activity not found' });
    activity.emailNotification = await sendAdminNotificationEmail(activity);
    await activity.save();
    res.json(activity);
  } catch (err) {
    res.status(500).json({ message: 'Error resending email notification', error: err.message });
  }
});

app.get('/api/admin/email-config', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const cfg = await getEffectiveMailConfig();
    res.json({
      hasApiKey: cfg.hasApiKey,
      adminEmail: cfg.adminEmail,
      fromEmail: cfg.fromEmail,
      emailEnabled: cfg.emailEnabled,
      notifyOnLogin: cfg.notifyOnLogin,
    });
  } catch (err) {
    res.status(500).json({ message: 'Error reading email configuration' });
  }
});

app.put('/api/admin/email-config', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const emailEnabled = req.body?.emailEnabled !== undefined ? Boolean(req.body.emailEnabled) : true;
    const notifyOnLogin = req.body?.notifyOnLogin !== undefined ? Boolean(req.body.notifyOnLogin) : true;

    await AdminConfig.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          emailEnabled,
          notifyOnLogin,
        }
      },
      { upsert: true, new: true }
    );

    const cfg = await getEffectiveMailConfig();
    res.json({
      hasApiKey: cfg.hasApiKey,
      adminEmail: cfg.adminEmail,
      fromEmail: cfg.fromEmail,
      emailEnabled: cfg.emailEnabled,
      notifyOnLogin: cfg.notifyOnLogin,
    });
  } catch (err) {
    res.status(500).json({ message: 'Error updating email configuration', error: err.message });
  }
});

app.post('/api/admin/test-email', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const activity = await recordAdminActivity({
      actionType: 'TEST_EMAIL',
      category: 'System',
      title: 'Test admin email notification',
      description: 'Test notification triggered from /administrator to verify Resend delivery.',
      actor: actorFromReq(req),
      details: {
        triggeredFrom: '/administrator',
        note: 'Resend email verification test',
      },
    });
    res.json({ activity });
  } catch (err) {
    res.status(500).json({ message: 'Error sending test email', error: err.message });
  }
});

app.get('/api/billing-accounts', verifyToken, (req, res) => {
  res.json(billingAccounts);
});

app.get('/api/products', verifyToken, (req, res) => {
  res.json(products);
});

app.get('/api/invoices', verifyToken, (req, res) => {
  res.json(invoices);
});

app.get('/api/settings', verifyToken, (req, res) => {
  res.json(globalSettings);
});

// Ticket Routes
app.get('/api/tickets', verifyToken, async (req, res) => {
  try {
    const tickets = await Ticket.find();
    res.json(tickets);
  } catch (err) {
    console.error('Fetch tickets error:', err);
    res.status(500).json({ message: 'Error fetching tickets', error: err.message });
  }
});

app.post('/api/tickets', verifyToken, async (req, res) => {
  const { title, description, severity, email, phone } = req.body;
  if (!title || !description || !email) return res.status(400).json({ message: 'Missing required fields' });

  try {
    const newTicket = new Ticket({
      title,
      description,
      severity,
      email,
      phone
    });
    await newTicket.save();

    await recordAdminActivity({
      actionType: 'TICKET_CREATED',
      category: 'Support',
      title: 'Support ticket created',
      description: `Support ticket "${title}" created by ${email}.`,
      actor: actorFromReq(req),
      target: { displayName: title, username: email },
      details: {
        ticketId: newTicket.id,
        title,
        severity: severity || 'Normal',
        email,
        phone: phone || 'N/A',
        description,
      },
    });

    res.status(201).json(newTicket);
  } catch (err) {
    res.status(500).json({ message: 'Error creating ticket' });
  }
});

app.patch('/api/tickets/:id/reply', verifyToken, async (req, res) => {
  const { id } = req.params;
  const { message } = req.body;

  if (!message) return res.status(400).json({ message: 'Reply message is required' });

  try {
    const ticket = await Ticket.findById(id);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found' });

    const access = await resolveCurrentUserAccess(req.user);
    const isSupport = Boolean(access.isSupportAdmin);
    const sender = isSupport ? 'Microsoft Support' : 'Customer';
    ticket.replies.push({ message, sender });
    ticket.status = isSupport ? 'In Progress' : 'Open';
    await ticket.save();

    await recordAdminActivity({
      actionType: 'TICKET_REPLIED',
      category: 'Support',
      title: 'Support ticket reply added',
      description: `${sender} replied to ticket "${ticket.title}".`,
      actor: actorFromReq(req),
      target: { displayName: ticket.title, username: ticket.email },
      details: {
        ticketId: ticket.id,
        ticketTitle: ticket.title,
        sender,
        message,
        status: ticket.status,
      },
    });

    res.json(ticket);
  } catch (err) {
    res.status(500).json({ message: 'Error adding reply' });
  }
});

app.delete('/api/tickets/:id', verifyToken, requireSupportAdmin, async (req, res) => {
  if (req.user.role !== 'support') return res.status(403).json({ message: 'Access denied. Support only.' });

  const { id } = req.params;
  try {
    const ticket = await Ticket.findByIdAndDelete(id);
    if (!ticket) return res.status(404).json({ message: 'Ticket not found' });

    await recordAdminActivity({
      actionType: 'TICKET_DELETED',
      category: 'Support',
      title: 'Support ticket deleted',
      description: `Support ticket "${ticket.title}" was deleted.`,
      actor: actorFromReq(req),
      target: { displayName: ticket.title, username: ticket.email },
      details: {
        ticketId: id,
        ticketTitle: ticket.title,
        customerEmail: ticket.email,
      },
    });

    res.json({ message: 'Ticket deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Error deleting ticket' });
  }
});

app.patch('/api/settings', verifyToken, requireAdmin, async (req, res) => {
  const { accountType } = req.body;
  if (accountType) {
    const prevType = globalSettings.accountType;
    globalSettings.accountType = accountType;

    try {
      await recordAdminActivity({
        actionType: 'SETTINGS_UPDATED',
        category: 'Settings',
        title: 'Billing account type updated',
        description: `Account type changed from ${prevType} to ${accountType}.`,
        actor: actorFromReq(req),
        details: {
          previousAccountType: prevType,
          accountType,
        },
      });
    } catch (err) {
      console.error('Activity log settings error:', err);
    }

    res.json({ message: `Account type updated to ${accountType}`, settings: globalSettings });
  } else {
    res.status(400).json({ message: 'Invalid data' });
  }
});

// Request Switch to Copilot (from Bills & payments / License requests)
app.post('/api/billing/request-copilot', verifyToken, async (req, res) => {
  try {
    const source = String(req.body?.source || 'Billing').trim();
    const reference = String(req.body?.reference || '').trim();
    const activity = await recordAdminActivity({
      actionType: 'COPILOT_SWITCH_REQUESTED',
      category: 'Billing',
      title: 'Switch to Copilot requested',
      description: `${req.user?.name || req.user?.email || 'User'} clicked "Switch to Copilot" (${source}).`,
      actor: actorFromReq(req),
      target: {
        displayName: reference || 'Microsoft 365 Copilot',
        username: req.user?.email || '',
      },
      details: {
        requestedChange: 'Switch to Microsoft 365 Copilot',
        source,
        reference: reference || 'N/A',
        requestedBy: `${req.user?.name || 'User'} (${req.user?.email || ''})`,
        status: 'Pending (several hours to reflect)',
      },
    });

    res.status(201).json({
      message: 'Your request has been sent. It will take several hours to reflect.',
      activity,
    });
  } catch (err) {
    console.error('Request Copilot switch error:', err);
    res.status(500).json({ message: 'Error submitting Copilot switch request', error: err.message });
  }
});

// Request Change to Nonprofit (from Purchase services)
app.post('/api/billing/request-nonprofit', verifyToken, async (req, res) => {
  try {
    const accountName = String(req.body?.accountName || 'Halal Food Foundation').trim();
    const activity = await recordAdminActivity({
      actionType: 'NONPROFIT_CHANGE_REQUESTED',
      category: 'Billing',
      title: 'Change to Nonprofit requested',
      description: `${req.user?.name || req.user?.email || 'User'} clicked "Change to Non profit" for ${accountName}.`,
      actor: actorFromReq(req),
      target: {
        displayName: accountName,
        username: req.user?.email || '',
      },
      details: {
        billingAccount: accountName,
        requestedChange: 'Change to Non profit',
        requestedBy: `${req.user?.name || 'User'} (${req.user?.email || ''})`,
        status: 'Pending (several hours to take effect)',
      },
    });

    res.status(201).json({
      message: 'Your request to change to Nonprofit has been submitted and will take several hours to take effect.',
      activity,
    });
  } catch (err) {
    console.error('Request nonprofit change error:', err);
    res.status(500).json({ message: 'Error submitting nonprofit change request', error: err.message });
  }
});

// User Feedback Submission (Give Feedback widget)
app.post('/api/feedback', verifyToken, async (req, res) => {
  try {
    const category = String(req.body?.category || 'General feedback').trim();
    const rating = Number(req.body?.rating) || 0;
    const message = String(req.body?.message || '').trim();
    const canContact = Boolean(req.body?.canContact);
    const contactEmail = String(req.body?.contactEmail || req.user?.email || '').trim();
    const pageUrl = String(req.body?.pageUrl || '').trim();

    if (!message) {
      return res.status(400).json({ message: 'Please enter your feedback before submitting.' });
    }

    const activity = await recordAdminActivity({
      actionType: 'FEEDBACK_SUBMITTED',
      category: 'Support',
      title: `User feedback: ${category}`,
      description: `${req.user?.name || req.user?.email || 'User'} submitted feedback (${category}).`,
      actor: actorFromReq(req),
      target: {
        displayName: req.user?.name || 'User',
        username: req.user?.email || '',
      },
      details: {
        category,
        rating: rating ? `${rating} / 5` : 'Not rated',
        message,
        canContact: canContact ? 'Yes' : 'No',
        contactEmail: canContact ? contactEmail : 'Not requested',
        pageUrl: pageUrl || 'N/A',
      },
    });

    res.status(201).json({ message: 'Thank you for your feedback!', activity });
  } catch (err) {
    console.error('Submit feedback error:', err);
    res.status(500).json({ message: 'Error submitting feedback', error: err.message });
  }
});

// Live Support Chat Routes (User <-> Support Administrator)
app.get('/api/support-chat/my', verifyToken, async (req, res) => {
  try {
    const userEmail = String(req.user?.email || '').trim().toLowerCase();
    if (!userEmail) return res.status(400).json({ message: 'User email required' });

    const chat = await SupportChat.findOne({ userEmail }).sort({ updatedAt: -1 });
    if (!chat) {
      return res.json({
        id: null,
        userEmail,
        userName: req.user?.name || userEmail.split('@')[0],
        status: 'Open',
        messages: [],
      });
    }
    res.json(chat);
  } catch (err) {
    console.error('Fetch user support chat error:', err);
    res.status(500).json({ message: 'Error loading support chat', error: err.message });
  }
});

app.post('/api/support-chat/message', verifyToken, async (req, res) => {
  try {
    const userEmail = String(req.user?.email || '').trim().toLowerCase();
    const userName = String(req.user?.name || userEmail.split('@')[0] || 'User').trim();
    const text = String(req.body?.text || '').trim();

    if (!text) return res.status(400).json({ message: 'Message text is required.' });

    let chat = await SupportChat.findOne({ userEmail });
    if (!chat) {
      chat = new SupportChat({
        userEmail,
        userName,
        status: 'Open',
        unreadByAdmin: 0,
        messages: [],
      });
    }

    chat.userName = userName;
    chat.status = 'Open';
    chat.unreadByAdmin = (chat.unreadByAdmin || 0) + 1;
    chat.lastMessageAt = new Date();
    chat.messages.push({
      senderType: 'user',
      senderName: userName,
      text,
      createdAt: new Date(),
    });
    await chat.save();

    await recordAdminActivity({
      actionType: 'SUPPORT_CHAT_MESSAGE',
      category: 'Support',
      title: 'New support chat message',
      description: `${userName} (${userEmail}) sent a message in Support Assistant.`,
      actor: actorFromReq(req),
      target: { displayName: userName, username: userEmail },
      details: {
        userName,
        userEmail,
        message: text,
      },
    });

    res.status(201).json(chat);
  } catch (err) {
    console.error('Send support chat message error:', err);
    res.status(500).json({ message: 'Error sending chat message', error: err.message });
  }
});

app.get('/api/admin/support-chats', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const chats = await SupportChat.find().sort({ lastMessageAt: -1, updatedAt: -1 });
    const unreadTotal = chats.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0);
    res.json({ chats, unreadTotal });
  } catch (err) {
    console.error('Fetch admin support chats error:', err);
    res.status(500).json({ message: 'Error fetching support chats', error: err.message });
  }
});

app.patch('/api/admin/support-chats/:id/read', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const chat = await SupportChat.findByIdAndUpdate(
      req.params.id,
      { $set: { unreadByAdmin: 0 } },
      { returnDocument: 'after' }
    );
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    res.json(chat);
  } catch (err) {
    res.status(500).json({ message: 'Error marking chat as read' });
  }
});

app.post('/api/admin/support-chats/:id/reply', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const senderName = String(req.body?.senderName || '').trim();
    const text = String(req.body?.text || '').trim();

    if (!senderName) {
      return res.status(400).json({ message: 'Please enter the sender name to display to the user.' });
    }
    if (!text) {
      return res.status(400).json({ message: 'Reply message is required.' });
    }

    const chat = await SupportChat.findById(req.params.id);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });

    chat.messages.push({
      senderType: 'admin',
      senderName,
      text,
      createdAt: new Date(),
    });
    chat.unreadByAdmin = 0;
    chat.lastMessageAt = new Date();
    await chat.save();

    res.json(chat);
  } catch (err) {
    console.error('Admin reply support chat error:', err);
    res.status(500).json({ message: 'Error sending admin reply', error: err.message });
  }
});

app.patch('/api/admin/support-chats/:id/status', verifyToken, requireSupportAdmin, async (req, res) => {
  try {
    const status = req.body?.status === 'Closed' ? 'Closed' : 'Open';
    const chat = await SupportChat.findByIdAndUpdate(
      req.params.id,
      { $set: { status } },
      { returnDocument: 'after' }
    );
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    res.json(chat);
  } catch (err) {
    res.status(500).json({ message: 'Error updating chat status' });
  }
});

app.get('/', (req, res) => {
  res.send('Microsoft Admin Center Backend API is running...');
});

if (require.main === module && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
}

module.exports = app;
