import crypto from 'crypto';
import Prompt from '../models/Prompt.js';
import GeneratedImage from '../models/GeneratedImage.js';
import CommunityPost from '../models/CommunityPost.js';
import User from '../models/User.js';

// Community seeding ("X-style" daily rotation).
// Every day, 10 admin prompts per Community tab are posted by 5 seed profiles at random times.
// Each post lives for 24h and is then replaced, so a tab never looks empty or stale.
//
// Env switches:
//   SEED_COMMUNITY_ENABLED=0  -> planner does nothing (already planned posts expire within 24h)
//   SEED_TOPUP_ONLY=1         -> plan only (10 - real posts shared in the last 24h) per tab, so
//                                seed posts fade out as real users start sharing
//   SEED_POSTS_PER_SECTION=10 -> change the per-tab count

export const SEED_SECTIONS = ['trending', 'liked', 'new', 'today', 'featured'];
const DAY = 24 * 60 * 60 * 1000;
const NO_REPEAT_DAYS = 14;
const MAX_PROMPT_LEN = 2048; // CommunityPost.promptText maxlength
const SEED_EMAIL_DOMAIN = 'seed.promptfoundry.local';

export const SEED_PROFILES = [
  { key: 'aarav', name: 'Aarav Mehta', profileId: 'aarav.creates', avatar: 'cartoon:fox' },
  { key: 'riya', name: 'Riya Kapoor', profileId: 'riya.prompts', avatar: 'cartoon:unicorn' },
  { key: 'kabir', name: 'Kabir Singh', profileId: 'kabir.ai', avatar: 'cartoon:robot' },
  { key: 'meera', name: 'Meera Nair', profileId: 'meera.makes', avatar: 'cartoon:owl' },
  { key: 'dev', name: 'Dev Sharma', profileId: 'dev.foundry', avatar: 'cartoon:panda' },
];

const perSection = () => Math.max(1, Number(process.env.SEED_POSTS_PER_SECTION) || 10);
const istKey = (d) => new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Feed visibility: real posts always; seed posts only inside their window (and only in their tab
// when a section is given). Use as `{ status: 'approved', ...visibleMatch(section) }`
// or inside `$and: [...]`.
export function visibleMatch(section, now = new Date()) {
  const seed = { isSeed: true, publishAt: { $lte: now }, expiresAt: { $gt: now } };
  if (section) seed.seedSection = section;
  return { $or: [{ isSeed: { $ne: true } }, seed] };
}

async function ensureSeedUsers() {
  const users = [];
  for (const p of SEED_PROFILES) {
    const email = `seed.${p.key}@${SEED_EMAIL_DOMAIN}`;
    const user = await User.findOneAndUpdate(
      { email },
      { $setOnInsert: { name: p.name, email, avatar: p.avatar, profileId: p.profileId, credits: 0, dailyCredits: 0 } },
      { upsert: true, new: true },
    );
    users.push(user);
  }
  return users;
}

async function ensureGeneratedImage(prompt) {
  const promptHash = crypto.createHash('sha256').update(`seed|${prompt._id}`).digest('hex');
  return GeneratedImage.findOneAndUpdate(
    { promptHash, model: 'seed' },
    {
      $setOnInsert: {
        promptHash, model: 'seed', promptText: prompt.promptText, imageUrl: prompt.imageUrl,
        ratio: prompt.aspectRatio || '3:4', isCached: false, storageProvider: 'external', storagePath: '',
      },
    },
    { upsert: true, new: true },
  );
}

// `total` distinct prompts, avoiding ones used in the last NO_REPEAT_DAYS days. If the library is
// too small, older prompts (and finally repeats) fill the gap so every tab still gets its posts.
async function samplePrompts(total) {
  const since = new Date(Date.now() - NO_REPEAT_DAYS * DAY);
  const recent = await CommunityPost.distinct('seedPrompt', { isSeed: true, createdAt: { $gte: since } });
  // Mongo's $strLenCP counts code points, but Mongoose maxlength counts UTF-16 units (fancy Unicode
  // letters count double), so the DB filter is only a first pass; the exact check runs in JS.
  const valid = {
    imageUrl: { $type: 'string', $ne: '' },
    promptText: { $type: 'string', $ne: '' },
    $expr: { $lte: [{ $strLenCP: '$promptText' }, MAX_PROMPT_LEN] },
  };
  const fits = (p) => p.promptText.length <= MAX_PROMPT_LEN;
  const draw = async (exclude, size) =>
    (await Promise.all([Prompt.aggregate([{ $match: { ...valid, _id: { $nin: exclude } } }, { $sample: { size: size * 3 } }])]))[0]
      .filter(fits)
      .slice(0, size);

  let picked = await draw(recent, total);
  if (picked.length < total) {
    const have = picked.map((p) => p._id);
    picked = picked.concat(await draw([...have], total - picked.length));
  }
  if (picked.length && picked.length < total) {
    const base = [...picked];
    for (let i = 0; picked.length < total; i++) picked.push(base[i % base.length]);
  }
  return shuffle(picked);
}

export async function planDay(now = new Date()) {
  const batch = istKey(now);
  const users = await ensureSeedUsers();

  let need = perSection();
  if (process.env.SEED_TOPUP_ONLY === '1') {
    const real = await CommunityPost.countDocuments({ status: 'approved', isSeed: { $ne: true }, createdAt: { $gte: new Date(now.getTime() - DAY) } });
    need = Math.max(0, need - real);
  }

  const summary = [];
  const todo = [];
  for (const section of SEED_SECTIONS) {
    if (!need) { summary.push({ section, created: 0, note: 'real posts cover this tab' }); continue; }
    if (await CommunityPost.exists({ isSeed: true, seedSection: section, seedBatch: batch })) { summary.push({ section, skipped: true }); continue; }
    todo.push(section);
  }
  if (!todo.length) return { batch, summary };

  const prompts = await samplePrompts(need * todo.length);
  if (!prompts.length) return { batch, summary: [...summary, { error: 'No usable prompts in the library.' }] };

  let cursor = 0;
  for (const section of todo) {
    // First run (nothing visible yet): spread the batch over the last 18h and next 6h so the tab is not empty.
    const hasVisible = await CommunityPost.exists({ isSeed: true, seedSection: section, ...{ publishAt: { $lte: now }, expiresAt: { $gt: now } } });
    const start = hasVisible ? now.getTime() + 60 * 1000 : now.getTime() - 18 * 3600 * 1000;
    const slot = DAY / need;
    const order = shuffle(users); // adjacent posts never share a profile
    const docs = [];
    for (let i = 0; i < need; i++) {
      const prompt = prompts[cursor++ % prompts.length];
      const image = await ensureGeneratedImage(prompt);
      const publishAt = new Date(start + i * slot + Math.random() * slot * 0.8);
      docs.push({
        creator: order[i % order.length]._id,
        generatedImage: image._id,
        imageUrl: prompt.imageUrl,
        promptText: prompt.promptText,
        caption: String(prompt.title || '').slice(0, 240),
        status: 'approved',
        isSeed: true,
        seedSection: section,
        seedBatch: batch,
        seedPrompt: prompt._id,
        publishAt,
        expiresAt: new Date(publishAt.getTime() + DAY),
        createdAt: publishAt, // ranking ages from the moment it goes live
        updatedAt: publishAt,
      });
    }
    await CommunityPost.insertMany(docs);
    summary.push({ section, created: docs.length });
  }
  return { batch, summary };
}

// Old seed posts go away after 3 days unless someone saved or commented on them.
export async function cleanupSeed(now = new Date()) {
  const res = await CommunityPost.deleteMany({
    isSeed: true,
    expiresAt: { $lt: new Date(now.getTime() - 3 * DAY) },
    saves: { $size: 0 },
    commentCount: { $in: [0, null] },
  });
  return res.deletedCount || 0;
}

export async function runSeedCycle() {
  if (process.env.SEED_COMMUNITY_ENABLED === '0') return { disabled: true };
  const plan = await planDay();
  const cleaned = await cleanupSeed();
  return { ...plan, cleaned };
}
