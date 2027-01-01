import express from 'express';
import AppConfig from '../models/AppConfig.js';
import { adminGuard } from '../middleware/adminOnly.js';

const router = express.Router();
const DEFAULT = {
  version: 1, publishedAt: null,
  theme: { primary: '#C9CED4', secondary: '#8F98A2', background: '#0E1114', cardSurface: '#1A1F24', textPrimary: '#F2F4F5', textSecondary: '#CDD2D7', border: '#2F363E', muted: '#98A1AB', radius: 20, spacing: 'comfortable', fontScale: 1 },
  copy: { appName: 'Prompt Foundry', homeTitle: 'Prompt Foundry', searchPlaceholder: 'Search prompts...', storiesTitle: 'Stories', seeAll: 'See all', login: 'Login' },
  banners: { announcement: [], promotions: [] },
  screens: {
    home: { sections: [
      { id: 'stories', type: 'stories', title: 'Stories', visible: true, order: 1, layoutVariant: 'horizontal-carousel', dataSource: 'stories', ctaLabel: 'See all', ctaRoute: '/stories' },
      { id: 'search', type: 'search', title: 'Search', visible: true, order: 2, layoutVariant: 'list', dataSource: 'prompts' },
      { id: 'categories', type: 'categories', title: 'Categories', visible: true, order: 3, layoutVariant: 'horizontal-carousel', dataSource: 'categories' },
      { id: 'prompts', type: 'prompts', title: 'Prompts', visible: true, order: 4, layoutVariant: 'grid', dataSource: 'prompts' }
    ] },
    explore: { sections: [] }, promptDetail: { sections: [] }, businessGame: { sections: [] }, profile: { sections: [] }
  },
  navigation: { tabs: [
    { id: 'index', label: 'Explore', icon: 'grid-outline', visible: true, order: 1 },
    { id: 'generate', label: 'Generate', icon: 'sparkles-outline', visible: true, order: 2 },
    { id: 'notifications', label: 'Notifications', icon: 'notifications-outline', visible: true, order: 3 },
    { id: 'profile', label: 'Profile', icon: 'person-outline', visible: true, order: 4 }
  ], drawer: [] },
  features: { businessGame: true, community: true, stories: true, generation: true, notifications: true, profile: true },
  businessGame: { enabled: true, rules: {}, copy: {} }, maintenance: { enabled: false, message: '' }
};
const clone = (v) => JSON.parse(JSON.stringify(v));
const mergeObject = (base, incoming) => {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return incoming === undefined ? base : incoming;
  const result = { ...(base && typeof base === 'object' && !Array.isArray(base) ? base : {}) };
  for (const [key, value] of Object.entries(incoming)) {
    result[key] = value && typeof value === 'object' && !Array.isArray(value)
      ? mergeObject(result[key], value)
      : value;
  }
  return result;
};
const sanitize = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Config must be a JSON object');
  const config = mergeObject(clone(DEFAULT), input);
  for (const key of ['theme', 'copy', 'banners', 'screens', 'navigation', 'features', 'businessGame', 'maintenance']) {
    if (!config[key] || typeof config[key] !== 'object' || Array.isArray(config[key])) throw new Error(key + ' must be an object');
  }
  if (!Array.isArray(config.navigation.tabs)) throw new Error('navigation.tabs must be an array');
  for (const screen of ['home', 'explore', 'promptDetail', 'businessGame', 'profile']) {
    const item = config.screens[screen];
    if (item && !Array.isArray(item.sections)) throw new Error('screens.' + screen + '.sections must be an array');
  }
  config.theme.radius = Math.max(0, Math.min(48, Number(config.theme.radius) || 20));
  config.theme.fontScale = Math.max(0.8, Math.min(1.4, Number(config.theme.fontScale) || 1));
  return config;
};
const getDoc = async () => {
  let doc = await AppConfig.findOne({ key: 'global' });
  if (!doc) doc = await AppConfig.create({ key: 'global', published: clone(DEFAULT), draft: clone(DEFAULT), history: [] });
  return doc;
};

router.get('/', async (_req, res) => {
  try {
    const doc = await getDoc();
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.json({ config: doc.published });
  } catch (_) { res.status(500).json({ message: 'Could not load app configuration.' }); }
});

router.get('/admin', ...adminGuard, async (_req, res) => {
  try { const doc = await getDoc(); res.json({ published: doc.published, draft: doc.draft, history: doc.history.slice(-10).reverse() }); }
  catch (_) { res.status(500).json({ message: 'Could not load configuration.' }); }
});

router.put('/admin/draft', ...adminGuard, async (req, res) => {
  try {
    const draft = sanitize(req.body?.draft);
    const doc = await getDoc();
    doc.draft = draft;
    doc.updatedBy = String(req.user?._id || '');
    await doc.save();
    res.json({ draft: doc.draft });
  } catch (error) { res.status(400).json({ message: error.message || 'Invalid configuration.' }); }
});

router.post('/admin/publish', ...adminGuard, async (req, res) => {
  try {
    const doc = await getDoc();
    const next = sanitize(doc.draft);
    const snapshot = { ...doc.published, version: Number(doc.published?.version || 0) + 1 };
    doc.history = [...doc.history, snapshot].slice(-10);
    doc.published = { ...next, version: snapshot.version, publishedAt: new Date().toISOString() };
    doc.draft = clone(doc.published);
    doc.updatedBy = String(req.user?._id || '');
    await doc.save();
    res.json({ published: doc.published, history: doc.history.slice(-10).reverse() });
  } catch (error) { res.status(400).json({ message: error.message || 'Publish failed.' }); }
});

router.post('/admin/rollback', ...adminGuard, async (req, res) => {
  try {
    const doc = await getDoc();
    const target = doc.history[doc.history.length - 1];
    if (!target) return res.status(409).json({ message: 'No previous published configuration is available.' });
    doc.history = doc.history.slice(0, -1);
    const current = { ...doc.published, version: Number(doc.published?.version || 0) + 1 };
    doc.history = [...doc.history, current].slice(-10);
    doc.published = { ...target, version: current.version, publishedAt: new Date().toISOString() };
    doc.draft = clone(doc.published);
    doc.updatedBy = String(req.user?._id || '');
    await doc.save();
    res.json({ published: doc.published, history: doc.history.slice(-10).reverse() });
  } catch (_) { res.status(500).json({ message: 'Rollback failed.' }); }
});

export default router;
