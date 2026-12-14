import ImageKit from 'imagekit';

export function getImageKit() {
  const { IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT } = process.env;
  if (!IMAGEKIT_PUBLIC_KEY || !IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_URL_ENDPOINT) return null;
  return new ImageKit({ publicKey: IMAGEKIT_PUBLIC_KEY, privateKey: IMAGEKIT_PRIVATE_KEY, urlEndpoint: IMAGEKIT_URL_ENDPOINT });
}

export async function deleteFile(ik, fileId) {
  try {
    await ik.deleteFile(fileId);
  } catch (error) {
    const status = error?.statusCode || error?.$ResponseMetadata?.statusCode;
    if (status !== 404 && !/does not exist/i.test(error?.message || '')) throw error;
  }
}

// Some records keep only a path or URL, so look the file ID up by its (unique) name.
export async function deleteByPath(ik, filePath) {
  const parts = String(filePath).split('/').filter(Boolean);
  const name = parts.pop();
  if (!name || name.includes('"')) return;
  const found = await ik.listFiles({ searchQuery: `name="${name}"` });
  for (const file of found || []) {
    // URL paths start with the ImageKit account ID, so match the stored filePath against the end.
    if (file.filePath?.endsWith(`/${name}`) && `/${parts.join('/')}/${name}`.endsWith(file.filePath)) await deleteFile(ik, file.fileId);
  }
}

// Best effort: a storage hiccup must not fail the user's delete.
export async function removeFile(fileId, filePath) {
  try {
    const ik = getImageKit();
    if (!ik) return;
    if (fileId) await deleteFile(ik, fileId);
    else if (filePath) await deleteByPath(ik, filePath);
  } catch (error) {
    console.error('Media cleanup failed:', error.message);
  }
}
