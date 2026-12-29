import User from '../models/User.js';
import DoorProgress from '../models/DoorProgress.js';
import DoorTeam from '../models/DoorTeam.js';

export const REFERRAL_CREDITS = 24;
export const REFERRAL_FREEZE_TOKENS = 7;

// 1 credit = 1 ad-free hour. Starts at once, or is added after the time still left.
export async function addAdFreeHours(userId, hours) {
  await User.collection.updateOne({ _id: userId }, [
    { $set: { adFreeUntil: { $add: [{ $max: [{ $ifNull: ['$adFreeUntil', '$$NOW'] }, '$$NOW'] }, hours * 3600000] } } },
  ]);
}

async function addFreezeToUserAndTeam(userId) {
  await DoorProgress.findOneAndUpdate(
    { user: userId },
    { $inc: { freezeTokens: REFERRAL_FREEZE_TOKENS }, $setOnInsert: { user: userId } },
    { upsert: true },
  );
  // Active squad bhi +7 freeze (Blue Tick team rule: referral = squad freeze)
  const team = await DoorTeam.findOne({ members: { $elemMatch: { user: userId, isActive: true } } });
  if (team) {
    team.freezeTokens = (team.freezeTokens || 0) + REFERRAL_FREEZE_TOKENS;
    await team.save();
  }
}

export async function rewardReferrer(newUser, referralCode) {
  const raw = String(referralCode || '').trim();
  if (!raw) return;

  // 1) Squad invite code (Team Hub share) — 6 char team code
  const teamCode = raw.toUpperCase();
  if (/^[A-Z0-9]{4,8}$/.test(teamCode)) {
    const team = await DoorTeam.findOne({ code: teamCode });
    if (team) {
      team.freezeTokens = (team.freezeTokens || 0) + REFERRAL_FREEZE_TOKENS;
      await team.save();
      // Owner ko bhi solo freeze + ad-free (classic Blue Tick referral)
      if (team.owner) {
        await addAdFreeHours(team.owner, REFERRAL_CREDITS);
        await User.updateOne({ _id: team.owner }, { $inc: { credits: REFERRAL_CREDITS } }).catch(() => {});
        await DoorProgress.findOneAndUpdate(
          { user: team.owner },
          { $inc: { freezeTokens: REFERRAL_FREEZE_TOKENS }, $setOnInsert: { user: team.owner } },
          { upsert: true },
        );
      }
      return;
    }
  }

  // 2) Profile referral (profileId)
  const code = raw.toLowerCase().replace(/^@/, '');
  const referrer = await User.findOne({ profileId: code }).select('_id isBlocked');
  if (!referrer || referrer.isBlocked || referrer._id.equals(newUser._id)) return;
  await addAdFreeHours(referrer._id, REFERRAL_CREDITS);
  await User.updateOne({ _id: referrer._id }, { $inc: { credits: REFERRAL_CREDITS } });
  // 7 freeze sticks: solo + active squad (Blue Tick rule)
  await addFreezeToUserAndTeam(referrer._id);
}
