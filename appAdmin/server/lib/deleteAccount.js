import ImageKit from 'imagekit';
import User from '../models/User.js';
import GeneratedImage from '../models/GeneratedImage.js';
import GenerationJob from '../models/GenerationJob.js';
import Story from '../models/Story.js';
import CommunityPost from '../models/CommunityPost.js';
import TravelMemory from '../models/TravelMemory.js';
import DevicePushToken from '../models/DevicePushToken.js';
import Battle from '../models/Battle.js';
import Challenge from '../models/Challenge.js';
import PromoCode from '../models/PromoCode.js';
import FriendRequest from '../models/FriendRequest.js';

function getImageKit() {
  const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
  if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) return null;
  return new ImageKit({ publicKey: IMAGEKIT_PUBLIC_KEY, privateKey: IMAGEKIT_PRIVATE_KEY, urlEndpoint: IMAGEKIT_URL_ENDPOINT });
}

async function deleteFile(ik, fileId) {
  try {
    await ik.deleteFile(fileId);
  } catch (error) {
    const status = error?.statusCode || error?.$ResponseMetadata?.statusCode;
    if (status !== 404 && !/does not exist/i.test(error?.message || '')) throw error;
  }
}

// Some records keep only a path or URL, so look the file ID up by its (unique) name.
async function deleteByPath(ik, filePath) {
  const parts = String(filePath).split('/').filter(Boolean);
  const name = parts.pop();
  if (!name || name.includes('"')) return;
  const found = await ik.listFiles({ searchQuery: `name="${name}"` });
  for (const file of found || []) {
    // URL paths start with the ImageKit account ID, so match the stored filePath against the end.
    if (file.filePath?.endsWith(`/${name}`) && `/${parts.join('/')}/${name}`.endsWith(file.filePath)) await deleteFile(ik, file.fileId);
  }
}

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
  const [user, images, stories, memories] = await Promise.all([
    User.findById(userId).select('avatar').lean(),
    GeneratedImage.find({ user: userId, isCached: false }).select('imageUrl storagePath').lean(),
    Story.find({ owner: userId }).select('storageFileId').lean(),
    TravelMemory.find({ creator: userId }).select('imageFileId').lean(),
  ]);

  // Media first: if this fails the account stays, and the user can retry.
  const fileIds = [...stories.map((s) => s.storageFileId), ...memories.map((m) => m.imageFileId)].filter(Boolean);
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
    Story.deleteMany({ owner: userId }),
    Story.updateMany({}, { $pull: { viewedBy: userId, eligibleViewerIds: userId } }),
    CommunityPost.deleteMany({ creator: userId }),
    CommunityPost.updateMany({ likes: userId }, { $pull: { likes: userId } }),
    TravelMemory.deleteMany({ creator: userId }),
    TravelMemory.updateMany({ likedBy: userId }, { $pull: { likedBy: userId }, $inc: { likeCount: -1 } }),
    TravelMemory.updateMany({ savedBy: userId }, { $pull: { savedBy: userId } }),
    TravelMemory.updateMany({ 'reports.user': userId }, { $pull: { reports: { user: userId } } }),
    DevicePushToken.deleteMany({ userId }),
    FriendRequest.deleteMany({ $or: [{ from: userId }, { to: userId }] }),
    Battle.deleteMany({ createdBy: userId }),
    Battle.updateMany({ voters: userId }, { $pull: { voters: userId } }),
    Challenge.updateMany({ 'entries.user': userId }, { $pull: { entries: { user: userId } } }),
    PromoCode.updateMany({ usedBy: userId }, { $pull: { usedBy: userId } }),
  ]);
  await User.findByIdAndDelete(userId);
}
