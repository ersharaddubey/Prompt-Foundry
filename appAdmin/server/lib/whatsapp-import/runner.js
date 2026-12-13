import ImportChannel from '../../models/ImportChannel.js';
import { fetchChannelPosts } from './apify.js';
import { importPosts } from './store.js';

// Pichli fetch ke baad jitne din guzre, utne hi din ke posts mangao (credit bachta hai).
// Pehli baar (lastFetchedAt null) ya 30+ din: sab (WhatsApp max ~30 din dikhata hai).
export function periodSince(last) {
  if (!last) return undefined;
  const days = Math.ceil((Date.now() - new Date(last).getTime()) / 86400000);
  if (days >= 30) return undefined;
  return `${Math.max(days, 1)} days`;
}

export async function runChannelImport(ch, { postedAfter } = {}) {
  const posts = await fetchChannelPosts({
    channelUrl: ch.channelUrl,
    maxPosts: ch.maxPosts || 100,
    postedAfter,
  });
  const summary = await importPosts(posts);

  const patch = {
    lastFetchedAt: new Date(),
    lastResult: {
      at: new Date().toISOString(),
      postedAfter: postedAfter || 'all',
      fetched: summary.fetched,
      imported: summary.imported,
      savedToPrompts: summary.savedToPrompts,
      skippedExisting: summary.skippedExisting,
      failedCount: summary.failed.length,
      failedSample: summary.failed.slice(0, 5),
    },
  };
  if (!ch.label && posts[0]?.channelName) patch.label = posts[0].channelName;
  await ImportChannel.updateOne({ _id: ch._id }, { $set: patch });
  return summary;
}

export async function recordChannelError(ch, err) {
  try {
    await ImportChannel.updateOne(
      { _id: ch._id },
      { $set: { lastResult: { at: new Date().toISOString(), error: String(err?.message || err).slice(0, 300) } } }
    );
  } catch { /* ignore */ }
}
