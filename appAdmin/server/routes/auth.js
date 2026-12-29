import express from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import PasswordReset from '../models/PasswordReset.js';
import { isMailConfigured, sendPasswordResetOtp } from '../lib/mailer.js';
import { deleteAccountData } from '../lib/deleteAccount.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { isValidAvatar } from '../lib/avatars.js';
import { trackActivity } from '../lib/activity.js';
import { rewardReferrer } from '../lib/referral.js';
import { LOGIN_ERROR } from '../lib/messages.js';

const router = express.Router();

const MINUTE = 60 * 1000;
const loginLimits = [
  rateLimit({ name: 'login-ip', max: 50, windowMs: 15 * MINUTE, message: LOGIN_ERROR }),
  rateLimit({ name: 'login-account', max: 10, windowMs: 15 * MINUTE, message: LOGIN_ERROR, key: (req) => `${req.ip}:${String(req.body?.email || '').trim().toLowerCase()}` }),
];
const registerLimit = rateLimit({ name: 'register', max: 10, windowMs: 60 * MINUTE });
const emailKey = (req) => `${req.ip}:${String(req.body?.email || '').trim().toLowerCase()}`;
const forgotLimits = [
  rateLimit({ name: 'forgot-ip', max: 20, windowMs: 60 * MINUTE }),
  rateLimit({ name: 'forgot-account', max: 5, windowMs: 15 * MINUTE, key: emailKey }),
];
const resetLimits = [
  rateLimit({ name: 'reset-ip', max: 30, windowMs: 15 * MINUTE }),
  rateLimit({ name: 'reset-account', max: 10, windowMs: 15 * MINUTE, key: emailKey }),
];

const OTP_MINUTES = 10;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;
const hashOtp = (userId, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${userId}:${otp}`).digest('hex');
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const areStrings = (...values) => values.every((v) => typeof v === 'string' && v);

const PROFILE_ID_RE = /^[a-z0-9_.]{3,24}$/;

// Give every profile a unique ID (e.g. "sharad4821"); users can edit it later.
async function ensureProfileId(user) {
  if (user.profileId) return user;
  const base = (user.name || 'user').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'user';
  for (let i = 0; i < 8; i += 1) {
    const candidate = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
    if (!(await User.exists({ profileId: candidate }))) {
      user.profileId = candidate;
      try { await user.save(); return user; } catch (_) { user.profileId = undefined; }
    }
  }
  return user;
}

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    profileId: user.profileId || '',
    email: user.email,
    avatar: user.avatar || '',
    credits: user.credits,
    adFreeUntil: user.adFreeUntil,
    favorites: user.favorites,
  };
}

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};


// Register
router.post('/register', registerLimit, async (req, res) => {
  try {
    const { name, email, password, referralCode } = req.body;

    if (!areStrings(name, email, password)) {
      return res.status(400).json({ message: 'Please fill all fields' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const user = await User.create({ name, email, password });
    await ensureProfileId(user);
    // A referral problem must never fail the signup itself.
    await rewardReferrer(user, referralCode).catch((e) => console.error('Referral reward failed:', e.message));

    res.status(201).json({
      _id: user._id,
      name: user.name,
      profileId: user.profileId || '',
      email: user.email,
      avatar: user.avatar || '',
      credits: user.credits,
      adFreeUntil: user.adFreeUntil,
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Login
router.post('/login', loginLimits, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!areStrings(email, password)) return res.status(400).json({ message: LOGIN_ERROR });

    const user = await User.findOne({ email });
    if (user && (await user.comparePassword(password))) {
      if (user.isBlocked) return res.status(403).json({ message: LOGIN_ERROR });
      await ensureProfileId(user);
      res.json({
        _id: user._id,
        name: user.name,
        profileId: user.profileId || '',
        email: user.email,
        avatar: user.avatar || '',
        credits: user.credits,
        adFreeUntil: user.adFreeUntil,
        favorites: user.favorites,
        token: generateToken(user._id),
      });
    } else {
      res.status(401).json({ message: LOGIN_ERROR });
    }
  } catch (error) {
    console.error('Login failed:', error.message);
    res.status(500).json({ message: LOGIN_ERROR });
  }
});

// Forgot password, step 1: email a 6-digit OTP.
// Always answers the same way so nobody can find out which emails are registered.
router.post('/forgot-password', forgotLimits, async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    if (!isMailConfigured()) {
      console.error('Forgot password: SMTP_HOST / SMTP_USER / SMTP_PASS are not set.');
      return res.status(503).json({ message: 'Password reset is not available right now. Please contact support.' });
    }

    const generic = { message: 'If this email is registered, a 6-digit code has been sent.', resendAfter: OTP_RESEND_SECONDS };
    const user = await User.findOne({ email }).select('_id name email isBlocked');
    if (!user || user.isBlocked) return res.json(generic);

    // Do not send a new code if one was sent a moment ago.
    const existing = await PasswordReset.findOne({ user: user._id }).select('createdAt updatedAt').lean();
    if (existing && Date.now() - new Date(existing.updatedAt).getTime() < (OTP_RESEND_SECONDS - 5) * 1000) return res.json(generic);

    const otp = String(crypto.randomInt(100000, 1000000));
    await PasswordReset.findOneAndUpdate(
      { user: user._id },
      { otpHash: hashOtp(user._id, otp), attempts: 0, expiresAt: new Date(Date.now() + OTP_MINUTES * 60 * 1000) },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    try {
      await sendPasswordResetOtp(user.email, user.name, otp, OTP_MINUTES);
    } catch (e) {
      console.error('Password reset email failed:', e.message);
      await PasswordReset.deleteOne({ user: user._id });
    }
    res.json(generic);
  } catch (error) {
    console.error('Forgot password failed:', error.message);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Forgot password, step 2: check the OTP and set the new password.
router.post('/reset-password', resetLimits, async (req, res) => {
  const invalid = () => res.status(400).json({ message: 'Invalid or expired code. Please request a new one.' });
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const password = req.body?.password;
    if (!email || !/^\d{6}$/.test(otp)) return res.status(400).json({ message: 'Enter the 6-digit code from your email.' });
    if (typeof password !== 'string' || password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    if (password.length > 128) return res.status(400).json({ message: 'Password is too long.' });

    const user = await User.findOne({ email });
    if (!user || user.isBlocked) return invalid();
    const reset = await PasswordReset.findOne({ user: user._id });
    if (!reset || reset.expiresAt <= new Date() || reset.attempts >= OTP_MAX_ATTEMPTS) {
      if (reset) await PasswordReset.deleteOne({ _id: reset._id });
      return invalid();
    }
    if (!sameHash(reset.otpHash, hashOtp(user._id, otp))) {
      reset.attempts += 1;
      if (reset.attempts >= OTP_MAX_ATTEMPTS) await reset.deleteOne();
      else await reset.save();
      return res.status(400).json({ message: 'Wrong code. Please check and try again.' });
    }

    user.password = password; // hashed by the User pre-save hook
    await user.save();
    await PasswordReset.deleteOne({ _id: reset._id });
    res.json({ message: 'Password updated. Please log in with your new password.' });
  } catch (error) {
    console.error('Reset password failed:', error.message);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Get me
router.get('/me', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ message: 'No token' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password').populate('favorites');
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked.' });

    await ensureProfileId(user);
    await trackActivity(user);
    res.json(user);
  } catch (error) {
    res.status(401).json({ message: 'Not authorized' });
  }
});

// Update profile name
router.patch('/profile', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const name = String(req.body.name ?? user.name).trim();
    if (!name || name.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters' });
    }
    if (name.length > 60) {
      return res.status(400).json({ message: 'Name is too long' });
    }
    user.name = name;

    if (req.body.avatar !== undefined) {
      // Only built-in cartoon avatars are accepted; photos are never uploaded or stored.
      if (!isValidAvatar(req.body.avatar)) return res.status(400).json({ message: 'Choose one of the built-in avatars.' });
      user.avatar = req.body.avatar;
    }

    if (req.body.profileId !== undefined) {
      const pid = String(req.body.profileId || '').trim().toLowerCase().replace(/^@/, '');
      if (!PROFILE_ID_RE.test(pid)) {
        return res.status(400).json({ message: 'Profile ID must be 3-24 characters: letters, numbers, _ or .' });
      }
      if (pid !== user.profileId && (await User.exists({ profileId: pid, _id: { $ne: user._id } }))) {
        return res.status(409).json({ message: 'This Profile ID is already taken.' });
      }
      user.profileId = pid;
    }
    await ensureProfileId(user);
    await user.save();
    res.json(publicUser(user));
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Delete account
router.delete('/account', protect, async (req, res) => {
  try {
    await deleteAccountData(req.user._id);
    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Account deletion failed:', error.message);
    res.status(500).json({ message: 'Could not delete the account. Please try again.' });
  }
});

export default router;
