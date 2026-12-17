import User from '../models/User.js';

export const istDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);

// Counts each IST day the user opens the app, once. Never fails the request.
export async function trackActivity(user) {
  const day = istDay();
  if (user.lastActiveDay === day) return;
  try {
    await User.updateOne(
      { _id: user._id, lastActiveDay: { $ne: day } },
      { $set: { lastActiveDay: day, lastActiveAt: new Date() }, $inc: { activeDays: 1 } }
    );
  } catch (e) {
    console.error('Activity tracking failed:', e.message);
  }
}
