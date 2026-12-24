// 100 Doors = Logo Quiz: har door par ek alag logo, teen options.
// [FontAwesome5 brand icon, correct name]
const LOGOS = [
  ['google', 'Google'],
  ['apple', 'Apple'],
  ['microsoft', 'Microsoft'],
  ['amazon', 'Amazon'],
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['whatsapp', 'WhatsApp'],
  ['youtube', 'YouTube'],
  ['twitter', 'Twitter'],
  ['linkedin', 'LinkedIn'],
  ['snapchat', 'Snapchat'],
  ['pinterest', 'Pinterest'],
  ['reddit', 'Reddit'],
  ['telegram', 'Telegram'],
  ['discord', 'Discord'],
  ['tiktok', 'TikTok'],
  ['skype', 'Skype'],
  ['spotify', 'Spotify'],
  ['soundcloud', 'SoundCloud'],
  ['twitch', 'Twitch'],
  ['vimeo', 'Vimeo'],
  ['tumblr', 'Tumblr'],
  ['weixin', 'WeChat'],
  ['weibo', 'Weibo'],
  ['line', 'Line'],
  ['viber', 'Viber'],
  ['slack', 'Slack'],
  ['github', 'GitHub'],
  ['gitlab', 'GitLab'],
  ['bitbucket', 'Bitbucket'],
  ['stack-overflow', 'Stack Overflow'],
  ['android', 'Android'],
  ['windows', 'Windows'],
  ['linux', 'Linux'],
  ['ubuntu', 'Ubuntu'],
  ['fedora', 'Fedora'],
  ['redhat', 'Red Hat'],
  ['chrome', 'Chrome'],
  ['firefox', 'Firefox'],
  ['safari', 'Safari'],
  ['edge', 'Edge'],
  ['opera', 'Opera'],
  ['internet-explorer', 'Internet Explorer'],
  ['paypal', 'PayPal'],
  ['google-pay', 'Google Pay'],
  ['apple-pay', 'Apple Pay'],
  ['amazon-pay', 'Amazon Pay'],
  ['stripe', 'Stripe'],
  ['cc-visa', 'Visa'],
  ['cc-mastercard', 'Mastercard'],
  ['cc-amex', 'American Express'],
  ['bitcoin', 'Bitcoin'],
  ['ethereum', 'Ethereum'],
  ['dropbox', 'Dropbox'],
  ['google-drive', 'Google Drive'],
  ['google-play', 'Google Play'],
  ['app-store', 'App Store'],
  ['steam', 'Steam'],
  ['playstation', 'PlayStation'],
  ['xbox', 'Xbox'],
  ['airbnb', 'Airbnb'],
  ['uber', 'Uber'],
  ['lyft', 'Lyft'],
  ['ebay', 'eBay'],
  ['etsy', 'Etsy'],
  ['shopify', 'Shopify'],
  ['wordpress', 'WordPress'],
  ['blogger', 'Blogger'],
  ['medium', 'Medium'],
  ['quora', 'Quora'],
  ['wikipedia-w', 'Wikipedia'],
  ['yahoo', 'Yahoo'],
  ['yelp', 'Yelp'],
  ['foursquare', 'Foursquare'],
  ['tripadvisor', 'Tripadvisor'],
  ['behance', 'Behance'],
  ['dribbble', 'Dribbble'],
  ['figma', 'Figma'],
  ['unsplash', 'Unsplash'],
  ['deviantart', 'DeviantArt'],
  ['flickr', 'Flickr'],
  ['imdb', 'IMDb'],
  ['kickstarter', 'Kickstarter'],
  ['patreon', 'Patreon'],
  ['product-hunt', 'Product Hunt'],
  ['trello', 'Trello'],
  ['jira', 'Jira'],
  ['confluence', 'Confluence'],
  ['salesforce', 'Salesforce'],
  ['hubspot', 'HubSpot'],
  ['mailchimp', 'Mailchimp'],
  ['docker', 'Docker'],
  ['aws', 'AWS'],
  ['node-js', 'Node.js'],
  ['react', 'React'],
  ['angular', 'Angular'],
  ['vuejs', 'Vue.js'],
  ['python', 'Python'],
  ['java', 'Java'],
  ['php', 'PHP'],
];

export const DOORS = LOGOS.map(([logo, name], i) => ({
  day: i + 1,
  type: 'Logo Quiz',
  icon: 'help-outline',
  logo,
  text: ['Which brand is this logo?', 'Ye kis brand ka logo hai?'],
  // Pehla option sahi jawab hai.
  choices: [name, LOGOS[(i + 17) % LOGOS.length][1], LOGOS[(i + 53) % LOGOS.length][1]],
}));

const LANG_INDEX = { en: 0, hg: 1 };

export const doorText = (door, lang) => door.text[LANG_INDEX[lang] ?? 1];

// Same user always gets the same order; different users get different orders.
export function doorsFor(userId) {
  let seed = 2166136261;
  for (const ch of String(userId)) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const list = shuffle(DOORS.filter((d) => d.type !== 'Final Boss Challenge'))
    .concat(DOORS.filter((d) => d.type === 'Final Boss Challenge'));
  // choices[0] is the answer; the on-screen order is shuffled.
  return list.map((door, i) => ({
    ...door,
    day: i + 1,
    answer: door.choices?.[0],
    choices: door.choices && shuffle([...door.choices]),
  }));
}
