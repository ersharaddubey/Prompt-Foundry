// Title (aur zarurat par prompt text) ke hisaab se category chunna. Free, keyword-based.
// Category ke naam yahan badal sakte ho; missing categories apne-aap ban jaati hain.
export const RULES = [
  ['Couple & Wedding', ['couple', 'wedding', 'bride', 'groom', 'romantic', 'valentine', 'engagement', 'honeymoon', 'shaadi', 'dulhan']],
  ['Festival & Culture', ['diwali', 'holi', 'festival', 'navratri', 'durga', 'ganesh', 'ganpati', 'krishna', 'janmashtami', 'shiva', 'mahadev', 'hanuman', 'eid', 'christmas', 'rakhi', 'raksha bandhan', 'lohri', 'pongal', 'onam', 'diya', 'rangoli', 'temple', 'ayodhya']],
  ['Anime & Cartoon', ['anime', 'manga', 'cartoon', 'chibi', 'ghibli', 'pixar', 'comic', 'disney', 'caricature', 'sketch', 'illustration']],
  ['Fantasy & Sci-Fi', ['fantasy', 'dragon', 'magic', 'wizard', 'warrior', 'cyberpunk', 'sci-fi', 'scifi', 'futuristic', 'robot', 'alien', 'galaxy', 'astronaut', 'superhero', 'mythical', 'angel', 'demon', 'vampire']],
  ['Fashion & Style', ['fashion', 'outfit', 'saree', 'sari', 'lehenga', 'kurta', 'streetwear', 'editorial', 'vogue', 'stylish', 'dress', 'suit', 'hairstyle', 'makeup', 'jewellery', 'jewelry']],
  ['Kids & Baby', ['baby', 'kid', 'kids', 'child', 'children', 'toddler', 'newborn', 'infant', 'little girl', 'little boy']],
  ['Animals', ['cat', 'dog', 'lion', 'tiger', 'bird', 'horse', 'elephant', 'animal', 'wolf', 'puppy', 'kitten', 'eagle', 'peacock', 'panda', 'fox', 'deer', 'butterfly']],
  ['Food', ['food', 'pizza', 'burger', 'coffee', 'chai', 'cake', 'dessert', 'biryani', 'chocolate', 'ice cream', 'sweets', 'thali']],
  ['Fitness & Sports', ['gym', 'fitness', 'workout', 'bodybuilder', 'muscle', 'cricket', 'football', 'yoga', 'athlete', 'boxing', 'running']],
  ['Cars & Bikes', ['car', 'cars', 'bike', 'motorcycle', 'supercar', 'vehicle', 'truck', 'jeep', 'ferrari', 'lamborghini']],
  ['City', ['city', 'street', 'skyline', 'architecture', 'building', 'urban', 'tower', 'bridge', 'market', 'palace', 'fort', 'mumbai', 'delhi', 'paris', 'tokyo', 'dubai']],
  ['Nature & Landscape', ['landscape', 'mountain', 'forest', 'river', 'waterfall', 'sunset', 'sunrise', 'beach', 'ocean', 'sea', 'flower', 'flowers', 'garden', 'lake', 'rain', 'snow', 'nature', 'valley', 'sky']],
  ['Vintage & Retro', ['vintage', 'retro', '90s', '80s', '70s', 'polaroid', 'classic', 'film grain', 'black and white']],
  ['Product & Logo', ['logo', 'product', 'packaging', 'mockup', 'branding', 'poster', 'banner', 'thumbnail', 'ad ']],
  ['Cinematic', ['cinematic', 'movie', 'film', 'dramatic', 'moody', 'noir']],
  ['Portrait', ['portrait', 'headshot', 'selfie', 'close-up', 'closeup', 'profile', 'boy', 'girl', 'man', 'woman', 'lady', 'face']],
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = RULES.map(([name, words]) => [
  name,
  words.map((w) => new RegExp(`(?<![a-z0-9])${escape(w.trim())}(?![a-z0-9])`, 'i')),
]);

// Title me match = 3 point, prompt text me match = 1 point. Sabse zyada point wali category jeette;
// barabri me RULES ki order (upar wali) jeetti hai. Kuch match nahi to null.
export function pickCategory(title = '', promptText = '') {
  let best = null;
  let bestScore = 0;
  for (const [name, regexes] of COMPILED) {
    let score = 0;
    for (const re of regexes) {
      if (re.test(title)) score += 3;
      if (re.test(promptText)) score += 1;
    }
    if (score > bestScore) { best = name; bestScore = score; }
  }
  return best;
}
