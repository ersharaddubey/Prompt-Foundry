import { protect } from './auth.js';

// banners.js / travelMemories.js wala hi admin rule (isAdmin / role / ADMIN_EMAILS)
export function isAdminUser(user) {
  const role = String(user?.role || user?.accountType || '').toLowerCase();
  const allowedEmails = String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '')
    .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const emailAllowed = user?.email && allowedEmails.includes(String(user.email).toLowerCase());
  return !!user && (user.isAdmin === true || ['admin', 'superadmin'].includes(role) || !!emailAllowed);
}

export const adminOnly = (req, res, next) => {
  if (!isAdminUser(req.user)) {
    return res.status(403).json({ message: 'Admin access required. Configure ADMIN_EMAILS on the API server.' });
  }
  next();
};

// Vercel Cron "Authorization: Bearer <CRON_SECRET>" bhejta hai; warna admin JWT chahiye.
export const cronOrAdmin = (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization === `Bearer ${secret}`) return next();
  return protect(req, res, (err) => (err ? next(err) : adminOnly(req, res, next)));
};

export const adminGuard = [protect, adminOnly];
