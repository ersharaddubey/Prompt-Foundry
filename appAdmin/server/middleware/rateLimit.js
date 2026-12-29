import RateLimit from '../models/RateLimit.js';

export const rateLimit = ({ name, max, windowMs, key = (req) => req.ip, failClosed = /^(login|register|forgot|reset)/.test(name), message }) => async (req, res, next) => {
  try {
    const slot = Math.floor(Date.now() / windowMs);
    const id = `${name}:${key(req)}:${slot}`;
    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((slot + 1) * windowMs) } };
    const options = { upsert: true, new: true };
    const row = await RateLimit.findOneAndUpdate({ _id: id }, update, options)
      .catch((e) => (e.code === 11000 ? RateLimit.findOneAndUpdate({ _id: id }, update, options) : Promise.reject(e)));
    if (row.count > max) return res.status(429).json({ message: message || 'Too many attempts. Please try again later.' });
    next();
  } catch (e) {
    console.error('Rate limit check failed:', e.message);
    // Auth endpoints fail closed so a DB error cannot remove brute-force protection.
    if (failClosed) return res.status(503).json({ message: message || 'Service temporarily unavailable. Please try again shortly.' });
    next();
  }
};
