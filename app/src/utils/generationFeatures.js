export const STYLE_PRESETS = [
  { id: 'photoreal', label: 'Photorealistic', icon: 'camera-outline', suffix: 'Photorealistic, natural lighting, realistic textures, high detail, professional photography.' },
  { id: 'cinematic', label: 'Cinematic', icon: 'film-outline', suffix: 'Cinematic composition, dramatic lighting, rich atmosphere, film color grading, professional movie still.' },
  { id: 'anime', label: 'Anime', icon: 'color-palette-outline', suffix: 'High-quality anime illustration, expressive character design, clean line art, detailed background.' },
  { id: '3d', label: '3D Render', icon: 'cube-outline', suffix: 'Polished 3D render, realistic materials, studio lighting, soft shadows, detailed geometry.' },
  { id: 'portrait', label: 'Portrait', icon: 'person-outline', suffix: 'Professional portrait photography, flattering soft light, sharp eyes, natural skin texture, shallow depth of field.' },
  { id: 'product', label: 'Product Photo', icon: 'pricetag-outline', suffix: 'Premium commercial product photography, clean studio setup, crisp focus, controlled reflections, elegant composition.' },
  { id: 'watercolor', label: 'Watercolor', icon: 'brush-outline', suffix: 'Traditional watercolor illustration, delicate pigment washes, textured paper, soft edges, artistic detail.' },
  { id: 'minimal', label: 'Minimal', icon: 'shapes-outline', suffix: 'Minimalist visual design, clean geometry, generous negative space, restrained palette, balanced composition.' },
];

export const GENERATION_HISTORY_KEY = (userId) => `pf_generation_history_${userId}`;

export async function saveGenerationHistory(SecureStore, userId, entry) {
  if (!userId || !entry?.imageUrl) return;
  const key = GENERATION_HISTORY_KEY(userId);
  try {
    const raw = await SecureStore.getItemAsync(key);
    const current = raw ? JSON.parse(raw) : [];
    const next = [
      { ...entry, id: String(entry.id || Date.now()), createdAt: entry.createdAt || new Date().toISOString() },
      ...(Array.isArray(current) ? current.filter((item) => item.imageUrl !== entry.imageUrl) : []),
    ].slice(0, 100);
    await SecureStore.setItemAsync(key, JSON.stringify(next));
  } catch (_) {
    // History is a convenience feature; it must never block image generation.
  }
}
