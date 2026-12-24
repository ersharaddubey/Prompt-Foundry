import PendingGameDeletion from '../models/PendingGameDeletion.js';

const GAME_API = process.env.GAME_API_URL || 'https://prompt-foundry.onrender.com/api';

async function send({ mainUserId, email }) {
  const res = await fetch(`${GAME_API}/auth/internal/${mainUserId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', 'x-sync-secret': process.env.GAME_SYNC_SECRET || '' },
    body: JSON.stringify({ email }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Game server ${res.status}`);
}

// Deletes what is queued; anything that fails stays for the next run.
export async function flushGameDeletions() {
  for (const item of await PendingGameDeletion.find().sort({ updatedAt: 1 }).limit(5)) {
    try {
      await send(item);
      await item.deleteOne();
    } catch (e) {
      console.error('Game data deletion pending:', e.message);
      await PendingGameDeletion.updateOne({ _id: item._id }, { updatedAt: new Date() });
    }
  }
}

export async function gameRequest(path, options = {}) {
  const res = await fetch(GAME_API + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'x-sync-secret': process.env.GAME_SYNC_SECRET || '' },
    signal: AbortSignal.timeout(45000), // the game server may be waking up
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 403 ? 'Set the same GAME_SYNC_SECRET on both servers.' : data.message || `Game server ${res.status}`);
  return data;
}

export async function queueGameDeletion(mainUserId, email) {
  await PendingGameDeletion.updateOne({ mainUserId: String(mainUserId) }, { email }, { upsert: true });
}
