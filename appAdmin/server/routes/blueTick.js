import express from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import DoorProgress from '../models/DoorProgress.js';
import DoorTeam from '../models/DoorTeam.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { addAdFreeHours } from '../lib/referral.js';
import { notifyUser } from '../lib/push.js';
import { postToGroup } from '../lib/groupFeed.js';

const router = express.Router();
const DAY = 24 * 60 * 60 * 1000;
const PENALTY = 5;
const MAX_MEMBERS = 4;
const FULL_MESSAGE = `This squad is full (${MAX_MEMBERS} members).`;
const MILESTONES = [10, 25, 50, 100];
const MILESTONE_ADFREE_HOURS = { 10: 1, 25: 2, 50: 6, 100: 24 };
const THEMES = ['#3978E8', '#8B5CF6', '#EC4899', '#F97316', '#14B8A6', '#EAB308', '#EF4444', '#64748B'];
const SHARE_PLATFORMS = new Set(['whatsapp', 'instagram', 'other']);

const wrap = (fn) => (req, res) => fn(req, res).catch((error) => {
  console.error('Blue Tick progress error:', error.message, error.stack);
  res.status(500).json({
    message: error.message || 'Could not update challenge progress.',
    code: 'BLUE_TICK_ERROR',
  });
});

const dayKey = (d = new Date()) => {
  const x = new Date(d);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`;
};

const prevDayKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dayKey(dt);
};

function makeTeamCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}


// Anonymous Gen-Z squad names: kisi bhi group ka naam creator ke asli naam se nahi banta (privacy).
const GENZ_ADJ = ['Mystic', 'Neon', 'Glitch', 'Cosmic', 'Sneaky', 'Chill', 'Turbo', 'Pixel', 'Savage', 'Lowkey', 'Hyper', 'Vibe', 'Cyber', 'Rogue', 'Sigma', 'Lunar', 'Spicy', 'Zen', 'Atomic', 'Ghost'];
const GENZ_NOUN = ['Titans', 'Pandas', 'Wolves', 'Vibes', 'Ninjas', 'Legends', 'Goblins', 'Rebels', 'Squad', 'Gang', 'Crew', 'Phoenix', 'Vikings', 'Falcons', 'Memers', 'Gamers', 'Mavericks', 'Nomads', 'Sharks', 'Dragons'];

function genZTeamName(seed) {
  let a;
  let b;
  if (seed) {
    // deterministic (legacy squads ko hamesha same naam milta hai)
    let h = 0;
    for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    a = GENZ_ADJ[h % GENZ_ADJ.length];
    b = GENZ_NOUN[Math.floor(h / GENZ_ADJ.length) % GENZ_NOUN.length];
  } else {
    // Default featured squad brand
    return 'Mystic Titans';
  }
  return `${a} ${b}`;
}

function cleanTeamName(raw) {
  // control chars/extra spaces hatao, 2-30 chars
  const n = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);
  return n.length >= 2 ? n : '';
}

// Purane squads ("<Name>'s squad") ka asli naam kabhi expose na ho.
function publicTeamName(team) {
  const n = String(team?.name || '');
  if (/'s squad$/i.test(n)) return genZTeamName(team.code || String(team._id));
  return n;
}

function memberIds(team) {
  return (team.members || []).map((m) => String(m.user));
}

function teamMemberPayload(team) {
  return (team.members || []).map((m) => ({
    id: String(m.user),
    name: m.name || 'Member',
    joinedAt: m.joinedAt,
    strikes: m.strikes || 0,
    isActive: !!m.isActive,
  }));
}

function joinRequestPayload(team) {
  return (team.joinRequests || []).map((r) => ({
    id: String(r.user),
    name: r.name || 'Player',
    at: r.at,
  }));
}

const serializeSolo = (p, extras = {}) => {
  const totalCompleted = p.totalCompleted || 0;
  const level = Math.floor(totalCompleted / 100) + 1;
  const today = dayKey();
  const platformsToday = p.shareRecoverDay === today ? (p.shareRecoverPlatforms || []) : [];
  return {
    mode: 'solo',
    team: null,
    opened: p.opened,
    pending: p.pending,
    lastAt: p.lastAt ? new Date(p.lastAt).getTime() : 0,
    totalCompleted,
    completed: totalCompleted >= 100,
    level,
    cycleCompleted: totalCompleted % 100,
    themeColor: p.themeColor,
    needsThemeChoice: totalCompleted > 0 && totalCompleted % 100 === 0 && p.themeAwardedAtTotal !== totalCompleted,
    streak: p.streak || 0,
    longestStreak: p.longestStreak || 0,
    softWarning: !!extras.softWarning,
    hoursLeft: extras.hoursLeft ?? null,
    milestoneJustHit: extras.milestoneJustHit ?? null,
    milestonesClaimed: p.milestonesClaimed || [],
    recoverableDays: p.recoverableDays || 0,
    freezeTokens: p.freezeTokens || 0,
    sharePlatformsToday: platformsToday,
    canShareRecover: (p.recoverableDays || 0) > 0,
    streakBeforeBreak: p.streakBeforeBreak || 0,
    bonusAvailable: extras.bonusAvailable ?? (p.lastBonusDay !== today),
    lastBonusDay: p.lastBonusDay || null,
    adFreeHoursGranted: extras.adFreeHoursGranted ?? null,
  };
};

const serializeTeam = (team, userId, extras = {}) => {
  const totalCompleted = team.totalCompleted || 0;
  const level = Math.floor(totalCompleted / 100) + 1;
  const today = dayKey();
  const sharesToday = team.shareRecoverDay === today ? (team.shareRecoverBy || []) : [];
  const sharedIds = [...new Set(sharesToday.map((s) => String(s.user)))];
  const members = teamMemberPayload(team);
  const need = members.length;
  const have = sharedIds.length;
  const iShared = sharedIds.includes(String(userId));
  return {
    mode: 'team',
    team: {
      id: String(team._id),
      name: publicTeamName(team),
      code: team.code,
      ownerId: String(team.owner),
      isAdmin: String(team.owner) === String(userId),
      members,
      memberCount: members.length,
      joinRequests: String(team.owner) === String(userId) ? joinRequestPayload(team) : [],
      pendingBy: team.pendingBy ? String(team.pendingBy) : null,
      shareRecover: {
        need,
        have,
        iShared,
        sharedNames: members.filter((m) => sharedIds.includes(m.id)).map((m) => m.name),
        waitingNames: members.filter((m) => !sharedIds.includes(m.id)).map((m) => m.name),
      },
    },
    opened: team.opened,
    pending: team.pending,
    lastAt: team.lastAt ? new Date(team.lastAt).getTime() : 0,
    totalCompleted,
    completed: totalCompleted >= 100,
    level,
    cycleCompleted: totalCompleted % 100,
    themeColor: team.themeColor,
    needsThemeChoice: false,
    streak: team.streak || 0,
    longestStreak: team.longestStreak || 0,
    softWarning: !!extras.softWarning,
    hoursLeft: extras.hoursLeft ?? null,
    milestoneJustHit: extras.milestoneJustHit ?? null,
    milestonesClaimed: team.milestonesClaimed || [],
    recoverableDays: team.recoverableDays || 0,
    freezeTokens: team.freezeTokens || 0,
    sharePlatformsToday: iShared ? ['team'] : [],
    canShareRecover: (team.recoverableDays || 0) > 0 && !iShared,
    streakBeforeBreak: team.streakBeforeBreak || 0,
    bonusAvailable: extras.bonusAvailable ?? (team.lastBonusDay !== today),
    lastBonusDay: team.lastBonusDay || null,
    adFreeHoursGranted: extras.adFreeHoursGranted ?? null,
  };
};

async function applyIdlePenaltyDoc(p, isTeam) {
  if (!p.lastAt || p.pending || p.opened >= 100) return { softWarning: false };
  const idleMs = Date.now() - new Date(p.lastAt).getTime();
  const missed = Math.floor(idleMs / DAY);
  if (missed <= 0) return { softWarning: false };

  if (missed === 1) {
    if (!p.softWarnedAt) {
      p.softWarnedAt = new Date();
      await p.save();
    }
    return { softWarning: true };
  }

  let hardDays = missed - 1;
  const freeze = p.freezeTokens || 0;
  const usedFreeze = Math.min(freeze, hardDays);
  if (usedFreeze > 0) {
    p.freezeTokens = freeze - usedFreeze;
    hardDays -= usedFreeze;
  }

  if (hardDays <= 0) {
    p.lastAt = new Date(new Date(p.lastAt).getTime() + missed * DAY);
    p.softWarnedAt = null;
    await p.save();
    if (isTeam) await postToGroup(p, `A missed day was covered. ${usedFreeze} freeze used.`);
    return { softWarning: false };
  }

  if ((p.streak || 0) > 0) p.streakBeforeBreak = p.streak;
  p.opened = Math.max(0, p.opened - hardDays * PENALTY);
  p.lastAt = new Date(new Date(p.lastAt).getTime() + missed * DAY);
  p.softWarnedAt = null;
  p.streak = 0;
  p.recoverableDays = (p.recoverableDays || 0) + hardDays;
  if (isTeam) {
    p.shareRecoverDay = null;
    p.shareRecoverBy = [];
    for (const m of p.members || []) {
      if (!m.isActive) {
        m.strikes = (m.strikes || 0) + hardDays;
      }
    }
  }
  await p.save();
  if (isTeam) {
    const struck = (p.members || []).filter((m) => !m.isActive).map((m) => `${m.name} (${m.strikes} total)`);
    await postToGroup(p, `Missed day: the streak was reset.${usedFreeze ? ` ${usedFreeze} freeze used.` : ''}${struck.length ? ` Strikes: ${struck.join(', ')}.` : ''}`);
  }
  return { softWarning: false };
}

async function findUserTeams(userId) {
  return DoorTeam.find({ 'members.user': userId });
}

async function findUserTeam(userId) {
  const teams = await findUserTeams(userId);
  if (!teams.length) return null;
  const active = teams.find((t) => (t.members || []).some((m) => String(m.user) === String(userId) && m.isActive));
  return active || teams[0];
}

// Two people can be together in only one squad.
async function sharesAnotherSquad(userId, team) {
  const others = (team.members || []).map((m) => m.user).filter((id) => String(id) !== String(userId));
  if (!others.length) return false;
  return Boolean(await DoorTeam.exists({
    _id: { $ne: team._id },
    $and: [{ 'members.user': userId }, { 'members.user': { $in: others } }],
  }));
}

const PAIR_MESSAGE = 'A member of this squad is already with this person in another squad.';

function memberEntry(team, userId) {
  return (team.members || []).find((m) => String(m.user) === String(userId));
}

async function setMemberActive(userId, teamId) {
  const teams = await findUserTeams(userId);
  for (const t of teams) {
    let changed = false;
    for (const m of t.members || []) {
      const should = String(t._id) === String(teamId) && String(m.user) === String(userId);
      if (m.isActive !== should) {
        m.isActive = should;
        changed = true;
      }
    }
    if (changed) await t.save();
  }
  return DoorTeam.findById(teamId);
}

async function getSoloProgress(userId) {
  let p = await DoorProgress.findOne({ user: userId });
  if (!p) p = await DoorProgress.create({ user: userId });
  await applyIdlePenaltyDoc(p, false);
  return p;
}

async function getTeamProgress(team) {
  await applyIdlePenaltyDoc(team, true);
  return team;
}

function updateStreak(p) {
  const today = dayKey();
  if (p.lastCompleteDay === today) return;
  if (p.lastCompleteDay && p.lastCompleteDay === prevDayKey(today)) {
    p.streak = (p.streak || 0) + 1;
  } else {
    p.streak = 1;
  }
  p.longestStreak = Math.max(p.longestStreak || 0, p.streak);
  p.lastCompleteDay = today;
}

function detectMilestone(totalCompleted, claimed) {
  const cyclePos = totalCompleted % 100;
  const hit = cyclePos === 0 && totalCompleted > 0 ? 100 : cyclePos;
  if (MILESTONES.includes(hit) && !(claimed || []).includes(hit)) return hit;
  return null;
}

router.post('/team/create', protect, rateLimit({ name: 'blue-tick-team', max: 10, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const uid = req.user._id;
  const name = cleanTeamName(req.body?.name) || 'Mystic Titans';
  let code = makeTeamCode();
  for (let i = 0; i < 5; i++) {
    const clash = await DoorTeam.findOne({ code });
    if (!clash) break;
    code = makeTeamCode();
  }

  const team = await DoorTeam.create({
    name,
    code,
    owner: uid,
    members: [{ user: uid, name: req.user.name || 'Member', joinedAt: new Date(), isActive: true, strikes: 0 }],
  });

  await DoorProgress.deleteMany({ user: uid });
  await setMemberActive(uid, team._id);
  await postToGroup(team, `${req.user.name || 'A player'} created this group.`);

  res.status(201).json(serializeTeam(team, uid));
}));

router.post('/team/join', protect, rateLimit({ name: 'blue-tick-team-join', max: 20, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const uid = req.user._id;
  const code = String(req.body?.code || '').toUpperCase().trim();
  const teamId = String(req.body?.teamId || '');
  const byId = mongoose.isValidObjectId(teamId);
  if (!byId && code.length < 4) return res.status(400).json({ message: 'Enter a valid team code.' });

  const team = await DoorTeam.findOne(byId ? { _id: teamId } : { code });
  if (!team) return res.status(404).json({ message: 'Team not found. Check the code.' });

  if ((team.members || []).some((m) => String(m.user) === String(uid))) {
    return res.status(409).json({ message: 'You are already in this team.' });
  }
  if ((team.joinRequests || []).some((r) => String(r.user) === String(uid))) {
    return res.status(409).json({ message: 'Join request already sent. Wait for approval.' });
  }

  if ((team.members || []).length >= MAX_MEMBERS) return res.status(409).json({ message: FULL_MESSAGE });
  if (await sharesAnotherSquad(uid, team)) return res.status(409).json({ message: PAIR_MESSAGE });

  team.joinRequests = [...(team.joinRequests || []), { user: uid, name: req.user.name || 'Player', at: new Date() }];
  await team.save();
  notifyUser(team.owner, {
    title: 'New join request',
    body: `${req.user.name || 'Someone'} wants to join ${publicTeamName(team)}`,
    data: { screen: 'team-hub' },
  }).catch(() => {});
  res.json({ message: 'Join request sent. Team admin will approve.', name: publicTeamName(team) });
}));

router.post('/team/approve', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const targetId = String(req.body?.userId || '');
  const team = await findUserTeam(uid);
  if (!team || String(team.owner) !== String(uid)) {
    return res.status(403).json({ message: 'Only team admin can approve joins.' });
  }
  const reqEntry = (team.joinRequests || []).find((r) => String(r.user) === targetId);
  if (!reqEntry) return res.status(404).json({ message: 'Join request not found.' });

  if (await sharesAnotherSquad(reqEntry.user, team)) return res.status(409).json({ message: PAIR_MESSAGE });

  // One conditional write, so two approvals at the same time cannot pass the limit.
  const added = await DoorTeam.updateOne(
    { _id: team._id, [`members.${MAX_MEMBERS - 1}`]: { $exists: false }, 'members.user': { $ne: reqEntry.user } },
    {
      $push: { members: { user: reqEntry.user, name: reqEntry.name || 'Member', joinedAt: new Date(), isActive: false, strikes: 0 } },
      $pull: { joinRequests: { user: reqEntry.user } },
    },
  );
  if (!added.modifiedCount) return res.status(409).json({ message: FULL_MESSAGE });
  await DoorProgress.deleteMany({ user: targetId });
  await postToGroup(team, `${reqEntry.name || 'A new member'} joined the group.`);
  notifyUser(targetId, {
    title: 'You are in!',
    body: `You were added to ${publicTeamName(team)}`,
    data: { screen: 'team-hub' },
  }).catch(() => {});
  res.json(serializeTeam(await DoorTeam.findById(team._id), uid));
}));

router.post('/team/reject', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const targetId = String(req.body?.userId || '');
  const team = await findUserTeam(uid);
  if (!team || String(team.owner) !== String(uid)) {
    return res.status(403).json({ message: 'Only team admin can reject joins.' });
  }
  team.joinRequests = (team.joinRequests || []).filter((r) => String(r.user) !== targetId);
  await team.save();
  notifyUser(targetId, {
    title: 'Join request declined',
    body: `Your request to join ${publicTeamName(team)} was declined`,
    data: { screen: 'team-hub' },
  }).catch(() => {});
  res.json(serializeTeam(team, uid));
}));

// Stream audio call for a squad. Only members get the call id and a token.
router.get('/team/call-token', protect, rateLimit({ name: 'blue-tick-call', max: 30, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const { STREAM_API_KEY: apiKey, STREAM_API_SECRET: secret } = process.env;
  if (!apiKey || !secret) return res.status(503).json({ message: 'Squad calls are not set up yet.' });

  const teamId = String(req.query.teamId || '');
  if (!mongoose.isValidObjectId(teamId)) return res.status(400).json({ message: 'Choose a squad.' });
  const team = await DoorTeam.findOne({ _id: teamId, 'members.user': req.user._id });
  if (!team) return res.status(404).json({ message: 'Team not found.' });

  const userId = String(req.user._id);
  const now = Math.floor(Date.now() / 1000);
  // iat is backdated a little so small clock differences do not reject the token.
  const token = jwt.sign({ user_id: userId, iat: now - 60, exp: now + 2 * 60 * 60 }, secret, { algorithm: 'HS256' });
  // The call id is derived with the secret, so it cannot be guessed from the team id.
  const callId = `squad_${crypto.createHmac('sha256', secret).update(String(team._id)).digest('hex').slice(0, 32)}`;

  res.json({ apiKey, token, callId, user: { id: userId, name: req.user.name || 'Player' }, teamName: publicTeamName(team) });
}));

router.get('/team/list', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const teams = await findUserTeams(uid);
  res.json({
    teams: teams.map((t) => {
      const me = memberEntry(t, uid);
      return {
        id: String(t._id),
        name: publicTeamName(t),
        code: t.code,
        opened: t.opened,
        streak: t.streak,
        memberCount: (t.members || []).length,
        ownerId: String(t.owner),
        members: teamMemberPayload(t),
        joinRequests: String(t.owner) === String(uid) ? joinRequestPayload(t) : [],
        isAdmin: String(t.owner) === String(uid),
        isActive: !!(me && me.isActive),
        strikes: me?.strikes || 0,
      };
    }),
  });
}));

// Squads the user can ask to join. No codes or member names: the admin still approves every request.
router.get('/team/discover', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const teams = await DoorTeam.find({ 'members.user': { $ne: uid }, [`members.${MAX_MEMBERS - 1}`]: { $exists: false } }).sort({ updatedAt: -1 }).limit(50);
  res.json({
    teams: teams.map((t) => ({
      id: String(t._id),
      name: publicTeamName(t),
      memberCount: (t.members || []).length,
      requested: (t.joinRequests || []).some((r) => String(r.user) === String(uid)),
    })),
  });
}));

router.post('/team/set-active', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const teamId = String(req.body?.teamId || '');
  const team = await DoorTeam.findOne({ _id: teamId, 'members.user': uid });
  if (!team) return res.status(404).json({ message: 'Team not found.' });
  await setMemberActive(uid, teamId);
  const fresh = await DoorTeam.findById(teamId);
  res.json(serializeTeam(fresh, uid));
}));

router.post('/team/remove-member', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const targetId = String(req.body?.userId || '');
  const team = await findUserTeam(uid);
  if (!team) return res.status(404).json({ message: 'Not in a team.' });
  if (!memberEntry(team, uid)) {
    return res.status(403).json({ message: 'You are not a member of this team.' });
  }
  // Admin cannot remove himself via this endpoint (use leave)
  if (String(uid) === targetId) {
    return res.status(400).json({ message: 'Cannot remove yourself. Use leave team instead.' });
  }
  const target = memberEntry(team, targetId);
  if (!target) return res.status(404).json({ message: 'Member not found.' });
  if ((target.strikes || 0) < 3) {
    return res.status(409).json({ message: 'Member needs 3 strikes (from inactive hard misses) before remove.' });
  }

  const isOwner = String(team.owner) === String(uid);
  const targetIsOwner = String(team.owner) === targetId;

  // Rules:
  // - Admin (owner) can remove any member with 3+ strikes
  // - Team members can remove the admin only if admin has 3+ strikes
  // - Admin himself cannot be removed by himself (blocked above)
  if (!isOwner && !targetIsOwner) {
    return res.status(403).json({ message: 'Only admin can remove other members. Team members can only remove the admin after 3 strikes.' });
  }

  team.members = (team.members || []).filter((m) => String(m.user) !== targetId);
  team.shareRecoverBy = (team.shareRecoverBy || []).filter((s) => String(s.user) !== targetId);

  // If admin was removed, transfer ownership to first remaining member
  if (targetIsOwner && team.members.length > 0) {
    team.owner = team.members[0].user;
  }

  if (team.members.length === 0) {
    await DoorTeam.deleteOne({ _id: team._id });
    return res.json({ message: 'Team deleted (no members left).' });
  }

  await team.save();
  await postToGroup(team, `${target.name} was removed from the group.`);
  res.json(serializeTeam(team, uid));
}));

router.post('/team/transfer-admin', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const targetId = String(req.body?.userId || '');
  const team = await findUserTeam(uid);
  if (!team) return res.status(404).json({ message: 'Not in a team.' });
  const admin = memberEntry(team, team.owner);
  const isAdmin = String(team.owner) === String(uid);
  if (!isAdmin && (admin?.strikes || 0) < 1) {
    return res.status(403).json({ message: 'Only admin can transfer, unless admin has strikes.' });
  }
  if (!memberEntry(team, targetId)) return res.status(404).json({ message: 'Target not in team.' });
  team.owner = targetId;
  await team.save();
  await postToGroup(team, `${memberEntry(team, targetId).name} is now the group admin.`);
  res.json(serializeTeam(team, uid));
}));

router.post('/team/leave', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const team = await findUserTeam(uid);
  if (!team) return res.status(404).json({ message: 'You are not in a team.' });
  const leaver = memberEntry(team, uid)?.name || 'A member';

  team.members = (team.members || []).filter((m) => String(m.user) !== String(uid));

  if (team.members.length === 0) {
    await DoorTeam.deleteOne({ _id: team._id });
    await DoorProgress.deleteMany({ user: uid });
    const p = await DoorProgress.create({ user: uid });
    return res.json(serializeSolo(p));
  }

  if (String(team.owner) === String(uid)) {
    team.owner = team.members[0].user;
  }
  if (team.pendingBy && String(team.pendingBy) === String(uid)) {
    team.pending = false;
    team.pendingBy = null;
  }
  team.shareRecoverBy = (team.shareRecoverBy || []).filter((s) => String(s.user) !== String(uid));
  await team.save();
  await postToGroup(team, `${leaver} left the group.`);

  await DoorProgress.deleteMany({ user: uid });
  const p = await DoorProgress.create({ user: uid });
  res.json(serializeSolo(p));
}));

router.get('/progress', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const team = await findUserTeam(uid);
  if (team) {
    await getTeamProgress(team);
    const lastAt = team.lastAt ? new Date(team.lastAt).getTime() : 0;
    const hoursLeft = lastAt ? Math.max(1, Math.ceil((lastAt + DAY - Date.now()) / 3600000)) : null;
    const soft = !!(team.softWarnedAt && !team.pending && team.opened < 100);
    return res.json(serializeTeam(team, uid, { softWarning: soft, hoursLeft }));
  }
  const p = await getSoloProgress(uid);
  const lastAt = p.lastAt ? new Date(p.lastAt).getTime() : 0;
  const hoursLeft = lastAt ? Math.max(1, Math.ceil((lastAt + DAY - Date.now()) / 3600000)) : null;
  const soft = !!(p.softWarnedAt && !p.pending && p.opened < 100);
  res.json(serializeSolo(p, { softWarning: soft, hoursLeft }));
}));

router.post('/share-recover', protect, rateLimit({ name: 'blue-tick-share', max: 20, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const platform = String(req.body?.platform || '').toLowerCase().trim();
  if (!SHARE_PLATFORMS.has(platform)) {
    return res.status(400).json({ message: 'Share on whatsapp, instagram, or other.' });
  }
  const uid = req.user._id;
  const team = await findUserTeam(uid);

  if (team) {
    await getTeamProgress(team);
    if (!(team.recoverableDays > 0)) {
      return res.status(409).json({ message: 'Nothing to recover. No closed doors pending share recovery.' });
    }
    const today = dayKey();
    if (team.shareRecoverDay !== today) {
      team.shareRecoverDay = today;
      team.shareRecoverBy = [];
    }
    const already = (team.shareRecoverBy || []).some((s) => String(s.user) === String(uid));
    if (already) {
      return res.status(409).json({ message: 'You already shared for the team today. Wait for other members.' });
    }
    team.shareRecoverBy = [...(team.shareRecoverBy || []), { user: uid, platform, at: new Date() }];

    const ids = memberIds(team);
    const sharedIds = [...new Set(team.shareRecoverBy.map((s) => String(s.user)))];
    const allShared = ids.every((id) => sharedIds.includes(id));

    if (allShared) {
      team.recoverableDays = Math.max(0, (team.recoverableDays || 0) - 1);
      team.opened = Math.min(100, (team.opened || 0) + PENALTY);
      const target = team.streakBeforeBreak || 0;
      if (target > 0) {
        team.streak = Math.min(target, (team.streak || 0) + 1);
        team.longestStreak = Math.max(team.longestStreak || 0, team.streak);
      }
      team.lastAt = new Date();
      team.shareRecoverBy = [];
      team.shareRecoverDay = null;
    }
    await team.save();
    return res.json(serializeTeam(team, uid));
  }

  const p = await getSoloProgress(uid);
  if (!(p.recoverableDays > 0)) {
    return res.status(409).json({ message: 'Nothing to recover. No closed doors pending share recovery.' });
  }

  const today = dayKey();
  if (p.shareRecoverDay !== today) {
    p.shareRecoverDay = today;
    p.shareRecoverPlatforms = [];
  }
  const used = p.shareRecoverPlatforms || [];
  if (used.includes(platform)) {
    return res.status(409).json({ message: `You already recovered with ${platform} today. Share on another app for 1 more day.` });
  }

  p.shareRecoverPlatforms = [...used, platform];
  p.recoverableDays = Math.max(0, (p.recoverableDays || 0) - 1);
  p.opened = Math.min(100, (p.opened || 0) + PENALTY);
  const target = p.streakBeforeBreak || 0;
  if (target > 0) {
    p.streak = Math.min(target, (p.streak || 0) + 1);
    p.longestStreak = Math.max(p.longestStreak || 0, p.streak);
  }
  p.lastAt = new Date();
  await p.save();
  res.json(serializeSolo(p));
}));

router.post('/bonus', protect, rateLimit({ name: 'blue-tick-bonus', max: 10, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const uid = req.user._id;
  const team = await findUserTeam(uid);
  const today = dayKey();

  if (team) {
    await getTeamProgress(team);
    if (team.lastBonusDay === today) {
      return res.status(409).json({ message: 'Team daily bonus already claimed. Come back tomorrow.' });
    }
    team.lastBonusDay = today;
    team.freezeTokens = (team.freezeTokens || 0) + 1;
    await postToGroup(team, `${req.user.name || 'A member'} earned 1 freeze for the group.`);
    await team.save();
    await Promise.all(memberIds(team).map((id) => addAdFreeHours(id, 1).catch(() => {})));
    return res.json(serializeTeam(team, uid, { bonusAvailable: false, bonusReward: { freeze: 1, adFreeHours: 1 } }));
  }

  const p = await getSoloProgress(uid);
  if (p.lastBonusDay === today) {
    return res.status(409).json({ message: 'Daily bonus already claimed. Come back tomorrow.' });
  }
  p.lastBonusDay = today;
  p.freezeTokens = (p.freezeTokens || 0) + 1;
  await p.save();
  await addAdFreeHours(uid, 1).catch(() => {});
  res.json(serializeSolo(p, { bonusAvailable: false, bonusReward: { freeze: 1, adFreeHours: 1 } }));
}));


// Business Game team/solo: ek match complete → streak, milestones, lastAt (idle penalty ke liye)
router.post('/match-played', protect, rateLimit({ name: 'blue-tick-match', max: 40, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const uid = req.user._id;
  const team = await findUserTeam(uid);
  const today = dayKey();

  if (team) {
    await getTeamProgress(team);
    // Credit the squad creator. $addToSet counts each squad only once.
    if (team.members.length > 1) {
      await User.updateOne({ _id: team.owner }, { $addToSet: { themeSquads: team._id } });
    }
    // Same calendar day pe sirf ek baar streak/match count (anti-spam)
    if (team.lastCompleteDay === today) {
      return res.json(serializeTeam(team, uid, { alreadyCountedToday: true }));
    }
    team.totalCompleted = (team.totalCompleted || 0) + 1;
    team.opened = Math.min(100, (team.opened || 0) + 1);
    if (team.opened >= 100) team.opened = 0;
    team.lastAt = new Date();
    team.softWarnedAt = null;
    updateStreak(team);

    const milestoneJustHit = detectMilestone(team.totalCompleted, team.milestonesClaimed);
    if (milestoneJustHit) {
      team.milestonesClaimed = [...(team.milestonesClaimed || []), milestoneJustHit];
    }
    await team.save();

    let adFreeHoursGranted = null;
    if (milestoneJustHit && MILESTONE_ADFREE_HOURS[milestoneJustHit]) {
      adFreeHoursGranted = MILESTONE_ADFREE_HOURS[milestoneJustHit];
      await Promise.all(memberIds(team).map((id) => addAdFreeHours(id, adFreeHoursGranted).catch(() => {})));
    }
    return res.json(serializeTeam(team, uid, { milestoneJustHit, adFreeHoursGranted, matchCounted: true }));
  }

  const p = await getSoloProgress(uid);
  if (p.lastCompleteDay === today) {
    return res.json(serializeSolo(p, { alreadyCountedToday: true }));
  }
  p.totalCompleted = (p.totalCompleted || 0) + 1;
  p.opened = Math.min(100, (p.opened || 0) + 1);
  if (p.opened >= 100) p.opened = 0;
  p.lastAt = new Date();
  p.softWarnedAt = null;
  updateStreak(p);

  const milestoneJustHit = detectMilestone(p.totalCompleted, p.milestonesClaimed);
  if (milestoneJustHit) {
    p.milestonesClaimed = [...(p.milestonesClaimed || []), milestoneJustHit];
  }
  await p.save();

  let adFreeHoursGranted = null;
  if (milestoneJustHit && MILESTONE_ADFREE_HOURS[milestoneJustHit]) {
    adFreeHoursGranted = MILESTONE_ADFREE_HOURS[milestoneJustHit];
    await addAdFreeHours(uid, adFreeHoursGranted).catch((e) => console.error('Milestone ad-free failed:', e.message));
  }
  res.json(serializeSolo(p, { milestoneJustHit, adFreeHoursGranted, matchCounted: true }));
}));

// Theme opened / game won, reported by the app.
router.post('/team/activity', protect, rateLimit({ name: 'blue-tick-activity', max: 30, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const { type } = req.body || {};
  const detail = String(req.body?.detail || '').trim().slice(0, 40);
  if (!['theme', 'win'].includes(type) || !detail) return res.status(400).json({ message: 'Invalid activity.' });
  const team = await findUserTeam(req.user._id);
  if (team) {
    const name = req.user.name || 'A member';
    if (type === 'theme') await postToGroup(team, `${name} opened the ${detail} theme.`);
    else await postToGroup(team, `${name} won a game!`, `win:${detail}:${req.user._id}`);
  }
  res.json({ ok: true });
}));

router.post('/reset', protect, rateLimit({ name: 'blue-tick-reset', max: 5, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const uid = req.user._id;
  const teams = await DoorTeam.find({ 'members.user': uid });
  for (const team of teams) {
    team.members = (team.members || []).filter((m) => String(m.user) !== String(uid));
    if (team.members.length === 0) {
      await DoorTeam.deleteOne({ _id: team._id });
      continue;
    }
    if (String(team.owner) === String(uid)) team.owner = team.members[0].user;
    if (team.pendingBy && String(team.pendingBy) === String(uid)) {
      team.pending = false;
      team.pendingBy = null;
    }
    team.shareRecoverBy = (team.shareRecoverBy || []).filter((s) => String(s.user) !== String(uid));
    await team.save();
  }
  await DoorProgress.deleteMany({ user: uid });
  const p = await DoorProgress.create({ user: uid });
  res.json(serializeSolo(p));
}));

router.get('/themes', protect, wrap(async (req, res) => {
  const uid = req.user._id;
  const [me, played] = await Promise.all([
    User.findById(uid).select('+themeSquads bonusThemes').lean(),
    // Squads that played before themeSquads existed.
    DoorTeam.find({ owner: uid, totalCompleted: { $gt: 0 }, 'members.1': { $exists: true } }).select('_id').lean(),
  ]);
  const ids = new Set([...(me?.themeSquads || []), ...played.map((t) => t._id)].map(String));
  res.json({ playedSquads: ids.size, bonusThemes: me?.bonusThemes || 0 });
}));

export default router;
