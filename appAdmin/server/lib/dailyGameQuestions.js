// Daily Game Challenge: 5 questions per day, same for everyone, picked by the date (IST).
// 3 come from the hand-written bank below, 2 are generated (quick math + number pattern).
// Answers never leave the server. First choice in each bank row is the right one.
const B = (type, en, hg, choices) => ({ type, en, hg, choices });

const BANK = [
  B('Emoji Guess', 'Guess the film: 🦁👑', 'Film pehchano: 🦁👑', ['Lion King', 'Jungle Book', 'Madagascar']),
  B('Emoji Guess', 'Guess the film: 🕷️🧑', 'Film pehchano: 🕷️🧑', ['Spider-Man', 'Batman', 'Ant-Man']),
  B('Emoji Guess', 'Guess the film: ❄️👸⛄', 'Film pehchano: ❄️👸⛄', ['Frozen', 'Tangled', 'Moana']),
  B('Emoji Guess', 'Guess the film: 🧙‍♂️💍🌋', 'Film pehchano: 🧙‍♂️💍🌋', ['The Lord of the Rings', 'Harry Potter', 'Narnia']),
  B('Emoji Guess', 'Guess the film: 🐠🔍', 'Film pehchano: 🐠🔍', ['Finding Nemo', 'Shark Tale', 'Moana']),
  B('Emoji Guess', 'Guess the film: 🍕🐢🥷', 'Film pehchano: 🍕🐢🥷', ['Ninja Turtles', 'Kung Fu Panda', 'Shrek']),
  B('Emoji Guess', 'Which city is this? 🗽🍎🚕', 'Ye kaunsa shehar hai? 🗽🍎🚕', ['New York', 'Delhi', 'Dubai']),
  B('Emoji Guess', 'Which country is this? 🏯🌸🗻', 'Ye kaunsa desh hai? 🏯🌸🗻', ['Japan', 'Egypt', 'Brazil']),
  B('Emoji Guess', 'Which festival is this? 🪔🎆🍬', 'Ye kaunsa tyohar hai? 🪔🎆🍬', ['Diwali', 'Christmas', 'Halloween']),
  B('Emoji Guess', 'Which festival is this? 🎨💦🌈', 'Ye kaunsa tyohar hai? 🎨💦🌈', ['Holi', 'Eid', 'Baisakhi']),
  B('Odd One Out', 'Odd one out: Mango, Banana, Carrot', 'Alag wala chuno: Mango, Banana, Carrot', ['Carrot', 'Mango', 'Banana']),
  B('Odd One Out', 'Odd one out: Cricket, Hockey, Chess', 'Alag wala chuno: Cricket, Hockey, Chess', ['Chess', 'Cricket', 'Hockey']),
  B('Odd One Out', 'Odd one out: Mercury, Venus, Moon', 'Alag wala chuno: Mercury, Venus, Moon', ['Moon', 'Mercury', 'Venus']),
  B('Odd One Out', 'Odd one out: Red, Blue, Circle', 'Alag wala chuno: Red, Blue, Circle', ['Circle', 'Red', 'Blue']),
  B('Odd One Out', 'Odd one out: Delhi, Mumbai, Nepal', 'Alag wala chuno: Delhi, Mumbai, Nepal', ['Nepal', 'Delhi', 'Mumbai']),
  B('Odd One Out', 'Odd one out: Doctor, Teacher, Hospital', 'Alag wala chuno: Doctor, Teacher, Hospital', ['Hospital', 'Doctor', 'Teacher']),
  B('Word Scramble', 'Unscramble: TARNI', 'Letters sahi karo: TARNI', ['TRAIN', 'BRAIN', 'GRAIN']),
  B('Word Scramble', 'Unscramble: OOBK', 'Letters sahi karo: OOBK', ['BOOK', 'COOK', 'LOOK']),
  B('Word Scramble', 'Unscramble: LPEPA', 'Letters sahi karo: LPEPA', ['APPLE', 'ANGLE', 'MAPLE']),
  B('Word Scramble', 'Unscramble: TEWAR', 'Letters sahi karo: TEWAR', ['WATER', 'WRITE', 'WASTE']),
  B('Word Scramble', 'Unscramble: OHSUE', 'Letters sahi karo: OHSUE', ['HOUSE', 'MOUSE', 'HORSE']),
  B('Riddle', 'I have keys but no locks. I have space but no room. What am I?', 'Meri keys hain par taale nahi. Space hai par kamra nahi. Main kya hoon?', ['Keyboard', 'Door', 'Map']),
  B('Riddle', 'What gets wetter the more it dries?', 'Kya jitna sukhata hai utna geela hota hai?', ['Towel', 'Sponge', 'Rain']),
  B('Riddle', 'The more you take, the more you leave behind. What are they?', 'Jitna lo utna peeche chhoda jata hai. Ye kya hai?', ['Footsteps', 'Money', 'Books']),
  B('Riddle', 'What can travel around the world while staying in a corner?', 'Kya poori duniya ghum sakta hai par kone me rehta hai?', ['A stamp', 'A bird', 'The wind']),
  B('Riddle', 'What has to be broken before you can use it?', 'Use karne se pehle kya todna padta hai?', ['An egg', 'A mirror', 'A stone']),
  B('Riddle', 'I am tall when I am young and short when I am old. What am I?', 'Jawan hoon to lamba, boodha hoon to chhota. Main kya hoon?', ['A candle', 'A tree', 'A river']),
  B('Quick GK', 'Which planet is known as the Red Planet?', 'Kaunsa grah Laal Grah kehlata hai?', ['Mars', 'Venus', 'Jupiter']),
  B('Quick GK', 'How many days are there in a leap year?', 'Leap year me kitne din hote hain?', ['366', '365', '364']),
  B('Quick GK', 'Which animal is the national animal of India?', 'India ka rashtriya pashu kaunsa hai?', ['Tiger', 'Lion', 'Elephant']),
  B('Quick GK', 'Which is the largest ocean?', 'Sabse bada mahasagar kaunsa hai?', ['Pacific', 'Atlantic', 'Indian']),
  B('Quick GK', 'Who wrote the Indian national anthem?', 'Bharat ka rashtriya gaan kisne likha?', ['Rabindranath Tagore', 'Bankim Chandra Chatterjee', 'Mahatma Gandhi']),
  B('Quick GK', 'Which gas do plants take in for photosynthesis?', 'Paudhe photosynthesis ke liye kaunsi gas lete hain?', ['Carbon dioxide', 'Oxygen', 'Nitrogen']),
  B('Quick GK', 'How many players of one team are on the field in cricket?', 'Cricket me ek team ke kitne khiladi maidan par hote hain?', ['11', '9', '12']),
  B('Quick GK', 'Which is the smallest prime number?', 'Sabse chhoti prime number kaunsi hai?', ['2', '1', '3']),
  B('Quick GK', 'How many colours are there in a rainbow?', 'Indradhanush me kitne rang hote hain?', ['7', '6', '8']),
  B('Quick GK', 'Which is the fastest land animal?', 'Zameen par sabse tez janwar kaunsa hai?', ['Cheetah', 'Lion', 'Horse']),
  B('Quick GK', 'Which is the largest mammal?', 'Sabse bada stanpayi kaunsa hai?', ['Blue whale', 'Elephant', 'Giraffe']),
  B('Quick GK', 'Which is the highest mountain peak above sea level?', 'Samudra tal se sabse oonchi choti kaunsi hai?', ['Mount Everest', 'K2', 'Kanchenjunga']),
  B('Logic', 'Ravi is taller than Amit. Amit is taller than Sam. Who is the shortest?', 'Ravi, Amit se lamba hai. Amit, Sam se lamba hai. Sabse chhota kaun?', ['Sam', 'Amit', 'Ravi']),
  B('Logic', 'Today is Monday. What day will it be after 3 days?', 'Aaj Somvar hai. 3 din baad kaunsa din hoga?', ['Thursday', 'Wednesday', 'Friday']),
  B('Logic', 'What is the angle between the clock hands at 3:00?', '3:00 baje ghadi ki suiyon ke beech kitna angle hota hai?', ['90°', '60°', '120°']),
  B('Logic', 'How many months have 28 days?', 'Kitne mahino me 28 din hote hain?', ['12', '1', '2']),
  B('Logic', 'A farmer has 17 sheep. All but 9 run away. How many are left?', 'Kisan ke paas 17 bhed hain. 9 ko chhodkar sab bhaag gayi. Kitni bachi?', ['9', '8', '17']),
  B('Logic', 'A 2-digit number has digits adding to 5, and it is the largest such number. What is it?', '2 ank ki sankhya ke ankon ka jod 5 hai aur ye aisi sabse badi sankhya hai. Kaunsi?', ['50', '41', '32']),
];

// ---- seeded helpers (same questions for everyone on a given day) ----
const hash = (s) => { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; };
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = (arr, rand) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const IST_MS = 5.5 * 3600 * 1000;
export const dayKeyFor = (ms = Date.now()) => new Date(ms + IST_MS).toISOString().slice(0, 10);
export const dayNumberFor = (ms = Date.now()) => Math.floor((ms + IST_MS) / 86400000);
export const yesterdayKey = (ms = Date.now()) => dayKeyFor(ms - 86400000);

// Each cycle walks through the whole bank once in a shuffled order, so bank questions do not repeat early.
const bankIndex = (pos) => {
  const cycle = Math.floor(pos / BANK.length);
  const order = shuffle(BANK.map((_, i) => i), rng(hash(`bank-${cycle}`)));
  return order[pos % BANK.length];
};

const distinctChoices = (right, near, rand) => {
  const set = new Set([right]);
  let guard = 0;
  while (set.size < 3 && guard++ < 50) {
    const v = right + (Math.floor(rand() * 9) + 1) * (rand() < 0.5 ? -1 : 1);
    if (v !== right && near(v)) set.add(v);
  }
  return [...set].map(String);
};

function mathQuestion(rand) {
  const a = 3 + Math.floor(rand() * 7); const b = 3 + Math.floor(rand() * 7); const c = 1 + Math.floor(rand() * 20);
  const sub = rand() < 0.4;
  const right = sub ? a * b - c : a * b + c;
  const expr = sub ? `${a} × ${b} − ${c}` : `${a} × ${b} + ${c}`;
  return { type: 'Quick Math', en: `Solve fast: ${expr} = ?`, hg: `Jaldi hal karo: ${expr} = ?`, right: String(right), choices: distinctChoices(right, (v) => v > 0, rand) };
}

function patternQuestion(rand) {
  const kind = Math.floor(rand() * 3);
  let seq; let right;
  if (kind === 0) { const s = 2 + Math.floor(rand() * 8); const d = 2 + Math.floor(rand() * 7); seq = [0, 1, 2, 3].map((i) => s + d * i); right = s + d * 4; }
  else if (kind === 1) { const s = 1 + Math.floor(rand() * 4); seq = [0, 1, 2, 3].map((i) => s * 2 ** i); right = s * 2 ** 4; }
  else { const s = 1 + Math.floor(rand() * 5); seq = [0, 1, 2, 3].map((i) => (s + i) ** 2); right = (s + 4) ** 2; }
  const text = `${seq.join(', ')}, ?`;
  return { type: 'Number Pattern', en: `What comes next? ${text}`, hg: `Agla number kaunsa? ${text}`, right: String(right), choices: distinctChoices(right, (v) => v > 0, rand) };
}

// Returns the day's 5 questions WITH answers (server only). Use publicQuestions() for the client.
export function questionsFor(dayKey) {
  const dayNumber = Math.floor(Date.parse(`${dayKey}T00:00:00Z`) / 86400000);
  const rand = rng(hash(`daily-${dayKey}`));
  const picked = [0, 1, 2].map((i) => BANK[bankIndex(dayNumber * 3 + i)]);
  const fromBank = picked.map((q) => ({ type: q.type, en: q.en, hg: q.hg, right: q.choices[0], choices: shuffle(q.choices, rand) }));
  const gen = [mathQuestion(rand), patternQuestion(rand)].map((q) => ({ ...q, choices: shuffle(q.choices, rand) }));
  return shuffle([...fromBank, ...gen], rand).map((q, i) => ({ id: `${dayKey}-${i}`, ...q }));
}

export const publicQuestions = (dayKey) => questionsFor(dayKey).map(({ id, type, en, hg, choices }) => ({ id, type, en, hg, choices }));
