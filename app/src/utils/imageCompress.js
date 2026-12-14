import { Image } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';

// The API runs on Vercel, which rejects request bodies above ~4.5 MB. Phone photos are often 3-12 MB,
// so every photo is shrunk on the phone before it is used. Result: a JPEG of a few hundred KB.
const TARGET_BYTES = 700 * 1024;
const STEPS = [
  { width: 1080, compress: 0.7 },
  { width: 1080, compress: 0.55 },
  { width: 900, compress: 0.5 },
  { width: 720, compress: 0.45 },
];

const imageWidth = (uri) => new Promise((resolve) => Image.getSize(uri, (w) => resolve(w), () => resolve(0)));

async function fileSize(uri) {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info?.exists ? info.size || 0 : 0;
  } catch (_) { return 0; }
}

// Returns { uri, name, type, size } for a picked image asset. Never throws: on failure the original is returned.
export async function compressForUpload(asset, index = 0) {
  const base = { uri: asset.uri, name: `story-${Date.now()}-${index}.jpg`, type: 'image/jpeg', size: 0 };
  let best = null;
  try {
    const width = asset.width || await imageWidth(asset.uri);
    for (const step of STEPS) {
      const context = ImageManipulator.manipulate(asset.uri);
      // Only shrink; never enlarge a small image.
      if (!width || width > step.width) context.resize({ width: step.width });
      const rendered = await context.renderAsync();
      const saved = await rendered.saveAsync({ compress: step.compress, format: SaveFormat.JPEG });
      const size = await fileSize(saved.uri);
      best = { ...base, uri: saved.uri, size };
      if (size && size <= TARGET_BYTES) break;
    }
  } catch (_) {
    // e.g. unsupported format: fall back to the original file.
  }
  return best || { ...base, name: asset.fileName || base.name, type: asset.mimeType || base.type };
}

export const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
