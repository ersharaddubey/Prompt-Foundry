import express from 'express';
import StylePreset from '../models/StylePreset.js';
import { adminGuard } from '../middleware/adminOnly.js';

const router = express.Router();

const DEFAULT_STYLES = [
  { label: 'Photorealistic', suffix: 'Photorealistic, natural lighting, realistic textures, high detail, professional photography.', order: 0, isActive: true },
  { label: 'Cinematic', suffix: 'Cinematic composition, dramatic lighting, rich atmosphere, film color grading, professional movie still.', order: 1, isActive: true },
  { label: 'Anime', suffix: 'High-quality anime illustration, expressive character design, clean line art, detailed background.', order: 2, isActive: true },
  { label: '3D Render', suffix: 'Polished 3D render, realistic materials, studio lighting, soft shadows, detailed geometry.', order: 3, isActive: true },
  { label: 'Portrait', suffix: 'Professional portrait photography, flattering soft light, sharp eyes, natural skin texture, shallow depth of field.', order: 4, isActive: true },
  { label: 'Product Photo', suffix: 'Premium commercial product photography, clean studio setup, crisp focus, controlled reflections.', order: 5, isActive: true },
  { label: 'Watercolor', suffix: 'Traditional watercolor illustration, delicate pigment washes, textured paper, soft edges.', order: 6, isActive: true },
  { label: 'Minimal', suffix: 'Minimalist visual design, clean geometry, generous negative space, restrained palette.', order: 7, isActive: true },
  { label: 'Cyberpunk', suffix: 'Cyberpunk aesthetic, neon lights, rainy night city, high contrast, futuristic details.', order: 8, isActive: true },
  { label: 'Fantasy Art', suffix: 'Epic fantasy art, rich colors, magical atmosphere, highly detailed, dramatic scene.', order: 9, isActive: true },
  { label: 'Oil Painting', suffix: 'Classic oil painting style, visible brush strokes, rich pigments, museum-quality composition.', order: 10, isActive: true },
  { label: 'Pixel Art', suffix: 'Clean pixel art, limited color palette, crisp pixels, retro game aesthetic.', order: 11, isActive: true },
  { label: 'Comic Book', suffix: 'Bold comic book illustration, ink outlines, dynamic shading, graphic novel style.', order: 12, isActive: true },
  { label: 'Isometric', suffix: 'Isometric 3D illustration, clean geometry, soft lighting, modern digital art.', order: 13, isActive: true },
  { label: 'Fashion Editorial', suffix: 'High-fashion editorial photography, studio lighting, sharp styling, magazine cover look.', order: 14, isActive: true },
  { label: 'Street Photography', suffix: 'Candid street photography, natural light, authentic moment, documentary feel.', order: 15, isActive: true },
  { label: 'Surreal', suffix: 'Surreal dreamlike imagery, unexpected juxtapositions, imaginative composition.', order: 16, isActive: true },
  { label: 'Vintage Film', suffix: 'Vintage film photography, light grain, nostalgic color grade, analog character.', order: 17, isActive: true },
  { label: 'Claymation', suffix: 'Charming claymation style, soft plasticine textures, stop-motion look.', order: 18, isActive: true },
  { label: 'Line Art', suffix: 'Elegant black and white line art, clean contours, minimal shading.', order: 19, isActive: true },
  { label: 'Pop Art', suffix: 'Bold pop art, vivid flat colors, high contrast, graphic print style.', order: 20, isActive: true },
  { label: 'Gothic', suffix: 'Dark gothic atmosphere, dramatic shadows, ornate details, moody tones.', order: 21, isActive: true },
  { label: 'Ukiyo-e', suffix: 'Japanese ukiyo-e inspired print, flat colors, elegant outlines, traditional mood.', order: 22, isActive: true },
  { label: 'Synthwave', suffix: 'Synthwave / retrowave, neon grid, sunset gradient, 80s poster vibe.', order: 23, isActive: true },
  { label: 'Architectural', suffix: 'Architectural visualization, clean lines, realistic materials, professional render.', order: 24, isActive: true },
  { label: 'Food Photography', suffix: 'Appetizing food photography, soft natural light, shallow depth of field, editorial styling.', order: 25, isActive: true },
  { label: 'Wildlife', suffix: 'Wildlife photography, sharp subject, natural habitat, telephoto compression.', order: 26, isActive: true },
  { label: 'Macro', suffix: 'Extreme macro photography, fine detail, creamy bokeh, precise focus.', order: 27, isActive: true },
  { label: 'Long Exposure', suffix: 'Long exposure photography, smooth motion blur, dramatic light trails.', order: 28, isActive: true },
  { label: 'Black & White', suffix: 'Black and white photography, rich tonal range, strong contrast, timeless look.', order: 29, isActive: true },
  { label: 'Concept Art', suffix: 'Digital concept art, cinematic mood, production-ready illustration.', order: 30, isActive: true },
  { label: 'Character Design', suffix: 'Original character design sheet, clear silhouette, expressive features.', order: 31, isActive: true },
  { label: 'Logo Style', suffix: 'Clean logo-ready graphic mark, simple shapes, scalable design.', order: 32, isActive: true },
  { label: 'Infographic', suffix: 'Modern infographic illustration, clear icons, readable layout.', order: 33, isActive: true },
  { label: "Children's Book", suffix: "Warm children's book illustration, soft colors, friendly characters.", order: 34, isActive: true },
  { label: 'Steampunk', suffix: 'Steampunk aesthetic, brass gears, victorian machinery, warm metal tones.', order: 35, isActive: true },
  { label: 'Vaporwave', suffix: 'Vaporwave aesthetic, pastel neon, retro digital nostalgia.', order: 36, isActive: true },
  { label: 'Matte Painting', suffix: 'Epic matte painting, seamless environment, cinematic scale.', order: 37, isActive: true },
  { label: 'Sketch', suffix: 'Detailed pencil sketch, cross-hatching, artistic draft quality.', order: 38, isActive: true },
  { label: 'Sticker', suffix: 'Cute die-cut sticker style, bold outline, flat colors, white border.', order: 39, isActive: true },
  { label: 'Y2K', suffix: 'Y2K aesthetic, chrome, glossy plastics, early-2000s digital energy.', order: 40, isActive: true },
  { label: 'Cottagecore', suffix: 'Cottagecore aesthetic, soft natural light, pastoral charm, cozy details.', order: 41, isActive: true },
  { label: 'Dark Academia', suffix: 'Dark academia mood, library tones, classical architecture, muted palette.', order: 42, isActive: true },
  { label: 'Luxury Brand', suffix: 'Luxury brand campaign look, refined composition, premium materials.', order: 43, isActive: true },
  { label: 'Sports Action', suffix: 'Dynamic sports action shot, frozen motion, intense energy.', order: 44, isActive: true },
  { label: 'Night City', suffix: 'Night cityscape, glowing windows, atmospheric haze, urban depth.', order: 45, isActive: true },
  { label: 'Pastel Dream', suffix: 'Soft pastel dream palette, gentle light, ethereal atmosphere.', order: 46, isActive: true },
  { label: 'Hard Surface', suffix: 'Hard-surface design, mechanical precision, technical detail.', order: 47, isActive: true },
  { label: 'Organic Nature', suffix: 'Lush organic nature scene, rich greenery, natural detail.', order: 48, isActive: true },
  { label: 'Editorial Collage', suffix: 'Modern editorial collage, mixed media, bold graphic layout.', order: 49, isActive: true }
];

async function ensureSeeded() {
  const count = await StylePreset.countDocuments();
  if (count > 0) return;
  await StylePreset.insertMany(DEFAULT_STYLES);
}

// Public: active curated styles for the mobile Generate screen
router.get('/', async (_req, res) => {
  try {
    await ensureSeeded();
    const items = await StylePreset.find({ isActive: true })
      .sort({ order: 1, label: 1 })
      .select('label suffix order')
      .limit(50)
      .lean();
    res.json({ items, updatedAt: items[0] ? undefined : null });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load styles' });
  }
});

// Admin list (includes inactive)
router.get('/admin/all', adminGuard, async (_req, res) => {
  try {
    await ensureSeeded();
    const items = await StylePreset.find().sort({ order: 1, label: 1 }).lean();
    res.json({ items });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not load styles' });
  }
});

router.post('/admin', adminGuard, async (req, res) => {
  try {
    const label = String(req.body?.label || '').trim().slice(0, 60);
    const suffix = String(req.body?.suffix || '').trim().slice(0, 400);
    if (!label || !suffix) return res.status(400).json({ message: 'Label and suffix are required' });
    const order = Number.isFinite(Number(req.body?.order)) ? Number(req.body.order) : 0;
    const note = String(req.body?.note || '').trim().slice(0, 120);
    const item = await StylePreset.create({
      label,
      suffix,
      order,
      note,
      isActive: req.body?.isActive !== false,
    });
    res.status(201).json(item);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not create style' });
  }
});

// Replace / reorder in bulk (weekly manual refresh)
router.put('/admin/bulk', adminGuard, async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 50) : [];
    if (!items.length) return res.status(400).json({ message: 'Provide up to 50 style items' });
    // Soft approach: deactivate all, then upsert provided list
    await StylePreset.updateMany({}, { $set: { isActive: false } });
    const saved = [];
    for (let i = 0; i < items.length; i += 1) {
      const label = String(items[i].label || '').trim().slice(0, 60);
      const suffix = String(items[i].suffix || '').trim().slice(0, 400);
      if (!label || !suffix) continue;
      const id = items[i]._id;
      if (id) {
        const doc = await StylePreset.findByIdAndUpdate(
          id,
          { label, suffix, order: i, isActive: true, note: String(items[i].note || '').slice(0, 120) },
          { new: true }
        );
        if (doc) saved.push(doc);
      } else {
        saved.push(await StylePreset.create({
          label, suffix, order: i, isActive: true, note: String(items[i].note || '').slice(0, 120),
        }));
      }
    }
    res.json({ ok: true, count: saved.length, items: saved });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Bulk update failed' });
  }
});


router.put('/admin/:id', adminGuard, async (req, res) => {
  try {
    const updates = {};
    if (req.body.label !== undefined) updates.label = String(req.body.label).trim().slice(0, 60);
    if (req.body.suffix !== undefined) updates.suffix = String(req.body.suffix).trim().slice(0, 400);
    if (req.body.note !== undefined) updates.note = String(req.body.note).trim().slice(0, 120);
    if (req.body.order !== undefined) updates.order = Number(req.body.order) || 0;
    if (req.body.isActive !== undefined) updates.isActive = !!req.body.isActive;
    const item = await StylePreset.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ message: 'Style not found' });
    res.json(item);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not update style' });
  }
});

router.delete('/admin/:id', adminGuard, async (req, res) => {
  try {
    const item = await StylePreset.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Style not found' });
    res.json({ success: true, id: req.params.id });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Could not delete style' });
  }
});

export default router;
