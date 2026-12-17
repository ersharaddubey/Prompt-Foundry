// 100 Doors = 50 challenge types x 2 rounds. No image generation anywhere.
// Each round: [english, hinglish, hindi, 'right|wrong|wrong' (tap) or nothing (write), memorise text]
const C = (name, icon, a, b) => ({ name, icon, rounds: [a, b] });

const TYPES = [
  C('Emoji Detective', 'happy-outline',
    ['Which film is this? 🚢 🧊 💔', 'Ye kaunsi film hai? 🚢 🧊 💔', 'यह कौन सी फ़िल्म है? 🚢 🧊 💔', 'Titanic|Jaws|Frozen'],
    ['Which place is this? 🗼 🥐 🎨', 'Ye kaunsi jagah hai? 🗼 🥐 🎨', 'यह कौन सी जगह है? 🗼 🥐 🎨', 'Paris|Tokyo|Cairo']),
  C('Hidden Message', 'key-outline',
    ['Each letter moved one step ahead. Decode: DPEF', 'Har letter ek step aage hai. Decode karo: DPEF', 'हर अक्षर एक कदम आगे है। डिकोड करें: DPEF', 'CODE|COLD|BIRD'],
    ['Read it backwards: THGIL', 'Ulta padho: THGIL', 'उल्टा पढ़ें: THGIL', 'LIGHT|NIGHT|THING']),
  C('Fake or Real', 'shield-checkmark-outline',
    ['Which claim is false?', 'Kaunsa daava galat hai?', 'कौन सा दावा गलत है?', 'The Sun is a planet|Bees make honey|A triangle has three sides'],
    ['Which claim is false?', 'Kaunsa daava galat hai?', 'कौन सा दावा गलत है?', 'Spiders have six legs|Whales are mammals|A leap year has 366 days']),
  C('Mystery Object', 'cube-outline',
    ['I have hands, a face, and I tick. What am I?', 'Mere haath hain, chehra hai aur main tick karta hoon. Main kya hoon?', 'मेरे हाथ हैं, चेहरा है और मैं टिक-टिक करता हूँ। मैं क्या हूँ?', 'Clock|Mirror|Robot'],
    ['I open in rain, have ribs, and stay by the door. What am I?', 'Baarish me khulta hoon, meri teeliyan hain, darwaze ke paas rehta hoon. Main kya hoon?', 'बारिश में खुलता हूँ, मेरी तीलियाँ हैं, दरवाज़े के पास रहता हूँ। मैं क्या हूँ?', 'Umbrella|Raincoat|Window']),
  C('Who Is Lying?', 'people-outline',
    ['Rain is pouring. Riya says "It is wet outside." Aman says "I need an umbrella." Neel says "Not a single drop is falling."', 'Tez baarish ho rahi hai. Riya: "Bahar geela hai." Aman: "Mujhe chhata chahiye." Neel: "Ek boond bhi nahi gir rahi."', 'तेज़ बारिश हो रही है। रिया: "बाहर गीला है।" अमन: "मुझे छाता चाहिए।" नील: "एक बूँद भी नहीं गिर रही।"', 'Neel|Riya|Aman'],
    ['The power was off all night. Sara says "I used a candle." Ben says "I slept early." Mia says "I watched TV on the wall socket."', 'Raat bhar light nahi thi. Sara: "Maine mombatti jalayi." Ben: "Main jaldi so gaya." Mia: "Maine socket wale TV pe show dekha."', 'रात भर बिजली नहीं थी। सारा: "मैंने मोमबत्ती जलाई।" बेन: "मैं जल्दी सो गया।" मिया: "मैंने सॉकेट वाले टीवी पर शो देखा।"', 'Mia|Sara|Ben']),
  C('Missing Clue', 'search-outline',
    ['The floor is wet, the window is shut, and a fish bowl is empty on its side. What fell?', 'Farsh geela hai, khidki band hai, fish bowl khaali padi hai. Kya gira?', 'फ़र्श गीला है, खिड़की बंद है, फ़िश बाउल खाली पड़ा है। क्या गिरा?', 'The fish bowl|A rain cloud|The window'],
    ['Crumbs lead from the kitchen to a sleeping dog. The cake plate is empty. Who ate it?', 'Kitchen se sote hue kutte tak crumbs hain. Cake plate khaali hai. Kisne khaya?', 'रसोई से सोते कुत्ते तक टुकड़े बिखरे हैं। केक की प्लेट खाली है। किसने खाया?', 'The dog|The fridge|The postman']),
  C('Case Closed', 'briefcase-outline',
    ['A vase broke at 3 pm. Ali was at school, Zoya was on a train, Kabir was playing ball indoors. Who did it?', '3 baje vase toota. Ali school me tha, Zoya train me thi, Kabir ghar ke andar ball khel raha tha. Kisne toda?', '3 बजे फूलदान टूटा। अली स्कूल में था, ज़ोया ट्रेन में थी, कबीर घर के अंदर गेंद खेल रहा था। किसने तोड़ा?', 'Kabir|Ali|Zoya'],
    ['Blue paint is on the door. Dev used red, Anu used blue, Sam did not paint. Who touched the door?', 'Darwaze pe neela paint hai. Dev ne laal use kiya, Anu ne neela, Sam ne paint hi nahi kiya. Darwaza kisne chhua?', 'दरवाज़े पर नीला पेंट है। देव ने लाल, अनु ने नीला इस्तेमाल किया, सैम ने पेंट नहीं किया। दरवाज़ा किसने छुआ?', 'Anu|Dev|Sam']),
  C('Secret Code', 'lock-open-outline',
    ['Make a password from: your favourite animal + a number + a symbol. Explain the trick.', 'Password banao: pasandida janwar + number + symbol. Apni trick samjhao.', 'पासवर्ड बनाएँ: पसंदीदा जानवर + अंक + चिन्ह। अपनी तरकीब समझाएँ।'],
    ['Clues: SUN=1, MOON=2, STAR=3. What is STAR SUN MOON?', 'Clues: SUN=1, MOON=2, STAR=3. STAR SUN MOON kya hoga?', 'संकेत: SUN=1, MOON=2, STAR=3. STAR SUN MOON क्या होगा?', '312|123|231']),
  C('Picture Riddle', 'eye-outline',
    ['Find the odd one: 🐶🐶🐶🐱🐶🐶', 'Alag wala dhoondo: 🐶🐶🐶🐱🐶🐶', 'अलग वाला खोजें: 🐶🐶🐶🐱🐶🐶', 'Cat|Dog|Rabbit'],
    ['Look closely: 🌳🌳🌳🌵🌳🌳. What is hiding?', 'Dhyan se dekho: 🌳🌳🌳🌵🌳🌳. Kya chhupa hai?', 'ध्यान से देखें: 🌳🌳🌳🌵🌳🌳। क्या छिपा है?', 'Cactus|Flower|Mushroom']),
  C('Time Traveler', 'hourglass-outline',
    ['Europe prints its first books with movable type. When are you?', 'Europe me movable type se pehli kitaabein chhap rahi hain. Aap kis time me ho?', 'यूरोप में मूवेबल टाइप से पहली किताबें छप रही हैं। आप किस समय में हैं?', '1450s|1850s|1950s'],
    ['People watch the first Moon walk on TV. When are you?', 'Log TV pe Chand par pehla kadam dekh rahe hain. Kaunsa saal hai?', 'लोग टीवी पर चाँद पर पहला कदम देख रहे हैं। कौन सा साल है?', '1969|1869|1999']),
  C('Impossible Invention', 'bulb-outline',
    ['Invent something that does not exist yet and say what it solves.', 'Aisi cheez socho jo abhi exist nahi karti, aur wo kya problem solve karegi.', 'ऐसी चीज़ सोचें जो अभी मौजूद नहीं है, और वह कौन सी समस्या हल करेगी।'],
    ['Invent a gadget for people who lose their keys every day.', 'Roz chaabi khone walon ke liye ek gadget invent karo.', 'रोज़ चाबी खोने वालों के लिए एक गैजेट का आविष्कार करें।']),
  C('Reverse Thinking', 'swap-horizontal-outline',
    ['How would you make traffic worse? Now flip it into a solution.', 'Traffic ko aur kharab kaise karoge? Ab use ulta karke solution do.', 'ट्रैफ़िक को और खराब कैसे करेंगे? अब उसे उलटकर समाधान दें।'],
    ['How to guarantee you wake up late? Flip it into a morning plan.', 'Pakka late uthne ka tareeka? Use ulta karke morning plan banao.', 'देर से उठने का पक्का तरीका? उसे उलटकर सुबह की योजना बनाएँ।']),
  C('One Object, Ten Uses', 'apps-outline',
    ['Give 10 new uses for a spoon.', 'Ek chammach ke 10 naye use batao.', 'एक चम्मच के 10 नए उपयोग बताएँ।'],
    ['Give 10 new uses for an old newspaper.', 'Purane akhbaar ke 10 naye use batao.', 'पुराने अखबार के 10 नए उपयोग बताएँ।']),
  C('Future Prediction', 'planet-outline',
    ['What will school look like in 2050?', '2050 me school kaisa hoga?', '2050 में स्कूल कैसा होगा?'],
    ['How will people travel in 2050?', '2050 me log travel kaise karenge?', '2050 में लोग यात्रा कैसे करेंगे?']),
  C('Crazy Combination', 'git-merge-outline',
    ['Combine a fridge and a bicycle into one new idea.', 'Fridge aur cycle ko milakar ek naya idea banao.', 'फ़्रिज और साइकिल को मिलाकर एक नया विचार बनाएँ।'],
    ['Combine a library and a cafe on wheels. What is new about it?', 'Library aur chalta-phirta cafe milao. Isme naya kya hai?', 'लाइब्रेरी और पहियों वाले कैफ़े को मिलाएँ। इसमें नया क्या है?']),
  C('What If?', 'help-circle-outline',
    ['What if humans could fly?', 'Agar insaan ud sakte to duniya kaisi hoti?', 'अगर इंसान उड़ सकते तो दुनिया कैसी होती?'],
    ['What if animals could talk for one day?', 'Agar janwar ek din ke liye bol sakte?', 'अगर जानवर एक दिन के लिए बोल सकते?']),
  C('Worst Idea Wins', 'thumbs-down-outline',
    ['Pitch the worst business idea you can.', 'Sabse bekaar business idea pitch karo.', 'सबसे बेकार बिज़नेस आइडिया पेश करें।'],
    ['Design the most useless mobile app ever.', 'Sabse useless mobile app socho.', 'सबसे बेकार मोबाइल ऐप सोचें।']),
  C('Creative Restriction', 'remove-circle-outline',
    ['Write an ad for water in exactly 5 words.', 'Paani ka ad sirf 5 shabdon me likho.', 'पानी का विज्ञापन सिर्फ़ 5 शब्दों में लिखें।'],
    ['Describe your day without using the letter "a".', 'Apna din batao bina "a" letter use kiye.', 'अंग्रेज़ी के "a" अक्षर के बिना अपना दिन बताएँ।']),
  C('Alternative Ending', 'book-outline',
    ['The tortoise and hare race again. Write a new ending.', 'Kachhua aur khargosh ki race dobara. Naya ending likho.', 'कछुए और खरगोश की दौड़ दोबारा। नया अंत लिखें।'],
    ['The thirsty crow finds no pebbles. What happens next?', 'Pyase kauwe ko kankad nahi milte. Aage kya hua?', 'प्यासे कौवे को कंकड़ नहीं मिलते। आगे क्या हुआ?']),
  C('Think Like a Genius', 'school-outline',
    ['Give 5 unusual ways to save water at home.', 'Ghar me paani bachane ke 5 anokhe tareeke do.', 'घर में पानी बचाने के 5 अनोखे तरीके बताएँ।'],
    ['Give 5 unusual ways to remember names.', 'Naam yaad rakhne ke 5 anokhe tareeke do.', 'नाम याद रखने के 5 अनोखे तरीके बताएँ।']),
  C('10 Second Answer', 'timer-outline',
    ['What is 7 × 8?', '7 × 8 kitna hota hai?', '7 × 8 कितना होता है?', '56|54|64'],
    ['Which planet is called the Red Planet?', 'Red Planet kise kehte hain?', 'लाल ग्रह किसे कहते हैं?', 'Mars|Venus|Jupiter']),
  C('Word Chain', 'link-outline',
    ['MANGO → which word continues the chain?', 'MANGO → chain me agla shabd kaunsa?', 'MANGO → शृंखला में अगला शब्द कौन सा?', 'Orange|Apple|Grape'],
    ['TIGER → which word continues the chain?', 'TIGER → chain me agla shabd kaunsa?', 'TIGER → शृंखला में अगला शब्द कौन सा?', 'Rabbit|Lion|Goat']),
  C('Memory Test', 'albums-outline',
    ['Which one was NOT shown?', 'Kaunsa nahi dikhaya gaya?', 'कौन सा नहीं दिखाया गया?', '⚽|🔑|🌙', '🍎 🚲 🔑 🌙 🐘'],
    ['Which number was in the list?', 'List me kaunsa number tha?', 'सूची में कौन सा अंक था?', '83|38|88', '14  62  83  27  59']),
  C('Pattern Master', 'stats-chart-outline',
    ['2, 6, 12, 20, 30, ?', '2, 6, 12, 20, 30, ?', '2, 6, 12, 20, 30, ?', '42|40|36'],
    ['▲ ■ ▲ ■ ■ ▲ ■ ■ ■ ?', '▲ ■ ▲ ■ ■ ▲ ■ ■ ■ ?', '▲ ■ ▲ ■ ■ ▲ ■ ■ ■ ?', '▲|■|●']),
  C('Odd One Out', 'filter-outline',
    ['Pick the odd one.', 'Alag wala chuno.', 'अलग वाला चुनें।', 'Carrot|Apple|Banana'],
    ['Pick the odd one.', 'Alag wala chuno.', 'अलग वाला चुनें।', 'Whale|Eagle|Parrot']),
  C('Fast Association', 'flash-outline',
    ['Write 5 words linked to "Ocean".', '"Ocean" se jude 5 shabd likho.', '"समुद्र" से जुड़े 5 शब्द लिखें।'],
    ['Write 5 words linked to "Night".', '"Night" se jude 5 shabd likho.', '"रात" से जुड़े 5 शब्द लिखें।']),
  C('Logic Lock', 'lock-closed-outline',
    ['Code: first digit 4, second is half of it, third is their sum.', 'Code: pehla digit 4, doosra uska aadha, teesra dono ka jod.', 'कोड: पहला अंक 4, दूसरा उसका आधा, तीसरा दोनों का जोड़।', '426|428|246'],
    ['Code: days in a week, months in a year, sides of a triangle.', 'Code: hafte ke din, saal ke mahine, triangle ki sides.', 'कोड: हफ़्ते के दिन, साल के महीने, त्रिभुज की भुजाएँ।', '7123|7124|5123']),
  C('Brain vs Brain', 'fitness-outline',
    ['Solve both: 3 × 3, and the day after Monday.', 'Dono solve karo: 3 × 3, aur Monday ke baad ka din.', 'दोनों हल करें: 3 × 3, और सोमवार के बाद का दिन।', '9, Tuesday|6, Tuesday|9, Sunday'],
    ['All but 9 of 17 sheep run away. And 1 kg iron vs 1 kg cotton?', '17 bhed me se 9 chhod kar sab bhaag gayi. Aur 1 kg loha ya 1 kg rui?', '17 भेड़ों में से 9 को छोड़ सब भाग गईं। और 1 किलो लोहा या 1 किलो रुई?', '9, both equal|8, iron|9, iron']),
  C('Number Mystery', 'calculator-outline',
    ['Two digits add to 9 and the first is double the second.', 'Do digits ka jod 9 hai, pehla doosre ka double.', 'दो अंकों का जोड़ 9 है, पहला दूसरे का दोगुना।', '63|36|72'],
    ['Between 20 and 30, divisible by 3 and 4.', '20 aur 30 ke beech, 3 aur 4 dono se divide hota hai.', '20 और 30 के बीच, 3 और 4 दोनों से भाग होता है।', '24|27|28']),
  C('One Chance', 'locate-outline',
    ['A bat and ball cost 110. The bat costs 100 more than the ball. Ball price?', 'Bat aur ball 110 ke hain. Bat ball se 100 mehenga. Ball kitne ki?', 'बल्ला और गेंद 110 के हैं। बल्ला गेंद से 100 महँगा है। गेंद कितने की?', '5|10|15'],
    ['You pass the person in 2nd place. What place are you in?', 'Race me aapne 2nd wale ko overtake kiya. Aap kis number pe ho?', 'दौड़ में आपने दूसरे स्थान वाले को पार किया। आप किस स्थान पर हैं?', '2nd|1st|3rd']),
  C('Prompt Auction', 'pricetag-outline',
    ['Write a prompt and the one line that would sell it at auction.', 'Ek prompt likho aur auction me bechne wali ek line.', 'एक प्रॉम्प्ट और उसे नीलामी में बेचने वाली एक पंक्ति लिखें।'],
    ['Your prompt starts at 100 coins. Why should the bid go higher?', 'Aapka prompt 100 coins se shuru hai. Boli aage kyun badhe?', 'आपका प्रॉम्प्ट 100 सिक्कों से शुरू है। बोली आगे क्यों बढ़े?']),
  C('Community Judge', 'ribbon-outline',
    ['Pick the better idea and say why: a solar backpack, or shoes that charge your phone.', 'Behtar idea chuno aur wajah do: solar bag, ya phone charge karne wale joote.', 'बेहतर विचार चुनें और कारण दें: सोलर बैग, या फ़ोन चार्ज करने वाले जूते।'],
    ['Pick one and say why: a silent alarm clock, or a plant that waters itself.', 'Ek chuno aur wajah do: silent alarm, ya khud paani lene wala paudha.', 'एक चुनें और कारण दें: बिना आवाज़ वाला अलार्म, या खुद पानी लेने वाला पौधा।']),
  C('Caption King', 'chatbubble-outline',
    ['Funniest caption: 🐱 sleeping on a laptop.', 'Mazedaar caption do: 🐱 laptop pe so rahi hai.', 'मज़ेदार कैप्शन दें: 🐱 लैपटॉप पर सो रही है।'],
    ['Funniest caption: 🐘 trying to ride a scooter.', 'Mazedaar caption do: 🐘 scooter chalane ki koshish.', 'मज़ेदार कैप्शन दें: 🐘 स्कूटर चलाने की कोशिश।']),
  C('Prompt Relay', 'repeat-outline',
    ['Continue this prompt: "A lighthouse in the desert..."', 'Ye prompt aage badhao: "A lighthouse in the desert..."', 'यह प्रॉम्प्ट आगे बढ़ाएँ: "A lighthouse in the desert..."'],
    ['Continue this prompt: "The last train to the clouds..."', 'Ye prompt aage badhao: "The last train to the clouds..."', 'यह प्रॉम्प्ट आगे बढ़ाएँ: "The last train to the clouds..."']),
  C('Creative Roast', 'flame-outline',
    ['Fix this weak prompt in a fun way: "nice dog photo".', 'Is kamzor prompt ko mazedaar tarike se sudharo: "nice dog photo".', 'इस कमज़ोर प्रॉम्प्ट को मज़ेदार ढंग से सुधारें: "nice dog photo"।'],
    ['Fix this weak prompt: "make something cool".', 'Is prompt ko sudharo: "make something cool".', 'इस प्रॉम्प्ट को सुधारें: "make something cool"।']),
  C('Team Mission', 'people-circle-outline',
    ['Plan a school fair: give one job to each of 3 teammates.', 'School fair plan karo: 3 teammates ko ek-ek kaam do.', 'स्कूल मेले की योजना बनाएँ: 3 साथियों को एक-एक काम दें।'],
    ['A team must name a new park. Suggest 3 names and your pick.', 'Team ko naye park ka naam rakhna hai. 3 naam aur apni pasand batao.', 'टीम को नए पार्क का नाम रखना है। 3 नाम और अपनी पसंद बताएँ।']),
  C('Daily Debate', 'megaphone-outline',
    ['Can a machine be creative? Give your view.', 'Kya machine creative ho sakti hai? Apni raay do.', 'क्या मशीन रचनात्मक हो सकती है? अपनी राय दें।'],
    ['Is a first idea better than a polished one? Give your view.', 'Pehla idea behtar ya polish kiya hua? Apni raay do.', 'पहला विचार बेहतर या सँवारा हुआ? अपनी राय दें।']),
  C('Guess the Creator', 'finger-print-outline',
    ['"Neon rain, lonely robot, film grain." Which creator style is this?', '"Neon rain, lonely robot, film grain." Ye kis creator ki style hai?', '"Neon rain, lonely robot, film grain." यह किस क्रिएटर की शैली है?', 'Sci-fi film lover|Kids storybook artist|Food photographer'],
    ['"Soft pastel bunny, big eyes, bedtime." Which creator style is this?', '"Soft pastel bunny, big eyes, bedtime." Ye kis creator ki style hai?', '"Soft pastel bunny, big eyes, bedtime." यह किस क्रिएटर की शैली है?', 'Kids storybook artist|Horror writer|Car designer']),
  C('Challenge Streak', 'trending-up-outline',
    ['Do three: name a colour, solve 9 + 6, and invent a word.', 'Teeno karo: ek rang batao, 9 + 6 solve karo, ek naya shabd banao.', 'तीनों करें: एक रंग बताएँ, 9 + 6 हल करें, एक नया शब्द बनाएँ।'],
    ['Do three: a rhyme for "sky", a new sport, and 12 - 5.', 'Teeno karo: "sky" ka rhyme, ek naya khel, aur 12 - 5.', 'तीनों करें: "sky" की तुक, एक नया खेल, और 12 - 5।']),
  C('Community Champion', 'medal-outline',
    ['Share your best idea of the week and why it deserves a vote.', 'Hafte ka best idea batao aur use vote kyun mile.', 'हफ़्ते का सबसे अच्छा विचार बताएँ और उसे वोट क्यों मिले।'],
    ['Give one idea that would help your neighbourhood.', 'Ek idea do jo aapke mohalle ki madad kare.', 'एक विचार दें जो आपके मोहल्ले की मदद करे।']),
  C('Secret Mission', 'eye-off-outline',
    ['Secret task: write a compliment someone would remember all week.', 'Secret task: aisi tareef likho jo koi poore hafte yaad rakhe.', 'गुप्त कार्य: ऐसी तारीफ़ लिखें जो कोई पूरे हफ़्ते याद रखे।'],
    ['Secret task: list 3 things around you that you never noticed.', 'Secret task: aas-paas ki 3 cheezein jo pehle notice nahi ki.', 'गुप्त कार्य: आसपास की 3 चीज़ें जिन पर पहले ध्यान नहीं दिया।']),
  C('Blind Choice', 'contract-outline',
    ['Choose Door A, B or C without knowing, then invent what is behind it.', 'Bina jaane Door A, B ya C chuno, phir uske peeche kya hai socho.', 'बिना जाने दरवाज़ा A, B या C चुनें, फिर सोचें उसके पीछे क्या है।'],
    ['Pick Box 1 or Box 2 and describe the surprise inside.', 'Box 1 ya Box 2 chuno aur andar ka surprise batao.', 'बॉक्स 1 या 2 चुनें और अंदर का सरप्राइज़ बताएँ।']),
  C('Role Switch', 'color-wand-outline',
    ['Today you are a designer. Redesign a bus stop.', 'Aaj aap designer ho. Bus stop redesign karo.', 'आज आप डिज़ाइनर हैं। बस स्टॉप को नया रूप दें।'],
    ['Today you are a detective. How would you find a lost tiffin?', 'Aaj aap detective ho. Khoya hua tiffin kaise dhoondoge?', 'आज आप जासूस हैं। खोया टिफ़िन कैसे खोजेंगे?']),
  C('Time Capsule', 'archive-outline',
    ['Write one creative idea for yourself one year from now.', 'Ek saal baad ke apne liye ek creative idea likho.', 'एक साल बाद के अपने लिए एक रचनात्मक विचार लिखें।'],
    ['What should people in 2050 know about today?', '2050 ke logon ko aaj ke baare me kya pata hona chahiye?', '2050 के लोगों को आज के बारे में क्या पता होना चाहिए?']),
  C('Dream Builder', 'cloud-outline',
    ['Explain your dream in 5 sentences.', 'Apna sapna 5 vaakyon me samjhao.', 'अपना सपना 5 वाक्यों में समझाएँ।'],
    ['Describe your dream workplace in 5 sentences.', 'Apna dream workplace 5 vaakyon me batao.', 'अपनी सपनों की कार्यस्थली 5 वाक्यों में बताएँ।']),
  C('Design Without Drawing', 'construct-outline',
    ['Design a water bottle using only words.', 'Sirf shabdon se water bottle design karo.', 'सिर्फ़ शब्दों से पानी की बोतल डिज़ाइन करें।'],
    ['Design a school bag for the rainy season using only words.', 'Sirf shabdon se baarish wala school bag design karo.', 'सिर्फ़ शब्दों से बारिश के लिए स्कूल बैग डिज़ाइन करें।']),
  C('Brand Creator', 'pricetags-outline',
    ['Create a tea brand: name, tagline and identity.', 'Chai brand banao: naam, tagline aur pehchaan.', 'चाय का ब्रांड बनाएँ: नाम, टैगलाइन और पहचान।'],
    ['Create an eco shoe brand: name, tagline and identity.', 'Eco-friendly joota brand banao: naam, tagline aur pehchaan.', 'पर्यावरण-अनुकूल जूते का ब्रांड बनाएँ: नाम, टैगलाइन और पहचान।']),
  C('Alternate Universe', 'infinite-outline',
    ['Imagine cricket in a world without gravity.', 'Bina gravity wali duniya me cricket socho.', 'बिना गुरुत्वाकर्षण वाली दुनिया में क्रिकेट की कल्पना करें।'],
    ['Imagine the Taj Mahal in an underwater world.', 'Paani ke andar wali duniya me Taj Mahal socho.', 'पानी के भीतर की दुनिया में ताज महल की कल्पना करें।']),
  C('Lucky Mystery Box', 'gift-outline',
    ['Box says: Food + "no colour words". Describe a feast.', 'Box: Food + "rang ka naam mana". Ek daawat describe karo.', 'बॉक्स: भोजन + "रंग का नाम मना"। एक दावत का वर्णन करें।'],
    ['Box says: Travel + "only questions". Write 3 lines.', 'Box: Travel + "sirf sawaal". 3 lines likho.', 'बॉक्स: यात्रा + "सिर्फ़ सवाल"। 3 पंक्तियाँ लिखें।']),
  C('Final Boss Challenge', 'trophy-outline',
    ['Mystery mission: a clock stopped at noon. Give the reason, a creative fix, and 12 × 12.', 'Mission: ghadi 12 baje ruk gayi. Wajah, creative fix, aur 12 × 12 batao.', 'मिशन: घड़ी 12 बजे रुक गई। कारण, रचनात्मक उपाय और 12 × 12 बताएँ।'],
    ['Final mission: save a floating city. Give the clue, the logic, the idea and your 1-line speech.', 'Final mission: udta sheher bachao. Clue, logic, idea aur ek line ka bhashan do.', 'अंतिम मिशन: तैरता शहर बचाएँ। सुराग, तर्क, विचार और एक पंक्ति का भाषण दें।']),
];

const LANG_INDEX = { en: 0, hg: 1, hi: 2 };

export const DOORS = Array.from({ length: 100 }, (_, i) => {
  const type = TYPES[i % 50];
  const [en, hg, hi, choices, memorise] = type.rounds[Math.floor(i / 50)];
  return { day: i + 1, type: type.name, icon: type.icon, text: [en, hg, hi], choices: choices?.split('|'), memorise };
});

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
