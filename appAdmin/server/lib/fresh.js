import jwt from 'jsonwebtoken';

// Admin panel X-Fresh bhejta hai: valid token ke saath cache skip hota hai.
export function wantsFresh(req) {
  if (!req.headers['x-fresh']) return false;
  try {
    jwt.verify(req.headers.authorization?.split(' ')[1], process.env.JWT_SECRET);
    return true;
  } catch {
    return false;
  }
}
