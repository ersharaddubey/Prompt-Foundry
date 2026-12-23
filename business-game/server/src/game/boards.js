const city = (id, name, price, group) => ({ id, name, type: "property", price, rent: Math.round(price * 0.12), group, ownerId: null, level: 0 });
const transport = (id, name, price) => ({ id, name, type: "transport", price, rent: Math.round(price * 0.15), ownerId: null });
const utility = (id, name, price) => ({ id, name, type: "utility", price, rent: Math.round(price * 0.1), ownerId: null });
const card = (id, name = "Action Card") => ({ id, name, type: "card" });
const tax = (id, name, amount) => ({ id, name, type: "tax", amount });
const corner = (id, name, type) => ({ id, name, type });

// Pure 40 tiles — India City Circuit (matches finishing image theme)
const indiaCities = [
  ["Mumbai", 4000, "capital"],
  ["Ahmedabad", 4000, "west"],
  ["Indore", 1500, "central"],
  ["Jaipur", 1500, "central"],
  ["Ranchi", 3000, "east"],
  ["Chandigarh", 3000, "north"],
  ["Shimla", 2500, "north"],
  ["Amritsar", 3500, "north"],
  ["Srinagar", 3500, "north"],
  ["Agra", 2000, "heritage"],
  ["Kanpur", 2000, "central"],
  ["Patna", 2000, "east"],
  ["Darjeeling", 2500, "east"],
  ["Kolkata", 3500, "east"],
  ["Hyderabad", 3500, "south"],
  ["Chennai", 4000, "south"],
  ["Bengaluru", 4000, "south"],
  ["Mysore", 3000, "south"],
  ["Cochin", 3000, "coastal"],
  ["Goa", 4000, "coastal"],
  ["Varanasi", 2200, "heritage"],
  ["Lucknow", 2400, "central"]
];

const worldCities = [
  ["New York", 5200, "global"],
  ["London", 5000, "global"],
  ["Paris", 4700, "europe"],
  ["Dubai", 4300, "middle-east"],
  ["Singapore", 4500, "asia"],
  ["Tokyo", 4900, "asia"],
  ["Sydney", 4200, "pacific"],
  ["Toronto", 3900, "americas"],
  ["Rome", 3600, "europe"],
  ["Hong Kong", 4600, "asia"],
  ["Berlin", 3700, "europe"],
  ["Bangkok", 3000, "asia"],
  ["Los Angeles", 4800, "americas"],
  ["Zurich", 4400, "europe"],
  ["Istanbul", 3400, "middle-east"],
  ["Seoul", 4100, "asia"],
  ["Barcelona", 3500, "europe"],
  ["Cape Town", 3200, "africa"],
  ["Rio de Janeiro", 3300, "americas"],
  ["Amsterdam", 4000, "europe"],
  ["Vancouver", 3800, "americas"],
  ["Doha", 4200, "middle-east"]
];

function makeBoard(key) {
  const data = key === "india" ? indiaCities : worldCities;
  const c = data.map((v, i) => city(key + "-" + (i + 1), ...v));

  // Exact 40-tile layout (START → clockwise)
  // Matches finishing image structure: corners + properties + transports + utilities + taxes + cards
  const t = [
    corner("start", "START", "start"),                    // 0
    c[0],                                                 // 1 Mumbai
    utility("water-works", "Water Works", 3500),          // 2
    transport("railway", "Railway", 3500),                // 3
    c[1],                                                 // 4 Ahmedabad
    tax("income-tax", "Income Tax", 500),                 // 5
    c[2],                                                 // 6 Indore
    card("chance-1", "Chance"),                           // 7
    c[3],                                                 // 8 Jaipur
    corner("jail", "JAIL", "jail"),                       // 9

    c[4],                                                 // 10 Ranchi
    c[5],                                                 // 11 Chandigarh
    utility("electric", "Electric Company", 2500),        // 12
    transport("best-bus", "Best Bus", 3500),              // 13
    c[6],                                                 // 14 Shimla
    c[7],                                                 // 15 Amritsar
    card("community-1", "Community Chest"),               // 16
    c[8],                                                 // 17 Srinagar
    c[9],                                                 // 18 Agra
    card("chance-2", "Chance"),                           // 19

    c[10],                                                // 20 Kanpur
    c[11],                                                // 21 Patna
    c[12],                                                // 22 Darjeeling
    transport("air-india", "Air India", 2500),            // 23
    c[13],                                                // 24 Kolkata
    c[14],                                                // 25 Hyderabad
    c[15],                                                // 26 Chennai
    corner("rest", "REST HOUSE", "rest"),                 // 27

    card("community-2", "Community Chest"),               // 28
    c[16],                                                // 29 Bengaluru
    tax("wealth-tax", "Wealth Tax", 800),                 // 30
    c[17],                                                // 31 Mysore
    c[18],                                                // 32 Cochin
    transport("motor-boat", "Motor Boat", 3500),          // 33
    c[19],                                                // 34 Goa
    c[20],                                                // 35 Varanasi
    c[21],                                                // 36 Lucknow
    corner("go-to-jail", "GO TO JAIL", "goToJail"),       // 37
    transport("metro", "Metro Network", 1400),            // 38
    utility("port", "Seaport", 1600)                      // 39
  ];

  return t.map((x, i) => ({ ...x, position: i }));
}

export const BOARDS = {
  india: makeBoard("india"),
  world: makeBoard("world")
};
