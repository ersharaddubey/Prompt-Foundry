import User from '../models/User.js';
import DoorProgress from '../models/DoorProgress.js';

export const REFERRAL_CREDITS = 24;
export const REFERRAL_FREEZE_TOKENS = 7;

// 1 credit = 1 ad-free hour. Starts at once, or is added after the time still left.
export async function addAdFreeHours(userId, hours) {
  await User.collection.updateOne({ _id: userId }, [
    { $set: { adFreeUntil: { $add: [{ $max: [{ $ifNull: ['$adFreeUntil', '$$NOW'] }, '$$NOW'] }, hours * 3600000] } } },
  ]);
}

export async function rewardReferrer(newUser, referralCode) {
  const code = String(referralCode || '').trim().toLowerCase().replace(/^@/, '');
  if (!code) return;
  const referrer = await User.findOne({ profileId: code }).select('_id isBlocked');
  if (!referrer || referrer.isBlocked || referrer._id.equals(newUser._id)) return;
  await addAdFreeHours(referrer._id, REFERRAL_CREDITS);
  await User.updateOne({ _id: referrer._id }, { $inc: { credits: REFERRAL_CREDITS } });
  // 7 freeze sticks: each covers 1 hard-penalty day before doors close.
  await DoorProgress.findOneAndUpdate(
    { user: referrer._id },
    { $inc: { freezeTokens: REFERRAL_FREEZE_TOKENS }, $setOnInsert: { user: referrer._id } },
    { upsert: true },
  );
}
