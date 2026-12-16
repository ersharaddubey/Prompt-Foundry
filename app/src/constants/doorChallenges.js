// 100 Doors: day N uses TYPES[(N-1) % 7]; each type has its own list.
const TYPES = [
  ['Future', 'planet-outline', 'Tea stall in 3026|School bus in 3026|Street market in 3026|Indian wedding in 3026|Farm in 3026|Railway station in 3026|Cricket stadium in 3026|Kitchen in 3026|Library in 3026|Hospital in 3026|Post office in 3026|Village well in 3026|Cinema hall in 3026|Barber shop in 3026|Festival of lights in 3026'],
  ['Riddle', 'help-circle-outline', 'I open in the rain and close in the sun|I have hands but cannot clap|I have keys but open no lock|I travel the world but stay in a corner|I have a neck but no head|I get wetter as I dry|I have teeth but never eat|I go up and down but never move|I am full of holes yet hold water|I run but have no legs|I have one eye but cannot see|The more you take, the more you leave behind|I fly without wings and cry without eyes|I have a face and two hands but no arms|I am light as a feather yet hard to hold'],
  ['Rule', 'ban-outline', 'A jungle with no green|An ocean with no blue|A sunset using only two colours|A city with no straight lines|A car with no wheels|A house with no doors|A feast with no plates|A garden with no soil|A portrait with no face|Winter with no white|A bird with no feathers|A clock with no numbers|A night sky with no black|A market with no people'],
  ['Mix', 'git-merge-outline', 'Auto rickshaw + spaceship|Elephant + submarine|Peacock + aeroplane|Teapot + castle|Bicycle + butterfly|Temple bell + jellyfish|Camel + solar car|Mango + lantern|Tiger + cloud|Train + caterpillar|Guitar + boat|Cactus + lamp|Turtle + island|Kite + dragon'],
  ['Upgrade', 'construct-outline', 'Upgrade an umbrella|Upgrade a pressure cooker|Upgrade a school bag|Upgrade a ceiling fan|Upgrade a bicycle|Upgrade a walking stick|Upgrade a lunch box|Upgrade spectacles|Upgrade a broom|Upgrade a water bottle|Upgrade a helmet|Upgrade an alarm clock|Upgrade a pair of slippers|Upgrade a street cart'],
  ['Story', 'book-outline', 'A lost robot finds home|The last tree in a city|A child meets an alien|A letter that arrives 100 years late|A dog who becomes a hero|The day the sun rose twice|A tiny dragon in a kitchen|A door in the middle of a desert|Grandmother’s flying chair|A fisherman catches a star|The shop that sells dreams|A day without gravity|The painting that woke up|A message from the moon'],
  ['Golden', 'trophy-outline', 'My city in 3026|The invention that changes the world|A home on Mars|A river that cleans itself|The school of my dreams|A road that makes electricity|A floating village|The museum of tomorrow|A machine that grows food|Transport without traffic|A park inside a skyscraper|My hero in the year 3026|A festival the whole planet celebrates|One object to save for the future'],
].map(([name, icon, list]) => ({ name, icon, list: list.split('|') }));

export const DOORS = Array.from({ length: 100 }, (_, i) => {
  const type = TYPES[i % 7];
  return { day: i + 1, type: type.name, icon: type.icon, title: type.list[Math.floor(i / 7)] };
});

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
  const list = [...DOORS];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.map((door, i) => ({ ...door, day: i + 1 }));
}

// Same order as the Riddle list above.
const ANSWERS = 'Umbrella|Clock|Piano|Postage stamp|Bottle|Towel|Comb|Stairs|Sponge|River|Needle|Footsteps|Cloud|Clock|Breath'.split('|');

// The right answer plus two wrong ones, in a fixed order per riddle.
export function riddleChoices(title) {
  const index = TYPES[1].list.indexOf(title);
  const answer = ANSWERS[index];
  const others = [...new Set(ANSWERS)].filter((a) => a !== answer);
  const choices = [others[index % others.length], others[(index + 5) % others.length]];
  choices.splice(index % 3, 0, answer);
  return { answer, choices };
}
