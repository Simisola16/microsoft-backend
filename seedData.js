const { ManagedUser, AdminAccount } = require('./models');

const LIVE_LICENSE_OVERRIDES = {
  'akbar@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard , Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'ali@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard , Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'amir@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard , Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'Caner@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'enas@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard , Microsoft Power Automate Free',
  'haidir@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'Hameed@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard',
  'hifza@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'imtiaz@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'jaweria@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'Khadija@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard',
  'wahab@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard , Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'muhammed@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'rashid@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard , Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'riaz@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard',
  'sadia@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'shabeeb@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic , Microsoft Power Automate Free',
  'shahriar@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Standard',
  'shehab@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'shirin@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Basic',
  'ict@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard',
  'lekan@halalfood2021.onmicrosoft.com':
    'Microsoft 365 Business Premium , Microsoft 365 Business Standard',
  'uroos@halalfood2021.onmicrosoft.com': 'Unlicensed',
};

const GLOBAL_ADMIN_EMAILS = new Set([
  'ict@halalfood2021.onmicrosoft.com',
  'lekan@halalfood2021.onmicrosoft.com',
  'ameer@halalfood2021.onmicrosoft.com',
]);

const BASE_SEED_USERS = [
  { legacyId: 1, name: 'Akbar Hussain', username: 'akbar@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 2, name: 'Ali Niaz', username: 'ali@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 3, name: 'Amir Masoom', username: 'amir@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 4, name: 'Caner Guzelgonul', username: 'Caner@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 5, name: 'Enas Alqatarneh (HFA)', username: 'enas@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 6, name: 'Haidir H', username: 'haidir@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 7, name: 'Hameed Yakubu', username: 'Hameed@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 8, name: 'Hifza Ibrahim', username: 'hifza@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 9, name: 'Imtiaz Hussain', username: 'imtiaz@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 10, name: 'Jaweria Asad', username: 'jaweria@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 11, name: 'Khadija Xie', username: 'Khadija@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 12, name: 'Mufty AbdulWahab', username: 'wahab@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 13, name: 'Muhammed Amir', username: 'muhammed@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 14, name: 'Rashid Abasi', username: 'rashid@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 15, name: 'Riaz Patel', username: 'riaz@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 16, name: 'Sadia Anjum', username: 'sadia@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 17, name: 'Shabeeb Ali', username: 'shabeeb@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 18, name: 'Shahriar Ahmed Sizan', username: 'shahriar@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 19, name: 'Shehab Udeen', username: 'shehab@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 20, name: 'Shirin Aghaei', username: 'shirin@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 21, name: 'Taoheed Ogundapo', username: 'ict@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 22, name: 'Taoheed Olalekan', username: 'lekan@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed', hasKey: true },
  { legacyId: 23, name: 'Umme Uroos', username: 'uroos@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  { legacyId: 24, name: 'Ameer', username: 'ameer@halalfood2021.onmicrosoft.com', licenses: 'Unlicensed' },
  {
    legacyId: 101,
    name: 'Akbar Akbar',
    username: 'akbar@halalfoodauthority.com',
    licenses: 'Microsoft 365 Business Basic',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['User (no administrator access)'],
  },
  {
    legacyId: 102,
    name: 'Ali Niaz',
    username: 'ali@halalfoodauthority.com',
    licenses: 'Microsoft 365 Business Basic , Microsoft Power Automate Free',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['User (no administrator access)'],
  },
  {
    legacyId: 103,
    name: 'Amir Masoom',
    username: 'amir@halalfoodauthority.com',
    licenses: 'Microsoft 365 Business Basic , Microsoft Power Automate Free',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['User (no administrator access)'],
  },
  {
    legacyId: 104,
    name: 'muhayad ola',
    username: 'muhayad@halalfoodauthority.com',
    licenses: 'Microsoft 365 Business Standard',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['AI Administrator', 'Teams Administrator', 'Exchange Administrator'],
    extraRolesCount: 8,
  },
  {
    legacyId: 105,
    name: 'nagla.ahmed',
    username: 'nagla.ahmed@halalfood2021.onmicrosoft.com',
    licenses: 'Unlicensed',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['User (no administrator access)'],
  },
  {
    legacyId: 106,
    name: 'Portal - Halal Food Authority',
    username: 'portal@halalfoodauthority.com',
    licenses: 'Microsoft 365 Business Basic',
    signInStatus: 'Allowed',
    location: 'United Kingdom',
    groups: ['Halal Food Authority'],
    roles: ['User (no administrator access)'],
  },
  {
    legacyId: 999,
    name: 'Old Account',
    username: 'old@halalfood2021.onmicrosoft.com',
    licenses: 'Unlicensed',
    status: 'Deleted',
    deletedAt: new Date('2026-05-01T10:00:00.000Z'),
    deletedBy: 'System',
  },
];

function splitName(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || '',
    lastName: parts.slice(1).join(' ') || '',
  };
}

let seedPromise = null;

async function ensureUsersSeeded() {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    const count = await ManagedUser.countDocuments();
    if (count > 0) return;

    const docs = BASE_SEED_USERS.map((u) => {
      const { firstName, lastName } = splitName(u.name);
      const upgradedLicense =
        u.licenses === 'Unlicensed' && LIVE_LICENSE_OVERRIDES[u.username]
          ? LIVE_LICENSE_OVERRIDES[u.username]
          : u.licenses || 'Unlicensed';
      const domain = (u.username || '').split('@')[1] || 'halalfood2021.onmicrosoft.com';
      const roles =
        u.roles ||
        (GLOBAL_ADMIN_EMAILS.has((u.username || '').toLowerCase())
          ? ['Global Administrator']
          : ['User (no administrator access)']);

      return {
        ...u,
        firstName,
        lastName,
        domain,
        licenses: upgradedLicense,
        password: u.password || process.env.DEFAULT_USER_PASSWORD || '',
        signInStatus: u.signInStatus || 'Allowed',
        location: u.location || 'United Kingdom',
        groups: u.groups || ['Halal Food Authority'],
        roles,
        status: u.status || 'Active',
      };
    });

    await ManagedUser.insertMany(docs, { ordered: false }).catch((err) => {
      if (err.code !== 11000) console.error('Seed users error:', err);
    });
  })();

  try {
    await seedPromise;
  } finally {
    seedPromise = null;
  }
}

async function ensureAdminAccountsSeeded() {
  const envEntries = [
    {
      email: (process.env.PRIMARY_ADMIN_EMAIL || '').trim().toLowerCase(),
      password: process.env.PRIMARY_ADMIN_PASSWORD || '',
      name: (process.env.PRIMARY_ADMIN_NAME || 'Administrator').trim(),
      role: 'admin',
      roles: ['Global Administrator'],
      isAdmin: true,
      isSupportAdmin: false,
    },
    {
      email: (process.env.SECONDARY_ADMIN_EMAIL || '').trim().toLowerCase(),
      password: process.env.SECONDARY_ADMIN_PASSWORD || '',
      name: (process.env.SECONDARY_ADMIN_NAME || 'Administrator').trim(),
      role: 'admin',
      roles: ['Global Administrator'],
      isAdmin: true,
      isSupportAdmin: false,
    },
    {
      email: (process.env.SUPPORT_ADMIN_EMAIL || '').trim().toLowerCase(),
      password: process.env.SUPPORT_ADMIN_PASSWORD || '',
      name: (process.env.SUPPORT_ADMIN_NAME || 'Support Administrator').trim(),
      role: 'support',
      roles: ['Support Administrator'],
      isAdmin: false,
      isSupportAdmin: true,
    },
  ].filter((a) => a.email && a.password);

  for (const acct of envEntries) {
    await AdminAccount.findOneAndUpdate(
      { email: acct.email },
      { $setOnInsert: { ...acct, active: true } },
      { upsert: true, new: true }
    );
  }
}

module.exports = { ensureUsersSeeded, ensureAdminAccountsSeeded };
