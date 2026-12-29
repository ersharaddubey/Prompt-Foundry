import express from 'express';
import Category from '../models/Category.js';
import Prompt from '../models/Prompt.js';
import { escapeRegex } from '../lib/regex.js';
import { adminGuard } from '../middleware/adminOnly.js';
import { cached } from '../lib/cache.js';
import { wantsFresh } from '../lib/fresh.js';

const router = express.Router();

// Get all active categories (public)
router.get('/', async (req, res) => {
  try {
    const load = () => Category.find({ isActive: true }).sort({ order: 1, name: 1 });
    const categories = wantsFresh(req) ? await load() : await cached('categories', 30 * 1000, () => load().exec());
    res.set('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Admin: create category
router.post('/', adminGuard, async (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name required' });
    }

    const exists = await Category.findOne({
      name: { $regex: new RegExp(`^${escapeRegex(name.trim())}$`, 'i') },
    });
    if (exists) {
      return res.status(400).json({ message: 'Category already exists' });
    }

    const category = await Category.create({ name: name.trim() });
    res.status(201).json(category);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Admin: update
router.put('/:id', adminGuard, async (req, res) => {
  try {
    const before = await Category.findById(req.params.id);
    const category = await Category.findByIdAndUpdate(
      req.params.id,
      { name: req.body.name, isActive: req.body.isActive, order: req.body.order },
      { new: true }
    );
    if (!category) return res.status(404).json({ message: 'Not found' });
    // Prompts store the category by name, so a rename has to move them too.
    if (before && category.name !== before.name) await Prompt.updateMany({ category: before.name }, { category: category.name });
    res.json(category);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Admin: delete
router.delete('/:id', adminGuard, async (req, res) => {
  try {
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ message: 'Category not found' });
    // Keep images visible after category removal by returning them to the unassigned pool.
    const promptsResult = await Prompt.updateMany(
      { category: category.name },
      { $set: { category: 'Uncategorized' } }
    );
    res.json({ message: 'Category deleted', unassignedPrompts: promptsResult.modifiedCount ?? promptsResult.nModified ?? 0 });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

export default router;
