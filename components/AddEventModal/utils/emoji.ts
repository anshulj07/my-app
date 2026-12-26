// Picks a map-pin emoji from an event title.
// Rules run top to bottom, so specific topics must stay above generic ones
// ("food walk" before "walk", "coffee social" before "social").
// Every emoji in a rule fits that topic; the title decides which one is used,
// so similar events do not all look the same on the map.
const RULES: [string, string[]][] = [
  // US and UK phrases (above the single words they contain)
  ["pub ?quiz|quiz night|trivia( night)?", ["❓", "🧠"]],
  ["cars? (and|n) coffee|car (show|meet)", ["🚗", "🏎️"]],
  ["car ?boot|jumble sale|yard sale|garage sale|thrift|swap meet|vintage (market|fair)", ["🏷️", "🛍️"]],
  ["bake ?sale|bake ?off", ["🧁", "🍪"]],
  ["farmers? market", ["🥕", "🧺"]],
  ["sunday roast|roast dinner|carvery", ["🍗", "🥧"]],
  ["fish (and|n) chips|chippy", ["🍟", "🐟"]],
  ["afternoon tea|cream tea|high tea", ["🫖", "🍰"]],
  ["cheese", ["🧀"]],
  ["oysters?|seafood|crab|lobster", ["🦪", "🦞"]],
  ["vegan|vegetarian|plant based", ["🥗", "🥑"]],
  ["pool party", ["🏊", "🍹"]],
  ["escape room", ["🗝️", "🔐"]],
  ["axe throwing", ["🪓"]],
  ["paintball|laser ?tag|airsoft", ["🔫"]],
  ["go ?kart(s|ing)?|karting", ["🏎️"]],
  ["mini ?golf|crazy golf", ["⛳"]],
  ["halloween|trick or treat|spooky|pumpkin", ["🎃", "👻"]],
  ["thanksgiving|friendsgiving", ["🦃", "🥧"]],
  ["easter|egg hunt", ["🐣", "🥚"]],
  ["st ?patrick(s| s)?( day)?|paddy s day", ["☘️"]],
  ["fireworks|bonfire night|guy fawkes|(4th|fourth) of july|independence day", ["🎆", "🎇"]],
  ["pride|lgbtq?", ["🏳️‍🌈", "🌈"]],
  ["super ?bowl|nfl|american football|flag football|tailgat(e|ing)", ["🏈"]],

  // more sport
  ["baseball|softball|mlb", ["⚾"]],
  ["rugby", ["🏉"]],
  ["golf", ["⛳", "🏌️"]],
  ["ice hockey|nhl", ["🏒"]],
  ["hockey", ["🏑"]],
  ["lacrosse", ["🥍"]],
  ["frisbee|disc golf", ["🥏"]],
  ["darts?", ["🎯"]],
  ["snooker|billiards|pool (night|tournament)", ["🎱"]],
  ["climb(ing)?|boulder(ing)?", ["🧗"]],
  ["surf(ing)?|paddle ?board(ing)?", ["🏄"]],
  ["ski(ing)?|snowboard(ing)?", ["⛷️", "🏂"]],
  ["ice ?skating", ["⛸️"]],
  ["fish(ing)?|angling", ["🎣"]],
  ["horse|equestrian|riding", ["🐎"]],
  ["box(ing)?|mma|kickboxing", ["🥊"]],
  ["martial arts|karate|judo|jiu ?jitsu|taekwondo", ["🥋"]],

  // more hobbies and community
  ["knit(ting)?|crochet|sew(ing)?|quilting", ["🧶", "🧵"]],
  ["garden(ing)?|allotment", ["🪴", "🌻"]],
  ["vinyl|record fair", ["💿"]],
  ["choir|gospel|a cappella", ["🎶", "🎤"]],
  ["orchestra|symphony|opera|recital", ["🎻", "🎼"]],
  ["ballet", ["🩰"]],
  ["ceilidh|line danc(e|ing)", ["💃", "🤠"]],
  ["hip ?hop|rap", ["🎤", "🎧"]],
  ["church|worship|bible", ["⛪", "🙏"]],
  ["mental health|support group|wellbeing|wellness|therapy", ["💚", "🫂"]],
  ["protest|rally|campaign|climate march", ["📢", "✊"]],
  ["fundrais(er|ing)|raffle|gala", ["🎟️", "💝"]],
  ["toastmasters|public speaking|debate", ["🗣️", "🎙️"]],
  ["mums?|moms?|dads?|parents?|toddlers?|baby|babies", ["👨‍👩‍👧", "🍼"]],

  // food and drinks
  ["ramen|noodles?", ["🍜", "🥢"]],
  ["sushi", ["🍣", "🍱"]],
  ["pizza", ["🍕"]],
  ["burgers?", ["🍔", "🍟"]],
  ["biryani|curry|thali", ["🍛", "🥘"]],
  ["tacos?|burrito", ["🌮", "🌯"]],
  ["bbq|barbecue|grill|cookout", ["🍖", "🍢"]],
  ["ice ?cream|gelato|kulfi", ["🍦", "🍨"]],
  ["cake|bakery|baking|dessert|sweets?|mithai", ["🧁", "🍰", "🍩"]],
  ["boba|bubble ?tea", ["🧋"]],
  ["chai|tea|matcha", ["🫖", "🍵"]],
  ["coffee|cafe|espresso|latte|cappuccino", ["☕", "🥐", "🍪"]],
  ["brunch|breakfast|poha|pancakes?|waffles?", ["🥞", "🧇", "🍳"]],
  ["food (festival|fest|fair|mela)", ["🍔", "🌭", "🍿"]],
  ["(food|street food) (walk|tour|crawl|trail)", ["🌮", "🥟", "🍢", "🥙", "🍜", "🍡", "🌯", "🥘"]],
  ["wine|vineyard", ["🍷", "🍇"]],
  ["cocktails?|mocktails?|mixology|happy ?hour", ["🍸", "🍹"]],
  ["beer|brewery|pub( crawl)?|bar ?crawl|pints?|drinks?", ["🍺", "🍻"]],
  ["dinner|supper|lunch|potluck|restaurant|foodies?|food|meal", ["🍽️", "🍱", "🍲"]],

  // tech and work
  ["hackathon|coding|code|developers?|programming", ["💻", "⌨️", "👾"]],
  ["ai|robotics?|machine learning", ["🤖", "🧠"]],
  ["startups?|founders?|entrepreneurs?|pitch", ["🚀", "💡", "📈", "🦄", "🎯", "💼"]],
  ["network(ing)?|careers?|job ?fair|hiring", ["🤝", "💼"]],
  ["finance|invest(ing|ment)?|stocks?|trading|crypto", ["💰", "📊"]],
  ["marketing|seo|branding", ["📣", "📊"]],
  ["design|ui|ux", ["🎨", "📐"]],

  // performing arts
  ["karaoke|open ?mic", ["🎙️", "🎤"]],
  ["stand ?up|comedy", ["😂", "🎭"]],
  ["poetry|shayari|mushaira|storytelling", ["✒️", "📜"]],
  ["dj|edm|rave|clubbing|night ?club|club night|night ?out", ["🎧", "🪩"]],
  ["garba|navratri|dandiya", ["🥁", "💃"]],
  ["dance|dancing|salsa|zumba|bhangra", ["💃", "🕺"]],
  ["sufi|classical|sitar", ["🪕", "🎶"]],
  ["jazz|saxophone", ["🎷"]],
  ["music|concert|gig|band|jam|singing|guitar", ["🎸", "🎶", "🎹", "🎻", "🥁", "🎷", "🎺", "🎤"]],
  ["theatre|theater|drama|musical|a play", ["🎭"]],
  ["movies?|films?|cinema|screening", ["🎬", "🍿", "🎞️"]],

  // culture
  ["heritage|fort|palace|history|historical|monuments?", ["🏰", "🏛️", "🕌", "🛕", "🗿", "🏯"]],
  ["temple|darshan|mandir|bhajan|kirtan", ["🛕", "🪔"]],
  ["diwali", ["🪔", "🎆"]],
  ["holi", ["🎨", "🌈"]],
  ["christmas|xmas", ["🎄", "🎅"]],
  ["new year", ["🎆", "🥳"]],
  ["museum|gallery|exhibition", ["🖼️", "🏛️"]],
  ["art|painting|sketch(ing)?|canvas", ["🎨", "🖌️"]],
  ["pottery|clay|craft|diy", ["🏺", "✂️"]],
  ["photo(graphy|walk|shoot)?", ["📸", "📷"]],
  ["book|reading|literature|library", ["📚", "📖"]],

  // sport and fitness
  ["cricket", ["🏏"]],
  ["football|soccer|footy|five a side|5 a side", ["⚽"]],
  ["basketball", ["🏀"]],
  ["volleyball", ["🏐"]],
  ["badminton", ["🏸"]],
  ["table ?tennis|ping ?pong|pickleball", ["🏓"]],
  ["tennis", ["🎾"]],
  ["kabaddi|wrestling", ["🤼"]],
  ["bowling", ["🎳"]],
  ["chess", ["♟️"]],
  ["skat(e|ing)", ["🛹", "🛼"]],
  ["swim(ming)?", ["🏊"]],
  ["cycl(e|ing)|bicycle|bik(e|ing)", ["🚴", "🚲"]],
  ["marathon|run(ning)?|jog(ging)?", ["🏃", "👟"]],
  ["yoga|meditat(e|ion)|breathwork|pilates", ["🧘", "🪷"]],
  ["gym|work ?out|fitness|crossfit|hiit|strength", ["🏋️", "💪"]],

  // outdoors
  ["camp(ing|fire)?|bonfire", ["🏕️", "🔥"]],
  ["trek(king)?|hik(e|ing)|mountains?|summit", ["⛰️", "🥾", "🏔️", "🌄", "🧗", "🌅"]],
  ["kayak(ing)?|boat(ing)?|raft(ing)?", ["🛶", "🚣"]],
  ["picnic", ["🧺", "🛶", "🦆", "🏞️", "🍉", "⛵"]],
  ["lake|river|waterfall", ["🏞️", "🦆"]],
  ["beach", ["🏖️", "🌊"]],
  ["nature|forest|garden|plant(ing|ation)?|park", ["🌿", "🌳", "🦋", "🍃", "🌲", "🌼"]],
  ["bird(s|ing|watching)?", ["🦜", "🐦"]],
  ["pets?|dogs?|puppy", ["🐶", "🐕"]],
  ["cats?", ["🐱"]],
  ["stargazing|astronomy", ["🔭", "🌌"]],
  ["road ?trip|scenic drive", ["🚗", "🛣️"]],
  ["motorbikes?|motorcycles?|bikers?", ["🏍️"]],
  ["travel|trip|tour", ["🧳", "🗺️"]],
  ["walk(ing)?|stroll|trail", ["🚶", "👣"]],

  // games and learning
  ["board ?games?|game ?night|ludo|cards?|poker", ["🎲", "🃏"]],
  ["gaming|video ?games?|esports|bgmi", ["🎮", "🕹️"]],
  ["quiz|trivia", ["❓", "🧠"]],
  ["workshop|class|course|seminar|bootcamp|lecture", ["🧑‍🏫", "📝"]],
  ["study|learn(ing)?|exam", ["📚", "✏️"]],
  ["language|english|speaking", ["🗣️", "💬"]],

  // social causes and occasions
  ["clean(liness|up)?|swachh", ["🧹", "♻️"]],
  ["blood ?(donation|drive)", ["🩸"]],
  ["charity|donation|volunteer(ing)?|ngo", ["💝", "🙌"]],
  ["birthday", ["🎂", "🥳"]],
  ["wedding|engagement|proposal", ["💍"]],
  ["speed ?dating|dating|date night|romantic|valentine", ["💘", "🌹"]],
  ["party|celebration", ["🥳", "🎉", "🪩"]],
  ["kids?|children", ["🧸", "🎈"]],
  ["shopping|flea|market|expo|mela|fair|festival|fest", ["🛍️", "🎪", "🎡"]],
  ["meet ?up|social|hang ?out|community|mixer|gathering|club", ["🫶", "👋", "🧑‍🤝‍🧑"]],
  ["games?|tournament|league|match", ["🎲", "🏆"]],
];

const COMPILED = RULES.map(([words, emojis]) => [new RegExp(`\\b(?:${words})\\b`), emojis] as const);

export function textToEmoji(t: string): string {
  const s = (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const match = COMPILED.find(([re]) => re.test(s));
  if (!match) return "📍";
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return match[1][hash % match[1].length];
}
