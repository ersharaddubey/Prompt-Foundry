import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { trackActivity } from '../lib/activity.js';

// Where this server has no copy of the login secret (Render), ask the main API to check the token.
const checked = new Map();
async function readToken(token) {
  const main = process.env.MAIN_AUTH_URL;
  if (!main) return jwt.verify(token, process.env.JWT_SECRET);
  if (!(checked.get(token) > Date.now())) {
    const response = await fetch(`${main}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Token rejected');
    if (checked.size > 5000) checked.clear();
    checked.set(token, Date.now() + 5 * 60 * 1000);
  }
  return jwt.decode(token);
}

export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = await readToken(token);
      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        return res.status(401).json({ message: 'User not found' });
      }
      if (req.user.isBlocked) {
        return res.status(403).json({ message: 'Your account has been blocked.' });
      }
      await trackActivity(req.user);
      next();
    } catch (error) {
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};
