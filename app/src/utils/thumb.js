// Ask the image CDN for a small copy instead of the original. Other hosts are returned unchanged.
export function thumb(url, width = 400) {
  if (typeof url !== 'string') return url;
  if (url.startsWith('https://ik.imagekit.io/') && !/[?&]tr=/.test(url)) {
    return `${url}${url.includes('?') ? '&' : '?'}tr=w-${width},c-at_max,q-70`;
  }
  if (url.startsWith('https://res.cloudinary.com/') && url.includes('/image/upload/')) {
    return url.replace('/image/upload/', `/image/upload/c_limit,w_${width},q_auto,f_auto/`);
  }
  return url;
}
