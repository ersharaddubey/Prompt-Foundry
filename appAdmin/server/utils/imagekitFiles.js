// Resolve older ImageKit records that stored URL/path but not fileId.
export async function resolveImageKitFileId(imagekit, { fileId, filePath, url, fallbackFolder } = {}) {
  if (fileId) return fileId;
  const folder = filePath
    ? (filePath.slice(0, filePath.lastIndexOf('/')) || '/')
    : fallbackFolder;
  if (!folder || !url) return null;

  // ImageKit's legacy SDK supports listFiles({ path, type, limit, skip }).
  // Search a bounded number of pages and require an exact URL/path match.
  for (let skip = 0; skip < 5000; skip += 1000) {
    const page = await imagekit.listFiles({ path: folder, type: 'file', limit: 1000, skip });
    if (!Array.isArray(page) || page.length === 0) return null;
    const match = page.find((file) =>
      (file.url && file.url === url) ||
      (filePath && file.filePath && file.filePath === filePath)
    );
    if (match?.fileId) return match.fileId;
    if (page.length < 1000) return null;
  }
  return null;
}
