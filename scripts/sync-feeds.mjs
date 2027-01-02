import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, "../src/data/live-feed.json");
const ARCHIVE_PATH = path.resolve(__dirname, "../public/archive-feed.json");

const LIVE_RUNWAY_DAYS = 365; // Keep 12 months of history in the live feed
const MAX_ITEM_AGE_MS = LIVE_RUNWAY_DAYS * 24 * 60 * 60 * 1000;
const MAX_LIVE_ITEMS = 4000; // ~30+ days of runway at current 29-source pace while keeping lazy hydration fast
const ARCHIVE_RETENTION_DAYS = 365 * 3; // Keep rolled-off items in archive for up to 3 years
const ARCHIVE_MAX_AGE_MS = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_ARCHIVE_ITEMS = 10000;

export const FEED_SOURCES = [
  {
    id: "brandeating",
    name: "Brand Eating",
    kind: "blogger-json",
    url: "https://www.brandeating.com/feeds/posts/default?alt=json&max-results=22",
    homepage: "https://www.brandeating.com",
    badgeColor: "#c2410c",
  },
  {
    id: "impulsivebuy",
    name: "The Impulsive Buy",
    kind: "rss",
    url: "https://www.theimpulsivebuy.com/wordpress/feed/",
    homepage: "https://www.theimpulsivebuy.com",
    badgeColor: "#7e22ce",
  },
  {
    id: "sporked",
    name: "Sporked",
    kind: "rss",
    url: "https://sporked.com/feed/",
    homepage: "https://sporked.com",
    badgeColor: "#db2777",
  },
  {
    id: "qsrmag",
    name: "QSR Magazine",
    kind: "rss",
    url: "https://www.qsrmagazine.com/feed/",
    homepage: "https://www.qsrmagazine.com",
    badgeColor: "#0f766e",
  },
  {
    id: "mashed",
    name: "Mashed (Fast Food & Grocery)",
    kind: "rss",
    url: "https://www.mashed.com/feed/",
    homepage: "https://www.mashed.com",
    badgeColor: "#9333ea",
    requireBrandMatch: true,
  },
  {
    id: "nosh",
    name: "NOSH (Packaged Snacks)",
    kind: "rss",
    url: "https://www.nosh.com/feed/",
    homepage: "https://www.nosh.com",
    badgeColor: "#ea580c",
  },
  {
    id: "tastingtable",
    name: "Tasting Table",
    kind: "rss",
    url: "https://www.tastingtable.com/feed/",
    homepage: "https://www.tastingtable.com",
    badgeColor: "#4f46e5",
    requireBrandMatch: true,
  },
  {
    id: "burger-taco-wire",
    name: "Burger & Taco Giants Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22McDonald%27s%22+OR+%22Burger+King%22+OR+%22Wendy%27s%22+OR+%22Taco+Bell%22+OR+%22Sonic+Drive-In%22+OR+%22Whataburger%22+OR+%22Jack+in+the+Box%22+OR+%22Culver%27s%22+OR+%22Shake+Shack%22+OR+%22Arby%27s%22)+(menu+OR+limited-time+OR+launch)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#1d4ed8",
  },
  {
    id: "regional-burger-mexican-wire",
    name: "Sliders, Regional Burgers & Mexican Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Carl%27s+Jr%22+OR+%22Hardee%27s%22+OR+%22Freddy%27s%22+OR+%22Checkers+%26+Rally%27s%22+OR+%22White+Castle%22+OR+%22Del+Taco%22+OR+%22Chipotle%22+OR+%22Qdoba%22+OR+%22Portillo%27s%22+OR+%22Habit+Burger%22+OR+%22Smashburger%22+OR+%22Taco+John%27s%22)+(menu+OR+launch)+-hockey+-AHL+-NHL+-stock+-%22comp+growth%22+-%22Five+Nights%22&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#2563eb",
  },
  {
    id: "chicken-wings-wire",
    name: "Chicken & Wings Chains Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Chick-fil-A%22+OR+%22Popeyes%22+OR+%22KFC%22+OR+%22Wingstop%22+OR+%22Buffalo+Wild+Wings%22+OR+%22Zaxby%27s%22+OR+%22Bojangles%22+OR+%22El+Pollo+Loco%22+OR+%22Jollibee%22+OR+%22Dave%27s+Hot+Chicken%22+OR+%22Slim+Chickens%22)+(menu+OR+launch)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#dc2626",
  },
  {
    id: "pizza-subs-wire",
    name: "Pizza & Sub Shops Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Pizza+Hut%22+OR+%22Domino%27s%22+OR+%22Little+Caesars%22+OR+%22Papa+Johns%22+OR+%22Marco%27s+Pizza%22+OR+%22Jet%27s+Pizza%22+OR+%22Subway%22+OR+%22Jimmy+John%27s%22+OR+%22Jersey+Mike%27s%22+OR+%22Firehouse+Subs%22+OR+%22Potbelly%22)+(menu+OR+launch)+-MTA+-NYPD+-surfing+-train+-station&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#b91c1c",
  },
  {
    id: "coffee-sweets-wire",
    name: "Coffee, Bakery & Sweets Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Starbucks%22+OR+%22Dunkin%27%22+OR+%22Crumbl%22+OR+%22Krispy+Kreme%22+OR+%22Dairy+Queen%22+OR+%22Baskin-Robbins%22+OR+%22Dutch+Bros%22+OR+%227+Brew%22+OR+%22Auntie+Anne%27s%22+OR+%22Cinnabon%22+OR+%22Panera%22+OR+%22Paris+Baguette%22)+(menu+OR+flavor)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#be185d",
  },
  {
    id: "diners-casual-wire",
    name: "Diners, Breakfast & Fast-Casual Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22IHOP%22+OR+%22Chili%27s%22+OR+%22Applebee%27s%22+OR+%22Denny%27s%22+OR+%22Cracker+Barrel%22+OR+%22First+Watch%22+OR+%22Panda+Express%22+OR+%22CAVA%22+OR+%22Smoothie+King%22+OR+%22Einstein+Bros%22)+(menu+OR+launch)+-WatchPro+-Basel+-wristwatch+-EPCOT+-%22La+Cava%22+-stock&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://www.ihop.com",
    badgeColor: "#0369a1",
  },
  {
    id: "cult-grocery-snacks-wire",
    name: "Cult Grocery, Convenience & Snack Drops",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=((%22Costco%22+OR+%22Aldi%22)+(food+OR+snack+OR+bakery+OR+dessert+OR+frozen+OR+drink+OR+flavor)+OR+%22Buc-ee%27s%22+OR+%22Wawa%22+OR+%22Sheetz%22+OR+%22Oreo%22+OR+%22Doritos%22+OR+%22Mountain+Dew%22+OR+%22Reese%27s%22+OR+%22Takis%22+OR+%22Pringles%22)+(new+OR+flavor)+-umbrella+-decor+-plates+-tech+-garage+-warehouse+-demolition+-opening&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#0d9488",
  },
  {
    id: "trader-joes-new-drops",
    name: "Trader Joe's New Product Drops",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=%22Trader+Joe%27s%22+(%22new%22+OR+%22returning%22+OR+%22limited+time%22+OR+%22what%27s+new%22)+(snack+OR+dessert+OR+cookie+OR+ice+cream+OR+frozen+OR+cheese+OR+sauce+OR+chocolate+OR+cake+OR+dip+OR+item+OR+product)+-tote+-bag+-store+-opening+-location+-hours+-recall+-lawsuit+when:7d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://www.traderjoes.com/home/products/category/products-2?filters=%7B%22areNewProducts%22%3Atrue%7D",
    badgeColor: "#047857",
  },
  {
    id: "nrn",
    name: "Nation's Restaurant News",
    kind: "rss",
    url: "https://www.nrn.com/rss.xml",
    homepage: "https://www.nrn.com",
    badgeColor: "#047857",
  },
  {
    id: "fooddive",
    name: "Food Dive (CPG & Snacks)",
    kind: "rss",
    url: "https://www.fooddive.com/feeds/news/",
    homepage: "https://www.fooddive.com",
    badgeColor: "#b45309",
  },
  {
    id: "rotating-bakeries-scoops-wire",
    name: "Weekly Bakeries, Bagels & Scoops",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22PopUp+Bagels%22+OR+%22Insomnia+Cookies%22+OR+%22Dirty+Dough%22+OR+%22Salt+%26+Straw%22+OR+%22Jeni%27s%22+OR+%22Van+Leeuwen%22+OR+%22Magnolia+Bakery%22+OR+%22Voodoo+Doughnut%22+OR+%22Sprinkles%22+OR+%22Levain+Bakery%22)+(new+OR+flavor+OR+menu)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#ec4899",
  },
  {
    id: "prnewswire-food-drops",
    name: "PR Newswire Food & Beverage",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=site:prnewswire.com+(%22limited-time%22+OR+%22new+flavor%22+OR+%22launches+new%22)+(burger+OR+cookie+OR+snack+OR+coffee+OR+pizza+OR+taco+OR+donut)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://www.prnewswire.com",
    badgeColor: "#0284c7",
  },
  {
    id: "businesswire-food-drops",
    name: "Brand Press Releases Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=site:businesswire.com+(restaurant+OR+snack+OR+coffee+OR+pizza+OR+ice+cream)+(limited-time+OR+flavor+OR+menu+OR+launches)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://www.businesswire.com",
    badgeColor: "#0f766e",
  },
  {
    id: "cpg-breakfast-snacks-bevs-wire",
    name: "Grocery Aisle, Coffee & Soda Drops",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Pop-Tarts%22+OR+%22Eggo%22+OR+%22La+Colombe%22+OR+%22Cheez-It%22+OR+%22Goldfish+crackers%22+OR+%22Ritz+crackers%22+OR+%22Little+Debbie%22+OR+%22Hostess%22+OR+%22Pillsbury%22+OR+%22Kit+Kat%22+OR+%22Sour+Patch+Kids%22+OR+%22Coca-Cola%22+OR+%22Pepsi%22+OR+%22Dr+Pepper%22)+(new+OR+flavor)&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#2563eb",
  },
  {
    id: "fastfoodpost",
    name: "Fast Food Post",
    kind: "rss",
    url: "https://www.fastfoodpost.com/feed/",
    homepage: "https://www.fastfoodpost.com",
    badgeColor: "#ea580c",
  },
  {
    id: "guiltyeats",
    name: "Guilty Eats",
    kind: "rss",
    url: "https://guiltyeats.com/feed/",
    homepage: "https://guiltyeats.com",
    badgeColor: "#e11d48",
    requireBrandMatch: true,
  },
  {
    id: "eatthis",
    name: "Eat This, Not That!",
    kind: "rss",
    url: "https://www.eatthis.com/feed/",
    homepage: "https://www.eatthis.com",
    badgeColor: "#059669",
    requireBrandMatch: true,
  },
  {
    id: "delish",
    name: "Delish",
    kind: "rss",
    url: "https://www.delish.com/rss/all.xml/",
    homepage: "https://www.delish.com",
    badgeColor: "#d97706",
    requireBrandMatch: true,
  },
  {
    id: "foodbeast",
    name: "Foodbeast",
    kind: "rss",
    url: "https://www.foodbeast.com/feed/",
    homepage: "https://www.foodbeast.com",
    badgeColor: "#dc2626",
    requireBrandMatch: true,
  },
  {
    id: "bevnet",
    name: "BevNET (Drinks & Energy)",
    kind: "rss",
    url: "https://www.bevnet.com/feed/",
    homepage: "https://www.bevnet.com",
    badgeColor: "#0284c7",
    requireBrandMatch: true,
  },
  {
    id: "candy-chips-grocery-wire",
    name: "Candy, Chips, Cereal & Store Brands Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Nerds+Gummy%22+OR+%22Snickers%22+OR+%22Twix%22+OR+%22Skittles%22+OR+%22Haribo%22+OR+%22Ruffles%22+OR+%22Fritos%22+OR+%22Tostitos%22+OR+%22Cinnamon+Toast+Crunch%22+OR+%22Chobani%22+OR+%22Favorite+Day%22+OR+(%22Sam%27s+Club%22+(food+OR+bakery+OR+cafe+OR+snack+OR+dessert+OR+sundae))+OR+(%22Red+Bull%22+(flavor+OR+edition+OR+%22energy+drink%22+OR+can+OR+grocery)))+(new+OR+flavor)+-F1+-%22Formula+1%22+-MLS+-%22Red+Bull+New+York%22+-soccer+-soundtrack&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#9333ea",
  },
  {
    id: "casual-convenience-coffee-wire",
    name: "Sit-Down, Burgers, Convenience & Coffee Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22Raising+Cane%27s%22+OR+%22In-N-Out%22+OR+%22Five+Guys%22+OR+%22Sweetgreen%22+OR+%22Cook+Out%22+OR+%22Steak+%27n+Shake%22+OR+%22Olive+Garden%22+OR+%22Red+Lobster%22+OR+%22Texas+Roadhouse%22+OR+%22Cheesecake+Factory%22+OR+%227-Eleven%22+OR+%22Casey%27s%22+OR+%22QuikTrip%22+OR+%22Scooter%27s+Coffee%22+OR+%22Peet%27s+Coffee%22+OR+%22Jamba%22)+(menu+OR+new)+-stock+-%22better+buy%22&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#0d9488",
  },
  {
    id: "thetakeout",
    name: "The Takeout",
    kind: "rss",
    url: "https://www.thetakeout.com/feed/",
    homepage: "https://www.thetakeout.com",
    badgeColor: "#dc2626",
    requireBrandMatch: true,
  },
  {
    id: "dailymeal",
    name: "The Daily Meal",
    kind: "rss",
    url: "https://www.thedailymeal.com/feed/",
    homepage: "https://www.thedailymeal.com",
    badgeColor: "#0284c7",
    requireBrandMatch: true,
  },
  {
    id: "foodrepublic",
    name: "Food Republic",
    kind: "rss",
    url: "https://www.foodrepublic.com/feed/",
    homepage: "https://www.foodrepublic.com",
    badgeColor: "#b45309",
    requireBrandMatch: true,
  },
  {
    id: "chowhound",
    name: "Chowhound",
    kind: "rss",
    url: "https://www.chowhound.com/feed/",
    homepage: "https://www.chowhound.com",
    badgeColor: "#7c3aed",
    requireBrandMatch: true,
  },
  // ── Official Brand Press Rooms (Direct RSS/Atom) ──
  {
    id: "inspire-brands-press",
    name: "Inspire Brands Newsroom",
    kind: "rss",
    url: "https://stories.inspirebrands.com/feed/",
    homepage: "https://stories.inspirebrands.com/",
    badgeColor: "#c2410c",
    requireBrandMatch: true,
    isOfficialPress: true,
  },
  {
    id: "first-watch-press",
    name: "First Watch Newsroom",
    kind: "rss",
    url: "https://firstwatch.com/feed/",
    homepage: "https://firstwatch.com/newsroom/",
    badgeColor: "#ca8a04",
    isOfficialPress: true,
  },
  {
    id: "hi-chew-press",
    name: "HI-CHEW Newsroom",
    kind: "rss",
    url: "https://www.hi-chew.com/blogs/news.atom",
    homepage: "https://www.hi-chew.com/blogs/news",
    badgeColor: "#db2777",
    isOfficialPress: true,
  },
  {
    id: "jets-pizza-press",
    name: "Jet's Pizza Newsroom",
    kind: "rss",
    url: "https://www.jetspizza.com/feed/",
    homepage: "https://www.jetspizza.com/press/",
    badgeColor: "#dc2626",
    isOfficialPress: true,
  },
  {
    id: "papa-johns-press",
    name: "Papa Johns Press Room",
    kind: "rss",
    url: "https://ir.papajohns.com/news-events/news-releases/rss",
    homepage: "https://ir.papajohns.com/news-events/news-releases",
    badgeColor: "#15803d",
    isOfficialPress: true,
  },
  {
    id: "taco-johns-press",
    name: "Taco John's Newsroom",
    kind: "rss",
    url: "https://tacojohns.com/feed/",
    homepage: "https://tacojohns.com/newsroom/",
    badgeColor: "#b91c1c",
    isOfficialPress: true,
  },
  {
    id: "tgi-fridays-press",
    name: "TGI Fridays Newsroom",
    kind: "rss",
    url: "https://tgifridays.com/feed/",
    homepage: "https://tgifridays.com/news/",
    badgeColor: "#be123c",
    isOfficialPress: true,
  },
  // ── Official Brand Press Rooms (Multi-Brand Newsroom Wires) ──
  {
    id: "official-qsr-coffee-press",
    name: "Official Fast Food & Coffee Newsrooms",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(site:about.starbucks.com+OR+site:stories.starbucks.com+OR+site:corporate.mcdonalds.com+OR+site:news.dunkindonuts.com+OR+site:newsroom.chipotle.com+OR+site:tacobell.com/newsroom+OR+site:wendys.com/blog+OR+site:news.popeyes.com+OR+site:bk.com/newsroom)+(menu+OR+flavor+OR+new+OR+launch+OR+holiday+OR+limited+OR+deal+OR+free)+when:30d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#0f766e",
    requireBrandMatch: true,
    isOfficialPress: true,
  },
  {
    id: "official-cpg-snacks-press",
    name: "Official Snack, Cereal & Drink Newsrooms",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(site:news.kraftheinzcompany.com+OR+site:pepsico.com/our-stories+OR+site:coca-colacompany.com/media-center+OR+site:generalmills.com/news+OR+site:thehersheycompany.com/en_us/home/newsroom+OR+site:ferrero.com+OR+site:mondelezinternational.com/news+OR+site:benjerry.com/about-us/media-center+OR+site:kellanova.com/us/en/news)+when:45d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#0369a1",
    requireBrandMatch: true,
    isOfficialPress: true,
  },
  {
    id: "official-sitdown-grocery-press",
    name: "Official Sit-Down, Pizza & Grocery Newsrooms",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(site:redlobster.com/news-press+OR+site:corporate.target.com/press+OR+site:corporate.aldi.us+OR+site:news.timhortons.ca+OR+site:investors.krispykreme.com+OR+site:ir.dominos.com+OR+site:investor.shakeshack.com+OR+site:news.ihop.com+OR+site:ir.crackerbarrel.com)+(menu+OR+flavor+OR+new+OR+holiday+OR+limited+OR+deal+OR+food+OR+launch)+when:45d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#6d28d9",
    requireBrandMatch: true,
    isOfficialPress: true,
  },
  // ── Early-Release Trade & Vetted Test-Market Wires ──
  {
    id: "snackandbakery",
    name: "Snack Food & Wholesale Bakery",
    kind: "rss",
    url: "https://www.snackandbakery.com/rss/articles",
    homepage: "https://www.snackandbakery.com",
    badgeColor: "#d97706",
    requireBrandMatch: true,
    isTradePress: true,
  },
  {
    id: "cpg-trade-early-wire",
    name: "CPG, Candy & C-Store Trade Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(site:foodbusinessnews.net+OR+site:candyindustry.com+OR+site:snackandbakery.com+OR+site:bakingbusiness.com+OR+site:cspdailynews.com)+(launch+OR+flavor+OR+new+OR+limited+OR+debuts+OR+unveils+OR+introduces)+when:30d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#0284c7",
    requireBrandMatch: true,
    isTradePress: true,
  },
  {
    id: "test-markets-spotted-wire",
    name: "Test Markets & Early Sightings Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22test+market%22+OR+%22testing+new%22+OR+%22spotted+at+Walmart%22+OR+%22spotted+at+Target%22+OR+%22spotted+at+Costco%22+OR+%22NACS+Show%22+OR+%22Sweets+%26+Snacks%22)+(%22McDonald%27s%22+OR+%22Taco+Bell%22+OR+%22Chick-fil-A%22+OR+%22Wendy%27s%22+OR+%22Starbucks%22+OR+%22Dunkin%22+OR+%22Oreo%22+OR+%22Doritos%22+OR+%22Dairy+Queen%22+OR+%22Sonic%22+OR+%22Coca-Cola%22+OR+%22Pepsi%22+OR+%22Trader+Joe%27s%22+OR+%22Costco%22)+when:30d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#7c2d12",
    requireBrandMatch: true,
  },
  {
    id: "international-menu-drops-wire",
    name: "International Menu Drops Wire",
    kind: "rss",
    url: "https://news.google.com/rss/search?q=(%22McDonald%27s+Japan%22+OR+%22Starbucks+Japan%22+OR+%22KFC+Japan%22+OR+%22McDonald%27s+UK%22+OR+%22KFC+UK%22+OR+%22Tim+Hortons+Canada%22+OR+%22McDonald%27s+Canada%22+OR+%22McDonald%27s+Australia%22+OR+%22Starbucks+Korea%22)+(menu+OR+launch+OR+limited+OR+flavor+OR+collab)+when:30d&hl=en-US&gl=US&ceid=US:en",
    homepage: "https://news.google.com",
    badgeColor: "#4338ca",
    requireBrandMatch: true,
  },
];

const BRAND_MATCHERS = [
  { name: "7 Brew Drive-Thru Coffee", slug: "7-brew", patterns: [/\b7\s*brew\b/i] },
  { name: "IHOP", slug: "ihop", patterns: [/\bihop\b/i, /\binternational house of pancakes\b/i, /\brooty tooty\b/i] },
  { name: "Taco John's", slug: "taco-johns", patterns: [/\btaco john'?s\b/i, /\bpotato ol[eé]s\b/i] },
  { name: "Taco Bell", slug: "taco-bell", patterns: [/\btaco bell\b/i, /\bchalupa\b/i, /\bcrunchwrap\b/i, /\bbaja blast\b/i] },
  { name: "Del Taco", slug: "del-taco", patterns: [/\bdel taco\b/i] },
  { name: "Burger King", slug: "burger-king", patterns: [/\bburger king\b/i, /\bwhopper\b/i] },
  { name: "McDonald's", slug: "mcdonalds", patterns: [/\bmcdonald'?s\b/i, /\bmccrispy\b/i, /\bmcflurry\b/i, /\bbig mac\b/i, /\bmcrib\b/i, /\bquarter pounder\b/i, /\begg mcmuffin\b/i] },
  { name: "Wendy's", slug: "wendys", patterns: [/\bwendy'?s\b/i, /\bfrosty\b/i, /\bbaconator\b/i, /\bsaucy nuggs\b/i] },
  { name: "KFC", slug: "kfc", patterns: [/\bkfc\b/i, /\bkentucky fried chicken\b/i] },
  { name: "Pizza Hut", slug: "pizza-hut", patterns: [/\bpizza hut\b/i] },
  { name: "Habit Burger & Grill", slug: "habit-burger", patterns: [/\bhabit burger\b/i, /\bthe habit\s+(?:burger|grill|menu|launches|drops|adds|introduces)\b/i] },
  { name: "Chick-fil-A", slug: "chick-fil-a", patterns: [/\bchick-fil-a\b/i] },
  { name: "Popeyes", slug: "popeyes", patterns: [/\bpopeyes\b/i] },
  { name: "Wingstop", slug: "wingstop", patterns: [/\bwingstop\b/i] },
  { name: "Buffalo Wild Wings", slug: "buffalo-wild-wings", patterns: [/\bbuffalo wild wings\b/i, /\bb-dubs\b/i] },
  { name: "Dave's Hot Chicken", slug: "daves-hot-chicken", patterns: [/\bdave'?s hot chicken\b/i] },
  { name: "Church's Texas Chicken", slug: "churchs-chicken", patterns: [/\bchurch['’]?s\s+(?:texas\s+)?chicken\b/i] },
  { name: "Zaxby's", slug: "zaxbys", patterns: [/\bzaxby'?s\b/i] },
  { name: "Bojangles", slug: "bojangles", patterns: [/\bbojangles\b/i, /\bbo-berry\b/i] },
  { name: "El Pollo Loco", slug: "el-pollo-loco", patterns: [/\bel pollo loco\b/i] },
  { name: "Jollibee", slug: "jollibee", patterns: [/\bjollibee\b/i, /\bchickenjoy\b/i] },
  { name: "Slim Chickens", slug: "slim-chickens", patterns: [/\bslim chickens\b/i] },
  { name: "Culver's", slug: "culvers", patterns: [/\bculver'?s\b/i, /\bbutterburger\b/i, /\bcurderburger\b/i] },
  { name: "Whataburger", slug: "whataburger", patterns: [/\bwhataburger\b/i] },
  { name: "Jack in the Box", slug: "jack-in-the-box", patterns: [/\bjack in the box\b/i] },
  { name: "Shake Shack", slug: "shake-shack", patterns: [/\bshake shack\b/i] },
  { name: "Arby's", slug: "arbys", patterns: [/\barby'?s\b/i] },
  {
    name: "Sonic Drive-In",
    slug: "sonic",
    patterns: [/\bsonic drive-in\b/i, /\bsonic'?s\b/i, /\bcherry limeade\b/i],
    exclude: /\b(?:sonic the hedgehog|sega\b|tails|knuckles|shadow the hedgehog|eggman|paramount pictures|box office)\b/i,
  },
  { name: "Dairy Queen", slug: "dairy-queen", patterns: [/\bdairy queen\b/i, /\bdq blizzard\b/i, /\bblizzard of the month\b/i] },
  { name: "Carl's Jr.", slug: "carls-jr", patterns: [/\bcarl'?s jr\.?\b/i] },
  { name: "Hardee's", slug: "hardees", patterns: [/\bhardee'?s\b/i] },
  {
    name: "Freddy's",
    slug: "freddys",
    patterns: [/\bfreddy'?s\b/i],
    exclude: /\b(?:five nights at freddy'?s|fnaf\b|freddy krueger|nightmare on elm|freddy mercury)\b/i,
  },
  {
    name: "Checkers & Rally's",
    slug: "checkers-rallys",
    patterns: [
      /\bcheckers\s*(?:&|and)\s*rally'?s\b/i,
      /\bcheckers\s+(?:drive-in|burger|fries|menu|launches|drops|adds|unveils|introduces|brings back|rolls out|deal|combo|meal|milkshake|shake|chicken|value)\b/i,
      /\brally'?s\b/i,
      /\bbig buford\b/i,
    ],
    exclude: /\b(?:charlotte checkers|fact[- ]checkers?|hockey|ahl\b|nhl\b|board game|chess)\b/i,
  },
  { name: "White Castle", slug: "white-castle", patterns: [/\bwhite castle\b/i] },
  { name: "Krystal", slug: "krystal", patterns: [/\bkrystal\s+(?:sliders|restaurants|burgers)\b/i, /\bkrystal'?s\b/i] },
  { name: "Portillo's", slug: "portillos", patterns: [/\bportillo'?s\b/i] },
  { name: "Wienerschnitzel", slug: "wienerschnitzel", patterns: [/\bwienerschnitzel\b/i] },
  { name: "Smashburger", slug: "smashburger", patterns: [/\bsmashburger\b/i] },
  { name: "Panda Express", slug: "panda-express", patterns: [/\bpanda express\b/i] },
  {
    name: "CAVA",
    slug: "cava",
    patterns: [
      /\bCAVA\b/,
      /\bcava\s+(?:grill|mediterranean|bowl|bowls|pita|pitas|menu|chain|restaurant|launches|adds|drops|introduces|debuts|rolls out)\b/i,
    ],
    exclude: /\b(?:la cava del tequila|sparkling wine|champagne|prosecco|epcot|tequila)\b/i,
  },
  {
    name: "Chipotle",
    slug: "chipotle",
    patterns: [/\bchipotle\b/i],
    exclude: /\b(?:chipotle\s+(?:peppers?|in\s+adobo|mayo\s+recipe|powder|paste|chiles?)|homemade\s+chipotle|diy\s+chipotle)\b/i,
  },
  { name: "Qdoba", slug: "qdoba", patterns: [/\bqdoba\b/i] },
  { name: "Moe's Southwest Grill", slug: "moes", patterns: [/\bmoe'?s southwest\b/i] },
  { name: "Noodles & Company", slug: "noodles-and-company", patterns: [/\bnoodles\s*&\s*company\b/i] },
  { name: "Domino's", slug: "dominos", patterns: [/\bdomino'?s\b/i] },
  { name: "Little Caesars", slug: "little-caesars", patterns: [/\blittle caesars\b/i, /\bcrazy puffs\b/i, /\bcrazy bread\b/i] },
  { name: "Papa Murphy's", slug: "papa-murphys", patterns: [/\bpapa murphy'?s\b/i] },
  { name: "Papa Johns", slug: "papa-johns", patterns: [/\bpapa john'?s\b/i, /\bshaq-a-roni\b/i] },
  { name: "Marco's Pizza", slug: "marcos-pizza", patterns: [/\bmarco'?s pizza\b/i, /\bpizzoli\b/i] },
  { name: "Jet's Pizza", slug: "jets-pizza", patterns: [/\bjet'?s pizza\b/i] },
  { name: "Hungry Howie's", slug: "hungry-howies", patterns: [/\bhungry howie'?s\b/i] },
  { name: "Blaze Pizza", slug: "blaze-pizza", patterns: [/\bblaze pizza\b/i] },
  { name: "MOD Pizza", slug: "mod-pizza", patterns: [/\bmod pizza\b/i] },
  { name: "Fazoli's", slug: "fazolis", patterns: [/\bfazoli'?s\b/i] },
  {
    name: "Subway",
    slug: "subway",
    patterns: [/\bsubway\b/i],
    exclude: /\b(?:mta\b|nypd|nyc\s+subway|subway\s+(?:surfing|train|station|tracks|platform|rider|commuter|line|car|beatdown|stomping|attack|shoving|fare|delay|derail|tunnel|system)|in\s+front\s+of\s+subway|metro\s+transit)\b/i,
  },
  { name: "Jimmy John's", slug: "jimmy-johns", patterns: [/\bjimmy john'?s\b/i, /\bpicklewich\b/i] },
  { name: "Jersey Mike's", slug: "jersey-mikes", patterns: [/\bjersey mike'?s\b/i] },
  { name: "Firehouse Subs", slug: "firehouse-subs", patterns: [/\bfirehouse subs\b/i] },
  {
    name: "Potbelly",
    slug: "potbelly",
    patterns: [/\bpotbelly\b/i],
    exclude: /\b(?:potbelly\s+(?:pig|pigs|stove|stoves)|pot-?bellied)\b/i,
  },
  { name: "Starbucks", slug: "starbucks", patterns: [/\bstarbucks\b/i, /\bfrappuccino\b/i] },
  {
    name: "Dunkin'",
    slug: "dunkin",
    patterns: [/\bdunkin'?\b/i, /\bmunchkins\b/i],
    exclude: /\b(?:wizard of oz|munchkin cat|munchkinland)\b/i,
  },
  { name: "Dutch Bros Coffee", slug: "dutch-bros", patterns: [/\bdutch bros\b/i] },
  {
    name: "Swig",
    slug: "swig",
    patterns: [
      /\bswig(?:'s)?\s+(?:dirty soda|soda|drink|drinks|cookie|cookies|menu|launches|drops|adds|debuts|introduces|shop|chain|drive-thru|collab|holiday|seasonal|flavor|flavors)\b/i,
      /\bdirty soda\b.*\bswig\b/i,
      /\bswig\b.*\bdirty soda\b/i,
    ],
    exclude: /\b(?:take|took|taking|have|had|grab|grabbed|quick|big|another|first|last|one)\s+(?:a\s+)?swig\b/i,
  },
  { name: "Tim Hortons", slug: "tim-hortons", patterns: [/\btim hortons\b/i, /\btimbits\b/i] },
  { name: "Caribou Coffee", slug: "caribou-coffee", patterns: [/\bcaribou coffee\b/i] },
  { name: "Panera Bread", slug: "panera-bread", patterns: [/\bpanera\b/i] },
  { name: "Paris Baguette", slug: "paris-baguette", patterns: [/\bparis baguette\b/i] },
  { name: "Einstein Bros. Bagels", slug: "einstein-bros", patterns: [/\beinstein bros\b/i] },
  { name: "Crumbl", slug: "crumbl", patterns: [/\bcrumbl\b/i] },
  { name: "Dirty Dough", slug: "dirty-dough", patterns: [/\bdirty dough\b/i] },
  { name: "Duck Donuts", slug: "duck-donuts", patterns: [/\bduck donuts\b/i] },
  { name: "Gideon's Bakehouse", slug: "gideons-bakehouse", patterns: [/\bgideon'?s bakehouse\b/i] },
  { name: "Insomnia Cookies", slug: "insomnia-cookies", patterns: [/\binsomnia cookies\b/i] },
  { name: "Jeni's Splendid Ice Creams", slug: "jenis-ice-cream", patterns: [/\bjeni'?s (?:splendid )?ice cream/i, /\bjeni'?s\b/i] },
  { name: "Levain Bakery", slug: "levain-bakery", patterns: [/\blevain bakery\b/i] },
  { name: "Nothing Bundt Cakes", slug: "nothing-bundt-cakes", patterns: [/\bnothing bundt cakes\b/i] },
  { name: "PopUp Bagels", slug: "popup-bagels", patterns: [/\bpopup bagels\b/i, /\bpop-up bagels\b/i] },
  { name: "Salt & Straw", slug: "salt-and-straw", patterns: [/\bsalt\s*&\s*straw\b/i, /\bsalt and straw\b/i] },
  { name: "Magnolia Bakery", slug: "magnolia-bakery", patterns: [/\bmagnolia bakery\b/i] },
  { name: "Sprinkles Cupcakes", slug: "sprinkles-cupcakes", patterns: [/\bsprinkles cupcakes?\b/i] },
  { name: "Baked by Melissa", slug: "baked-by-melissa", patterns: [/\bbaked by melissa\b/i] },
  { name: "Tiff's Treats", slug: "tiffs-treats", patterns: [/\btiff'?s treats\b/i] },
  {
    name: "Milk Bar",
    slug: "milk-bar",
    patterns: [/\bmilk bar\b/i],
    exclude: /\b(?:polish milk bar|warsaw|krakow|bar mleczny)\b/i,
  },
  { name: "Van Leeuwen", slug: "van-leeuwen", patterns: [/\bvan leeuwen\b/i] },
  { name: "Ben & Jerry's", slug: "ben-and-jerrys", patterns: [/\bben\s*&\s*jerry'?s\b/i, /\bben and jerry'?s\b/i] },
  { name: "Andy's Frozen Custard", slug: "andys-frozen-custard", patterns: [/\bandy'?s frozen custard\b/i] },
  { name: "Voodoo Doughnut", slug: "voodoo-doughnut", patterns: [/\bvoodoo doughnut\b/i] },
  { name: "Sidecar Doughnuts", slug: "sidecar-doughnuts", patterns: [/\bsidecar doughnuts?\b/i] },
  { name: "Shipley Do-Nuts", slug: "shipley-donuts", patterns: [/\bshipley do-?nuts?\b/i] },
  { name: "Krispy Kreme", slug: "krispy-kreme", patterns: [/\bkrispy kreme\b/i] },
  { name: "Baskin-Robbins", slug: "baskin-robbins", patterns: [/\bbaskin-robbins\b/i] },
  { name: "Cold Stone Creamery", slug: "cold-stone", patterns: [/\bcold stone\b/i] },
  { name: "Auntie Anne's", slug: "auntie-annes", patterns: [/\bauntie anne'?s\b/i] },
  { name: "Cinnabon", slug: "cinnabon", patterns: [/\bcinnabon\b/i] },
  { name: "Smoothie King", slug: "smoothie-king", patterns: [/\bsmoothie king\b/i] },
  { name: "Tropical Smoothie Cafe", slug: "tropical-smoothie-cafe", patterns: [/\btropical smoothie\b/i] },
  {
    name: "Chili's",
    slug: "chilis",
    patterns: [/\bchili's\b/i, /\bchilis\s+(?:grill|bar|menu|restaurant|triple dipper|margarita|burger|skillet|deal|promo)\b/i, /\btriple dipper\b/i],
  },
  { name: "Applebee's", slug: "applebees", patterns: [/\bapplebee'?s\b/i, /\bdollarita\b/i] },
  { name: "Denny's", slug: "dennys", patterns: [/\bdenny'?s\b/i] },
  { name: "Cracker Barrel", slug: "cracker-barrel", patterns: [/\bcracker barrel\b/i] },
  {
    name: "First Watch",
    slug: "first-watch",
    patterns: [/\bfirst watch\b(?!\s+brands?\b)/i],
    exclude: /\b(?:watchpro|basel|basilia|wristwatch|timepiece|horology|rolex|omega|seiko|watch\s+brands?|smartwatch|apple\s+watch)\b/i,
  },
  { name: "Captain D's", slug: "captain-ds", patterns: [/\bcaptain d'?s\b/i] },
  { name: "Long John Silver's", slug: "long-john-silvers", patterns: [/\blong john silver'?s\b/i] },
  { name: "Buc-ee's", slug: "bucees", patterns: [/\bbuc-ee'?s\b/i, /\bbeaver nuggets\b/i] },
  { name: "Wawa", slug: "wawa", patterns: [/\bwawa\b/i, /\bhoagiefest\b/i] },
  { name: "Sheetz", slug: "sheetz", patterns: [/\bsheetz\b/i] },
  { name: "Costco", slug: "costco", patterns: [/\bcostco\b/i, /\bkirkland signature\b/i] },
  { name: "Aldi", slug: "aldi", patterns: [/\baldi\b/i, /\bclancy'?s\b/i] },
  { name: "Trader Joe's", slug: "trader-joes", patterns: [/\btrader joe'?s\b/i] },
  { name: "Reese's", slug: "reeses", patterns: [/\breese'?s\b/i] },
  { name: "Hershey's", slug: "hersheys", patterns: [/\bhershey'?s\b/i] },
  { name: "M&M's", slug: "mms", patterns: [/\bm&m'?s\b/i] },
  { name: "Oreo", slug: "oreo", patterns: [/\boreo\b/i] },
  { name: "Chips Ahoy!", slug: "chips-ahoy", patterns: [/\bchips ahoy!?\b/i] },
  { name: "Doritos", slug: "doritos", patterns: [/\bdoritos\b/i] },
  { name: "Cheetos", slug: "cheetos", patterns: [/\bcheetos\b/i, /\bflamin'?\s*hot\b/i] },
  { name: "Takis", slug: "takis", patterns: [/\btakis\b/i] },
  { name: "Pringles", slug: "pringles", patterns: [/\bpringles\b/i] },
  { name: "Lay's", slug: "lays", patterns: [/\blay's\b/i, /\bfrito-lay\b/i, /\blays\s+(?:potato\s+)?chips?\b/i] },
  { name: "Mountain Dew", slug: "mountain-dew", patterns: [/\bmountain dew\b/i, /\bmtn dew\b/i, /\bvoodew\b/i] },
  { name: "Pop-Tarts", slug: "pop-tarts", patterns: [/\bpop-?tarts?\b/i] },
  { name: "Eggo", slug: "eggo", patterns: [/\beggo\b/i] },
  { name: "La Colombe", slug: "la-colombe", patterns: [/\bla colombe\b/i] },
  { name: "Cheez-It", slug: "cheez-it", patterns: [/\bcheez-?its?\b/i] },
  {
    name: "Girl Scout Cookies",
    slug: "girl-scout-cookies",
    patterns: [
      /\bgirl scout cookies?\b/i,
      /\bgirl scouts?\b.*\b(?:cookie|cookies|thin mint|samoas?|tagalongs?|caramel delites?|adventurefuls?|trefoils?|do-si-dos?|s'mores|flavor|lineup|season|collab)\b/i,
      /\bthin mints?\b/i,
      /\bcaramel delites?\b/i,
      /\badventurefuls?\b/i,
    ],
  },
  {
    name: "Goldfish",
    slug: "goldfish",
    patterns: [
      /\bpepperidge farm goldfish\b/i,
      /\bgoldfish\s+(?:crackers?|crisps?|snacks?|grahams?|pretzels?|baked|cheddar|pizza|s'mores|flavor|flavors|limited|mega|giant|collab|holiday|elf|butterbeer|old bay|frank'?s|spicy|sweet|launch|launches|drops|unveils|returns)\b/i,
      /\b(?:new|limited[- ]edition|returning|flavor|cracker|snack|pepperidge farm)\b.*\bgoldfish\b/i,
    ],
    exclude: /\b(?:dr\.?\s*universe|aquarium|fish\s+tank|pet\s+fish|keep\s+goldfish\s+healthy|awake\s+at\s+day|fins?\b|gills?\b|pond\b|koi\b|biologist|veterinarian)\b/i,
  },
  {
    name: "Ritz",
    slug: "ritz",
    patterns: [/\britz(?!-carlton|\s+carlton)\b/i],
    exclude: /\b(?:ritz-carlton|ritz\s+carlton|ritz\s+hotel|ritz\s+london|ritz\s+paris|puttin'?\s+on\s+the\s+ritz)\b/i,
  },
  { name: "Little Debbie", slug: "little-debbie", patterns: [/\blittle debbie\b/i] },
  { name: "Hostess", slug: "hostess", patterns: [/\bhostess\s+(?:twinkies?|ding dongs?|ho hos?|cupcakes?|donettes?|snacks?|brands?|bakery|cakes?|pies?|limited|new|flavor|holiday|bouncers|kazbars)\b/i, /\b(?:twinkies?|ding dongs?|donettes?|ho hos?)\b/i] },
  { name: "Pillsbury", slug: "pillsbury", patterns: [/\bpillsbury\b/i] },
  { name: "Kit Kat", slug: "kit-kat", patterns: [/\bkit\s*kat\b/i] },
  { name: "Sour Patch Kids", slug: "sour-patch-kids", patterns: [/\bsour patch kids\b/i] },
  { name: "Coca-Cola", slug: "coca-cola", patterns: [/\bcoca-?cola\b/i, /\bdiet coke\b/i, /\bcoke zero\b/i, /\bcoke creations\b/i] },
  { name: "Pepsi", slug: "pepsi", patterns: [/\bpepsi\b/i] },
  { name: "Dr Pepper", slug: "dr-pepper", patterns: [/\bdr\.?\s*pepper\b/i] },
  { name: "7-Eleven", slug: "7-eleven", patterns: [/\b7-eleven\b/i, /\b7now\b/i, /\bslurpee\b/i] },
  { name: "Raising Cane's", slug: "raising-canes", patterns: [/\braising cane'?s\b/i] },
  { name: "In-N-Out Burger", slug: "in-n-out", patterns: [/\bin-n-out\b/i] },
  { name: "Five Guys", slug: "five-guys", patterns: [/\bfive guys\b/i] },
  { name: "Sweetgreen", slug: "sweetgreen", patterns: [/\bsweetgreen\b/i] },
  {
    name: "Cook Out",
    slug: "cook-out",
    patterns: [
      /\bcook\s*out(?:'s)?\s+(?:tray|trays|milkshake|milkshakes|shake|shakes|burger|burgers|menu|chain|drive-thru|restaurant|locations?|launches|adds|drops|opens|cheesecake|hushpuppies|cheerwine)\b/i,
      /\bCook\s*Out\b(?=\s+(?:[Ii]s|[Hh]as|[Jj]ust|[Nn]ow|[Tt]o|[Ii]n|[Aa]t)\b)/,
    ],
    exclude: /\b(?:backyard\s+cook\s*out|summer\s+cook\s*out|family\s+cook\s*out|memorial\s+day\s+cook\s*out|labor\s+day\s+cook\s*out|fourth\s+of\s+july\s+cook\s*out)\b/i,
  },
  { name: "Steak 'n Shake", slug: "steak-n-shake", patterns: [/\bsteak\s*'?n'?\s*shake\b/i] },
  { name: "Olive Garden", slug: "olive-garden", patterns: [/\bolive garden\b/i] },
  { name: "Red Lobster", slug: "red-lobster", patterns: [/\bred lobster\b/i, /\bcheddar bay\b/i] },
  { name: "Texas Roadhouse", slug: "texas-roadhouse", patterns: [/\btexas roadhouse\b/i] },
  { name: "Red Robin", slug: "red-robin", patterns: [/\bred robin\b/i] },
  { name: "The Cheesecake Factory", slug: "cheesecake-factory", patterns: [/\bcheesecake factory\b/i] },
  { name: "Casey's", slug: "caseys", patterns: [/\bcasey'?s\s+(?:general store|pizza|breakfast|kitchen|donut|menu)\b/i] },
  { name: "QuikTrip", slug: "quiktrip", patterns: [/\bquiktrip\b/i, /\bqt kitchens\b/i] },
  { name: "Scooter's Coffee", slug: "scooters-coffee", patterns: [/\bscooter'?s coffee\b/i] },
  { name: "Peet's Coffee", slug: "peets-coffee", patterns: [/\bpeet'?s coffee\b/i, /\bpeet'?s\b/i] },
  {
    name: "Blue Bottle Coffee",
    slug: "blue-bottle",
    patterns: [
      /\bblue bottle coffee\b/i,
      /\bblue bottle\s+(?:cafe|cafes|latte|espresso|matcha|cold brew|roast|menu|launches|drops|adds|collab|store|nestl[eé])\b/i,
    ],
    exclude: /\b(?:jellyfish|man o'? war|bluebottle fly|flies|sting)\b/i,
  },
  { name: "Jamba", slug: "jamba", patterns: [/\bjamba'?s\b/i, /\bjamba\s+(?:juice|smoothie|bowl|menu|launches|drops)\b/i, /\bjamba juice\b/i] },
  { name: "Häagen-Dazs", slug: "haagen-dazs", patterns: [/\bh[äa]agen-dazs\b/i] },
  { name: "Talenti", slug: "talenti", patterns: [/\btalenti\b/i] },
  {
    name: "Red Bull",
    slug: "red-bull",
    patterns: [/\bred bull\b/i],
    exclude: /\b(?:red bull new york|rbny\b|red bull racing|red bull f1|formula\s*1|\bf1\b|grand prix|verstappen|liam lawson|mclaren|hypercar|telemetry|paddock|pit stop|mls\b|mlssoccer|soccer|usmnt|matchday|starting xi|match recap|match preview|friendly against|midfielder|goalkeeper|defender|winger|roster decisions|rb leipzig|red bull salzburg|club am[eé]rica|atlanta united|inter miami|toronto fc|san diego fc|st\.?\s*louis city|philadelphia union|sports illustrated stadium|esports night|gta\s*6\s+soundtrack|yahoo sports|planetf1|rampage|soapbox|flugtag|cliff diving|motogp|nascar|wrc\b)\b/i,
  },
  { name: "Nerds", slug: "nerds", patterns: [/\bnerds\s+(?:gummy|clusters|candy|rope|big chewy|flavor|edition)\b/i] },
  { name: "Snickers", slug: "snickers", patterns: [/\bsnickers\b/i] },
  { name: "Twix", slug: "twix", patterns: [/\btwix\b/i] },
  { name: "Skittles", slug: "skittles", patterns: [/\bskittles\b/i] },
  { name: "Jolly Rancher", slug: "jolly-rancher", patterns: [/\bjolly\s+ranchers?\b/i] },
  { name: "Starburst", slug: "starburst", patterns: [/\bstarbursts?\b/i] },
  { name: "Airheads", slug: "airheads", patterns: [/\bairheads\b/i] },
  { name: "Buc-ee's", slug: "buc-ees", patterns: [/\bbuc-?ee['’]?s\b/i] },
  { name: "Butterfinger", slug: "butterfinger", patterns: [/\bbutterfingers?\b/i] },
  { name: "Hi-Chew", slug: "hi-chew", patterns: [/\bhi-?chew\b/i] },
  { name: "Life Savers", slug: "life-savers", patterns: [/\blife\s+savers\b/i] },
  { name: "Mike and Ike", slug: "mike-and-ike", patterns: [/\bmike\s+(?:and|&)\s+ike\b/i] },
  { name: "Milky Way", slug: "milky-way", patterns: [/\bmilky\s+way\s+(?:bar|candy|midnight|caramel|minis?|bites?|flavor|spread|chocolate)\b/i] },
  { name: "Peeps", slug: "peeps", patterns: [/\bpeeps\s+(?:marshmallow|chicks?|bunnies|candy|flavor|edition|collab|soda|cereal)\b/i] },
  { name: "Rice Krispies Treats", slug: "rice-krispies-treats", patterns: [/\brice\s+krispies\s+treats?\b/i] },
  { name: "Swedish Fish", slug: "swedish-fish", patterns: [/\bswedish\s+fish\b/i] },
  { name: "Trolli", slug: "trolli", patterns: [/\btrolli\b/i] },
  { name: "Twizzlers", slug: "twizzlers", patterns: [/\btwizzlers?\b/i] },
  { name: "Tastykake", slug: "tastykake", patterns: [/\btastykakes?\b/i, /\bkrimpets?\b/i, /\bkandy\s+kakes?\b/i] },
  { name: "Oatly", slug: "oatly", patterns: [/\boatly\b/i] },
  { name: "Planet Oat", slug: "planet-oat", patterns: [/\bplanet\s+oat\b/i] },
  { name: "Blue Bell", slug: "blue-bell", patterns: [/\bblue\s+bell\s+(?:ice\s+cream|creameries|flavor|tub|pint|drops?|launches?|returns?)\b/i] },
  { name: "Tillamook", slug: "tillamook", patterns: [/\btillamook\b/i] },
  { name: "Graeter's", slug: "graeters", patterns: [/\bgraeter['’]?s\b/i] },
  { name: "Halo Top", slug: "halo-top", patterns: [/\bhalo\s+top\b/i] },
  { name: "Magnum", slug: "magnum", patterns: [/\bmagnum\s+(?:ice\s+cream|bars?|pints?|bonbons?|double|almond|caramel|non-dairy)\b/i] },
  { name: "Olipop", slug: "olipop", patterns: [/\bolipop\b/i] },
  { name: "Poppi", slug: "poppi", patterns: [/\bpoppi\s+(?:soda|prebiotic|drink|flavor|can|collab|launches?|drops?)\b/i] },
  { name: "Alani Nu", slug: "alani-nu", patterns: [/\balani\s+nu\b/i, /\balani\s+energy\b/i] },
  { name: "AriZona", slug: "arizona", patterns: [/\barizona\s+(?:iced\s+tea|green\s+tea|beverage|tea|hard|fruit\s+snacks?|99\s*cent|tallboy)\b/i] },
  { name: "Liquid Death", slug: "liquid-death", patterns: [/\bliquid\s+death\b/i] },
  { name: "Monster", slug: "monster", patterns: [/\bmonster\s+energy\b/i, /\bmonster\s+ultra\b/i, /\bjava\s+monster\b/i] },
  { name: "Celsius", slug: "celsius", patterns: [/\bcelsius\s+(?:energy|drink|flavor|essentials|vibe|sparkling|can)\b/i] },
  { name: "Uncrustables", slug: "uncrustables", patterns: [/\buncrustables?\b/i] },
  { name: "Chex Mix", slug: "chex-mix", patterns: [/\bchex\s+mix\b/i, /\bmuddy\s+buddies\b/i] },
  { name: "Smartfood", slug: "smartfood", patterns: [/\bsmartfood\b/i] },
  { name: "Keebler", slug: "keebler", patterns: [/\bkeebler\b/i, /\bfudge\s+stripes\b/i] },
  { name: "Slim Jim", slug: "slim-jim", patterns: [/\bslim\s+jims?\b/i] },
  { name: "Combos", slug: "combos", patterns: [/\bcombos\s+(?:snacks?|baked|pretzel|cracker|pizzeria|cheddar|flavor|bag)\b/i] },
  { name: "KIND", slug: "kind", patterns: [/\bkind\s+(?:bars?|snacks?|frozen|granola|clusters|thins)\b/i] },
  { name: "Waffle House", slug: "waffle-house", patterns: [/\bwaffle\s+house\b/i] },
  { name: "Wetzel's Pretzels", slug: "wetzels-pretzels", patterns: [/\bwetzel['’]?s\s+pretzels\b/i, /\bwetzel\s+bitz\b/i] },
  { name: "Jelly Belly", slug: "jelly-belly", patterns: [/\bjelly\s+belly\b/i, /\bbeanboozled\b/i] },
  { name: "SunnyD", slug: "sunny-d", patterns: [/\bsunny\s*d\b/i] },
  { name: "Lunchables", slug: "lunchables", patterns: [/\blunchables\b/i] },
  { name: "Spindrift", slug: "spindrift", patterns: [/\bspindrift\b/i] },
  { name: "Campbell's", slug: "campbells", patterns: [/\bcampbell['’]?s\s+(?:soup|chunky|condensed|flavor|collab|limited|drops?|launches?|canned)\b/i] },
  { name: "Progresso", slug: "progresso", patterns: [/\bprogresso\b/i] },
  { name: "Snyder's of Hanover", slug: "snyders-of-hanover", patterns: [/\bsnyder['’]?s\s+of\s+hanover\b/i, /\bsnyder['’]?s\s+pretzels?\b/i] },
  { name: "DiGiorno", slug: "digiorno", patterns: [/\bdigiorno\b/i] },
  { name: "Hot Pockets", slug: "hot-pockets", patterns: [/\bhot\s+pockets?\b/i] },
  { name: "Kraft Mac & Cheese", slug: "kraft-mac-and-cheese", patterns: [/\bkraft\s+mac\s*(?:&|and)\s*cheese\b/i, /\bnotmac&cheese\b/i] },
  { name: "Heinz", slug: "heinz", patterns: [/\bheinz\b/i] },
  { name: "Hidden Valley", slug: "hidden-valley", patterns: [/\bhidden\s+valley\b/i] },
  { name: "Frank's RedHot", slug: "franks-redhot", patterns: [/\bfrank['’]?s\s+red\s*hot\b/i] },
  { name: "Nutella", slug: "nutella", patterns: [/\bnutella\b/i] },
  { name: "Jif", slug: "jif", patterns: [/\bjif\s+(?:peanut\s+butter|chocolate|spread|creamy|crunchy|squeeze|collab|drops?|launches?)\b/i] },
  { name: "Cheerios", slug: "cheerios", patterns: [/\bcheerios\b/i] },
  { name: "Lucky Charms", slug: "lucky-charms", patterns: [/\blucky\s+charms\b/i] },
  { name: "Frosted Flakes", slug: "frosted-flakes", patterns: [/\bfrosted\s+flakes\b/i] },
  { name: "Froot Loops", slug: "froot-loops", patterns: [/\bfroot\s+loops\b/i] },
  { name: "Quaker", slug: "quaker", patterns: [/\bquaker\s+(?:oats?|oatmeal|chewy|rice\s+crisps?|granola|cap['’]?n|drops?|launches?)\b/i] },
  { name: "Utz", slug: "utz", patterns: [/\butz\s+(?:chips?|snacks?|pretzels?|cheese\s+balls?|pub\s+mix|potato|limited|flavor|drops?|launches?)\b/i] },
  { name: "Kettle Brand", slug: "kettle-brand", patterns: [/\bkettle\s+brand\b/i] },
  { name: "Planters", slug: "planters", patterns: [/\bplanters\s+(?:peanuts?|cashews?|nuts?|cheez\s+balls?|mr\.?\s+peanut|flavor|drops?|launches?)\b/i] },
  { name: "Wheat Thins", slug: "wheat-thins", patterns: [/\bwheat\s+thins\b/i] },
  { name: "Outback Steakhouse", slug: "outback-steakhouse", patterns: [/\boutback\s+steakhouse\b/i, /\bbloomin['’]?\s+onion\b/i] },
  { name: "LongHorn Steakhouse", slug: "longhorn-steakhouse", patterns: [/\blonghorn\s+steakhouse\b/i] },
  { name: "P.F. Chang's", slug: "pf-changs", patterns: [/\bp\.?\s*f\.?\s*chang['’]?s\b/i] },
  { name: "TGI Fridays", slug: "tgi-fridays", patterns: [/\btgi\s+fridays?\b/i] },
  { name: "Haribo", slug: "haribo", patterns: [/\bharibo\b/i, /\bgoldbears\b/i] },
  { name: "Milano", slug: "milano", patterns: [/\bmilano\s+cookies?\b/i, /\bpepperidge farm milano\b/i] },
  {
    name: "Ruffles",
    slug: "ruffles",
    patterns: [
      /\bruffles\s+(?:potato\s+)?(?:chips?|crisps?|ridged|dip|flavor|flavors|limited|cheddar|sour cream|flamin|jalape[nñ]o|bbq|frito-lay|snack|snacks|bag|launches|drops|returns|collab)\b/i,
      /\b(?:frito-lay|potato chips?|new flavor|limited[- ]edition)\b.*\bruffles\b/i,
      /\bRuffles\b(?!\s+(?:feathers?|dress|skirt|blouse|sleeve|curtain|trim|collar))/,
    ],
    exclude: /\b(?:ruffles?\s+(?:feathers?|dress|skirt|blouse|sleeve|curtains?|bedding|duvet|gown))\b/i,
  },
  { name: "Fritos", slug: "fritos", patterns: [/\bfritos\b/i] },
  { name: "Tostitos", slug: "tostitos", patterns: [/\btostitos\b/i] },
  { name: "Cinnamon Toast Crunch", slug: "cinnamon-toast-crunch", patterns: [/\bcinnamon toast crunch\b/i, /\bcinnadust\b/i] },
  { name: "Chobani", slug: "chobani", patterns: [/\bchobani\b/i] },
  {
    name: "Target (Favorite Day)",
    slug: "target",
    patterns: [/\bfavorite day\b/i, /\bgood\s*&\s*gather\b/i, /\btarget'?s\s+(?:new|holiday|bakery|grocery|snack|food|ice cream)\b/i],
    exclude: /\b(?:price target|target price|target audience|target market|target date|inflation target|sales target)\b/i,
  },
  { name: "Sam's Club", slug: "sams-club", patterns: [/\bsam'?s club\b/i, /\bmember'?s mark\b/i] },
];

// Filter out non-food merchandise, crime blotter, shareholder/lawsuit spam, sports false positives, and trade-conference PR
const NOISE_TITLE_PATTERNS = [
  /^not food\s*:/i,
  /\bbath collection\b|\bbody wash\b|\blip balm\b|\bcandle\b|\bthrift store\b|\btiffany-style\b/i,
  /\b(?:tvs?|television|hisense|samsung|lg oled|laptop|macbook|iphone|ipad|airpods|mattress|tires?|vacuum|electronics|lawnmower|furniture|appliance|area rug|floral rug|disney\+|hbo max|nintendo switch|gift card scam)\b/i,
  /\b(?:compact\s+umbrellas?|umbrellas?\s+to\s+your|holiday\s+decor|christmas\s+decor|tree\s+collars?|holiday\s+plates?|cat\s+gingerbread\s+house|tech\s+products?|crossbody\s+bag|cold\s+garage|cold-weather\s+finds|water\s+distiller|medicube|\bjbl\b|apple,\s*hbo,\s*lg|smart\s+home|power\s+tools?|snow\s+blower|space\s+heater)\b/i,
  /\b(?:angel reese|jensen huang|nvidia|bottles of wine|south africa|apocalypse|leftover orange juice|thanksgiving leftovers)\b/i,
  /\b(?:arrests?|arrested|robber|robbery|burglary|shooting|shot|stabbing|stabbed|homicide|manslaughter|murder|kills?|killed|killing|stomping|beatdown|maniac|shoved|police|nypd|cops|sheriff|troopers|suspect|alleged|gift card fraud|run\s+over|dies\s*:|fatally|struck\s+and\s+killed|hit-and-run|fatal\s+crash)\b/i,
  /\b(?:mta\b|subway\s+(?:surfing|train|station|tracks|platform|rider|commuter|line|car|beatdown|stomping|attack|shoving|fare|delay|derail|tunnel|system)|nyc\s+subway|in\s+front\s+of\s+subway|open\s+on\s+(?:christmas|thanksgiving|new\s+year)|christmas\s+(?:day|eve)\s+hours|holiday\s+hours)\b/i,
  /\b(?:red bull new york|rbny\b|red bull racing|red bull f1|formula\s*1|\bf1\b|grand prix|verstappen|liam lawson|mclaren|hypercar|telemetry|mls\b|mlssoccer|soccer|usmnt|matchday|starting xi|match recap|match preview|friendly against|roster decisions|rb leipzig|red bull salzburg|sports illustrated stadium|esports night|gta\s*6\s+soundtrack|yahoo sports|planetf1|atlanta united|inter miami|toronto fc|san diego fc|club am[eé]rica|st\.?\s*louis city|philadelphia union)\b/i,
  /\b(?:dr\.?\s*universe|keep\s+goldfish\s+healthy|awake\s+at\s+day|watchpro|basilia\s+fair|basel\s+launch|first\s+watch\s+brands|la\s+cava\s+del\s+tequila|portal\s+disruption|creative\s+campaigns\s+to\s+know)\b/i,
  /\b(?:shareholder alert|class action|securities fraud|investors who suffered|nasdaq\s*:|nyse\s*:|lawsuit|conspired to inflate|accused of driving up|stock (?:jumps|drops|falls|soars|slides|looks stronger|to buy|is a better buy|for 202\d)|beverage stock|restaurant stock|fast-casual stock|zacks investment|motley fool|seeking alpha|td cowen|dividend|earnings call)\b/i,
  /\b(?:charlotte checkers|hockey|ahl\b|nhl\b|loaned to checkers|roster move)\b/i,
  /\b(?:agency of record|marketing agency|nosh live|pitch slam|meet the (?:judges|investors)|opentable to acquire|goes beyond the title|fsma 204|erp ready|stop buying boring|forget boring tea|digital marketing in-house|lay off (?:over|more than) \d+ workers|animal abuse by peta)\b/i,
  /\b(?:mini totes?|tote bags?|canvas tote|planning a new [a-z\s]+ store|opening (?:a )?new [a-z\s]+ (?:location|store))\b/i,
  /[\u0600-\u06FF\u0400-\u04FF\u4E00-\u9FFF]/,
];

const CONSUMER_KEEP_GUARD_RE =
  /\b(?:recall(?:ed|s)?|best\s+new\s+restaurants?|what'?s\s+on\s+the\s+menu|first-of-its-kind|packaging\s+suit)\b/i;

const STORE_OPENING_OR_HIRING_PATTERNS = [
  /\b(?:to\s+open\b|opens?\s+(?:new|doors|first|second|third|fourth|its\s+(?:first|second|\d+(?:st|nd|rd|th))|flagship|\d+(?:st|nd|rd|th)\b|at\s+[A-Za-z]+|in\s+[A-Za-z]+|inside\s+[A-Za-z]+|"[^"]+"|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b)|opens?\s+[A-Za-z][A-Za-z.'\s]{1,28}\s+(?:restaurant|store|location|cafe|shop)\b|opening\s+(?:new|soon|next|this|its|a\s+new|\d+\b|in\s+[A-Za-z]+|[A-Za-z][A-Za-z.'\s]{1,24}\s+store\b)|new\s+(?:location|locations|store|stores|area\s+stores|retail\s+spots|restaurant|restaurants|shop|drive-thru|travel\s+center|club|clubs|cafe|outlet)\b|(?:restaurant|store|location)\s+approved\b|store\s+openings?|store\s+opens\b|nears\s+opening\b|'s\s+opening\b|just\s+opened\b|is\s+now\s+open\b|reopening\s+.*\s+in\s+[A-Za-z]+|getting\s+a\s+new\s+[A-Za-z]+|is\s+coming\s+to\s+[A-Za-z]+|officially\s+enters\s+[A-Za-z]+|arrives\s+in\s+.*\s+with\s+first\s+restaurant|grand\s+opening|ribbon[\s-]cutting|breaks?\s+ground|signs?\s+lease|signs?\s+\d+-unit\s+deal|approves?\s+warehouse|demolition\s+nears|to\s+enter\s+[A-Za-z]+,\s+[A-Za-z]+|plans?\s+to\s+open|eyes?\s+expansion|expansion\s+(?:with\s+new|into|in\s+[A-Za-z]+)|continues?\s+.*\s+expansion|to\s+shutter\b|shutter(?:s|ing)\s+\d*\s*(?:stores?|locations?|restaurants?)|closing\s+(?:its|\d+|dozens|hundreds|stores?|locations?)|bankruptcy|chapter\s+11)\b/i,
  /\b(?:hiring\s+(?:starts|for|\d+)|now\s+hiring|job\s+fair|hires?\s+(?:a\s+|new\s+)?(?:chief|ceo|cfo|cmo|coo|cto|president|vp|director|head\s+of)|adds?\s+\d+\s+new\s+executives?|chief\s+retires|ceo\s+retires|president\s+retires|recruiting\s+for|employment\s+opportunities|layoffs?|lay\s+off\s+(?:over|more\s+than|\d+)|cuts?\s+\d+\s+jobs?|unioniz|workers?\s+strike|joint-employer\s+bill)\b/i,
];

const CORPORATE_BUSINESS_PATTERNS = [
  /\b(?:franchisee|franchisees|franchise\s+(?:agreement|deal|development|group|operator|expansion|growth|partner|units?)|appoints?\s+[A-Za-z]+|names?\s+(?:new\s+)?(?:[A-Za-z.'-]+\s+){0,3}(?:ceo|cfo|cmo|coo|cto|president|brand\s+president|chief|vp|director)\b|named\s+(?:[A-Za-z.'&-]+\s+){0,4}(?:ceo|cfo|cmo|coo|cto|president|brand\s+president|chief)\b|senior\s+marketing\s+director|chief\s+(?:executive|financial|marketing|operating|ai)\s+officer|earnings|quarterly\s+(?:results|sales|revenue)|q[1-4]\s+(?:202\d\s+)?(?:earnings|results|sales|revenue)|same-store\s+sales|comp\s+growth|sustain\s+traffic\s+growth|stock\s+(?:price|jumps|falls|drops|surges|slides)|shares\s+(?:jump|fall|drop|surge|slide)|wall\s+street|investor\s+day|sec\s+filing|ipo\b|private\s+equity|outside\s+investment|holding\s+company|senior\s+debt\s+investment|angel\s+round|board\s+of\s+directors|turnaround\s+effort|cpg\s+(?:week|insider|brands)|amuse-bouche|retail\s+media|supply\s+chain|commodity\s+prices?|cocoa\s+volatility|agritalia|private\s+label\s+strategy|m&a\s+table)\b/i,
];

// Hard blocklist of satire, parody, and hoax publishers (checked against both URL and headline publisher suffix)
const SATIRE_OR_HOAX_SOURCE_RE =
  /\b(?:the\s+onion|theonion\.com|babylon\s+bee|babylonbee\.com|reductress(?:\.com)?|the\s+hard\s+times|thehardtimes\.net|hard[\s-]drive\.net|clickhole(?:\.com)?|the\s+beaverton|thebeaverton\.com|waterford\s+whispers|newsthump|mouse\s+trap\s+news|mousetrapnews\.com|uncle\s+walt'?s|unclewalts\.com|weekly\s+world\s+news|world\s+news\s+daily\s+report|empire\s+news|daily\s+currant|duffel\s+blog|satirewire)\b/i;

// Hard blocklist of April Fools jokes, pranks, hoaxes, fan-made concepts, and troll leaks
const HOAX_PRANK_SATIRE_RE =
  /\b(?:april\s+fools?|april\s+1(?:st)?\s+(?:joke|prank|hoax|gag|stunt)|hoax(?:es)?|satire|satirical|parody|prank(?:ed|s)?|spoof|fake\s+(?:menu|item|product|ad|flyer|leak|flavor|collab|announcement|release|news|photo|post)|debunk(?:ed|s)?|not\s+actually\s+real|is\s+not\s+real|photoshop(?:ped)?|fan[\s-]made|concept\s+(?:art|menu|flavor|packaging)|shitpost|troll(?:ing|ed)?\s+(?:fans|customers|internet))\b/i;

// Extra caution window on March 31 – April 2 for unverified gag/prank stories
const APRIL_FOOLS_WINDOW_SUSPICIOUS_RE =
  /\b(?:joke|gag|stunt|is\s+it\s+real|actually\s+real\?|too\s+wild\s+to\s+be\s+real|fake\s+or\s+real|internet\s+is\s+freaking\s+out|unbelievable\s+new)\b/i;

export function isNoiseItem(title, summary = "", source = {}, url = "", publishedDate = null) {
  const normalizedTitle = normalizeQuotes(title);
  const normalizedSummary = normalizeQuotes(summary);
  const combinedCheck = `${normalizedTitle} ${normalizedSummary.slice(0, 320)}`;

  // 1. Credibility & Anti-Hoax Shield (satire publishers, April Fools, pranks, fake concepts)
  if (
    SATIRE_OR_HOAX_SOURCE_RE.test(normalizedTitle) ||
    SATIRE_OR_HOAX_SOURCE_RE.test(String(url || "")) ||
    HOAX_PRANK_SATIRE_RE.test(combinedCheck)
  ) {
    return true;
  }

  // 2. Automatic April Fools calendar shield (Mar 31 – Apr 2) for non-official/non-trade sources
  if (!source.isOfficialPress && !source.isTradePress && publishedDate instanceof Date && !Number.isNaN(publishedDate.getTime())) {
    const month = publishedDate.getUTCMonth() + 1; // 1-indexed
    const day = publishedDate.getUTCDate();
    const inAprilFoolsWindow = (month === 3 && day === 31) || (month === 4 && day <= 2);
    if (inAprilFoolsWindow && APRIL_FOOLS_WINDOW_SUSPICIOUS_RE.test(combinedCheck)) {
      return true;
    }
  }

  if (NOISE_TITLE_PATTERNS.some((re) => re.test(normalizedTitle))) {
    return true;
  }

  // Filter B2B factory/equipment/packaging-machinery noise from trade press feeds
  if (
    source.isTradePress &&
    /\b(?:packaging\s+line|extruder|conveyor|machinery|manufacturing\s+plant|facility\s+expansion|warehouse|food\s+safety\s+audit|ingredient\s+supplier|emulsifier|starch\s+solution|webinar|white\s+paper|podcast\s+episode|trade\s+show\s+booth)\b/i.test(
      normalizedTitle
    )
  ) {
    return true;
  }

  // Keep recalls, major non-franchise brand acquisitions, sneakers/apparel, plush/merch collabs,
  // and high-interest menu/first-of-its-kind consumer stories.
  if (!CONSUMER_KEEP_GUARD_RE.test(normalizedTitle)) {
    if (STORE_OPENING_OR_HIRING_PATTERNS.some((re) => re.test(normalizedTitle))) {
      return true;
    }
    const isFranchisee = /\bfranchisee/i.test(normalizedTitle);
    const isMajorBrandAcquisition =
      /\b(?:acquires?|acquisition|to\s+buy|buys?)\b/i.test(normalizedTitle) && !isFranchisee;
    if (
      !isMajorBrandAcquisition &&
      CORPORATE_BUSINESS_PATTERNS.some((re) => re.test(normalizedTitle))
    ) {
      return true;
    }
  }

  // Filter corporate-only PR (SEC filings, foundation/charity announcements, financial results,
  // non-food retail sales, and privacy notices) from official brand press-room feeds
  if (source.isOfficialPress) {
    if (
      /\b(?:form\s+(?:4|8-k|10-k|10-q|s-1|13[dg])\b|financial\s+results|quarter\s+202\d\s+results|full-year\s+fiscal|privacy\s+notice|development\s+deal|foodservice\s+leadership|global\s+beverage\s+partnership|warren\s+buffett|must-have\s+gifts|back-to-school\s+and\s+summer|brands\s+that\s+matter|announces\s+.*\s+acquisition\s+of\s+.*|classroom\s+funding|scholarship|scholarships|teacher(?:s)?\s+with|(?:investor|growth(?:\s+frontiers)?|analyst)\s+conference|participate\s+in\s+the\s+[^.]{1,50}\s+conference)\b/i.test(
        normalizedTitle
      )
    ) {
      return true;
    }
    const isFoundationOnly =
      /\b(?:foundation|charitable|charity|charities|philanthrop|community\s+grant|donation\s+campaign)\b/i.test(
        normalizedTitle
      ) && !/\b(?:free\s+(?:coffee|food|pizza|burger|taco|donut|drink)|menu|flavor|limited-time)\b/i.test(normalizedTitle);
    if (isFoundationOnly) {
      return true;
    }
  }

  // Drop home-cooking DIY recipe how-tos and non-food gift guides on lifestyle feeds
  if (
    ["tastingtable", "thetakeout", "dailymeal", "foodrepublic", "chowhound"].includes(source.id) &&
    /\b(?:sprinkle in|combine almond flour|easy recipe|how to make|homemade|cook eggs|instant pot|air fryer tip|skip the mall|gifts you should pick up|gift guide|non-food)\b/i.test(
      normalizedTitle
    )
  ) {
    return true;
  }
  if (/^not food\s*:/i.test(normalizedSummary)) {
    return true;
  }
  return false;
}

function normalizeQuotes(str = "") {
  return str
    .replace(/[\u2018\u2019\u02BC`]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function decodePass(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#8217;/g, "’")
    .replace(/&#8216;/g, "‘")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#8220;/g, "“")
    .replace(/&#8221;/g, "”")
    .replace(/&nbsp;/g, " ")
    .replace(/&#32;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function decodeHtmlEntities(str = "") {
  return decodePass(decodePass(str));
}

function makeItemId(sourceId, uniqueStr) {
  const hash = crypto.createHash("sha1").update(String(uniqueStr)).digest("hex").slice(0, 12);
  return `${sourceId}-${hash}`;
}

function stripHtml(html = "") {
  const decoded = decodeHtmlEntities(html);
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;!?])/g, "$1")
    .trim();
}

function buildSmartSummary(rawSummary, title, sourceName, brand, type) {
  const cleaned = rawSummary
    .replace(/submitted by\s+\/u\/\S+\s*\[link\]\s*\[comments\]/gi, "")
    .replace(/If you spotted something new,\s*send your photos to\s*\S+/gi, "")
    .replace(/The post [\s\S]*? appeared first on [\s\S]*?\.?$/i, "")
    .trim();

  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normSummary = cleaned.toLowerCase().replace(/[^a-z0-9]/g, "");

  if (
    !cleaned ||
    (normTitle &&
      normSummary &&
      normSummary.length <= normTitle.length + 6 &&
      normTitle.includes(normSummary.slice(0, 24)))
  ) {
    const dashParts = title.split(" - ");
    const publisher =
      dashParts.length > 1 ? dashParts[dashParts.length - 1].trim() : sourceName;
    return `Reported by ${publisher} • Filed under ${brand} (${type}). Open the source article for full menu details, rollout dates, and pricing.`;
  }

  const MAX_LEN = 360;
  if (cleaned.length <= MAX_LEN) return cleaned;

  const window = cleaned.slice(0, MAX_LEN);
  const sentenceEnd = Math.max(
    window.lastIndexOf(". "),
    window.lastIndexOf("! "),
    window.lastIndexOf("? ")
  );
  if (sentenceEnd >= 160) {
    return window.slice(0, sentenceEnd + 1).trim();
  }

  const lastSpace = window.lastIndexOf(" ");
  return `${(lastSpace > 120 ? window.slice(0, lastSpace) : window)
    .replace(/[,;:\-–—]+$/, "")
    .trim()}…`;
}

function upgradeWordPressThumbUrl(url = "") {
  if (!url || typeof url !== "string") return url;
  // Upgrade tiny WordPress wp-content/uploads thumbnails (e.g. NOSH -125x125, BevNET -150x150) to full-res originals
  if (/\/wp-content\/uploads\//i.test(url)) {
    return url.replace(/-\d{2,3}x\d{2,3}(\.(?:png|jpe?g|webp))(?=[?#]|$)/i, "$1");
  }
  return url;
}

function isUsableFeedImageUrl(url = "") {
  if (!url || typeof url !== "string") return false;
  const lower = url.toLowerCase();
  if (!lower.startsWith("http://") && !lower.startsWith("https://")) return false;
  if (
    lower.includes("pixel") ||
    lower.includes("1x1") ||
    lower.includes("feeds.feedburner.com") ||
    lower.includes("youtube.com/embed") ||
    lower.includes("youtu.be/") ||
    lower.includes("vimeo.com/") ||
    lower.includes("qsr-logo-light-on-red") ||
    lower.includes("giftcardfraud") ||
    /-\d{2,3}x\d{2,3}\.(?:png|jpe?g|webp)(?:[?#].*)?$/.test(lower) ||
    /\.(?:mp4|webm|m3u8|mov)(?:[?#].*)?$/.test(lower)
  ) {
    return false;
  }
  return true;
}

function extractFirstImage(rawHtml = "") {
  for (const m of rawHtml.matchAll(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["'][^>]*>/gi)) {
    if (/medium=["']video["']/i.test(m[0])) continue;
    const candidate = upgradeWordPressThumbUrl(m[1]);
    if (isUsableFeedImageUrl(candidate)) return candidate;
  }

  for (const m of rawHtml.matchAll(/<enclosure[^>]+url=["']([^"']+)["'][^>]*>/gi)) {
    if (/type=["'](?:video|audio)\//i.test(m[0])) continue;
    const candidate = upgradeWordPressThumbUrl(m[1]);
    if (isUsableFeedImageUrl(candidate)) return candidate;
  }

  const decoded = decodeHtmlEntities(rawHtml);
  for (const m of decoded.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    const candidate = upgradeWordPressThumbUrl(m[1]);
    if (isUsableFeedImageUrl(candidate)) return candidate;
  }
  return null;
}

function matchesBrandEntry(matcher, text, fullContext = text) {
  if (matcher.exclude && matcher.exclude.test(fullContext)) {
    return false;
  }
  return matcher.patterns.some((re) => re.test(text));
}

const NEGATED_BRAND_MENTION_RE =
  /\b(?:not|isn't|aren't|unlike|skip|forget|ditch|instead of|better than|cheaper than|heavier than|tastier than|beats?|tops?|over|rivals?)\s+(?:your\s+|the\s+)?[A-Z0-9][A-Za-z0-9'&-]+(?:\s+[A-Z0-9][A-Za-z0-9'&-]+){0,2}/gi;

export function classifyBrand(rawText) {
  const text = normalizeQuotes(rawText);
  // Prioritize matching in the headline portion first (first ~140 chars) before body mentions
  const headlineSlice = text.slice(0, 150);
  // First pass: strip negated/comparison competitor mentions (e.g. "Not Starbucks, Not Dunkin'")
  const positiveHeadline = headlineSlice.replace(NEGATED_BRAND_MENTION_RE, " ");
  for (const matcher of BRAND_MATCHERS) {
    if (matchesBrandEntry(matcher, positiveHeadline, text)) {
      return { brand: matcher.name, brandSlug: matcher.slug };
    }
  }
  // Second pass: search positive body text (excluding negated headline mentions) before raw headline
  const positiveBody = text.slice(150).replace(NEGATED_BRAND_MENTION_RE, " ");
  if (positiveBody.trim().length > 0) {
    for (const matcher of BRAND_MATCHERS) {
      if (matchesBrandEntry(matcher, positiveBody, text)) {
        return { brand: matcher.name, brandSlug: matcher.slug };
      }
    }
  }
  for (const matcher of BRAND_MATCHERS) {
    if (matchesBrandEntry(matcher, headlineSlice, text)) {
      return { brand: matcher.name, brandSlug: matcher.slug };
    }
  }
  for (const matcher of BRAND_MATCHERS) {
    if (matchesBrandEntry(matcher, text, text)) {
      return { brand: matcher.name, brandSlug: matcher.slug };
    }
  }
  return { brand: "Fast-Food & Snack Desk", brandSlug: "industry-wire" };
}

const CROSSOVER_PARTNER_MATCHERS = [
  { name: "Liquid Death", patterns: [/\bliquid death\b/i] },
  { name: "Peanuts", patterns: [/\bpeanuts\b/i, /\bsnoopy\b/i, /\bcharlie brown\b/i] },
  { name: "Elf on the Shelf", patterns: [/\belf on the shelf\b/i] },
  { name: "Home Alone", patterns: [/\bhome alone\b/i] },
  { name: "Stranger Things", patterns: [/\bstranger things\b/i] },
  { name: "Hello Kitty", patterns: [/\bhello kitty\b/i, /\bsanrio\b/i] },
  { name: "Pokémon", patterns: [/\bpok[eé]mon\b/i] },
  { name: "Minecraft", patterns: [/\bminecraft\b/i] },
  { name: "Wicked", patterns: [/\bwicked\b/i] },
  { name: "SpongeBob", patterns: [/\bspongebob\b/i] },
  { name: "Barbie", patterns: [/\bbarbie\b/i] },
  { name: "Squid Game", patterns: [/\bsquid game\b/i] },
  { name: "Girl Scouts", patterns: [/\bgirl scout/i, /\bthin mint/i, /\bsamoas?\b/i] },
  { name: "Carvel", patterns: [/\bcarvel\b/i] },
  { name: "Biscoff", patterns: [/\bbiscoff\b/i] },
  { name: "Nutella", patterns: [/\bnutella\b/i] },
  { name: "Tajín", patterns: [/\btaj[ií]n\b/i] },
  { name: "Frank's RedHot", patterns: [/\bfrank'?s redhot\b/i] },
  { name: "Hot Ones", patterns: [/\bhot ones\b/i] },
  { name: "Mike's Hot Honey", patterns: [/\bmike'?s hot honey\b/i] },
  { name: "Hidden Valley Ranch", patterns: [/\bhidden valley\b/i] },
  { name: "Baileys", patterns: [/\bbaileys\b/i] },
  { name: "Kahlúa", patterns: [/\bkahl[uú]a\b/i] },
  { name: "Fruity Pebbles", patterns: [/\bfruity pebbles\b/i, /\bcocoa pebbles\b/i] },
  { name: "Lucky Charms", patterns: [/\blucky charms\b/i] },
  { name: "Butterfinger", patterns: [/\bbutterfinger\b/i] },
  { name: "Heath", patterns: [/\bheath bar\b/i] },
  { name: "Grinch", patterns: [/\bgrinch\b/i] },
  { name: "Rudolph", patterns: [/\brudolph\b/i] },
  { name: "Crocs", patterns: [/\bcrocs\b/i] },
  { name: "Fortnite", patterns: [/\bfortnite\b/i] },
  { name: "Marvel", patterns: [/\bmarvel\b/i, /\bdeadpool\b/i, /\bspider-man\b/i] },
  { name: "Star Wars", patterns: [/\bstar wars\b/i] },
  { name: "Disney", patterns: [/\bdisney\b/i] },
];

const NON_CROSSOVER_RE =
  /\b(menu tracker|new products:|new beverages:|and more\b|better than\b|cheaper than\b|heavier than\b|tastier\b|isn't\b|not\s+(?:starbucks|dunkin|mcdonald|wendy|burger king|taco bell|chipotle|costco|aldi|trader joe|kfc|popeyes|subway|domino|pizza hut)|versus\b|\bvs\.?\b|copies\b|dupe\b|knockoff\b|copycat\b|own version of\b|beats?\b|tops?\b|outperforms?\b|outshines?\b|eclipses?\b|crushes?\b|trounces?\b|bests?\b|surpasses?\b|dethrones?\b|wins?\s+over\b|prefers?\b|prefer\b|among\s+(?:boomers|millennials|gen\s*z)|coming for\b|takes aim at\b|going after\b|stock\b|earnings\b|better buy|rivals?\b|roundup|deals on black friday|best fast food|ranking|ranked\b|ranks?\s+no\.?\s*\d|taste test|digital marketing|in-house)\b/i;

// Packaged snack/candy/IP brands that genuinely collaborate with chains as ingredients/toppings
const INGREDIENT_COLLAB_SLUGS = new Set([
  "oreo",
  "reeses",
  "kit-kat",
  "hersheys",
  "snickers",
  "mms",
  "twix",
  "butterfinger",
  "doritos",
  "cheetos",
  "takis",
  "fritos",
  "lays",
  "pringles",
  "cheez-it",
  "chips-ahoy",
  "nutter-butter",
  "pop-tarts",
  "lucky-charms",
  "cinnamon-toast-crunch",
  "frosted-flakes",
  "froot-loops",
  "trolli",
  "sour-patch-kids",
  "nerds",
  "skittles",
  "starburst",
  "life-savers",
  "airheads",
  "swedish-fish",
  "dr-pepper",
  "mountain-dew",
  "coca-cola",
  "pepsi",
  "sprite",
  "fanta",
  "heinz",
  "hidden-valley",
  "franks-redhot",
  "nutella",
  "biscoff",
  "hostess",
  "little-debbie",
  "pillsbury",
  "betty-crocker",
  "goldfish",
  "ritz",
  "kraft-mac-and-cheese",
  "velveeta",
]);

const EXPLICIT_COLLAB_RE =
  /\b(collab|collaboration|crossover|teams? up with|teamed up with|teaming up with|partners? with|in partnership with|mashup|mash-up|co-branded)\b|(?:\s[x×]\s)/i;

export function classifyCrossover(title, primaryBrand = "", primaryBrandSlug = "") {
  const cleanTitle = normalizeQuotes(title || "");
  const headline = cleanTitle.replace(/\s+-\s+[^-]+$/, "").trim();
  if (!headline || NON_CROSSOVER_RE.test(headline)) {
    return { isCrossover: false, crossoverBrands: [], crossoverBrandSlugs: [] };
  }

  const matched = [];
  const matchedSlugs = [];
  const seen = new Set();
  const seenSlugs = new Set();
  let hasPartnerOrIngredientBrand = false;
  const addMatch = (name, slug = "", isPartner = false) => {
    const trimmed = String(name || "").trim();
    if (!trimmed) return;
    if (isPartner || (slug && INGREDIENT_COLLAB_SLUGS.has(slug))) {
      hasPartnerOrIngredientBrand = true;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      matched.push(trimmed);
    }
    if (slug && slug !== "industry-wire" && !seenSlugs.has(slug)) {
      seenSlugs.add(slug);
      matchedSlugs.push(slug);
    }
  };

  for (const b of BRAND_MATCHERS) {
    if (matchesBrandEntry(b, headline, headline)) {
      addMatch(b.name, b.slug, false);
    }
  }
  for (const p of CROSSOVER_PARTNER_MATCHERS) {
    if (p.patterns.some((re) => re.test(headline))) {
      addMatch(p.name, "", true);
    }
  }

  const hasExplicitCollab = EXPLICIT_COLLAB_RE.test(headline);

  if (matched.length >= 2) {
    // Require either an explicit collab signal ("x", "collab", "partners with", "mashup")
    // OR an ingredient/IP partner (e.g., Dunkin' Reese's Cereal, Krispy Kreme Biscoff).
    // Two competing chains/grocers without collab language (e.g., "Subway, Jimmy John's", "Aldi & Trader Joe's")
    // are comparisons/roundups, never true crossovers.
    if (!hasExplicitCollab && !hasPartnerOrIngredientBrand) {
      return { isCrossover: false, crossoverBrands: [], crossoverBrandSlugs: [] };
    }
    // Guard against multi-brand news roundups ("A, B, and C")
    if (matched.length >= 3 && /,/.test(headline) && !hasExplicitCollab) {
      return { isCrossover: false, crossoverBrands: [], crossoverBrandSlugs: [] };
    }
    // Keep primary brand first when present
    if (primaryBrand) {
      const idx = matched.findIndex((m) => m.toLowerCase() === primaryBrand.toLowerCase());
      if (idx > 0) {
        const [first] = matched.splice(idx, 1);
        matched.unshift(first);
      }
    }
    if (primaryBrandSlug && primaryBrandSlug !== "industry-wire" && !seenSlugs.has(primaryBrandSlug)) {
      matchedSlugs.unshift(primaryBrandSlug);
    }
    return {
      isCrossover: true,
      crossoverBrands: matched.slice(0, 3),
      crossoverBrandSlugs: matchedSlugs,
    };
  }

  if (hasExplicitCollab && matched.length >= 1) {
    const partnerMatch = headline.match(
      /(?:in partnership with|partners? with|teams? up with|teamed up with|teaming up with)\s+([A-Z][A-Za-z0-9&'\-\s]{1,32}?)(?:\s+(?:for|to|on|with|in|at)\b|[.,!?:;]|$)/i
    );
    if (partnerMatch?.[1]) {
      addMatch(partnerMatch[1], "", true);
    }
    if (primaryBrandSlug && primaryBrandSlug !== "industry-wire" && !seenSlugs.has(primaryBrandSlug)) {
      matchedSlugs.unshift(primaryBrandSlug);
    }
    return {
      isCrossover: true,
      crossoverBrands: matched.slice(0, 3),
      crossoverBrandSlugs: matchedSlugs,
    };
  }

  return { isCrossover: false, crossoverBrands: [], crossoverBrandSlugs: [] };
}

function classifyType(title, categoriesText = "") {
  const combined = normalizeQuotes(`${title} ${categoriesText}`);
  if (/\breview\b|\btaste test\b|\bwe tried\b|\bspotted\b|\branked\b/i.test(combined)) {
    return "Review";
  }
  if (/\bdeal\b|\bbogo\b|\bfree\b|\$\d+|\bpromo\b|\bdiscount\b|\bvalue meal\b|\bblack friday\b|\bgiveaway\b/i.test(combined)) {
    return "Deal";
  }
  if (/\blimited[\s-]time\b|\blto\b|\bseasonal\b|\bholiday\b|\breturns\b|\bdebuts\b|\blaunches\b|\bnew menu\b|\barrives\b|\bunveils\b|\bintroduces\b|\brolls out\b/i.test(combined)) {
    return "Limited-Time Offer";
  }
  return "News";
}

export function classifyCategory(rawText) {
  const text = normalizeQuotes(rawText);
  if (/\bihop\b|\bdenny'?s\b|\bfirst watch\b|\beinstein bros\b|\bsizzli\b|\bpancake|\bwaffle|\bfrench toast\b|\bomelette\b|\bcrepe|\bbreakfast\b|\bhash brown|\bbagel\b/i.test(text)) {
    return "Breakfast & Diners";
  }
  if (/\bpizza\b|\blittle caesars\b|\bpapa john|\bpapa murphy|\bdomino'?s\b|\bmarco'?s\b|\bhungry howie|\bfazoli|\bpasta\b|\bbreadstick|\bpizzoli\b|\bcalzone\b/i.test(text)) {
    return "Pizza & Italian";
  }
  if (/\btaco\b|\bburrito\b|\bchalupa\b|\bquesadilla\b|\bnacho|\bcantina\b|\bmexican\b|\bchipotle\b|\bqdoba\b|\bmoe'?s\b|\bbirria\b/i.test(text)) {
    return "Tacos & Burritos";
  }
  if (/\bchicken\b|\bwing|\bnugget|\btender|\bmccrispy\b|\bkfc\b|\bpopeyes\b|\bfil-a\b|\bzaxby|\bbojangles\b|\bjollibee\b/i.test(text)) {
    return "Chicken & Wings";
  }
  if (/\bburger\b|\bwhopper\b|\bsandwich\b|\bhoagie|\bbrisket\b|\bslider|\bmelt\b|\bsub\b|\bwendy|\bwhataburger|\bculver|\bcheckers|\bwhite castle|\bportillo|\bwienerschnitzel|\bhot dog\b|\bwawa\b|\bsheetz\b/i.test(text)) {
    return "Burgers & Sandwiches";
  }
  if (/\bchip|\bdoritos\b|\bcheetos\b|\btakis\b|\bpringles\b|\bbeaver nuggets\b|\blay'?s\b|\bcrisp|\bpretzel|\bauntie anne|\bpopcorn|\bcheez-it|\bcracker|\bsnack mix\b/i.test(text)) {
    return "Chips & Crisps";
  }
  if (/\bcoffee\b|\blatte\b|\bespresso\b|\bcold brew\b|\bcold foam\b|\bstarbucks\b|\bdunkin|\bdutch bros|\b7 brew|\bswig\b|\bmountain dew\b|\bmtn dew\b|\bdr pepper\b|\bcoca-cola\b|\bpepsi\b|\bsmoothie|\bdrink\b|\bsoda\b|\btea\b|\brefresh|\blemonade\b/i.test(text)) {
    return "Coffee & Drinks";
  }
  if (/\bcookie\b|\bcrumbl\b|\boreo\b|\bchips ahoy|\breese'?s\b|\bhershey'?s\b|\bm&m'?s\b|\bparis baguette\b|\bdonut\b|\bdoughnut\b|\bkrispy kreme\b|\bcinnabon\b|\bcake\b|\bchocolate\b|\bcandy\b|\bfudge\b|\bice cream\b|\bbaskin-robbins\b|\bcold stone\b|\bblizzard\b|\bfrosty\b|\bshake\b|\bsweet|\bbakery|\bpastry/i.test(text)) {
    return "Cookies & Sweets";
  }
  return "Frozen & Grocery";
}

function extractXmlTag(block, tag) {
  const regex = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
  const match = block.match(regex);
  return match ? match[1].trim() : "";
}

// Age cutoff is defined at top of file (MAX_ITEM_AGE_MS = 365 days)

function parseRssOrAtom(xml, source) {
  const items = [];
  const itemBlocks =
    xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const nowMs = Date.now();

  for (const block of itemBlocks.slice(0, 24)) {
    const rawTitle = extractXmlTag(block, "title");
    const title = stripHtml(rawTitle);
    if (!title) continue;

    let link = extractXmlTag(block, "link");
    if (!link) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch?.[1]) link = hrefMatch[1];
    }
    link = stripHtml(link);

    const pubDateRaw =
      extractXmlTag(block, "pubDate") ||
      extractXmlTag(block, "published") ||
      extractXmlTag(block, "updated") ||
      extractXmlTag(block, "dc:date");

    const parsedDate = pubDateRaw ? new Date(pubDateRaw) : new Date();
    const validDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    if (nowMs - validDate.getTime() > MAX_ITEM_AGE_MS) continue;

    const descriptionRaw =
      extractXmlTag(block, "content:encoded") ||
      extractXmlTag(block, "content") ||
      extractXmlTag(block, "description") ||
      extractXmlTag(block, "summary");

    const categoryMatches = [
      ...block.matchAll(/<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi),
    ].map((m) => stripHtml(m[1]));

    const cleanSummary = stripHtml(descriptionRaw);
    if (isNoiseItem(title, cleanSummary, source, link, validDate)) continue;

    const combinedText = `${title} ${cleanSummary.slice(0, 360)} ${categoryMatches.join(" ")}`;
    const { brand, brandSlug } = classifyBrand(combinedText);
    if (source.requireBrandMatch && brandSlug === "industry-wire") continue;

    const category = classifyCategory(combinedText);
    const type = classifyType(title, categoryMatches.join(" "));
    const { isCrossover, crossoverBrands, crossoverBrandSlugs } = classifyCrossover(
      title,
      brand,
      brandSlug
    );
    const excerpt = buildSmartSummary(cleanSummary, title, source.name, brand, type);
    const extractedImg = extractFirstImage(block) || extractFirstImage(descriptionRaw);
    const cleanImg = extractedImg ? decodeHtmlEntities(extractedImg) : null;
    const baseTags = categoryMatches.filter(Boolean).slice(0, 4);
    const tags = isCrossover ? [...baseTags, "Brand Crossover"] : baseTags;

    items.push({
      id: makeItemId(source.id, link || title),
      title,
      url: link || source.homepage,
      sourceId: source.id,
      sourceName: source.name,
      sourceBadgeColor: source.badgeColor,
      publishedAt: validDate.toISOString(),
      publishedFormatted: validDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      brand,
      brandSlug,
      type,
      category,
      excerpt,
      image: cleanImg || null,
      tags,
      ...(isCrossover
        ? { isCrossover: true, crossoverBrands, crossoverBrandSlugs }
        : {}),
    });
  }

  return items;
}

function parseBloggerJson(data, source) {
  const entries = data?.feed?.entry || [];
  const items = [];
  for (const entry of entries.slice(0, 22)) {
    const title = stripHtml(entry?.title?.$t || "Untitled Dispatch");
    const altLink =
      (entry?.link || []).find((l) => l.rel === "alternate")?.href || source.homepage;
    const publishedRaw = entry?.published?.$t || entry?.updated?.$t;
    const validDate = publishedRaw ? new Date(publishedRaw) : new Date();
    const rawHtml = entry?.content?.$t || entry?.summary?.$t || "";
    const cleanText = stripHtml(rawHtml);
    if (isNoiseItem(title, cleanText, source, altLink, validDate)) continue;

    const categories = (entry?.category || []).map((c) => c.term).filter(Boolean);

    const combinedText = `${title} ${cleanText.slice(0, 360)} ${categories.join(" ")}`;
    const { brand, brandSlug } = classifyBrand(combinedText);
    const category = classifyCategory(combinedText);
    const type = classifyType(title, categories.join(" "));
    const { isCrossover, crossoverBrands, crossoverBrandSlugs } = classifyCrossover(
      title,
      brand,
      brandSlug
    );
    const excerpt = buildSmartSummary(cleanText, title, source.name, brand, type);
    const baseTags = categories.slice(0, 4);
    const tags = isCrossover ? [...baseTags, "Brand Crossover"] : baseTags;

    let thumb = entry?.media$thumbnail?.url || extractFirstImage(rawHtml);
    if (thumb && /\/s72(?:-[^/]+)?\//.test(thumb)) {
      thumb = thumb.replace(/\/s72(?:-[^/]+)?\//, "/w800-h500-p-k-no-nu/");
    }

    items.push({
      id: makeItemId(source.id, altLink || title),
      title,
      url: altLink,
      sourceId: source.id,
      sourceName: source.name,
      sourceBadgeColor: source.badgeColor,
      publishedAt: validDate.toISOString(),
      publishedFormatted: validDate.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      brand,
      brandSlug,
      type,
      category,
      excerpt,
      image: thumb ? decodeHtmlEntities(thumb) : null,
      tags,
      ...(isCrossover
        ? { isCrossover: true, crossoverBrands, crossoverBrandSlugs }
        : {}),
    });
  }
  return items;
}

async function fetchSingleSource(source, previousPayload) {
  const isGoogleNews = source.url.includes("news.google.com");
  const maxAttempts = isGoogleNews ? 2 : 1;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(source.url, {
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) BrandBite-FeedSynthesizerBot/1.1",
          Accept:
            "application/rss+xml, application/xml, application/json, text/xml, */*",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      let parsed = [];
      if (source.kind === "blogger-json") {
        parsed = parseBloggerJson(JSON.parse(text), source);
      } else {
        parsed = parseRssOrAtom(text, source);
      }
      return {
        items: parsed,
        status: {
          id: source.id,
          name: source.name,
          url: source.url,
          homepage: source.homepage,
          status: "ok",
          count: parsed.length,
        },
      };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 900));
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  const fallbackItems = (previousPayload?.items || []).filter(
    (item) =>
      item.sourceId === source.id &&
      !isNoiseItem(item.title, item.excerpt, source, item.url, new Date(item.publishedAt))
  );
  return {
    items: fallbackItems,
    status: {
      id: source.id,
      name: source.name,
      url: source.url,
      homepage: source.homepage,
      status: fallbackItems.length > 0 ? "ok" : "error",
      error: lastErr instanceof Error ? lastErr.message : String(lastErr),
      count: fallbackItems.length,
    },
  };
}

export async function syncAllFeeds({ skipWriteIfUnchanged = false } = {}) {
  const allItems = [];

  let previousPayload = null;
  try {
    const rawPrev = await fs.readFile(OUTPUT_PATH, "utf8");
    previousPayload = JSON.parse(rawPrev);
  } catch {
    previousPayload = null;
  }

  // Fetch direct publisher feeds in parallel; stagger Google News RSS sequentially to avoid 429/503 throttling
  const directSources = FEED_SOURCES.filter((s) => !s.url.includes("news.google.com"));
  const googleNewsSources = FEED_SOURCES.filter((s) => s.url.includes("news.google.com"));

  const [directResults, googleResults] = await Promise.all([
    Promise.all(directSources.map((s) => fetchSingleSource(s, previousPayload))),
    (async () => {
      const out = [];
      for (let i = 0; i < googleNewsSources.length; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, 350));
        out.push(await fetchSingleSource(googleNewsSources[i], previousPayload));
      }
      return out;
    })(),
  ]);

  const resultById = new Map();
  for (const r of [...directResults, ...googleResults]) {
    resultById.set(r.status.id, r);
  }
  const results = FEED_SOURCES.map((s) => resultById.get(s.id));

  const sourceStatuses = results.map((r) => r.status);
  const sourceById = new Map(FEED_SOURCES.map((s) => [s.id, s]));
  for (const r of results) {
    allItems.push(...r.items);
  }

  // Merge previously synced items so articles don't disappear the moment they roll off RSS
  const matcherBySlug = new Map(BRAND_MATCHERS.map((m) => [m.slug, m]));
  if (Array.isArray(previousPayload?.items)) {
    for (let prevItem of previousPayload.items) {
      if (!prevItem?.title || !prevItem?.publishedAt) continue;
      const src = sourceById.get(prevItem.sourceId) || {};
      if (isNoiseItem(prevItem.title, prevItem.excerpt || "", src, prevItem.url, new Date(prevItem.publishedAt))) continue;
      const assignedMatcher = matcherBySlug.get(prevItem.brandSlug);
      if (
        assignedMatcher?.exclude &&
        assignedMatcher.exclude.test(
          normalizeQuotes(`${prevItem.title} ${(prevItem.excerpt || "").slice(0, 360)}`)
        )
      ) {
        const recheck = classifyBrand(`${prevItem.title} ${(prevItem.excerpt || "").slice(0, 360)}`);
        if (src.requireBrandMatch && recheck.brandSlug === "industry-wire") continue;
        prevItem = { ...prevItem, brand: recheck.brand, brandSlug: recheck.brandSlug };
      }
      allItems.push(prevItem);
    }
  }

  const normalizeTitleKey = (title = "") =>
    String(title)
      .toLowerCase()
      .replace(/\s+-\s+[^-]+$/, "")
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 60);

  // Prefer items with a cover photo and direct publisher URL when deduplicating matching stories
  const itemVisualPriority = (item) => {
    const hasImg = item?.image ? 2 : 0;
    const isDirect =
      item?.url && !String(item.url).includes("news.google.com") ? 1 : 0;
    return hasImg + isDirect;
  };

  const dedupedById = new Map();
  const dedupedByTitle = new Map();
  const deduped = [];
  for (const item of allItems) {
    const norm = normalizeTitleKey(item.title);
    if (!norm) continue;
    const existingIdx =
      (item.id && dedupedById.has(item.id) ? dedupedById.get(item.id) : undefined) ??
      dedupedByTitle.get(norm);
    if (existingIdx !== undefined) {
      const existing = deduped[existingIdx];
      if (itemVisualPriority(item) > itemVisualPriority(existing)) {
        deduped[existingIdx] = item;
        if (item.id) dedupedById.set(item.id, existingIdx);
        dedupedByTitle.set(norm, existingIdx);
      }
      continue;
    }
    const idx = deduped.length;
    if (item.id) dedupedById.set(item.id, idx);
    dedupedByTitle.set(norm, idx);
    deduped.push(item);
  }

  deduped.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const nowMs = Date.now();
  const liveCandidates = [];
  const rolledToArchive = [];

  for (const item of deduped) {
    const ts = Date.parse(item.publishedAt || "");
    const ageMs = Number.isFinite(ts) ? Math.max(0, nowMs - ts) : 0;
    if (ageMs <= MAX_ITEM_AGE_MS && liveCandidates.length < MAX_LIVE_ITEMS) {
      liveCandidates.push(item);
    } else if (ageMs <= ARCHIVE_MAX_AGE_MS) {
      rolledToArchive.push(item);
    }
  }

const SKIP_OG_HTML_HOSTS = ["qsrmagazine.com", "nosh.com", "bevnet.com"];

async function fetchOgImage(url) {
  if (!url || !url.startsWith("http") || url.includes("news.google.com")) {
    return null;
  }
  const lowerUrl = url.toLowerCase();
  if (SKIP_OG_HTML_HOSTS.some((host) => lowerUrl.includes(host))) {
    return null;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 180000);
    const metaPatterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
      /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
      /<link[^>]+href=["']([^"']+)["'][^>]+rel=["']image_src["']/i,
      /"image"\s*:\s*\{\s*"@type"\s*:\s*"ImageObject"[^}]*"url"\s*:\s*"(https?:[^"]+)"/i,
      /"image"\s*:\s*"(https?:[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i,
    ];
    for (const re of metaPatterns) {
      const m = html.match(re);
      if (m?.[1]) {
        const candidate = upgradeWordPressThumbUrl(decodeHtmlEntities(m[1].trim()));
        if (isUsableFeedImageUrl(candidate)) return candidate;
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function enrichMissingDirectImages(items, previousItems = [], maxFetch = 60) {
  const prevImgById = new Map();
  for (const p of previousItems || []) {
    if (p?.id && p?.image) prevImgById.set(p.id, p.image);
  }

  const toFetch = [];
  for (const item of items) {
    if (item.image) continue;
    const cached = prevImgById.get(item.id);
    if (cached && isUsableFeedImageUrl(cached)) {
      item.image = cached;
      continue;
    }
    const lowerUrl = String(item.url || "").toLowerCase();
    if (
      toFetch.length < maxFetch &&
      item.url &&
      item.url.startsWith("http") &&
      !lowerUrl.includes("news.google.com") &&
      !SKIP_OG_HTML_HOSTS.some((host) => lowerUrl.includes(host))
    ) {
      toFetch.push(item);
    }
  }

  let enriched = 0;
  const BATCH = 6;
  for (let i = 0; i < toFetch.length; i += BATCH) {
    const slice = toFetch.slice(i, i + BATCH);
    const results = await Promise.all(slice.map((item) => fetchOgImage(item.url)));
    results.forEach((img, idx) => {
      if (img) {
        slice[idx].image = img;
        enriched++;
      }
    });
  }
  return enriched;
}

  const finalItems = liveCandidates;
  await enrichMissingDirectImages(finalItems, previousPayload?.items || [], 60);

  // Maintain multi-year archive at public/archive-feed.json (loaded on demand, zero homepage bloat)
  let previousArchive = null;
  try {
    previousArchive = JSON.parse(await fs.readFile(ARCHIVE_PATH, "utf8"));
  } catch {
    previousArchive = null;
  }

  const liveIdSet = new Set(finalItems.map((i) => i.id).filter(Boolean));
  const liveTitleSet = new Set(finalItems.map((i) => normalizeTitleKey(i.title)));
  const archivePool = [
    ...rolledToArchive,
    ...(Array.isArray(previousArchive?.items) ? previousArchive.items : []),
  ];
  const archiveSeenIds = new Set();
  const archiveSeenTitles = new Set();
  const finalArchiveItems = [];

  for (const item of archivePool) {
    if (!item?.title || !item?.publishedAt) continue;
    const ts = Date.parse(item.publishedAt);
    if (Number.isFinite(ts) && nowMs - ts > ARCHIVE_MAX_AGE_MS) continue;
    const norm = normalizeTitleKey(item.title);
    if (!norm || liveTitleSet.has(norm) || (item.id && liveIdSet.has(item.id))) continue;
    if (archiveSeenTitles.has(norm) || (item.id && archiveSeenIds.has(item.id))) continue;
    if (item.id) archiveSeenIds.add(item.id);
    archiveSeenTitles.add(norm);
    finalArchiveItems.push(item);
  }
  finalArchiveItems.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const trimmedArchive = finalArchiveItems.slice(0, MAX_ARCHIVE_ITEMS);

  const liveUnchanged =
    previousPayload &&
    JSON.stringify(previousPayload.items) === JSON.stringify(finalItems);
  const archiveUnchanged =
    previousArchive &&
    JSON.stringify(previousArchive.items) === JSON.stringify(trimmedArchive);

  if (skipWriteIfUnchanged && liveUnchanged && archiveUnchanged) {
    return { ...previousPayload, unchanged: true };
  }

  const syncedAt = new Date().toISOString();
  const payload = {
    lastSyncedAt: syncedAt,
    totalItems: finalItems.length,
    archivedItems: trimmedArchive.length,
    liveRunwayDays: LIVE_RUNWAY_DAYS,
    sources: sourceStatuses,
    items: finalItems,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2), "utf8");

  if (!archiveUnchanged || !previousArchive) {
    const archivePayload = {
      lastUpdatedAt: syncedAt,
      retentionDays: ARCHIVE_RETENTION_DAYS,
      totalArchived: trimmedArchive.length,
      items: trimmedArchive,
    };
    await fs.mkdir(path.dirname(ARCHIVE_PATH), { recursive: true });
    await fs.writeFile(ARCHIVE_PATH, JSON.stringify(archivePayload, null, 2), "utf8");
  }

  return payload;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const skipWriteIfUnchanged = process.argv.includes("--if-changed");
  syncAllFeeds({ skipWriteIfUnchanged })
    .then((payload) => {
      if (payload.unchanged) {
        console.log("Feed items unchanged; skipped writing live-feed.json.");
        return;
      }
      console.log(
        `Synced ${payload.items.length} live items (${payload.totalItems} unique) across ${payload.sources.length} sources.`
      );
      for (const s of payload.sources) {
        console.log(
          ` - ${s.name}: ${s.status} (${s.count} items)${s.error ? ` [${s.error}]` : ""}`
        );
      }
    })
    .catch((err) => {
      console.error("Failed to sync feeds:", err);
      process.exit(1);
    });
}
