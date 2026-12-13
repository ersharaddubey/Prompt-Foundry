import express from 'express';
import Prompt from '../models/Prompt.js';
import Category from '../models/Category.js';
import { adminGuard } from '../middleware/adminOnly.js';
import { pickCategory } from '../lib/categorize.js';

const router = express.Router();
const DEFAULT_CATEGORY = 'Social Buzz'; // Prompt model ka default

// Total prompts + category-wise count
router.get('/stats', adminGuard, async (_req, res) => {
  try {
    const [total, grouped, categories] = await Promise.all([
      Prompt.countDocuments(),
      Prompt.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Category.find().sort({ order: 1, name: 1 }).lean(),
    ]);
    const counts = new Map(grouped.map((g) => [g._id || '(none)', g.count]));
    const known = new Set(categories.map((c) => c.name));
    const rows = categories.map((c) => ({ name: c.name, count: counts.get(c.name) || 0 }));
    // Prompts jinki category Category list me nahi hai
    for (const [name, count] of counts) if (!known.has(name)) rows.push({ name, count, missing: true });
    rows.sort((a, b) => b.count - a.count);
    res.json({ total, categories: rows });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// Body: { apply: false, scope: "uncategorized" | "all" }
// apply=false -> sirf preview. scope=uncategorized -> sirf default/khaali/unknown category wale prompts badlo.
router.post('/auto-categorize', adminGuard, async (req, res) => {
  try {
    const apply = req.body?.apply === true;
    const scope = req.body?.scope === 'all' ? 'all' : 'uncategorized';

    const existing = await Category.find().lean();
    const byLower = new Map(existing.map((c) => [c.name.toLowerCase(), c.name]));

    const filter = scope === 'all'
      ? {}
      : { $or: [{ category: DEFAULT_CATEGORY }, { category: '' }, { category: null }, { category: { $nin: existing.map((c) => c.name) } }] };
    const prompts = await Prompt.find(filter).select('title promptText category').lean();

    const plan = new Map(); // category -> [ids]
    const samples = {};
    let unmatched = 0;
    let unchanged = 0;
    for (const p of prompts) {
      const cat = pickCategory(p.title, p.promptText);
      if (!cat) { unmatched++; continue; }
      const finalName = byLower.get(cat.toLowerCase()) || cat;
      if (p.category === finalName) { unchanged++; continue; }
      if (!plan.has(finalName)) plan.set(finalName, []);
      plan.get(finalName).push(p._id);
      (samples[finalName] ||= []).length < 3 && samples[finalName].push(p.title);
    }

    const summary = [...plan.entries()].map(([name, ids]) => ({
      name, count: ids.length, isNew: !byLower.has(name.toLowerCase()), samples: samples[name],
    })).sort((a, b) => b.count - a.count);
    const willChange = summary.reduce((n, s) => n + s.count, 0);

    if (apply) {
      let order = existing.reduce((m, c) => Math.max(m, c.order || 0), 0);
      for (const s of summary) {
        if (s.isNew) await Category.create({ name: s.name, order: ++order });
        await Prompt.updateMany({ _id: { $in: plan.get(s.name) } }, { $set: { category: s.name } });
      }
    }

    res.json({
      ok: true, applied: apply, scope,
      checked: prompts.length, changed: willChange, unchanged, unmatched,
      categories: summary,
    });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

export default router;
