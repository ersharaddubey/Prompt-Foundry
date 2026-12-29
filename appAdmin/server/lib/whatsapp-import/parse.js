// WhatsApp post -> DB record. Sirf image-posts (caption = prompt) aur lambe text-posts lete hain.

function cleanPrompt(text) {
  return text
    .split('\n')
    .map((l) => l.trimEnd())
    // sirf link / "follow/join channel" waali lines hata do
    .filter((l) => !/^\s*(https?:\/\/\S+)\s*$/i.test(l))
    .filter((l) => !/^\s*(follow|join)\b.*(channel|whatsapp)/i.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Deal / affiliate / loot posts ko prompt mat samjho.
const DEAL_RE = /₹|\brs\.?\s?\d|\bloot\b|\bcoupon\b|\bpromo code\b|\b\d+\s?%\s?off\b|\bbuy now\b|\bsupercoin\b|\bcashback\b/i;
const SHORTENER_RE = /\b(?:fkrt\.to|bittli\.in|amzn\.(?:to|in)|t\.ly|bit\.ly|cutt\.ly|ajiio\.in|myntr\.it|dl\.flipkart|tinyurl\.com)\b/i;
const MIN_PROMPT_CHARS = 40;

export function looksLikeDeal(raw) {
  return DEAL_RE.test(raw) || SHORTENER_RE.test(raw);
}

export function toPromptRecord(post) {
  if (!post || post.id == null) return null;
  const type = post.type;
  if (type !== 'image' && type !== 'text') return null;

  const raw = (post.text || '').trim();
  const prompt = cleanPrompt(raw);
  const hasImage = type === 'image' && post.media?.url;

  if (looksLikeDeal(raw)) return null;
  if (!hasImage) return null; // bina image wala prompt nahi chahiye
  if (prompt.length < MIN_PROMPT_CHARS) return null; // prompt ek poora vakya hota hai; chhote caption/announcement skip

  return {
    promptText: prompt,
    promptRaw: raw,
    postType: type,
    source: 'whatsapp',
    sourceChannelId: String(post.channelId),
    sourceChannelName: post.channelName ?? null,
    sourceChannelUrl: post.channelUrl ?? null,
    sourcePostId: Number(post.id),
    sourcePostUrl: post.url ?? null,
    reactionCount: post.reactionCount ?? 0,
    forwards: post.forwards ?? 0,
    postedAt: post.postedAt ? new Date(post.postedAt) : null,
    _media: hasImage ? post.media : null,
  };
}
