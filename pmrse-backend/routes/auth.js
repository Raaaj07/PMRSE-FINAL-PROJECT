const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authenticate, requireRole } = require('../middleware/auth');
const { generateRSAKeyPair, encryptPrivateKey } = require('../utils/crypto');
const { generateOTPSecret, generateQRCode, verifyOTP } = require('../utils/otp');
const { sendWelcomeEmail } = require('../utils/email');
const { logAction } = require('../middleware/audit');

// Helper: send security alert to all admins
async function alertAdmins(io, message) {
  try {
    const admins = await User.find({ role: 'admin', is_active: true }).select('_id');
    if (admins.length === 0) return;
    const notifications = admins.map(a => ({
      user_id: a._id,
      type: 'security',
      message,
    }));
    await Notification.insertMany(notifications, { ordered: false });
    if (io) {
      admins.forEach(a => io.to(a._id.toString()).emit('new_notification'));
    }
  } catch (err) {
    console.error('Failed to alert admins:', err.message);
  }
}

const signToken = (user, expiresIn = '8h') =>
  jwt.sign(
    { id: user._id, username: user.username, role: user.role, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn }
  );

const signTempToken = (userId) =>
  jwt.sign({ id: userId, otp_pending: true }, process.env.JWT_SECRET, { expiresIn: '5m' });

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, role } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'username, email and password are required' });
    }
    const validRoles = ['owner', 'searcher'];
    const userRole = validRoles.includes(role) ? role : 'searcher';

    const exists = await User.findOne({ $or: [{ username }, { email }] });
    if (exists) return res.status(409).json({ error: 'Username or email already in use' });

    const password_hash = await bcrypt.hash(password, 12);
    const { publicKey, privateKey } = await generateRSAKeyPair();
    const encryptedPrivateKey = encryptPrivateKey(privateKey);

    const user = await User.create({
      username, email, password_hash,
      role: userRole,
      public_key: publicKey,
      private_key: encryptedPrivateKey,
    });

    // Send welcome email asynchronously without blocking the registration response
    sendWelcomeEmail(email, username, userRole).catch((err) => {
      console.error('Failed to send welcome email:', err.message);
    });

    await logAction({ userId: user._id, action: 'REGISTER', target: email, status: 'success' });

    res.status(201).json({
      message: 'Account created successfully',
      user: { id: user._id, username, email, role: userRole, public_key: publicKey },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    if (!user.is_active) return res.status(403).json({ error: 'Account is deactivated' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      await logAction({ userId: user._id, action: 'LOGIN', status: 'failure', detail: 'Wrong password' });
      await alertAdmins(req.io, `⚠️ Failed login attempt for user "${user.username}" (${email}) — wrong password.`);
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    if (user.otp_enabled) {
      const tempToken = signTempToken(user._id);
      return res.json({ otp_required: true, temp_token: tempToken });
    }

    const token = signToken(user);
    await logAction({ userId: user._id, action: 'LOGIN', status: 'success' });
    res.json({ token, user: { id: user._id, username: user.username, email, role: user.role, public_key: user.public_key } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', async (req, res) => {
  try {
    const { temp_token, code } = req.body;
    if (!temp_token || !code) return res.status(400).json({ error: 'temp_token and code required' });

    let decoded;
    try {
      decoded = jwt.verify(temp_token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired temp token' });
    }
    if (!decoded.otp_pending) return res.status(400).json({ error: 'Not an OTP token' });

    const user = await User.findById(decoded.id);
    if (!user || !user.otp_secret) return res.status(401).json({ error: 'User not found' });

    const valid = verifyOTP(code, user.otp_secret);
    if (!valid) {
      await logAction({ userId: user._id, action: 'VERIFY_OTP', status: 'failure' });
      await alertAdmins(req.io, `⚠️ Failed OTP verification for user "${user.username}" (${user.email}) — invalid 2FA code.`);
      return res.status(401).json({ error: 'Invalid OTP code' });
    }

    const token = signToken(user);
    await logAction({ userId: user._id, action: 'VERIFY_OTP', status: 'success' });
    res.json({ token, user: { id: user._id, username: user.username, email: user.email, role: user.role, public_key: user.public_key } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'OTP verification failed' });
  }
});

// POST /api/auth/setup-otp
router.post('/setup-otp', authenticate, async (req, res) => {
  try {
    const { secret, otpauthUrl } = generateOTPSecret(req.user.username);
    const qrCode = await generateQRCode(otpauthUrl);
    // Store secret temporarily (not enabled until confirmed)
    await User.findByIdAndUpdate(req.user._id, { otp_secret: secret });
    res.json({ secret, otpauthUrl, qrCode });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'OTP setup failed' });
  }
});

// POST /api/auth/enable-otp
router.post('/enable-otp', authenticate, async (req, res) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.user._id);
    if (!user.otp_secret) return res.status(400).json({ error: 'Run setup-otp first' });

    const valid = verifyOTP(code, user.otp_secret);
    if (!valid) return res.status(400).json({ error: 'Invalid OTP code' });

    await User.findByIdAndUpdate(req.user._id, { otp_enabled: true });
    await logAction({ userId: req.user._id, action: 'ENABLE_OTP', status: 'success' });
    res.json({ message: 'Two-factor authentication enabled' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to enable OTP' });
  }
});

// POST /api/auth/revoke-otp
router.post('/revoke-otp', authenticate, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { otp_enabled: false, otp_secret: null });
    await logAction({ userId: req.user._id, action: 'REVOKE_OTP', status: 'success' });
    res.json({ message: 'Two-factor authentication revoked' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to revoke OTP' });
  }
});

// GET /api/auth/profile
router.get('/profile', authenticate, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password_hash -otp_secret -private_key');
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// GET /api/auth/users — admin only
router.get('/users', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password_hash -otp_secret -private_key').sort('-createdAt');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// PATCH /api/auth/users/:id/status — admin toggle active/inactive
router.patch('/users/:id/status', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { is_active } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { is_active: Boolean(is_active) },
      { new: true }
    ).select('-password_hash -otp_secret');
    if (!user) return res.status(404).json({ error: 'User not found' });
    await logAction({
      userId: req.user._id,
      action: 'TOGGLE_USER_STATUS',
      target: user.email,
      status: 'success',
      detail: `Set is_active=${is_active}`,
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update user status' });
  }
});

// PATCH /api/auth/users/:id/revoke-otp — admin revoke OTP for a specific user
router.patch('/users/:id/revoke-otp', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { otp_enabled: false, otp_secret: null },
      { new: true }
    ).select('-password_hash -otp_secret');
    if (!user) return res.status(404).json({ error: 'User not found' });
    await logAction({
      userId: req.user._id,
      action: 'ADMIN_REVOKE_OTP',
      target: user.email,
      status: 'success',
      detail: `Revoked 2FA for user ${user.username}`,
    });
    res.json({ message: 'Two-factor authentication revoked', user });
  } catch (err) {
    res.status(500).json({ error: 'Failed to revoke OTP for user' });
  }
});

// GET /api/auth/blocked-users — admin and owner can view blocked users
router.get('/blocked-users', authenticate, requireRole('admin', 'owner'), async (req, res) => {
  try {
    const blocked = await User.find({ is_active: false })
      .select('username email role createdAt')
      .sort('-updatedAt');
    res.json(blocked);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch blocked users' });
  }
});

// PATCH /api/auth/users/:id/unblock — admin and owner can unblock a user
router.patch('/users/:id/unblock', authenticate, requireRole('admin', 'owner'), async (req, res) => {
  try {
    const targetUser = await User.findById(req.params.id).select('-password_hash -otp_secret -private_key');
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    // Owners cannot unblock admin accounts
    if (targetUser.role === 'admin' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can unblock other admins' });
    }

    targetUser.is_active = true;
    await targetUser.save();

    await logAction({
      userId: req.user._id,
      action: 'UNBLOCK_USER',
      target: targetUser.email,
      status: 'success',
      detail: `User ${targetUser.username} unblocked by ${req.user.username} (${req.user.role})`,
    });

    res.json({ message: `User "${targetUser.username}" has been unblocked`, user: targetUser });
  } catch (err) {
    res.status(500).json({ error: 'Failed to unblock user' });
  }
});

module.exports = router;