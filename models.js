const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
  title: String,
  description: String,
  severity: { type: String, default: 'Normal' },
  email: String,
  phone: String,
  status: { type: String, default: 'Open' },
  createdAt: { type: Date, default: Date.now },
  replies: [{
    message: String,
    sender: String,
    createdAt: { type: Date, default: Date.now }
  }]
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

const managedUserSchema = new mongoose.Schema({
  legacyId: { type: Number, index: true },
  firstName: { type: String, default: '' },
  lastName: { type: String, default: '' },
  name: { type: String, required: true },
  username: { type: String, required: true, unique: true },
  domain: { type: String, default: 'halalfood2021.onmicrosoft.com' },
  licenses: { type: String, default: 'Unlicensed' },
  password: { type: String, default: '' },
  requireChangePassword: { type: Boolean, default: false },
  signInStatus: { type: String, enum: ['Allowed', 'Blocked'], default: 'Allowed' },
  location: { type: String, default: 'United Kingdom' },
  groups: { type: [String], default: ['Halal Food Authority'] },
  roles: { type: [String], default: ['User (no administrator access)'] },
  extraRolesCount: { type: Number, default: 0 },
  hasKey: { type: Boolean, default: false },
  status: { type: String, enum: ['Active', 'Deleted'], default: 'Active', index: true },
  createdFromIp: { type: String, default: '' },
  deletedAt: { type: Date, default: null },
  deletedBy: { type: String, default: '' },
}, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      return ret;
    }
  },
  toObject: { virtuals: true }
});

const adminActivitySchema = new mongoose.Schema({
  actionType: { type: String, required: true, index: true },
  category: { type: String, default: 'Users' },
  title: { type: String, required: true },
  description: { type: String, required: true },
  actor: {
    name: { type: String, default: 'Administrator' },
    email: { type: String, default: '' },
    role: { type: String, default: 'admin' },
    ipAddress: { type: String, default: '' },
  },
  ipAddress: { type: String, default: '', index: true },
  target: {
    userId: String,
    firstName: String,
    lastName: String,
    displayName: String,
    username: String,
    domain: String,
    licenses: String,
  },
  details: { type: mongoose.Schema.Types.Mixed, default: {} },
  isRead: { type: Boolean, default: false },
  emailNotification: {
    sent: { type: Boolean, default: false },
    status: { type: String, default: 'pending' },
    recipient: { type: String, default: '' },
    resendId: { type: String, default: '' },
    error: { type: String, default: '' },
    sentAt: { type: Date, default: null },
  },
}, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      return ret;
    }
  },
  toObject: { virtuals: true }
});

const adminConfigSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'default' },
  adminEmail: { type: String, default: '' },
  fromEmail: { type: String, default: '' },
  emailEnabled: { type: Boolean, default: true },
  notifyOnLogin: { type: Boolean, default: true },
}, { timestamps: true });

const adminAccountSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: String, enum: ['admin', 'support'], required: true },
  roles: { type: [String], default: ['Global Administrator'] },
  isAdmin: { type: Boolean, default: true },
  isSupportAdmin: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
}, { timestamps: true });

const supportChatSchema = new mongoose.Schema({
  userEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  userName: { type: String, default: 'User' },
  status: { type: String, enum: ['Open', 'Closed'], default: 'Open' },
  unreadByAdmin: { type: Number, default: 0 },
  lastMessageAt: { type: Date, default: Date.now },
  messages: [{
    senderType: { type: String, enum: ['user', 'admin', 'assistant'], required: true },
    senderName: { type: String, required: true },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  }],
}, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      return ret;
    }
  },
  toObject: { virtuals: true }
});

const userPresenceSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  name: { type: String, default: '' },
  role: { type: String, default: 'user' },
  roles: { type: [String], default: [] },
  isAdmin: { type: Boolean, default: false },
  isSupportAdmin: { type: Boolean, default: false },
  ipAddress: { type: String, default: '' },
  currentPage: { type: String, default: '/dashboard' },
  userAgent: { type: String, default: '' },
  isOnline: { type: Boolean, default: true },
  lastLoginAt: { type: Date, default: null },
  lastSeenAt: { type: Date, default: Date.now, index: true },
}, {
  timestamps: true,
  toJSON: {
    virtuals: true,
    transform: (doc, ret) => {
      ret.id = ret._id.toString();
      return ret;
    }
  },
  toObject: { virtuals: true }
});

const Ticket = mongoose.models.Ticket || mongoose.model('Ticket', ticketSchema);
const ManagedUser = mongoose.models.ManagedUser || mongoose.model('ManagedUser', managedUserSchema);
const AdminActivity = mongoose.models.AdminActivity || mongoose.model('AdminActivity', adminActivitySchema);
const AdminConfig = mongoose.models.AdminConfig || mongoose.model('AdminConfig', adminConfigSchema);
const AdminAccount = mongoose.models.AdminAccount || mongoose.model('AdminAccount', adminAccountSchema);
const SupportChat = mongoose.models.SupportChat || mongoose.model('SupportChat', supportChatSchema);
const UserPresence = mongoose.models.UserPresence || mongoose.model('UserPresence', userPresenceSchema);

module.exports = {
  Ticket,
  ManagedUser,
  AdminActivity,
  AdminConfig,
  AdminAccount,
  SupportChat,
  UserPresence,
};
