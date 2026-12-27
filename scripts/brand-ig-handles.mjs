/**
 * Verified official Instagram handles for tracked BrandBite brands.
 * Used to auto-tag official brand accounts on Instagram posts so brand social & PR
 * teams see BrandBite's coverage of their drops, deals, and first-hand reviews.
 */

export const BRAND_IG_HANDLES = {
  "7-brew": "@7brewcoffee",
  "7-eleven": "@7eleven",
  "alani-nu": "@alaninutrition",
  aldi: "@aldiusa",
  applebees: "@applebees",
  arbys: "@arbys",
  "auntie-annes": "@auntieannespretzels",
  "baskin-robbins": "@baskinrobbins",
  "ben-and-jerrys": "@benandjerrys",
  bojangles: "@bojangles",
  "buc-ees": "@bucees",
  "buffalo-wild-wings": "@bwwings",
  "burger-king": "@burgerking",
  campbells: "@campbells",
  "carls-jr": "@carlsjr",
  cava: "@cava",
  celsius: "@celsiusofficial",
  cheerios: "@cheerios",
  cheetos: "@cheetos",
  "cheez-it": "@cheezit",
  "chick-fil-a": "@chickfila",
  chilis: "@chilis",
  chipotle: "@chipotle",
  chobani: "@chobani",
  cinnabon: "@cinnabon",
  "cinnamon-toast-crunch": "@cinnamontoastcrunch",
  "coca-cola": "@cocacola",
  "cold-stone-creamery": "@coldstone",
  costco: "@costco",
  "cracker-barrel": "@crackerbarrel",
  crumbl: "@crumbl",
  culvers: "@culvers",
  "dairy-queen": "@dairyqueen",
  "daves-hot-chicken": "@daveshotchicken",
  "del-taco": "@deltaco",
  dennys: "@dennysdiner",
  digiorno: "@digiorno",
  dominos: "@dominos",
  doritos: "@doritos",
  "dr-pepper": "@drpepper",
  dunkin: "@dunkin",
  "dutch-bros": "@dutchbroscoffee",
  "einstein-bros": "@einsteinbros",
  entenmanns: "@entenmanns",
  "firehouse-subs": "@firehousesubs",
  "first-watch": "@firstwatch",
  "five-guys": "@fiveguys",
  "franks-redhot": "@franksredhot",
  freddys: "@freddysusa",
  "froot-loops": "@frootloops",
  "frosted-flakes": "@frostedflakes",
  "girl-scout-cookies": "@girlscouts",
  goldfish: "@goldfishsmiles",
  "haagen-dazs": "@haagendazs_us",
  haribo: "@haribousa",
  heinz: "@heinz",
  hersheys: "@hersheys",
  "hi-chew": "@hichewusa",
  "hidden-valley": "@hiddenvalley",
  hostess: "@hostess_snacks",
  "hot-pockets": "@hotpockets",
  ihop: "@ihop",
  "in-n-out": "@innout",
  "jack-in-the-box": "@jackinthebox",
  "jelly-belly": "@jellybellycandyco",
  "jenis-splendid-ice-creams": "@jenisicecreams",
  "jersey-mikes": "@jerseymikes",
  "jets-pizza": "@jetspizza",
  jif: "@jifbrand",
  "jimmy-johns": "@jimmyjohns",
  jollibee: "@jollibeeus",
  "kettle-brand": "@kettlebrand",
  kfc: "@kfc",
  "kit-kat": "@kitkat_us",
  "kraft-mac-and-cheese": "@kraftmacncheese",
  "krispy-kreme": "@krispykreme",
  lays: "@lays",
  "liquid-death": "@liquiddeath",
  "little-caesars": "@littlecaesars",
  "little-debbie": "@littledebbie",
  "lucky-charms": "@luckycharms",
  lunchables: "@lunchables",
  mcdonalds: "@mcdonalds",
  mms: "@mmschocolate",
  "monster-energy": "@monsterenergy",
  "mountain-dew": "@mountaindew",
  nutella: "@nutella",
  "olive-garden": "@olivegarden",
  oreo: "@oreo",
  "outback-steakhouse": "@outback",
  "panda-express": "@officialpandaexpress",
  "panera-bread": "@panerabread",
  "papa-johns": "@papajohns",
  "paris-baguette": "@parisbaguette_usa",
  pepsi: "@pepsi",
  pillsbury: "@pillsbury",
  "pizza-hut": "@pizzahut",
  planters: "@mrpeanut",
  "pop-tarts": "@poptartsus",
  popeyes: "@popeyes",
  pringles: "@pringles",
  progresso: "@progresso",
  qdoba: "@qdoba",
  quaker: "@quaker",
  "raising-canes": "@raisingcanes",
  "red-bull": "@redbullusa",
  "red-lobster": "@redlobster",
  reeses: "@reeses",
  ritz: "@ritzcrackers",
  "salt-and-straw": "@saltandstraw",
  "sams-club": "@samsclub",
  "shake-shack": "@shakeshack",
  sheetz: "@sheetz",
  skittles: "@skittles",
  "smoothie-king": "@smoothieking",
  "snyders-of-hanover": "@snyders_hanover",
  "sonic-drive-in": "@sonicdrivein",
  "sour-patch-kids": "@sourpatchkids",
  spindrift: "@drinkspindrift",
  starbucks: "@starbucks",
  subway: "@subway",
  sunnyd: "@sunnyd",
  "taco-bell": "@tacobell",
  "taco-johns": "@tacojohns",
  takis: "@takisusa",
  target: "@target",
  "texas-roadhouse": "@texasroadhouse",
  "tgi-fridays": "@tgifridays",
  "tim-hortons": "@timhortons",
  tostitos: "@tostitos",
  "trader-joes": "@traderjoes",
  utz: "@utzsnacks",
  "van-leeuwen": "@vanleeuwenicecream",
  wawa: "@wawa",
  wendys: "@wendys",
  whataburger: "@whataburger",
  "wheat-thins": "@wheatthins",
  "white-castle": "@whitecastle",
  wingstop: "@wingstop",
  zaxbys: "@zaxbys",
};

export function getInstagramBrandHandle(brandSlug) {
  if (!brandSlug) return null;
  const key = String(brandSlug).toLowerCase().trim();
  return BRAND_IG_HANDLES[key] || null;
}

/**
 * Append official @brand handle(s) to an Instagram caption if not already tagged.
 */
export function ensureInstagramBrandTags(caption, brandSlugs = []) {
  const text = String(caption || "");
  const handles = [];
  const seen = new Set();

  for (const slug of brandSlugs) {
    const h = getInstagramBrandHandle(slug);
    if (!h) continue;
    const lower = h.toLowerCase();
    if (seen.has(lower)) continue;
    if (text.toLowerCase().includes(lower)) continue;
    seen.add(lower);
    handles.push(h);
  }

  if (handles.length === 0) return text;
  const tagLine = `🏷️ ${handles.slice(0, 3).join(" ")}`;
  // Insert cleanly before trailing hashtag block if present
  const hashIdx = text.lastIndexOf("\n\n#");
  if (hashIdx > 0) {
    return `${text.slice(0, hashIdx)}\n\n${tagLine}${text.slice(hashIdx)}`;
  }
  return `${text}\n\n${tagLine}`;
}
