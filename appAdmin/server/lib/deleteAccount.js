import { getImageKit, deleteFile, deleteByPath } from './media.js';
import User from '../models/User.js';
import GeneratedImage from '../models/GeneratedImage.js';
import GenerationJob from '../models/GenerationJob.js';
import Story from '../models/Story.js';
import CommunityPost from '../models/CommunityPost.js';
import DevicePushToken from '../models/DevicePushToken.js';
import { queueGameDeletion, flushGameDeletions } from './gameSync.js';
import AiReport from '../models/AiReport.js';
import PromoCode from '../models/PromoCode.js';
import FriendRequest from '../models/FriendRequest.js';
import Follow from '../models/Follow.js';
import DoorProgress from '../models/DoorProgress.js';
import DoorTeam from '../models/DoorTeam.js';

function pathFromUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'ik.imagekit.io' || url.startsWith(process.env.IMAGEKIT_URL_ENDPOINT)
      ? decodeURIComponent(parsed.pathname) : '';
  } catch (_) { return ''; }
}

async function inBatches(items, fn, size = 5) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

export async function deleteAccountData(userId) {
  const [user, images, stories] = await Promise.all([
    User.findById(userId).select('avatar email').lean(),
    GeneratedImage.find({ user: userId, isCached: false }).select('imageUrl storagePath').lean(),
    Story.find({ owner: userId }).select('storageFileId').lean(),
  ]);

  // Media first: if this fails the account stays, and the user can retry.
  const fileIds = stories.map((s) => s.storageFileId).filter(Boolean);
  const paths = [...images.map((i) => i.storagePath || pathFromUrl(i.imageUrl)), pathFromUrl(user?.avatar || '')].filter(Boolean);
  if (fileIds.length || paths.length) {
    const ik = getImageKit();
    if (!ik) throw new Error('ImageKit is not configured.');
    await inBatches(fileIds, (id) => deleteFile(ik, id));
    await inBatches(paths, (p) => deleteByPath(ik, p));
  }

  await Promise.all([
    GeneratedImage.deleteMany({ user: userId, isCached: false }),
    GenerationJob.deleteMany({ user: userId }),
    AiReport.deleteMany({ user: userId }),
    Story.deleteMany({ owner: userId }),
    Story.updateMany({}, { $pull: { viewedBy: userId, likedBy: userId, eligibleViewerIds: userId } }),
    CommunityPost.deleteMany({ creator: userId }),
    CommunityPost.updateMany({ likes: userId }, { $pull: { likes: userId } }),
    CommunityPost.updateMany({ 'reports.user': userId }, { $pull: { reports: { user: userId } } }),
    DevicePushToken.deleteMany({ userId }),
    FriendRequest.deleteMany({ $or: [{ from: userId }, { to: userId }] }),
    Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
    DoorProgress.deleteMany({ user: userId }),
    PromoCode.updateMany({ usedBy: userId }, { $pull: { usedBy: userId } }),
  ]);
  await queueGameDeletion(userId, user?.email);
  await User.findByIdAndDelete(userId);
  await flushGameDeletions().catch((e) => console.error('Game sync failed:', e.message));
}
