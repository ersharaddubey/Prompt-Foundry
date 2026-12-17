import crypto from 'node:crypto';
import User from '../models/User.js';
import ReferralClaim from '../models/ReferralClaim.js';

export const REFERRAL_CREDITS = 24;

// 1 credit = 1 ad-free hour. Starts at once, or is added after the time still left.
export async function addAdFreeHours(userId, hours) {
  await User.collection.updateOne({ _id: userId }, [
    { $set: { adFreeUntil: { $add: [{ $max: [{ $ifNull: ['$adFreeUntil', '$$NOW'] }, '$$NOW'] }, hours * 3600000] } } },
  ]);
}

const hashDevice = (id) => crypto.createHash('sha256').update(id).digest('hex');

export async function rewardReferrer(newUser, referralCode, deviceId) {
  const code = String(referralCode || '').trim().toLowerCase().replace(/^@/, '');
  if (!code || typeof deviceId !== 'string' || deviceId.length < 8) return;
  const referrer = await User.findOne({ profileId: code }).select('_id isBlocked');
  if (!referrer || referrer.isBlocked || referrer._id.equals(newUser._id)) return;
  try {
    await ReferralClaim.create({ deviceHash: hashDevice(deviceId), referrer: referrer._id });
  } catch (e) {
    if (e.code === 11000) return; // this device was already counted
    throw e;
  }
  await addAdFreeHours(referrer._id, REFERRAL_CREDITS);
  await User.updateOne({ _id: referrer._id }, { $inc: { credits: REFERRAL_CREDITS } });
}
