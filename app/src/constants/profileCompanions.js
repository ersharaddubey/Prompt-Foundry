// Profile companion cards — visual only on Profile (not Hidden Side).
// One card is shown based on the user's current level.

export const PROFILE_COMPANIONS = [
  {
    id: 'ginger',
    name: 'Ginger',
    title: 'The Fox',
    blurb: "You're independent, brave and adaptable to whatever life throws at you.",
    category: 'WILDLIFE',
    emoji: '\ud83e\udd8a',
    colors: ['#3B5BDB', '#4C6EF5', '#748FFC'],
  },
  {
    id: 'queenie',
    name: 'Queenie',
    title: 'The Cow',
    blurb: "You're a loyal and loving team player, who thrives on solving problems.",
    category: 'FARM',
    emoji: '\ud83d\udc04',
    colors: ['#E8590C', '#F76707', '#FF922B'],
  },
  {
    id: 'max',
    name: 'Max',
    title: 'The Dog',
    blurb: "You're eager to learn, love new experiences and meeting new people.",
    category: 'PET',
    emoji: '\ud83d\udc36',
    colors: ['#5F3DC4', '#7048E8', '#9775FA'],
  },
  {
    id: 'luna',
    name: 'Luna',
    title: 'The Owl',
    blurb: 'You notice what others miss and turn quiet hours into bright ideas.',
    category: 'NIGHT',
    emoji: '\ud83e\udd89',
    colors: ['#364FC7', '#4263EB', '#5C7CFA'],
  },
  {
    id: 'blaze',
    name: 'Blaze',
    title: 'The Tiger',
    blurb: 'You charge forward with courage and light up every challenge.',
    category: 'WILD',
    emoji: '\ud83d\udc2f',
    colors: ['#C2255C', '#E64980', '#F783AC'],
  },
  {
    id: 'moss',
    name: 'Moss',
    title: 'The Frog',
    blurb: 'You stay calm under pressure and leap when the moment is right.',
    category: 'NATURE',
    emoji: '\ud83d\udc38',
    colors: ['#2B8A3E', '#37B24D', '#69DB7C'],
  },
  {
    id: 'pip',
    name: 'Pip',
    title: 'The Penguin',
    blurb: 'You keep cool, stick with your crew, and slide through tough spots.',
    category: 'POLAR',
    emoji: '\ud83d\udc27',
    colors: ['#0B7285', '#1098AD', '#3BC9DB'],
  },
  {
    id: 'nori',
    name: 'Nori',
    title: 'The Panda',
    blurb: 'You balance play and focus — soft on the outside, steady inside.',
    category: 'FOREST',
    emoji: '\ud83d\udc3c',
    colors: ['#495057', '#868E96', '#ADB5BD'],
  },
  {
    id: 'spark',
    name: 'Spark',
    title: 'The Robot',
    blurb: 'You tinker, iterate, and turn curious questions into working magic.',
    category: 'TECH',
    emoji: '\ud83e\udd16',
    colors: ['#5C7CFA', '#748FFC', '#91A7FF'],
  },
  {
    id: 'nova',
    name: 'Nova',
    title: 'The Unicorn',
    blurb: 'You believe in wonder and paint ordinary days with bold colour.',
    category: 'MYTH',
    emoji: '\ud83e\udd84',
    colors: ['#9C36B5', '#AE3EC9', '#CC5DE8'],
  },
  {
    id: 'reef',
    name: 'Reef',
    title: 'The Octopus',
    blurb: 'You juggle many ideas at once and still leave room for surprise.',
    category: 'OCEAN',
    emoji: '\ud83d\udc19',
    colors: ['#E64980', '#F06595', '#F783AC'],
  },
  {
    id: 'dusty',
    name: 'Dusty',
    title: 'The Dino',
    blurb: 'You think in big eras — patient, powerful, and hard to ignore.',
    category: 'ANCIENT',
    emoji: '\ud83e\udd96',
    colors: ['#2F9E44', '#40C057', '#69DB7C'],
  },
];

/** Level 1 → first card, level 2 → second, … then cycles. */
export function companionForLevel(level = 1) {
  const n = Math.max(1, Number(level) || 1);
  return PROFILE_COMPANIONS[(n - 1) % PROFILE_COMPANIONS.length];
}
