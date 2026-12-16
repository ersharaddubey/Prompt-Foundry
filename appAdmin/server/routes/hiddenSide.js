import express from 'express';
import HiddenSideProgress from '../models/HiddenSideProgress.js';
import { protect } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = express.Router();

const IDENTITIES = [
  { id: 1, name: 'Explorer', symbol: '\ud83e\udded', power: 'Hidden Paths', ability: 'Mystery challenges mein extra hint', description: 'You are curious and love discovering the unknown. Small detours excite you more than the main road.', rarity: 'Rare' },
  { id: 2, name: 'Dreamer', symbol: '\ud83c\udf19', power: 'Soft Focus', ability: 'Creative prompts soft & poetic tone le sakte hain', description: 'Your mind paints in clouds. Ideas arrive as feelings before they become words.', rarity: 'Rare' },
  { id: 3, name: 'Inventor', symbol: '\ud83d\udca1', power: 'Prototype Spark', ability: 'Generation tools mein experimental modes unlock', description: 'You tinker until something new clicks. Rules are just starting materials.', rarity: 'Epic' },
  { id: 4, name: 'Strategist', symbol: '\u265f\ufe0f', power: 'Long Game', ability: 'Challenges plan karke multi-step rewards mile', description: 'You see three moves ahead. Chaos becomes a board you can play.', rarity: 'Epic' },
  { id: 5, name: 'Artist', symbol: '\ud83c\udfa8', power: 'Color Sense', ability: 'Style picks richer palettes suggest karte hain', description: 'Beauty is your first language. You notice shade where others see grey.', rarity: 'Rare' },
  { id: 6, name: 'Detective', symbol: '\ud83d\udd0d', power: 'Clue Radar', ability: 'Hidden details in prompts highlight hote hain', description: 'Nothing is random to you. Patterns whisper until the truth steps forward.', rarity: 'Epic' },
  { id: 7, name: 'Rebel', symbol: '\ud83d\udd25', power: 'Break the Frame', ability: 'Unusual prompt twists extra boost', description: 'You refuse the template. The interesting path is the one they told you not to take.', rarity: 'Legendary' },
  { id: 8, name: 'Thinker', symbol: '\ud83e\udde0', power: 'Deep Dive', ability: 'Long-form ideas structured clarity paate hain', description: 'You live in questions. Answers are only rest stops on a longer road.', rarity: 'Rare' },
  { id: 9, name: 'Visionary', symbol: '\ud83d\ude80', power: 'Future Lens', ability: 'Tomorrow-themed creations bolder banate hain', description: 'You already live a little ahead of the present. Blueprints feel like memories.', rarity: 'Legendary' },
  { id: 10, name: 'Leader', symbol: '\ud83e\udd81', power: 'Rally Cry', ability: 'Community posts stronger reach feel', description: 'People orbit your certainty. You turn ideas into directions others can follow.', rarity: 'Epic' },
  { id: 11, name: 'Magician', symbol: '\ud83e\ude84', power: 'Reveal', ability: 'Surprise elements prompts mein smooth land', description: 'You make the ordinary feel staged. Timing is your real wand.', rarity: 'Legendary' },
  { id: 12, name: 'Puzzle Master', symbol: '\ud83e\udde9', power: 'Lockpick Mind', ability: 'Riddle-style challenges easier solve', description: 'Every knot is an invitation. You enjoy the twist more than the solution.', rarity: 'Rare' },
  { id: 13, name: 'Wanderer', symbol: '\ud83c\udf0a', power: 'Open Map', ability: 'Travel & mood tools freer exploration', description: 'Home is a direction, not a place. You collect horizons.', rarity: 'Rare' },
  { id: 14, name: 'Guardian', symbol: '\ud83d\udee1\ufe0f', power: 'Safe Circle', ability: 'Protective, warm tones default', description: 'You hold space for others. Strength looks quiet until it is needed.', rarity: 'Epic' },
  { id: 15, name: 'Risk Taker', symbol: '\u26a1', power: 'All-In', ability: 'Bold experiments higher creative swing', description: 'Safety is boring. You bet on the version of yourself that has not arrived yet.', rarity: 'Legendary' },
  { id: 16, name: 'Peacemaker', symbol: '\ud83d\udd4a\ufe0f', power: 'Calm Field', ability: 'Conflict-heavy prompts softer resolve', description: 'You turn heat into conversation. Harmony is a craft, not an accident.', rarity: 'Rare' },
  { id: 17, name: 'Experimenter', symbol: '\ud83e\uddea', power: 'Lab Mode', ability: 'A/B style creative trials unlock', description: 'Failure is data. You run the next test before the last one cools.', rarity: 'Epic' },
  { id: 18, name: 'Chameleon', symbol: '\ud83c\udfad', power: 'Shift Skin', ability: 'Tone-switch across styles fluid', description: 'You adapt without disappearing. Every room teaches you a new accent.', rarity: 'Epic' },
  { id: 19, name: 'Stargazer', symbol: '\ud83c\udf0c', power: 'Night Vision', ability: 'Cosmic & night themes richer', description: 'You keep one eye on infinity. Small nights hold large questions.', rarity: 'Rare' },
  { id: 20, name: 'Hunter', symbol: '\ud83c\udff9', power: 'Target Lock', ability: 'Goal-focused sessions sharper', description: 'You pick one mark and close the distance. Distraction is just weather.', rarity: 'Epic' },
  { id: 21, name: 'Sage', symbol: '\ud83e\udd89', power: 'Quiet Wisdom', ability: 'Advice-style prompts clearer depth', description: 'You speak after listening. Insight prefers patience to volume.', rarity: 'Legendary' },
  { id: 22, name: 'Gambler', symbol: '\ud83c\udfb2', power: 'Lucky Draw', ability: 'Random creative rolls spicy outcomes', description: 'You trust the shuffle. Fortune favors the one already mid-leap.', rarity: 'Rare' },
  { id: 23, name: 'Builder', symbol: '\ud83e\uddf1', power: 'Foundation', ability: 'Structured projects solid steps', description: 'You stack progress brick by brick. Castles start as careful lines.', rarity: 'Rare' },
  { id: 24, name: 'Perfectionist', symbol: '\ud83d\udc8e', power: 'Fine Edge', ability: 'Polish passes extra refinement', description: 'Almost is not enough. You chase the version that feels inevitable.', rarity: 'Epic' },
  { id: 25, name: 'Free Spirit', symbol: '\ud83c\udf00', power: 'No Borders', ability: 'Constraints lighter, freer flow', description: 'Labels slide off you. Joy is the only schedule you keep.', rarity: 'Rare' },
  { id: 26, name: 'Dream Weaver', symbol: '\ud83e\udd8b', power: 'Thread Light', ability: 'Story prompts cinematic weave', description: 'You braid feeling into narrative. Sleep is just another studio.', rarity: 'Legendary' },
  { id: 27, name: 'Mystery Seeker', symbol: '\ud83d\udd75\ufe0f', power: 'Behind the Curtain', ability: 'Hidden lore & easter eggs surface', description: 'You open the door marked private. Secrets are invitations in disguise.', rarity: 'Epic' },
  { id: 28, name: 'Soul Gardener', symbol: '\ud83c\udf31', power: 'Gentle Growth', ability: 'Slow creative habits stick better', description: 'You tend ideas like seedlings. Time is fertilizer, not a threat.', rarity: 'Rare' },
  { id: 29, name: 'Achiever', symbol: '\ud83c\udfaf', power: 'Finish Line', ability: 'Streaks & goals clearer tracking', description: 'You collect completed loops. Momentum is your favorite fuel.', rarity: 'Epic' },
  { id: 30, name: 'Alchemist', symbol: '\ud83e\uddd9', power: 'Transmute', ability: 'Mixed styles surprisingly blend', description: 'You turn scrap into gold. Opposites are ingredients, not enemies.', rarity: 'Legendary' },
  { id: 31, name: 'Lone Wolf', symbol: '\ud83e\udd85', power: 'Solo Flight', ability: 'Independent modes distraction-free', description: 'You work best alone under open sky. Packs can wait.', rarity: 'Rare' },
  { id: 32, name: 'Empath', symbol: '\u2764\ufe0f', power: 'Heart Echo', ability: 'Emotion-rich prompts more authentic', description: 'You feel the room before you speak. Kindness is precision, not softness alone.', rarity: 'Epic' },
  { id: 33, name: 'Ice Mind', symbol: '\ud83e\uddca', power: 'Cool Clarity', ability: 'High-pressure tasks calmer focus', description: 'Heat does not own you. Clarity arrives when the noise freezes.', rarity: 'Epic' },
  { id: 34, name: 'Fire Soul', symbol: '\ud83c\udf0b', power: 'Ignite', ability: 'Passion projects higher intensity', description: 'You burn bright on purpose. Warmth and force share the same spark.', rarity: 'Legendary' },
  { id: 35, name: 'Maestro', symbol: '\ud83c\udfbc', power: 'Harmony', ability: 'Multi-part creations balanced', description: 'You hear the whole arrangement. Timing and tone sit in the same chair.', rarity: 'Epic' },
  { id: 36, name: 'Storyteller', symbol: '\ud83e\udeb6', power: 'Living Page', ability: 'Narrative prompts richer arcs', description: 'Every day is a chapter. You leave characters better than you found them.', rarity: 'Rare' },
  { id: 37, name: 'Oracle', symbol: '\ud83d\udd2e', power: 'Foresight', ability: 'Trend-leaning suggestions appear', description: 'You sense the weather before the clouds. Hints arrive as images.', rarity: 'Legendary' },
  { id: 38, name: 'Mountain Spirit', symbol: '\ud83c\udfd4\ufe0f', power: 'Steady Peak', ability: 'Long challenges endurance boost', description: 'You climb without hurry. Altitude is patience wearing boots.', rarity: 'Rare' },
  { id: 39, name: 'Innovator', symbol: '\ud83e\uddec', power: 'First Draft of Tomorrow', ability: 'Novel ideas surface faster', description: 'You ship the unfamiliar. Yesterday\'s best is today\'s baseline.', rarity: 'Legendary' },
  { id: 40, name: 'Trickster', symbol: '\ud83e\udd8a', power: 'Twist Ending', ability: 'Playful reverses surprise delight', description: 'You smile at expectations. Mischief is just creativity in a mask.', rarity: 'Epic' },
  { id: 41, name: 'Optimist', symbol: '\ud83c\udf3b', power: 'Bright Frame', ability: 'Positive reframes easy access', description: 'You find the open window. Light is a decision you keep making.', rarity: 'Rare' },
  { id: 42, name: 'Shadow Walker', symbol: '\ud83c\udf11', power: 'Night Path', ability: 'Dark aesthetic modes deeper', description: 'You are comfortable in the dim. Hidden things trust your quiet step.', rarity: 'Epic' },
  { id: 43, name: 'Connector', symbol: '\ud83e\uddf5', power: 'Bridge', ability: 'Community & collab features warmer', description: 'You link people and ideas. Networks grow where you stand.', rarity: 'Rare' },
  { id: 44, name: 'Judge', symbol: '\u2696\ufe0f', power: 'Fair Weight', ability: 'Balanced critiques clearer', description: 'You weigh without crushing. Truth and care can share a scale.', rarity: 'Epic' },
  { id: 45, name: 'Cosmic Soul', symbol: '\ud83e\ude90', power: 'Wide Orbit', ability: 'Universe-scale prompts expansive', description: 'You belong to more than one sky. Perspective is your home planet.', rarity: 'Legendary' },
  { id: 46, name: 'Disruptor', symbol: '\ud83e\udde8', power: 'Reset Button', ability: 'Stale patterns break faster', description: 'You are allergic to because we always did. Change is oxygen.', rarity: 'Legendary' },
  { id: 47, name: 'Dragon Heart', symbol: '\ud83d\udc09', power: 'Fierce Guard', ability: 'Bold identity & style locked strong', description: 'Courage sits in your chest like heat. You protect what matters.', rarity: 'Legendary' },
  { id: 48, name: 'Zen Master', symbol: '\ud83e\uddd8', power: 'Still Point', ability: 'Focus sessions calmer start', description: 'You return to breath. Silence is a tool, not an empty room.', rarity: 'Epic' },
  { id: 49, name: 'Adventurer', symbol: '\ud83c\udff4\u200d\u2620\ufe0f', power: 'Next Horizon', ability: 'Exploration streaks rewarded', description: 'Maps are suggestions. You pack light and leave room for wonder.', rarity: 'Rare' },
  { id: 50, name: 'Enchanter', symbol: '\u2728', power: 'Soft Spell', ability: 'Charm & wonder tones amplified', description: 'You make ordinary moments glow. Magic is attention, well placed.', rarity: 'Legendary' },
];

const TZ = 'Asia/Kolkata';
const wrap = (fn) => (req, res) => fn(req, res).catch((error) => {
  console.error('Hidden Side error:', error.message);
  res.status(500).json({ message: 'Could not update Hidden Side progress.' });
});

function identityIndexFor(userId) {
  const s = String(userId || '');
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return Math.abs(h) % IDENTITIES.length;
}

function istParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, weekday: 'short',
  });
  const map = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return map;
}

function istDateStr(date = new Date()) {
  const p = istParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

function weekKeyFromDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(utc);
  const map = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const offset = map[wd] ?? 0;
  const monday = new Date(utc);
  monday.setUTCDate(monday.getUTCDate() - offset);
  const my = monday.getUTCFullYear();
  const mm = String(monday.getUTCMonth() + 1).padStart(2, '0');
  const md = String(monday.getUTCDate()).padStart(2, '0');
  return `${my}-${mm}-${md}`;
}

function datesInWeek(weekKey) {
  const [y, m, d] = weekKey.split('-').map(Number);
  const out = [];
  for (let i = 0; i < 7; i += 1) {
    const dt = new Date(Date.UTC(y, m - 1, d + i, 12, 0, 0));
    const ys = dt.getUTCFullYear();
    const ms = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const ds = String(dt.getUTCDate()).padStart(2, '0');
    out.push(`${ys}-${ms}-${ds}`);
  }
  return out;
}

function weekIsReady(weekKey, now = new Date()) {
  const days = datesInWeek(weekKey);
  const sunday = days[6];
  const [y, m, d] = sunday.split('-').map(Number);
  const unlock = Date.UTC(y, m - 1, d, 14, 30, 0);
  return now.getTime() >= unlock;
}

function previousWeekKey(weekKey) {
  const [y, m, d] = weekKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 7, 12, 0, 0));
  const ys = dt.getUTCFullYear();
  const ms = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const ds = String(dt.getUTCDate()).padStart(2, '0');
  return `${ys}-${ms}-${ds}`;
}

async function getOrCreate(userId) {
  let p = await HiddenSideProgress.findOne({ user: userId });
  if (!p) {
    p = await HiddenSideProgress.create({
      user: userId,
      level: 1,
      identityIndex: identityIndexFor(userId),
      visits: [],
      evaluatedWeeks: [],
    });
  }
  if (p.identityIndex == null) {
    p.identityIndex = identityIndexFor(userId);
    await p.save();
  }
  return p;
}

function evaluateLevels(p, now = new Date()) {
  const today = istDateStr(now);
  const thisWeek = weekKeyFromDateStr(today);
  const visitSet = new Set(p.visits || []);
  const evaluated = new Set(p.evaluatedWeeks || []);
  let level = Math.max(1, Number(p.level) || 1);
  let changed = false;
  let cursor = previousWeekKey(thisWeek);
  const pending = [];
  for (let i = 0; i < 12; i += 1) {
    if (weekIsReady(cursor, now) && !evaluated.has(cursor)) pending.push(cursor);
    cursor = previousWeekKey(cursor);
  }
  pending.reverse();
  for (const wk of pending) {
    const days = datesInWeek(wk);
    const count = days.filter((d) => visitSet.has(d)).length;
    if (count === 7) level += 1;
    else if (count === 0) level = Math.max(1, level - 1);
    evaluated.add(wk);
    changed = true;
  }
  if (changed) {
    p.level = level;
    p.evaluatedWeeks = [...evaluated].sort();
  }
  return changed;
}

function serialize(p, now = new Date()) {
  const today = istDateStr(now);
  const thisWeek = weekKeyFromDateStr(today);
  const weekDays = datesInWeek(thisWeek);
  const visitSet = new Set(p.visits || []);
  const weekVisits = weekDays.map((d) => ({ date: d, visited: visitSet.has(d) }));
  const daysVisitedThisWeek = weekVisits.filter((x) => x.visited).length;
  const idx = p.identityIndex ?? 0;
  const identity = IDENTITIES[idx] || IDENTITIES[0];
  return {
    level: Math.max(1, Number(p.level) || 1),
    identity,
    today,
    visitedToday: visitSet.has(today),
    weekKey: thisWeek,
    weekVisits,
    daysVisitedThisWeek,
    nextLevelUpHint: daysVisitedThisWeek === 7
      ? 'Is week poora visit ho chuka — Sunday raat 8 baje (IST) level up evaluate hoga.'
      : 'Monday–Sunday har din visit karo; Sunday raat 8 baje (IST) level up hoga. Day miss = level same; poora week gayab = 1 level down.',
  };
}

router.get('/progress', protect, wrap(async (req, res) => {
  const p = await getOrCreate(req.user._id);
  if (evaluateLevels(p)) await p.save();
  res.json(serialize(p));
}));

router.post('/visit', protect, rateLimit({
  name: 'hidden-side-visit',
  max: 20,
  windowMs: 60 * 60 * 1000,
  key: (req) => String(req.user?._id),
}), wrap(async (req, res) => {
  const p = await getOrCreate(req.user._id);
  const today = istDateStr();
  if (!(p.visits || []).includes(today)) {
    p.visits = [...(p.visits || []), today].slice(-120);
  }
  evaluateLevels(p);
  await p.save();
  res.json(serialize(p));
}));

export default router;
