import ImageKit from 'imagekit';
import ImportedPrompt from '../../models/ImportedPrompt.js';
import Prompt from '../../models/Prompt.js';
import Category from '../../models/Category.js';
import { pickCategory } from '../categorize.js';
import { toPromptRecord } from './parse.js';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

let imagekit = null;
export function getImageKit() {
  if (imagekit) return imagekit;
  const { IMAGEKIT_PUBLIC_KEY: publicKey, IMAGEKIT_PRIVATE_KEY: privateKey, IMAGEKIT_URL_ENDPOINT: urlEndpoint } = process.env;
  if (!publicKey || !privateKey || !urlEndpoint) {
    throw new Error('ImageKit set nahi hai (IMAGEKIT_PUBLIC_KEY / IMAGEKIT_PRIVATE_KEY / IMAGEKIT_URL_ENDPOINT)');
  }
  imagekit = new ImageKit({ publicKey, privateKey, urlEndpoint });
  return imagekit;
}

async function pool(items, limit, fn) {
  const out = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx]);
      }
    })
  );
  return out;
}

// WhatsApp ke media links expire ho jaate hain, isliye image apne ImageKit me copy karte hain.
async function copyImage(rec) {
  const res = await fetch(rec._media.url);
  if (!res.ok) throw new Error(`image download ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) throw new Error('image 10MB se badi hai');
  const mime = (res.headers.get('content-type') || rec._media.mimeType || 'image/jpeg').split(';')[0];
  const ext = EXT[mime] || 'jpg';
  const folder = `/whatsapp-prompts/${rec.sourceChannelId.replace(/[^A-Za-z0-9]/g, '_')}`;
  const result = await getImageKit().upload({
    file: buf.toString('base64'),
    fileName: `${rec.sourcePostId}.${ext}`,
    folder,
    useUniqueFileName: false,
  });
  return { url: result.url, fileId: result.fileId };
}

export async function deleteImage(fileId) {
  if (!fileId) return;
  try { await getImageKit().deleteFile(fileId); } catch { /* image pehle hi hat chuki ho sakti hai */ }
}

function makeTitle(text) {
  const first = String(text || '').split('\n').map((l) => l.trim()).find(Boolean) || 'WhatsApp prompt';
  return first.length > 60 ? first.slice(0, 57).trimEnd() + '...' : first;
}

// Imported record se main Prompt collection me doc banao (image zaroori hai, isliye sirf image-posts).
export async function createMainPrompt(ip) {
  if (!ip.imageUrl) return null;
  const title = makeTitle(ip.promptText);
  const picked = pickCategory(title, ip.promptText);
  let category;
  if (picked) {
    const found = (await Category.find().select('name').lean()).find((c) => c.name.toLowerCase() === picked.toLowerCase());
    if (found) category = found.name;
    else { await Category.create({ name: picked }).catch(() => {}); category = picked; }
  }
  const doc = await Prompt.create({
    title,
    ...(category ? { category } : {}),
    promptText: ip.promptText,
    imageUrl: ip.imageUrl,
    tags: ['whatsapp'],
    author: { name: ip.sourceChannelName || 'WhatsApp', username: '@whatsapp' },
  });
  return doc._id;
}

export async function removeMainPrompt(promptId) {
  if (promptId) await Prompt.deleteOne({ _id: promptId });
}

export async function importPosts(posts) {
  const records = posts.map(toPromptRecord).filter(Boolean);
  const summary = { fetched: posts.length, candidates: records.length, imported: 0, skippedExisting: 0, failed: [], savedToPrompts: 0 };
  if (!records.length) return summary;

  const channelId = records[0].sourceChannelId;
  const existing = await ImportedPrompt.find({
    sourceChannelId: channelId,
    sourcePostId: { $in: records.map((r) => r.sourcePostId) },
  }).select('sourcePostId').lean();

  const seen = new Set(existing.map((e) => Number(e.sourcePostId)));
  const fresh = records.filter((r) => !seen.has(r.sourcePostId));
  summary.skippedExisting = records.length - fresh.length;

  await pool(fresh, 4, async (rec) => {
    let image = null;
    try {
      if (rec._media) image = await copyImage(rec);
      const { _media, ...row } = rec;
      const imported = await ImportedPrompt.create({
        ...row,
        imageUrl: image?.url ?? null,
        imageFileId: image?.fileId ?? null,
        status: 'published',
      });
      try {
        imported.promptId = await createMainPrompt(imported);
        await imported.save();
      } catch (err) {
        await ImportedPrompt.deleteOne({ _id: imported._id });
        throw err;
      }
      if (imported.promptId) summary.savedToPrompts++;
      summary.imported++;
    } catch (e) {
      if (e?.code === 11000) {
        // race: kisi aur run ne abhi insert kar diya
        summary.skippedExisting++;
        await deleteImage(image?.fileId);
        return;
      }
      await deleteImage(image?.fileId);
      summary.failed.push({ post: rec.sourcePostId, error: String(e.message || e) });
    }
  });

  return summary;
}
