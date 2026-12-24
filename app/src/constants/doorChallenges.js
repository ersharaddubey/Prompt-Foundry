// 100 Doors = Logo Quiz: har door par ek alag logo, teen options.
// [FontAwesome5 brand icon, correct name, brand color]
const LOGOS = [
  ['google', 'Google', '#4285F4'],
  ['apple', 'Apple', '#000000'],
  ['microsoft', 'Microsoft', '#00A4EF'],
  ['amazon', 'Amazon', '#FF9900'],
  ['facebook', 'Facebook', '#1877F2'],
  ['instagram', 'Instagram', '#E4405F'],
  ['whatsapp', 'WhatsApp', '#25D366'],
  ['youtube', 'YouTube', '#FF0000'],
  ['twitter', 'Twitter', '#1DA1F2'],
  ['linkedin', 'LinkedIn', '#0A66C2'],
  ['snapchat', 'Snapchat', '#000000'],
  ['pinterest', 'Pinterest', '#BD081C'],
  ['reddit', 'Reddit', '#FF4500'],
  ['telegram', 'Telegram', '#26A5E4'],
  ['discord', 'Discord', '#5865F2'],
  ['tiktok', 'TikTok', '#000000'],
  ['skype', 'Skype', '#00AFF0'],
  ['spotify', 'Spotify', '#1DB954'],
  ['soundcloud', 'SoundCloud', '#FF5500'],
  ['twitch', 'Twitch', '#9146FF'],
  ['vimeo', 'Vimeo', '#1AB7EA'],
  ['tumblr', 'Tumblr', '#36465D'],
  ['weixin', 'WeChat', '#07C160'],
  ['weibo', 'Weibo', '#E6162D'],
  ['line', 'Line', '#00B900'],
  ['viber', 'Viber', '#7360F2'],
  ['slack', 'Slack', '#4A154B'],
  ['github', 'GitHub', '#181717'],
  ['gitlab', 'GitLab', '#FC6D26'],
  ['bitbucket', 'Bitbucket', '#0052CC'],
  ['stack-overflow', 'Stack Overflow', '#F58025'],
  ['android', 'Android', '#3DDC84'],
  ['windows', 'Windows', '#0078D6'],
  ['linux', 'Linux', '#000000'],
  ['ubuntu', 'Ubuntu', '#E95420'],
  ['fedora', 'Fedora', '#294172'],
  ['redhat', 'Red Hat', '#EE0000'],
  ['chrome', 'Chrome', '#4285F4'],
  ['firefox', 'Firefox', '#FF7139'],
  ['safari', 'Safari', '#006CFF'],
  ['edge', 'Edge', '#0C7BDC'],
  ['opera', 'Opera', '#FF1B2D'],
  ['internet-explorer', 'Internet Explorer', '#0076D6'],
  ['paypal', 'PayPal', '#003087'],
  ['google-pay', 'Google Pay', '#4285F4'],
  ['apple-pay', 'Apple Pay', '#000000'],
  ['amazon-pay', 'Amazon Pay', '#FF9900'],
  ['stripe', 'Stripe', '#635BFF'],
  ['cc-visa', 'Visa', '#1A1F71'],
  ['cc-mastercard', 'Mastercard', '#EB001B'],
  ['cc-amex', 'American Express', '#006FCF'],
  ['bitcoin', 'Bitcoin', '#F7931A'],
  ['ethereum', 'Ethereum', '#627EEA'],
  ['dropbox', 'Dropbox', '#0061FF'],
  ['google-drive', 'Google Drive', '#4285F4'],
  ['google-play', 'Google Play', '#01875F'],
  ['app-store', 'App Store', '#0D96F6'],
  ['steam', 'Steam', '#1B2838'],
  ['playstation', 'PlayStation', '#003791'],
  ['xbox', 'Xbox', '#107C10'],
  ['airbnb', 'Airbnb', '#FF5A5F'],
  ['uber', 'Uber', '#000000'],
  ['lyft', 'Lyft', '#FF00BF'],
  ['ebay', 'eBay', '#E53238'],
  ['etsy', 'Etsy', '#F1641E'],
  ['shopify', 'Shopify', '#5E8E3E'],
  ['wordpress', 'WordPress', '#21759B'],
  ['blogger', 'Blogger', '#FF5722'],
  ['medium', 'Medium', '#000000'],
  ['quora', 'Quora', '#B92B27'],
  ['wikipedia-w', 'Wikipedia', '#000000'],
  ['yahoo', 'Yahoo', '#6001D2'],
  ['yelp', 'Yelp', '#D32323'],
  ['foursquare', 'Foursquare', '#F94877'],
  ['tripadvisor', 'Tripadvisor', '#34A853'],
  ['behance', 'Behance', '#1769FF'],
  ['dribbble', 'Dribbble', '#EA4C89'],
  ['figma', 'Figma', '#F24E1E'],
  ['unsplash', 'Unsplash', '#000000'],
  ['deviantart', 'DeviantArt', '#05CC47'],
  ['flickr', 'Flickr', '#0063DC'],
  ['imdb', 'IMDb', '#B8860B'],
  ['kickstarter', 'Kickstarter', '#05CE78'],
  ['patreon', 'Patreon', '#000000'],
  ['product-hunt', 'Product Hunt', '#DA552F'],
  ['trello', 'Trello', '#0079BF'],
  ['jira', 'Jira', '#0052CC'],
  ['confluence', 'Confluence', '#172B4D'],
  ['salesforce', 'Salesforce', '#00A1E0'],
  ['hubspot', 'HubSpot', '#FF7A59'],
  ['mailchimp', 'Mailchimp', '#000000'],
  ['docker', 'Docker', '#2496ED'],
  ['aws', 'AWS', '#FF9900'],
  ['node-js', 'Node.js', '#339933'],
  ['react', 'React', '#0893B5'],
  ['angular', 'Angular', '#DD0031'],
  ['vuejs', 'Vue.js', '#42B883'],
  ['python', 'Python', '#3776AB'],
  ['java', 'Java', '#E76F00'],
  ['php', 'PHP', '#777BB4'],
];

export const DOORS = LOGOS.map(([logo, name, color], i) => ({
  day: i + 1,
  type: 'Logo Quiz',
  icon: 'help-outline',
  logo,
  color,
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
