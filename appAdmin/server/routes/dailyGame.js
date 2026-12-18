import express from 'express';
import DailyGame from '../models/DailyGame.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { dayKeyFor, yesterdayKey, questionsFor, publicQuestions } from '../lib/dailyGameQuestions.js';

const router = express.Router();
const POINTS_PER_CORRECT = 10;
const PERFECT_BONUS = 10;
const STREAK_BONUS_PER_DAY = 2;
const STREAK_BONUS_CAP = 7; // streak bonus stops growing after 7 days
const MAX_SPEED_BONUS = 20;
const FREEZE_EVERY = 7; // a streak freeze is earned every 7th streak day
const MAX_FREEZES = 2;

// Whole days between two IST day keys (YYYY-MM-DD).
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
// Days fully missed since the last play (0 = played yesterday or today).
const missedDays = (p, today) => (p.lastPlayedKey ? Math.max(0, daysBetween(p.lastPlayedKey, today) - 1) : 0);
// Streak survives if played yesterday/today, or if enough freezes cover every missed day.
const streakAlive = (p, today) => p.streak > 0 && !!p.lastPlayedKey && (p.lastPlayedKey === today || missedDays(p, today) <= (p.freezes || 0));

const wrap = (fn) => (req, res) => fn(req, res).catch((error) => {
  console.error('Daily Game error:', error.message);
  res.status(500).json({ message: 'Could not load the Daily Game Challenge.' });
});

async function getRow(userId) {
  return (await DailyGame.findOne({ user: userId })) || DailyGame.create({ user: userId });
}

const serialize = (p, today) => {
  const alive = streakAlive(p, today);
  const playedToday = p.lastPlayedKey === today;
  const missed = playedToday ? 0 : missedDays(p, today);
  return {
    dayKey: today,
    playedToday,
    streak: alive ? p.streak : 0,
    freezes: p.freezes || 0,
    // playing today will spend this many freezes to save the streak
    freezesNeeded: alive && missed > 0 ? missed : 0,
    bestStreak: p.bestStreak,
    totalPoints: p.totalPoints,
    gamesPlayed: p.gamesPlayed,
    perfectDays: p.perfectDays,
    // streak is at risk when played yesterday but not yet today
    streakAtRisk: !playedToday && p.streak > 0 && missed === 0 && p.lastPlayedKey === yesterdayKey(),
    result: playedToday ? { score: p.todayScore, correct: p.todayCorrect, total: 5, seconds: Math.round(p.todayMs / 1000) } : null,
  };
};

// Today's questions (no answers). First call of the day also starts the timer.
router.get('/today', protect, wrap(async (req, res) => {
  const today = dayKeyFor();
  const p = await getRow(req.user._id);
  const stats = serialize(p, today);
  if (stats.playedToday) return res.json({ ...stats, questions: [] });
  if (p.startedKey !== today) {
    p.startedKey = today;
    p.startedAt = new Date();
    await p.save();
  }
  res.json({ ...stats, questions: publicQuestions(today) });
}));

// answers: array of 5 strings (chosen option text) or null for skipped / timed out.
router.post('/submit', protect, rateLimit({ name: 'daily-game-submit', max: 20, windowMs: 60 * 60 * 1000, key: (req) => String(req.user?._id) }), wrap(async (req, res) => {
  const today = dayKeyFor();
  const answers = req.body?.answers;
  const qs = questionsFor(today);
  if (!Array.isArray(answers) || answers.length !== qs.length) return res.status(400).json({ message: 'Invalid answers.' });

  const p = await getRow(req.user._id);
  if (p.lastPlayedKey === today) return res.status(409).json({ message: 'You already played today. Come back tomorrow!' });

  const correct = qs.reduce((n, q, i) => n + (typeof answers[i] === 'string' && answers[i] === q.right ? 1 : 0), 0);
  const startedOk = p.startedKey === today && p.startedAt;
  const ms = startedOk ? Math.max(1000, Date.now() - new Date(p.startedAt).getTime()) : 0;
  const seconds = ms / 1000;
  // Faster full runs earn up to 20 bonus points; no timer on record means no speed bonus.
  const speed = startedOk ? Math.round(Math.max(0, MAX_SPEED_BONUS - seconds / 6) * (correct / qs.length)) : 0;
  // Missed days are covered by freezes (1 per day) when there are enough; otherwise the streak restarts at 1.
  const missed = missedDays(p, today);
  const freezesSpent = p.streak > 0 && missed > 0 && missed <= (p.freezes || 0) ? missed : 0;
  const keepsStreak = p.streak > 0 && (missed === 0 || freezesSpent > 0);
  const nextStreak = keepsStreak ? p.streak + 1 : 1;
  const freezeEarned = nextStreak % FREEZE_EVERY === 0 && (p.freezes || 0) - freezesSpent < MAX_FREEZES ? 1 : 0;
  const nextFreezes = (p.freezes || 0) - freezesSpent + freezeEarned;
  const streakBonus = correct > 0 ? Math.min(nextStreak, STREAK_BONUS_CAP) * STREAK_BONUS_PER_DAY : 0;
  const perfect = correct === qs.length;
  const score = correct * POINTS_PER_CORRECT + speed + streakBonus + (perfect ? PERFECT_BONUS : 0);

  // Atomic guard: only one submit per user per day can win this update.
  const updated = await DailyGame.findOneAndUpdate(
    { _id: p._id, lastPlayedKey: { $ne: today } },
    {
      $set: { lastPlayedKey: today, streak: nextStreak, bestStreak: Math.max(p.bestStreak, nextStreak), freezes: nextFreezes, todayKey: today, todayScore: score, todayCorrect: correct, todayMs: ms },
      $inc: { totalPoints: score, gamesPlayed: 1, perfectDays: perfect ? 1 : 0, freezesUsed: freezesSpent },
    },
    { new: true },
  );
  if (!updated) return res.status(409).json({ message: 'You already played today. Come back tomorrow!' });

  res.json({
    ...serialize(updated, today),
    freezeSpent: freezesSpent,
    freezeEarned,
    streakLost: !keepsStreak && p.streak > 1 ? p.streak : 0,
    breakdown: { correct, total: qs.length, base: correct * POINTS_PER_CORRECT, speed, streak: streakBonus, perfect: perfect ? PERFECT_BONUS : 0, score },
    review: qs.map((q, i) => ({ id: q.id, right: q.right, yours: typeof answers[i] === 'string' ? answers[i] : null })),
  });
}));

// ?tab=today (default) | all. Top 20 plus the caller's own rank.
router.get('/leaderboard', protect, wrap(async (req, res) => {
  const today = dayKeyFor();
  const allTime = req.query.tab === 'all';
  const filter = allTime ? { totalPoints: { $gt: 0 } } : { todayKey: today, lastPlayedKey: today };
  const sort = allTime ? { totalPoints: -1, bestStreak: -1 } : { todayScore: -1, todayMs: 1 };
  const rows = await DailyGame.find(filter).sort(sort).limit(60).populate('user', 'name profileId avatar isBlocked').lean();
  const entries = rows.filter((r) => r.user && !r.user.isBlocked).slice(0, 20).map((r, i) => ({
    rank: i + 1,
    user: { _id: r.user._id, name: r.user.name, profileId: r.user.profileId, avatar: r.user.avatar },
    points: allTime ? r.totalPoints : r.todayScore,
    streak: streakAlive(r, today) ? r.streak : 0,
    me: String(r.user._id) === String(req.user._id),
  }));
  const mine = await DailyGame.findOne({ user: req.user._id }).lean();
  let myRank = null;
  let myPoints = 0;
  if (mine) {
    myPoints = allTime ? mine.totalPoints : (mine.todayKey === today ? mine.todayScore : 0);
    if (myPoints > 0) {
      const ahead = allTime
        ? { totalPoints: { $gt: mine.totalPoints } }
        : { todayKey: today, lastPlayedKey: today, $or: [{ todayScore: { $gt: mine.todayScore } }, { todayScore: mine.todayScore, todayMs: { $lt: mine.todayMs } }] };
      myRank = (await DailyGame.countDocuments(ahead)) + 1;
    }
  }
  res.json({ tab: allTime ? 'all' : 'today', entries, myRank, myPoints });
}));

export default router;
