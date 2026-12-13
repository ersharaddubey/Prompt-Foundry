// Apify actor: vero-api/whatsapp-channel-posts-scraper (unofficial, pay-per-post)
const ACTOR = 'vero-api~whatsapp-channel-posts-scraper';

export const CHANNEL_RE = /^https:\/\/whatsapp\.com\/channel\/[A-Za-z0-9]+\/?$/;

export function normalizeChannelUrl(input) {
  const s = String(input || '').trim().split('?')[0].replace(/\/$/, '');
  return CHANNEL_RE.test(s) ? s : null;
}

export async function fetchChannelPosts({ channelUrl, maxPosts = 200, postedAfter }) {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Error('APIFY_TOKEN set nahi hai');

  const res = await fetch(
    `https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?format=json&clean=true`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        channels: [channelUrl],
        maxPosts,
        ...(postedAfter ? { postedAfter } : {}),
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Apify error ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const items = await res.json();
  // Band/invalid channel par error-row aati hai (id nahi hota) - filter kar do
  return Array.isArray(items) ? items.filter((p) => p && p.id != null) : [];
}
