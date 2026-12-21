import autoOriginalsJson from "./auto-originals.json";

export type ArticleType =
  | "Review"
  | "News"
  | "Limited-Time Offer"
  | "Deal"
  | "Brand Stunt";

export interface ReviewSpec {
  rating: number; // out of 10
  verdict: "Must Buy" | "Worth Trying" | "Solid Pick" | "Mixed Bag" | "Skip It";
  pricePaid: string;
  availability: string;
  pros: string[];
  cons: string[];
}

export type FoodCategory =
  | "Burgers & Sandwiches"
  | "Chicken & Wings"
  | "Tacos & Burritos"
  | "Pizza & Italian"
  | "Breakfast & Diners"
  | "Coffee & Drinks"
  | "Cookies & Sweets"
  | "Chips & Crisps"
  | "Frozen & Grocery";

export interface PromoCodeEntry {
  code: string;
  label?: string;
}

export interface ArticleQuickFacts {
  launchDate?: string;
  endDate?: string;
  price?: string;
  promoCode?: string;
  promoCodes?: PromoCodeEntry[];
  whereToGet?: string;
  dietaryNote?: string;
}

export interface ArticleSection {
  heading: string;
  style?: "list" | "try-skip";
  items?: string[];
  tryItems?: string[];
  skipItems?: string[];
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  seoTitle?: string;
  seoDescription?: string;
  subtitle: string;
  type: ArticleType;
  brand: string;
  brandSlug: string;
  category: FoodCategory;
  publishedAt: string;
  publishedTimestamp?: string;
  publishedDateFormatted: string;
  author: string;
  image: string | null;
  imageAlt: string;
  excerpt: string;
  tags: string[];
  isFeatured?: boolean;
  isCrossover?: boolean;
  crossoverBrands?: string[];
  crossoverBrandSlugs?: string[];
  ltoEndDate?: string;
  dealCode?: string;
  tldr?: string;
  quickFacts?: ArticleQuickFacts;
  sections?: ArticleSection[];
  review?: ReviewSpec;
  gallery?: { src: string; alt: string; caption?: string }[];
  body: string[];
}

export interface BrandInfo {
  name: string;
  slug: string;
  letter: string;
  segment:
    | "Fast Food"
    | "Casual & Diner"
    | "Coffee & Bakery"
    | "Packaged Snacks"
    | "Grocery";
  headquarters: string;
  signatureItem: string;
  description: string;
  accentColor: string;
}

export const BRANDS: BrandInfo[] = [
  {
    "name": "7 Brew Drive-Thru Coffee",
    "slug": "7-brew",
    "letter": "0-9",
    "segment": "Coffee & Bakery",
    "headquarters": "Fayetteville, AR",
    "signatureItem": "Blondie Espresso, 7 Energy & Seasonal Fizzes",
    "description": "High-speed drive-thru beverage stand famous for secret-menu flavor combinations, infused 7 Energy cans, and seasonal cold foam drops.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Aldi",
    "slug": "aldi",
    "letter": "A",
    "segment": "Grocery",
    "headquarters": "Batavia, IL",
    "signatureItem": "Aldi Finds, Clancy's Chips & Specially Selected Treats",
    "description": "Cult-favorite grocer dropping weekly Wednesday Aldi Finds across limited-batch cookies, seasonal dips, frozen appetizers, and Clancy's snack dupes.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Applebee's",
    "slug": "applebees",
    "letter": "A",
    "segment": "Casual & Diner",
    "headquarters": "Glendale, CA",
    "signatureItem": "Boneless Wings, Riblets & Mucho Cocktails",
    "description": "Neighborhood grill rolling out all-you-can-eat wing and riblet promotions, seasonal wing glazes, and holiday Dollarita/Mucho sips.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Arby's",
    "slug": "arbys",
    "letter": "A",
    "segment": "Fast Food",
    "headquarters": "Sandy Springs, GA",
    "signatureItem": "Smokehouse Brisket & Curly Fries",
    "description": "Known for slow-roasted beef, curly fries, Jamocha shakes, Potato Cakes, and rotating limited-time Wagyu and prime rib sandwiches.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Auntie Anne's",
    "slug": "auntie-annes",
    "letter": "A",
    "segment": "Coffee & Bakery",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Cinnamon Sugar Pretzel Nuggets & Lemonade Mixers",
    "description": "Mall and travel-plaza pretzel icon dropping sweet and spicy stuffed pretzel nuggets, Oreo toppings, and fruity lemonade refreshers.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Baskin-Robbins",
    "slug": "baskin-robbins",
    "letter": "B",
    "segment": "Coffee & Bakery",
    "headquarters": "Canton, MA",
    "signatureItem": "Flavor of the Month & Ice Cream Cakes",
    "description": "Classic 31-flavor scoop shop unveiling a brand-new Flavor of the Month every single month alongside holiday ice cream cakes and sundaes.",
    "accentColor": "#db2777"
  },
  {
    "name": "Ben & Jerry's",
    "slug": "ben-and-jerrys",
    "letter": "B",
    "segment": "Packaged Snacks",
    "headquarters": "South Burlington, VT",
    "signatureItem": "Topped & Core Pint Lineup",
    "description": "Super-premium ice cream pints famous for dense mix-ins, ganache-topped layers, and seasonal limited batches.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Blaze Pizza",
    "slug": "blaze-pizza",
    "letter": "B",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Fast-Fire'd Artisanal Pizzas & Cheesy Bread",
    "description": "Build-your-own fast-casual pizzeria launching spicy hot-honey drizzles, cauliflower/keto crusts, and Pi Day $3.14 pizza events.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Bojangles",
    "slug": "bojangles",
    "letter": "B",
    "segment": "Fast Food",
    "headquarters": "Charlotte, NC",
    "signatureItem": "Cajun Filet Biscuit & Bo-Berry Desserts",
    "description": "Southern chicken-and-biscuits chain beloved for scratch buttermilk biscuits, Bo-Berry cobblers and cookies, and Pork Chop Griller returns.",
    "accentColor": "#d97706"
  },
  {
    "name": "Buc-ee's",
    "slug": "bucees",
    "letter": "B",
    "segment": "Casual & Diner",
    "headquarters": "Lake Jackson, TX",
    "signatureItem": "Sliced Smoked Brisket Sandwiches, Beaver Nuggets & Fudge",
    "description": "Texas-born travel center phenomenon famous for fresh-chopped brisket on the board, sweet corn-puff Beaver Nuggets, kolaches, and seasonal fudge flavors.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Buffalo Wild Wings",
    "slug": "buffalo-wild-wings",
    "letter": "B",
    "segment": "Casual & Diner",
    "headquarters": "Atlanta, GA",
    "signatureItem": "26+ Wing Sauces, Dry Rubs & B-Dubs GO",
    "description": "Sports-bar wing leader constantly rotating limited-edition sauces (Hot Honey, Bourbon, Doritos) and BOGO wing nights.",
    "accentColor": "#ca8a04"
  },
  {
    "name": "Burger King",
    "slug": "burger-king",
    "letter": "B",
    "segment": "Fast Food",
    "headquarters": "Miami, FL",
    "signatureItem": "Flame-Broiled Whopper Melts & Chicken Fries",
    "description": "Home of the Whopper, Chicken Fries, colorful movie-collab buns, and frequent international-inspired limited-time burger builds.",
    "accentColor": "#d97706"
  },
  {
    "name": "Captain D's",
    "slug": "captain-ds",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Nashville, TN",
    "signatureItem": "Batter-Dipped Fish, Lobster Rolls & Funnel Cake Stix",
    "description": "Fast-food seafood staple known for seasonal Lobster Rolls, Giant Fish Sandwiches, Coconut Shrimp, and sweet Funnel Cake Stix.",
    "accentColor": "#0369a1"
  },
  {
    "name": "Caribou Coffee",
    "slug": "caribou-coffee",
    "letter": "C",
    "segment": "Coffee & Bakery",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Crafted Press, Campfire Mocha & Waffle Sandwiches",
    "description": "Midwest coffeehouse favorite serving real melted-chocolate mochas, Iced Crafted Press coffees, and seasonal maple/pumpkin espresso drinks.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Carl's Jr.",
    "slug": "carls-jr",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Franklin, TN",
    "signatureItem": "Western Bacon Cheeseburger & El Diablo",
    "description": "West Coast charbroiled burger chain famous for over-the-top onion-ring burgers, jalapeno popper builds, and late-night munchie packs.",
    "accentColor": "#d97706"
  },
  {
    "name": "CAVA",
    "slug": "cava",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Washington, DC",
    "signatureItem": "Harissa Honey Chicken Bowls & Flavored Pita Chips",
    "description": "Mediterranean fast-casual sensation drawing massive lines for Grilled Steak bowls, crazy feta dips, and seasoned pita chip drops.",
    "accentColor": "#b45309"
  },
  {
    "name": "Checkers & Rally's",
    "slug": "checkers-rallys",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Tampa, FL",
    "signatureItem": "Famous Seasoned Fries, Big Buford & Funnel Cake Fries",
    "description": "Double drive-thru burger stand rolling out fry-seasoned chicken tenders, Mother Cruncher sandwiches, and indulgent Funnel Cake Fries.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Cheetos",
    "slug": "cheetos",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Flamin' Hot Crunchy, Puffs & Limited-Edition Shapes",
    "description": "Frito-Lay cheese-snack icon rolling out Flamin' Hot mashups, Buffalo and Pickle flavor drops, Pretzel Cheetos, and fast-food chain menu crossovers.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Chick-fil-A",
    "slug": "chick-fil-a",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "College Park, GA",
    "signatureItem": "Honey Pepper Pimento Sandwich & Seasonal Shakes",
    "description": "Beloved for pressure-cooked chicken sandwiches, waffle fries, Peach and Peppermint milkshakes, and seasonal frosted lemonades.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Chili's",
    "slug": "chilis",
    "letter": "C",
    "segment": "Casual & Diner",
    "headquarters": "Dallas, TX",
    "signatureItem": "Triple Dipper, Big Smasher & Margarita of the Month",
    "description": "Casual-dining powerhouse dominating food social media with Nashville Hot Mozzarella Sticks, the Big Smasher burger, and monthly margaritas.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Chipotle",
    "slug": "chipotle",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Newport Beach, CA",
    "signatureItem": "Chicken al Pastor, Smoked Brisket & Burrito Bowls",
    "description": "Fast-casual Mexican leader whose limited-time protein launches (Smoked Brisket, Carne Asada, Chicken al Pastor) spark nationwide hype.",
    "accentColor": "#78350f"
  },
  {
    "name": "Chips Ahoy!",
    "slug": "chips-ahoy",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Chewy, Chunky & Candy-Loaded Limited Editions",
    "description": "Nabisco chocolate-chip cookie staple constantly releasing Hershey's, Reese's, M&M's, and caramel-drizzled mini and chewy limited-edition packs.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Church's Texas Chicken",
    "slug": "churchs-chicken",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Honey-Butter Biscuits & Smokehouse Fried Chicken",
    "description": "Bold Southern fried chicken chain releasing smoky bourbon-glazed chicken, spicy jalapeno bombers, and fruit cobblers.",
    "accentColor": "#b45309"
  },
  {
    "name": "Cinnabon",
    "slug": "cinnabon",
    "letter": "C",
    "segment": "Coffee & Bakery",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Classic Makara Cinnamon Rolls & Churro Swirls",
    "description": "World-famous bakery behind warm frosted cinnamon rolls, Cookie BonBites, Biscoff/Oreo Chillattas, and fast-food dessert collaborations.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Cold Stone Creamery",
    "slug": "cold-stone",
    "letter": "C",
    "segment": "Coffee & Bakery",
    "headquarters": "Scottsdale, AZ",
    "signatureItem": "Granite-Slab Mix-In Ice Cream Creations",
    "description": "Super-premium scoop shop known for movie, Nintendo, and cookie-butter limited-time Creations folded on a frozen granite stone.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Costco",
    "slug": "costco",
    "letter": "C",
    "segment": "Grocery",
    "headquarters": "Issaquah, WA",
    "signatureItem": "Food Court Double Chunk Cookie, Chicken Bake & Bakery Drops",
    "description": "Warehouse giant whose $1.50 hot dog combo, new Food Court sandwiches/cookies, and giant Kirkland Signature bakery desserts spark instant nationwide buzz.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Cracker Barrel",
    "slug": "cracker-barrel",
    "letter": "C",
    "segment": "Casual & Diner",
    "headquarters": "Lebanon, TN",
    "signatureItem": "Hashbrown Casserole, Biscuits & Seasonal Pies",
    "description": "Country-store diner serving seasonal stuffed cheesecake pancakes, Cinnamon Roll Pie, and holiday fried-turkey platters.",
    "accentColor": "#92400e"
  },
  {
    "name": "Crumbl",
    "slug": "crumbl",
    "letter": "C",
    "segment": "Coffee & Bakery",
    "headquarters": "Lindon, UT",
    "signatureItem": "Weekly Rotating Pink-Box Cookies & Cakes",
    "description": "America's fastest-moving rotating dessert shop, dropping an entirely new lineup of oversized gourmet cookies, tres leches, and pies every Monday.",
    "accentColor": "#ec4899"
  },
  {
    "name": "Culver's",
    "slug": "culvers",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Prairie du Sac, WI",
    "signatureItem": "ButterBurgers, CurderBurger & Fresh Frozen Custard",
    "description": "Midwest favorite celebrated for seared-to-order ButterBurgers, Wisconsin cheese curds, CurderBurger drops, and Pretzel Haus Pub Burgers.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Dairy Queen",
    "slug": "dairy-queen",
    "letter": "D",
    "segment": "Fast Food",
    "headquarters": "Bloomington, MN",
    "signatureItem": "Blizzard of the Month & Signature Stackburgers",
    "description": "Soft-serve and burger icon releasing seasonal Summer and Fall Blizzard menus, Dipped Cones, and sauced chicken strip baskets.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Dave's Hot Chicken",
    "slug": "daves-hot-chicken",
    "letter": "D",
    "segment": "Fast Food",
    "headquarters": "Pasadena, CA",
    "signatureItem": "Nashville-Style Hot Chicken Sliders, Tenders & Bites",
    "description": "Rapidly expanding hot-chicken sensation serving Reaper-level spiced sliders, Dave's Bites, loaded fries, and slushers.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Del Taco",
    "slug": "del-taco",
    "letter": "D",
    "segment": "Fast Food",
    "headquarters": "Lake Forest, CA",
    "signatureItem": "Birria Ramen, Epic Burritos & Crinkle-Cut Fries",
    "description": "West Coast Mexican-and-burger drive-thru famous for birria ramen, crispy jumbo shrimp tacos, stuffed quesadilla tacos, and mini shakes.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Denny's",
    "slug": "dennys",
    "letter": "D",
    "segment": "Casual & Diner",
    "headquarters": "Spartanburg, SC",
    "signatureItem": "Grand Slams, Stuffed Pancakes & Pop-Culture Collabs",
    "description": "24/7 diner rolling out movie and gaming collab menus, Cinnamon Roll Pancakes, brisket melts, and value Everyday Slam bundles.",
    "accentColor": "#d97706"
  },
  {
    "name": "Domino's",
    "slug": "dominos",
    "letter": "D",
    "segment": "Fast Food",
    "headquarters": "Ann Arbor, MI",
    "signatureItem": "New York Style Crust, Loaded Tots & Lava Cakes",
    "description": "Global pizza delivery giant launching Stuffed Cheesy Breads, Loaded Tots, Five Cheese Mac & Cheese, and Emergency Pizza deals.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Doritos",
    "slug": "doritos",
    "letter": "D",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Bold Flavored Tortilla Chips & Collisions",
    "description": "Frito-Lay's flagship tortilla chip brand constantly testing sweet-heat, tangy fusion, and late-night restaurant mashup flavors.",
    "accentColor": "#e11d48"
  },
  {
    "name": "Dunkin'",
    "slug": "dunkin",
    "letter": "D",
    "segment": "Coffee & Bakery",
    "headquarters": "Canton, MA",
    "signatureItem": "Seasonal Donuts, Cold Foam & Dunkin' Refreshers",
    "description": "America's morning ritual, dropping huge seasonal waves of specialty donuts, Munchkins buckets, Sparkd' Energy, and flavored iced coffees.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Dutch Bros Coffee",
    "slug": "dutch-bros",
    "letter": "D",
    "segment": "Coffee & Bakery",
    "headquarters": "Tempe, AZ",
    "signatureItem": "Rebel Energy Drinks, Golden Eagle & Boba Drops",
    "description": "Cult drive-thru coffee and energy chain releasing colorful monthly drink specials, popping boba toppings, and Soft Top cold foams.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Einstein Bros. Bagels",
    "slug": "einstein-bros",
    "letter": "E",
    "segment": "Coffee & Bakery",
    "headquarters": "Lakewood, CO",
    "signatureItem": "Gourmet Bagel Egg Sandwiches & Schmears",
    "description": "Fresh-baked bagel shop introducing Country Bagels & Gravy, Texas Brisket egg sandwiches, and sweet French Toast bagels.",
    "accentColor": "#b45309"
  },
  {
    "name": "El Pollo Loco",
    "slug": "el-pollo-loco",
    "letter": "E",
    "segment": "Fast Food",
    "headquarters": "Costa Mesa, CA",
    "signatureItem": "Citrus-Marinated Fire-Grilled Chicken & Tostadas",
    "description": "Fire-grilled Mexican chicken chain turning out Birria Crunchadillas, Double Pollo Salads, Stuffed Quesadillas, and seasonal horchatas.",
    "accentColor": "#d97706"
  },
  {
    "name": "Fazoli's",
    "slug": "fazolis",
    "letter": "F",
    "segment": "Fast Food",
    "headquarters": "Lexington, KY",
    "signatureItem": "Warm Garlic Breadsticks & Baked Pasta",
    "description": "Quick-service Italian drive-thru known for unlimited garlic breadsticks, Pizza Baked Spaghetti, and indulgent cheesecake slices.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Firehouse Subs",
    "slug": "firehouse-subs",
    "letter": "F",
    "segment": "Fast Food",
    "headquarters": "Jacksonville, FL",
    "signatureItem": "Hook & Ladder & Steamed Meatball Subs",
    "description": "Hot-sub specialist steaming hearty deli meats and cheeses for Pepperoni Pizza Meatball Subs, Smoked Brisket, and spicy barbecue builds.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "First Watch",
    "slug": "first-watch",
    "letter": "F",
    "segment": "Casual & Diner",
    "headquarters": "Bradenton, FL",
    "signatureItem": "Million Dollar Bacon & Seasonal Brunch Menus",
    "description": "Daytime brunch cafe unveiling five chef-driven seasonal menus a year featuring Barbacoa Chilaquiles, Lemon Ricotta Pancakes, and fresh juices.",
    "accentColor": "#15803d"
  },
  {
    "name": "Freddy's",
    "slug": "freddys",
    "letter": "F",
    "segment": "Fast Food",
    "headquarters": "Wichita, KS",
    "signatureItem": "Crispy-Edge Steakburgers, Shoestring Fries & Concretes",
    "description": "Steakburger and frozen-custard favorite serving Pretzel Bacon BBQ burgers, Prime Rib steakburgers, and seasonal pie concretes.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Habit Burger & Grill",
    "slug": "habit-burger",
    "letter": "H",
    "segment": "Fast Food",
    "headquarters": "Irvine, CA",
    "signatureItem": "Charburgers, Tempura Green Beans & Seasonal Shakes",
    "description": "Open-flame chargrilled burger chain (part of Yum! Brands) crafting French Onion Charburgers, Crispy Chicken Bites, and fruit shakes.",
    "accentColor": "#92400e"
  },
  {
    "name": "Hardee's",
    "slug": "hardees",
    "letter": "H",
    "segment": "Fast Food",
    "headquarters": "Franklin, TN",
    "signatureItem": "Made-From-Scratch Biscuits & Charbroiled Thickburgers",
    "description": "Midwest and Southern sibling to Carl's Jr. famous for Maple Biscuits, Frisco Burgers, Pork Chop Biscuits, and hand-breaded chicken tenders.",
    "accentColor": "#d97706"
  },
  {
    "name": "Hershey's",
    "slug": "hersheys",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Hershey, PA",
    "signatureItem": "Seasonal Hershey's Kisses, Stuffed Bars & Bites",
    "description": "Classic American chocolate maker unveiling Sugar Cookie, Cinnamon Toast, and caramel-stuffed Kisses and bars for every major snack season.",
    "accentColor": "#78350f"
  },
  {
    "name": "Hungry Howie's",
    "slug": "hungry-howies",
    "letter": "H",
    "segment": "Fast Food",
    "headquarters": "Madison Heights, MI",
    "signatureItem": "Flavored Crust Pizza & Howie Bread",
    "description": "Home of the original Flavored Crust pizza, rotating bold limited-time edges like Dill Pickle, Hot Honey, and Bacon Cheddar.",
    "accentColor": "#eab308"
  },
  {
    "name": "IHOP",
    "slug": "ihop",
    "letter": "I",
    "segment": "Casual & Diner",
    "headquarters": "Glendale, CA",
    "signatureItem": "Buttermilk Pancakes, Stuffed French Toast & Pancake of the Month",
    "description": "Iconic all-day breakfast diner rolling out monthly limited-time pancake stacks, movie tie-in menus, crepes, and late-night value platters.",
    "accentColor": "#0369a1"
  },
  {
    "name": "Jack in the Box",
    "slug": "jack-in-the-box",
    "letter": "J",
    "segment": "Fast Food",
    "headquarters": "San Diego, CA",
    "signatureItem": "Two Tacos, Munchie Meals & Sourdough Jack",
    "description": "Unapologetic king of late-night fast-food mashups, Monster Tacos, Chicken Tater Melts, Red Bull infusions, and celebrity Munchie Meals.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Jersey Mike's",
    "slug": "jersey-mikes",
    "letter": "J",
    "segment": "Fast Food",
    "headquarters": "Manasquan, NJ",
    "signatureItem": "Mike's Way Cold Subs & Grilled Cheesesteaks",
    "description": "Fresh-sliced sub shop rolling out limited-time Pastrami, Smoky Southwestern Cheesesteaks, and spicy relish toppings.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Jet's Pizza",
    "slug": "jets-pizza",
    "letter": "J",
    "segment": "Fast Food",
    "headquarters": "Sterling Heights, MI",
    "signatureItem": "8-Corner Detroit-Style Deep Dish & Turbo Crust",
    "description": "Crispy-cornered Detroit-style pizza chain introducing Popcorn Chicken Pizzas, Hot Honeypepperoni builds, and cinnamon sticks.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Jimmy John's",
    "slug": "jimmy-johns",
    "letter": "J",
    "segment": "Fast Food",
    "headquarters": "Champaign, IL",
    "signatureItem": "Toasted Subs, Picklewich & Seasonal Cookies",
    "description": "Freaky-fast sandwich shop making headlines with viral Picklewiches, Firecracker Wraps, new toasted sub builds, and stuffed cookies.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Jollibee",
    "slug": "jollibee",
    "letter": "J",
    "segment": "Fast Food",
    "headquarters": "West Covina, CA",
    "signatureItem": "Chickenjoy, Jolly Spaghetti & Peach Mango Pie",
    "description": "Cult-beloved Filipino-founded fried chicken chain celebrated for ultra-crispy Chickenjoy, sweet-style spaghetti, Ube Pies, and Aloha Burgers.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Jolly Rancher",
    "slug": "jolly-rancher",
    "letter": "J",
    "segment": "Packaged Snacks",
    "headquarters": "Hershey, PA",
    "signatureItem": "Original Hard Candy, Gummies, Ropes & Freeze-Dried",
    "description": "Bold fruit-flavored candy classic famous for Watermelon, Blue Raspberry, Cherry, Green Apple, and Grape hard candies, gummies, and ropes.",
    "accentColor": "#16a34a"
  },
  {
    "name": "KFC",
    "slug": "kfc",
    "letter": "K",
    "segment": "Fast Food",
    "headquarters": "Louisville, KY",
    "signatureItem": "Original Recipe Chicken, Saucy Nuggets & Mac Bowls",
    "description": "Colonel Sanders' fried chicken flagship dropping Chizza mashups, Sticky Chicky/Georgia Gold Saucy Nuggets, and cherry pie poppers.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Krispy Kreme",
    "slug": "krispy-kreme",
    "letter": "K",
    "segment": "Coffee & Bakery",
    "headquarters": "Charlotte, NC",
    "signatureItem": "Original Glazed & Pop-Culture Specialty Dozens",
    "description": "Iconic Hot Light doughnut shop rolling out monthly themed pastry collections (Hershey's, Biscoff, Warner Bros.) and $1 dozen promos.",
    "accentColor": "#be185d"
  },
  {
    "name": "Krystal",
    "slug": "krystal",
    "letter": "K",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Steamed Square Sliders, Chili Cheese Pups & Glaze Bombs",
    "description": "Southern steamed-slider institution known for late-night sackfuls, biscuit scramblers, Side Chik tenders, and glazed donut sliders.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Lay's",
    "slug": "lays",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Do Us A Flavor & Global Street Food Chips",
    "description": "Classic and kettle-cooked potato chips featuring rotating restaurant collaborations, international street-food seasonings, and holiday bags.",
    "accentColor": "#ca8a04"
  },
  {
    "name": "Little Caesars",
    "slug": "little-caesars",
    "letter": "L",
    "segment": "Fast Food",
    "headquarters": "Detroit, MI",
    "signatureItem": "Crazy Puffs, Pretzel Crust Pizza & Crazy Bread",
    "description": "Value-and-novelty pizza innovator behind handheld Crazy Puffs, Cheddar Cheese Sauce Pretzel Crust returns, and Slices-N-Stix.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Long John Silver's",
    "slug": "long-john-silvers",
    "letter": "L",
    "segment": "Fast Food",
    "headquarters": "Louisville, KY",
    "signatureItem": "Battered Alaskan Pollock, Hushpuppies & Shrimp Baskets",
    "description": "Quick-service seafood classic rolling out Coconut Butterfly Shrimp, Lobster Bites, grilled salmon bowls, and extra-crunchies sides.",
    "accentColor": "#0369a1"
  },
  {
    "name": "M&M's",
    "slug": "mms",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Peanut Butter Mega, Pop'd Freeze-Dried & Seasonal Mixes",
    "description": "Mars candy powerhouse debuting freeze-dried Pop'd candies, Toasty Holiday Peanut, Brownie Crunch, and yearly flavor-vote limited editions.",
    "accentColor": "#eab308"
  },
  {
    "name": "Marco's Pizza",
    "slug": "marcos-pizza",
    "letter": "M",
    "segment": "Fast Food",
    "headquarters": "Toledo, OH",
    "signatureItem": "Old World Pepperoni Magnifico & Pizzoli",
    "description": "Fast-growing pizza chain known for crispy-cupped Old World Pepperoni, handheld baked Pizzolis, and Mike's Hot Honey drizzles.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "McDonald's",
    "slug": "mcdonalds",
    "letter": "M",
    "segment": "Fast Food",
    "headquarters": "Chicago, IL",
    "signatureItem": "McCrispy Strips, Collector Sauces & McFlurry Drops",
    "description": "Global fast-food leader rolling out new chicken formats, nostalgic sauce drops, Collector Meals, and specialty beverage tests.",
    "accentColor": "#ea580c"
  },
  {
    "name": "MOD Pizza",
    "slug": "mod-pizza",
    "letter": "M",
    "segment": "Fast Food",
    "headquarters": "Bellevue, WA",
    "signatureItem": "Artisan Individual Pizzas & Seasonal No Name Cakes",
    "description": "Made-on-demand pizza shop famous for seasonal Pocket Pies and quarterly limited-edition No Name Cake dessert flavors.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Moe's Southwest Grill",
    "slug": "moes",
    "letter": "M",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Homewrecker Burritos & Famous Queso",
    "description": "Southwestern fast-casual grill launching Tequila Lime Chicken, birria tacos, crunchwrap-style stacks, and Free Queso Day giveaways.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Mountain Dew",
    "slug": "mountain-dew",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Purchase, NY",
    "signatureItem": "Baja Blast, VooDEW Mystery & Exclusive Chain Fountains",
    "description": "Undisputed king of limited-edition soda drops, from Taco Bell Baja Blast spin-offs and annual Halloween VooDEW mysteries to Summer Freeze cans.",
    "accentColor": "#16a34a"
  },
  {
    "name": "Noodles & Company",
    "slug": "noodles-and-company",
    "letter": "N",
    "segment": "Casual & Diner",
    "headquarters": "Broomfield, CO",
    "signatureItem": "Wisconsin Mac & Cheese & Global Noodle Bowls",
    "description": "Fast-casual noodle kitchen debuting Crispy Chicken Bacon Alfredos, Steak Stroganoff, and chef-curated baked mac-and-cheese bowls.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Oreo",
    "slug": "oreo",
    "letter": "O",
    "segment": "Packaged Snacks",
    "headquarters": "East Hanover, NJ",
    "signatureItem": "Limited Edition Sandwich Cookies",
    "description": "Nabisco's legendary sandwich cookie with dual-layer cremes, celebrity collabs, popping candy inclusions, and seasonal bakery drops.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Panda Express",
    "slug": "panda-express",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Rosemead, CA",
    "signatureItem": "The Original Orange Chicken & Wok-Fired Limited-Time Dishes",
    "description": "American-Chinese fast-food giant frequently testing spicy Blazing Bourbon Chicken, Firecracker Steak & Shrimp, and dessert rangoons.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Panera Bread",
    "slug": "panera-bread",
    "letter": "P",
    "segment": "Coffee & Bakery",
    "headquarters": "St. Louis, MO",
    "signatureItem": "Croissant Toast Sandwiches, Bread Bowls & Bakery Sweets",
    "description": "Bakery-cafe chain rolling out seasonal soup bread bowls, Ciabatta Dippers, Croissant Toast melts, and Kitchen Sink cookies.",
    "accentColor": "#15803d"
  },
  {
    "name": "Papa Johns",
    "slug": "papa-johns",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Epic Stuffed Crust, Shaq-a-Roni & Papa Bites",
    "description": "Major pizza chain known for Garlic Epic Stuffed Crust, Crispy Cuppy 'Roni, Doritos Cool Ranch Papadias, and sweet Oreo Papa Bites.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Papa Murphy's",
    "slug": "papa-murphys",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Vancouver, WA",
    "signatureItem": "Take 'N' Bake Stuffed Pizzas & Holiday Shapes",
    "description": "Take-and-bake pizza chain celebrated for double-layered stuffed pizzas, Jack-O-Lantern Halloween pies, and Cinnamon Monkey Bread.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Paris Baguette",
    "slug": "paris-baguette",
    "letter": "P",
    "segment": "Coffee & Bakery",
    "headquarters": "Moonachie, NJ",
    "signatureItem": "Soft Cream Cakes, Mochi Donuts & Savory Croissants",
    "description": "Fast-growing bakery-cafe chain rolling out seasonal Biscoff, peppermint, strawberry soft cream cakes, king cream donuts, and specialty lattes.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Pizza Hut",
    "slug": "pizza-hut",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Plano, TX",
    "signatureItem": "Stuffed Crust, Tavern Pizzas & Crispy Melts",
    "description": "Iconic red-roof pizza brand launching Chicago Tavern-Style pies, Big New Yorker returns, handheld Melts, and Cinnabon mini rolls.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Popeyes",
    "slug": "popeyes",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Miami, FL",
    "signatureItem": "Classic Chicken Sandwich, Glazed Wings & Biscuits",
    "description": "New Orleans-style fried chicken powerhouse specializing in bold marinades, flaky biscuits, glazed wing flavors, and chocolate beignets.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Portillo's",
    "slug": "portillos",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Oak Brook, IL",
    "signatureItem": "Italian Beef, Chicago Dogs & Chocolate Cake Shakes",
    "description": "Chicago street-food icon drawing fanfare for seasonal Cake Shake flavors (Lemon, Strawberry, Salted Caramel) and Rodeo Burgers.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Potbelly",
    "slug": "potbelly",
    "letter": "P",
    "segment": "Fast Food",
    "headquarters": "Chicago, IL",
    "signatureItem": "Toasted A Wreck Sandwiches, Hot Peppers & Shakes",
    "description": "Toasted-sandwich shop dropping Underground Menu subs, shortbread-cookie-on-straw shakes, and freshly baked seasonal cookies.",
    "accentColor": "#92400e"
  },
  {
    "name": "Pringles",
    "slug": "pringles",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Hot Ones Collabs, Mingles Puffs & Gaming Flavors",
    "description": "Stackable crisp icon famous for fiery Hot Ones sauce collaborations, street-taco and carnival flavors, and bagged Pringles Mingles puffs.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Qdoba",
    "slug": "qdoba",
    "letter": "Q",
    "segment": "Fast Food",
    "headquarters": "San Diego, CA",
    "signatureItem": "3-Cheese Queso Bowls, Birria & Citrus Lime Shrimp",
    "description": "Mexican fast-casual chain offering free queso and guacamole on entrees plus rotating Birria, Habanero Lime Steak, and shrimp specials.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Reese's",
    "slug": "reeses",
    "letter": "R",
    "segment": "Packaged Snacks",
    "headquarters": "Hershey, PA",
    "signatureItem": "Big Cups with Mix-Ins, Chocolate Lava & Seasonal Shapes",
    "description": "Peanut-butter-and-chocolate juggernaut launching Caramel Big Cups, Chocolate Lava layers, Potato Chip/Pretzel stuffed cups, and Oreo/fast-food collabs.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Shake Shack",
    "slug": "shake-shack",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "New York, NY",
    "signatureItem": "ShackBurger, Black Truffle Menu & Hand-Spun Shakes",
    "description": "Fine-casual burger stand known for Angus smash burgers, crinkle-cut fries, Korean-style chicken runs, and seasonal custard shakes.",
    "accentColor": "#15803d"
  },
  {
    "name": "Sheetz",
    "slug": "sheetz",
    "letter": "S",
    "segment": "Casual & Diner",
    "headquarters": "Altoona, PA",
    "signatureItem": "Made-To-Order (MTO) Burgers, Appetizer Buckets & Shakes",
    "description": "Late-night convenience kitchen icon serving touchscreen MTO mac-and-cheese burgers, fried Wisconsin cheese curds, and over-the-top seasonal shakes.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Slim Chickens",
    "slug": "slim-chickens",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Fayetteville, AR",
    "signatureItem": "Hand-Breaded Tenders, 17 Sauces & Jar Desserts",
    "description": "Southern chicken-tender chain loved for chicken and waffles, 17 house dipping sauces, and layered Mason Jar cheesecake/brownie desserts.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Smashburger",
    "slug": "smashburger",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Denver, CO",
    "signatureItem": "Smashed Angus Burgers, SmashFries & Haagen-Dazs Shakes",
    "description": "Fast-casual burger grill searing Wagyu burgers, Scorchin' Hot Crispy Chicken sandwiches, rosemary SmashFries, and thick malt shakes.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Smoothie King",
    "slug": "smoothie-king",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Dallas, TX",
    "signatureItem": "Smoothie Bowls & Seasonal Fruit Blends",
    "description": "Smoothie and acai-bowl chain rolling out crunchy-topped Smoothie Bowls, celebrity blends, and pumpkin/watermelon seasonal lineups.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Sonic Drive-In",
    "slug": "sonic",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Oklahoma City, OK",
    "signatureItem": "Cherry Limeades, Smashers, Tots & Master Shakes",
    "description": "Carhop drive-thru paradise unleashing nonstop monthly slush float mashups, Groovy Fries, Double Sonic Smashers, and buttery toast snacks.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Starbucks",
    "slug": "starbucks",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Seattle, WA",
    "signatureItem": "Cortados, Shaken Espressos, Cold Foams & Refreshers",
    "description": "Specialty coffee giant introducing seasonal espresso builds, flavored cold foams, boba-style Refreshers, and bakery pastries year-round.",
    "accentColor": "#047857"
  },
  {
    "name": "Starburst",
    "slug": "starburst",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Original Fruit Chews, All Pink, FaveREDs & Gummies",
    "description": "Iconic chewy fruit candy famous for Strawberry (Pink), Cherry (Red), Orange, and Lemon squares plus FaveREDs, Airs, and limited-edition collabs.",
    "accentColor": "#ec4899"
  },
  {
    "name": "Subway",
    "slug": "subway",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Miami, FL",
    "signatureItem": "Subway Series Subs & Footlong Sidekicks",
    "description": "Sandwich giant expanding beyond subs with Cinnabon Footlong Churros, Auntie Anne's Footlong Pretzels, Footlong Cookies, and dippers.",
    "accentColor": "#15803d"
  },
  {
    "name": "Swig",
    "slug": "swig",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Lehi, UT",
    "signatureItem": "Dirty Sodas, Reviver Energy & Pink Sugar Cookies",
    "description": "Pioneer of the viral Dirty Soda craze, mixing fountain sodas with coconut cream, fruit purees, and rotating seasonal drink menus.",
    "accentColor": "#e11d48"
  },
  {
    "name": "Taco Bell",
    "slug": "taco-bell",
    "letter": "T",
    "segment": "Fast Food",
    "headquarters": "Irvine, CA",
    "signatureItem": "Street Chalupas, Nacho Fries & Baja Blast",
    "description": "Fast-food menu innovator known for toasted cheese shells, Nacho Fries waves, Baja Blast freezes/pies, and Discovery Luxe Boxes.",
    "accentColor": "#7e22ce"
  },
  {
    "name": "Taco John's",
    "slug": "taco-johns",
    "letter": "T",
    "segment": "Fast Food",
    "headquarters": "Cheyenne, WY",
    "signatureItem": "Potato Oles, Fried Chicken Tacos & Nachos Navidad",
    "description": "Midwest/Mountain West Mexican chain beloved for crispy seasoned Potato Oles, Alaska Flounder Tacos, and holiday Nachos Navidad.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Takis",
    "slug": "takis",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Coppell, TX",
    "signatureItem": "Fuego, Blue Heat & Dragon Sweet Chili Rolled Tortilla Chips",
    "description": "High-intensity rolled tortilla chip brand expanding into Dragon Sweet Chili, Zombie Habanero, Intense Nacho, chicharrones, and Wendy's/fast-food mashups.",
    "accentColor": "#7e22ce"
  },
  {
    "name": "Tim Hortons",
    "slug": "tim-hortons",
    "letter": "T",
    "segment": "Coffee & Bakery",
    "headquarters": "Miami, FL",
    "signatureItem": "Timbits, Iced Capp & Dream Donuts",
    "description": "Coffee-and-bakehouse favorite serving Iced Capps, stuffed Dream Donuts, savory flatbread pizzas, and seasonal Timbits buckets.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Trader Joe's",
    "slug": "trader-joes",
    "letter": "T",
    "segment": "Grocery",
    "headquarters": "Monrovia, CA",
    "signatureItem": "Private-Label Frozen Appetizers & Seasonal Snacks",
    "description": "Cult-favorite neighborhood grocer packing its freezer aisles and snack shelves with inventive small-batch seasonal creations.",
    "accentColor": "#047857"
  },
  {
    "name": "Tropical Smoothie Cafe",
    "slug": "tropical-smoothie-cafe",
    "letter": "T",
    "segment": "Coffee & Bakery",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Island Smoothies, Tropic Bowls & Toasted Flatbreads",
    "description": "Fast-casual smoothie and cafe brand rotating Watermelon Mojito smoothies, acai bowls, and chipotle chicken flatbreads.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Wawa",
    "slug": "wawa",
    "letter": "W",
    "segment": "Casual & Diner",
    "headquarters": "Wawa, PA",
    "signatureItem": "Hoagiefest Subs, Hot Turkey Gobbler & Sizzli Breakfast",
    "description": "East Coast convenience-deli legend beloved for summer Hoagiefest, Thanksgiving Hot Turkey Gobbler bowls/hoagies, evening pizzas, and handcrafted refreshers.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Wendy's",
    "slug": "wendys",
    "letter": "W",
    "segment": "Fast Food",
    "headquarters": "Dublin, OH",
    "signatureItem": "Spicy Chicken, Baconator, Saucy Nuggs & Frosty Swirls",
    "description": "Fresh never-frozen square beef burgers, fiery chicken sandwiches, Saucy Nuggs, pop-culture meals, and swirled Frosty desserts.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Whataburger",
    "slug": "whataburger",
    "letter": "W",
    "segment": "Fast Food",
    "headquarters": "San Antonio, TX",
    "signatureItem": "Patty Melt, Honey Butter Chicken Biscuit & Dr Pepper Shake",
    "description": "Texas burger institution rotating fan-favorite All-Time Favorites (Monterey Melt, Sweet & Spicy Bacon Burger) and specialty shakes.",
    "accentColor": "#ea580c"
  },
  {
    "name": "White Castle",
    "slug": "white-castle",
    "letter": "W",
    "segment": "Fast Food",
    "headquarters": "Columbus, OH",
    "signatureItem": "The Original Slider, Chicken Rings & Crave Cases",
    "description": "America's original slider chain steaming Jalapeno Cheese Sliders, Crispy Chicken Rings, French Toast Sliders, and seasonal dessert-on-a-stick specials.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Wienerschnitzel",
    "slug": "wienerschnitzel",
    "letter": "W",
    "segment": "Fast Food",
    "headquarters": "Irvine, CA",
    "signatureItem": "Chili Cheese Dogs, Corn Dogs & Tastee Freez Shakes",
    "description": "World's largest hot-dog chain constantly inventing playful chili-dog mashups, pastrami dogs, and cereal-topped Tastee Freez shakes.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Wingstop",
    "slug": "wingstop",
    "letter": "W",
    "segment": "Fast Food",
    "headquarters": "Addison, TX",
    "signatureItem": "Lemon Pepper Wings, Chicken Sandwich & Ranch",
    "description": "Flavor-obsessed wing powerhouse dropping limited-time dry rubs and glazes (Hot Honey, Sweet Chili Glaze, Carolina Gold) with house ranch.",
    "accentColor": "#15803d"
  },
  {
    "name": "Zaxby's",
    "slug": "zaxbys",
    "letter": "Z",
    "segment": "Fast Food",
    "headquarters": "Athens, GA",
    "signatureItem": "Chicken Fingerz, Zax Sauce & Fried Pickles",
    "description": "Southern chicken-finger favorite rolling out Philly Cheesesteak Egg Rolls, Giant Quesadillas, Funnel Cakes, and spicy signature sauces.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Dirty Dough",
    "slug": "dirty-dough",
    "letter": "D",
    "segment": "Coffee & Bakery",
    "headquarters": "Tempe, AZ",
    "signatureItem": "Layered Center-Stuffed Weekly Cookies",
    "description": "Stuffed-cookie chain famous for weekly rotating multi-layer flavors filled with fudge, caramel, cream cheese, and cereal fillings.",
    "accentColor": "#b45309"
  },
  {
    "name": "Duck Donuts",
    "slug": "duck-donuts",
    "letter": "D",
    "segment": "Coffee & Bakery",
    "headquarters": "Mechanicsburg, PA",
    "signatureItem": "Warm Made-to-Order Vanilla Cake Donuts & Seasonal Boxes",
    "description": "Made-to-order warm cake donut shop rolling out seasonal holiday assortments, maple bacon glazes, and limited-time toppings.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Gideon's Bakehouse",
    "slug": "gideons-bakehouse",
    "letter": "G",
    "segment": "Coffee & Bakery",
    "headquarters": "Orlando, FL",
    "signatureItem": "Half-Pound Monthly Limited-Edition Cookies & Cake Slices",
    "description": "Cult Florida bakery famous for nearly half-pound cookies and a new limited-edition monthly flavor drop that sells out daily.",
    "accentColor": "#181512"
  },
  {
    "name": "Insomnia Cookies",
    "slug": "insomnia-cookies",
    "letter": "I",
    "segment": "Coffee & Bakery",
    "headquarters": "Philadelphia, PA",
    "signatureItem": "Warm Late-Night Cookies, Deluxe Flavors & Cereal Collabs",
    "description": "Late-night warm cookie delivery icon dropping frequent limited-edition collabs, seasonal deluxe cookies, and holiday gift boxes.",
    "accentColor": "#7c3aed"
  },
  {
    "name": "Jeni's Splendid Ice Creams",
    "slug": "jenis-ice-cream",
    "letter": "J",
    "segment": "Packaged Snacks",
    "headquarters": "Columbus, OH",
    "signatureItem": "Seasonal Small-Batch Pints & Gooey Butter Cake",
    "description": "Artisanal scoop shop and grocery freezer favorite releasing cult seasonal pint collections, holiday flavors, and chef collaborations.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Levain Bakery",
    "slug": "levain-bakery",
    "letter": "L",
    "segment": "Coffee & Bakery",
    "headquarters": "New York, NY",
    "signatureItem": "6-Ounce Thick Cookies & Seasonal Limited Drops",
    "description": "Iconic NYC bakery famous for crisp-outside, gooey-inside 6-ounce cookies and seasonal bakery & grocery freezer releases.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Nothing Bundt Cakes",
    "slug": "nothing-bundt-cakes",
    "letter": "N",
    "segment": "Coffee & Bakery",
    "headquarters": "Addison, TX",
    "signatureItem": "Pop-Up Limited-Time Bundtlets & Cream Cheese Frosting",
    "description": "Specialty bundt bakery dropping short-run Pop-Up Flavors (like Oreo Cookies & Cream and seasonal holiday cakes) throughout the year.",
    "accentColor": "#7e22ce"
  },
  {
    "name": "PopUp Bagels",
    "slug": "popup-bagels",
    "letter": "P",
    "segment": "Coffee & Bakery",
    "headquarters": "Westport, CT / New York, NY",
    "signatureItem": "Hot Whole Bagels & Weekly Rotating Schmear of the Week",
    "description": "Viral 'Grip, Rip & Dip' bagel phenomenon dropping a brand-new weekly specialty schmear and brand collaboration every week.",
    "accentColor": "#d97706"
  },
  {
    "name": "Salt & Straw",
    "slug": "salt-and-straw",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Portland, OR",
    "signatureItem": "Monthly 5-Flavor Limited-Edition Ice Cream Series",
    "description": "Small-batch scoop shop unveiling five brand-new culinary seasonal ice cream flavors on the first Friday of every single month.",
    "accentColor": "#0f766e"
  },
  {
    "name": "Andy's Frozen Custard",
    "slug": "andys-frozen-custard",
    "letter": "A",
    "segment": "Coffee & Bakery",
    "headquarters": "Springfield, MO",
    "signatureItem": "Monthly Seasonal Concretes, Jackhammers & Frozen Custard",
    "description": "Drive-thru frozen custard chain dropping rotating seasonal concretes, pumpkin pie blends, and limited-time sundaes.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Baked by Melissa",
    "slug": "baked-by-melissa",
    "letter": "B",
    "segment": "Coffee & Bakery",
    "headquarters": "New York, NY",
    "signatureItem": "Monthly Limited-Edition Bite-Size Cupcake Packs",
    "description": "NYC mini-cupcake bakery releasing rotating monthly flavor assortments and brand collaborations.",
    "accentColor": "#ec4899"
  },
  {
    "name": "Magnolia Bakery",
    "slug": "magnolia-bakery",
    "letter": "M",
    "segment": "Coffee & Bakery",
    "headquarters": "New York, NY",
    "signatureItem": "Banana Pudding Flavor of the Month & Classic Cupcakes",
    "description": "Beloved NYC bakery unveiling a brand-new specialty Banana Pudding Flavor of the Month alongside seasonal holiday bakes.",
    "accentColor": "#be185d"
  },
  {
    "name": "Milk Bar",
    "slug": "milk-bar",
    "letter": "M",
    "segment": "Coffee & Bakery",
    "headquarters": "New York, NY",
    "signatureItem": "Cereal Milk Soft Serve, Truffles & Seasonal Collaborations",
    "description": "Christina Tosi's cult bakery dropping seasonal bakery treats, grocery cookie packs, and limited-time flavor collaborations.",
    "accentColor": "#db2777"
  },
  {
    "name": "Shipley Do-Nuts",
    "slug": "shipley-donuts",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Houston, TX",
    "signatureItem": "Hot Glazed Donuts, Kolaches & Seasonal Holiday Boxes",
    "description": "Southern donut and kolache staple rolling out seasonal holiday donut collections and limited-time filled flavors.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Sidecar Doughnuts",
    "slug": "sidecar-doughnuts",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Costa Mesa, CA",
    "signatureItem": "Small-Batch Rotating Monthly & Daily Gourmet Doughnuts",
    "description": "California craft doughnut shop frying hourly batches with a rotating lineup of monthly seasonal flavors and cake doughnuts.",
    "accentColor": "#b45309"
  },
  {
    "name": "Sprinkles Cupcakes",
    "slug": "sprinkles-cupcakes",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Beverly Hills, CA",
    "signatureItem": "Rotating Weekly/Monthly Limited-Edition Cupcakes & Cupcake ATMs",
    "description": "Famous bakery and Cupcake ATM brand rotating limited-time seasonal cupcakes and pop-culture collaborations every month.",
    "accentColor": "#e11d48"
  },
  {
    "name": "Tiff's Treats",
    "slug": "tiffs-treats",
    "letter": "T",
    "segment": "Coffee & Bakery",
    "headquarters": "Austin, TX",
    "signatureItem": "Warm Delivered Cookies & Monthly Flavor of the Month",
    "description": "Warm cookie delivery favorite releasing a new limited-edition Flavor of the Month and holiday cookie boxes.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Van Leeuwen",
    "slug": "van-leeuwen",
    "letter": "V",
    "segment": "Packaged Snacks",
    "headquarters": "Brooklyn, NY",
    "signatureItem": "Seasonal Small-Batch Ice Cream & Viral Limited-Edition Pints",
    "description": "Brooklyn-born scoop shop and grocery freezer standout famous for seasonal flavors and viral limited-edition pint collabs.",
    "accentColor": "#ca8a04"
  },
  {
    "name": "Voodoo Doughnut",
    "slug": "voodoo-doughnut",
    "letter": "V",
    "segment": "Coffee & Bakery",
    "headquarters": "Portland, OR",
    "signatureItem": "Over-the-Top Seasonal Doughnuts & Pink Box Assortments",
    "description": "Portland cult doughnut chain dropping bold seasonal flavors, holiday pink boxes, and limited-edition filled creations.",
    "accentColor": "#ec4899"
  },
  {
    "name": "Pop-Tarts",
    "slug": "pop-tarts",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Frosted Toaster Pastries, Crunchy Poppers & Limited-Edition Collabs",
    "description": "Toaster-pastry icon constantly testing boundaries with wild seasonal frostings, crunchy poppers, and viral brand collaborations.",
    "accentColor": "#2563eb"
  },
  {
    "name": "Eggo",
    "slug": "eggo",
    "letter": "E",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Homestyle Waffles, Fully Loaded Waffles & Seasonal Breakfast Drops",
    "description": "Freezer-aisle breakfast giant expanding beyond classic waffles with stuffed Fully Loaded varieties, protein lines, and seasonal collabs.",
    "accentColor": "#eab308"
  },
  {
    "name": "Entenmann's",
    "slug": "entenmanns",
    "letter": "E",
    "segment": "Packaged Snacks",
    "headquarters": "Horsham, PA",
    "signatureItem": "Crumb Topped Donuts, Rich Frosted Donuts & Seasonal Bakery Boxes",
    "description": "Classic supermarket bakery staple founded in 1898, famous for boxed cake donuts, crumb coffee cakes, Little Bites muffins, and limited-edition seasonal winter drops.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "La Colombe",
    "slug": "la-colombe",
    "letter": "L",
    "segment": "Coffee & Bakery",
    "headquarters": "Philadelphia, PA",
    "signatureItem": "Draft Latte Cans, Cold Brew & Cafe Seasonal Drinks",
    "description": "Specialty coffee roaster and grocery-cooler staple famed for frothy canned Draft Lattes, seasonal flavors, and café drinks.",
    "accentColor": "#1e3a8a"
  },
  {
    "name": "Cheez-It",
    "slug": "cheez-it",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Baked Cheese Crackers, Extra Toasty, Snap'd & Fast-Food Collabs",
    "description": "Baked-cheese cracker titan rolling out bold Crunch/Snap'd flavors, fast-food mashups, and limited-edition cheesy snack formats.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Girl Scout Cookies",
    "slug": "girl-scout-cookies",
    "letter": "G",
    "segment": "Packaged Snacks",
    "headquarters": "New York, NY",
    "signatureItem": "Thin Mints (Vegan), Samoas / Caramel deLites, Tagalongs & Adventurefuls",
    "description": "Iconic annual Girl Scout Cookie lineup — from vegan Thin Mints and Samoas / Caramel deLites to limited-time seasonal flavors and fast-food/grocery crossovers.",
    "accentColor": "#00ae58"
  },
  {
    "name": "Goldfish",
    "slug": "goldfish",
    "letter": "G",
    "segment": "Packaged Snacks",
    "headquarters": "Camden, NJ",
    "signatureItem": "Cheddar Crackers, Flavor Blasted, Crisps & Sweet Grahams",
    "description": "Pepperidge Farm's smiling cracker staple launching spicy collabs, potato-style Goldfish Crisps, and seasonal sweet graham drops.",
    "accentColor": "#f97316"
  },
  {
    "name": "Ritz",
    "slug": "ritz",
    "letter": "R",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Buttery Crackers, Toasted Chips & Flavored Bits Sandwiches",
    "description": "Buttery cracker legend constantly expanding into seasoned Toasted Chips, bold Drizzle/Bits flavors, and spicy limited runs.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Little Debbie",
    "slug": "little-debbie",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Collegedale, TN",
    "signatureItem": "Christmas Tree Cakes, Cosmic Brownies & Seasonal Snack Cakes",
    "description": "Snack-cake powerhouse behind cult-favorite Christmas Tree Cakes, seasonal ice cream pints, and nostalgic limited-time bakes.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Hostess",
    "slug": "hostess",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Lenexa, KS",
    "signatureItem": "Twinkies, Donettes, Ding Dongs & Seasonal Bakery Packs",
    "description": "Classic packaged bakery brand dropping seasonal Donettes flavors, filled Twinkies variations, and limited-time snack cake runs.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Pillsbury",
    "slug": "pillsbury",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Shape Sugar Cookies, Cinnamon Rolls & Refrigerated Dough Drops",
    "description": "Refrigerated-dough staple famous for seasonal Shape Sugar Cookies, limited-edition cinnamon roll icings, and holiday baking kits.",
    "accentColor": "#2563eb"
  },
  {
    "name": "Kit Kat",
    "slug": "kit-kat",
    "letter": "K",
    "segment": "Packaged Snacks",
    "headquarters": "Hershey, PA",
    "signatureItem": "Crisp Wafer Bars, Duos & Limited-Edition Seasonal Flavors",
    "description": "Crisp wafer candy giant unleashing seasonal flavors, dessert-inspired Duos, and limited-edition holiday shapes year-round.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Sour Patch Kids",
    "slug": "sour-patch-kids",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Sour-Then-Sweet Gummies, Glow Ups & Wild Flavor Mashups",
    "description": "Sour gummy favorite constantly launching mystery flavors, soda/cereal crossovers, and seasonal candy aisle takeovers.",
    "accentColor": "#16a34a"
  },
  {
    "name": "Coca-Cola",
    "slug": "coca-cola",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Coca-Cola Creations, Seasonal Zero Sugar & Limited Soda Drops",
    "description": "Beverage titan rolling out experimental Coca-Cola Creations, retro flavor revivals, and holiday spiced/creamy limited editions.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Pepsi",
    "slug": "pepsi",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Purchase, NY",
    "signatureItem": "Wild Cherry & Cream, Limited-Edition Colas & Viral Collabs",
    "description": "Cola powerhouse dropping playful limited-time flavors, dessert-inspired twists, and pop-culture soda collaborations.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Dr Pepper",
    "slug": "dr-pepper",
    "letter": "D",
    "segment": "Packaged Snacks",
    "headquarters": "Frisco, TX",
    "signatureItem": "23-Flavor Soda, Creamy Coconut, Blackberry & Limited Drops",
    "description": "Cult-favorite 23-flavor soda sparking supermarket hunts with viral limited runs like Creamy Coconut, Strawberries & Cream, and Blackberry.",
    "accentColor": "#7f1d1d"
  },
  {
    "name": "7-Eleven",
    "slug": "7-eleven",
    "letter": "0-9",
    "segment": "Casual & Diner",
    "headquarters": "Irving, TX",
    "signatureItem": "Slurpee Flavors, 7NOW Pizza Deals & Exclusive Convenience Snacks",
    "description": "Global convenience giant dropping rotating Slurpee flavors, Japanese-inspired sandwiches, exclusive snack collabs, and 7NOW delivery deals.",
    "accentColor": "#15803d"
  },
  {
    "name": "Raising Cane's",
    "slug": "raising-canes",
    "letter": "R",
    "segment": "Fast Food",
    "headquarters": "Baton Rouge, LA",
    "signatureItem": "Chicken Fingers, Cane's Sauce, Texas Toast & Box Combos",
    "description": "Cult chicken-finger chain famous for its minimalist menu, Cane's Sauce obsession, celebrity shift takeovers, and seasonal merch drops.",
    "accentColor": "#dc2626"
  },
  {
    "name": "In-N-Out Burger",
    "slug": "in-n-out",
    "letter": "I",
    "segment": "Fast Food",
    "headquarters": "Irvine, CA",
    "signatureItem": "Double-Double Animal Style, Neapolitan Shakes & Secret Menu",
    "description": "West Coast burger legend celebrated for fresh-cut fries, Animal Style burgers, secret-menu hacks, and rare new-state expansions.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Five Guys",
    "slug": "five-guys",
    "letter": "F",
    "segment": "Fast Food",
    "headquarters": "Alexandria, VA",
    "signatureItem": "Customizable Burgers, Cajun Fries & Rotating Milkshake Mix-Ins",
    "description": "Fast-casual burger favorite known for fresh beef patties, bag-filling fries, and rotating seasonal milkshake flavors like Coffee and Pumpkin Spice.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Sweetgreen",
    "slug": "sweetgreen",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Los Angeles, CA",
    "signatureItem": "Seasonal Chef-Collab Bowls, Protein Plates & Ripple Fries",
    "description": "Fast-casual salad and warm-bowl chain launching high-profile chef collaborations, caramelized garlic steak plates, and seasonal menus.",
    "accentColor": "#166534"
  },
  {
    "name": "Cook Out",
    "slug": "cook-out",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Thomasville, NC",
    "signatureItem": "Cook Out Trays & 40+ Thick Milkshake Flavors",
    "description": "Cult Southern drive-thru icon famed for value-packed Trays, hushpuppies, Cheerwine floats, and over 40 seasonal milkshake flavors.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Steak 'n Shake",
    "slug": "steak-n-shake",
    "letter": "S",
    "segment": "Fast Food",
    "headquarters": "Indianapolis, IN",
    "signatureItem": "Steakburgers, Shoestring Fries & Hand-Dipped Milkshakes",
    "description": "Classic diner-style burger chain rotating specialty Steakburgers, tallow-fried shoestring fries, and seasonal hand-spun milkshakes.",
    "accentColor": "#181512"
  },
  {
    "name": "Olive Garden",
    "slug": "olive-garden",
    "letter": "O",
    "segment": "Casual & Diner",
    "headquarters": "Orlando, FL",
    "signatureItem": "Never Ending Pasta Bowl, Unlimited Breadsticks & Seasonal Pastas",
    "description": "Italian-American casual dining staple drawing annual buzz for the Never Ending Pasta Bowl, new stuffed pastas, and dessert launches.",
    "accentColor": "#4d7c0f"
  },
  {
    "name": "Red Lobster",
    "slug": "red-lobster",
    "letter": "R",
    "segment": "Casual & Diner",
    "headquarters": "Orlando, FL",
    "signatureItem": "Cheddar Bay Biscuits, Lobsterfest & Crabfest Specials",
    "description": "Seafood casual-dining icon known for Cheddar Bay Biscuits, seasonal Lobsterfest and Crabfest menus, and grocery biscuit-mix releases.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Texas Roadhouse",
    "slug": "texas-roadhouse",
    "letter": "T",
    "segment": "Casual & Diner",
    "headquarters": "Louisville, KY",
    "signatureItem": "Cinnamon Honey Butter Rolls, Hand-Cut Steaks & Retail Groceries",
    "description": "Steakhouse powerhouse beloved for warm rolls with cinnamon honey butter, seasonal margaritas, and new supermarket roll & butter launches.",
    "accentColor": "#15803d"
  },
  {
    "name": "Red Robin",
    "slug": "red-robin",
    "letter": "R",
    "segment": "Casual & Diner",
    "headquarters": "Englewood, CO",
    "signatureItem": "Gourmet Burgers, Bottomless Steak Fries & Freckled Lemonade",
    "description": "Gourmet burger chain dropping towering limited-time burgers, creative pretzel-bun builds, and seasonal spiked or classic milkshakes.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "The Cheesecake Factory",
    "slug": "cheesecake-factory",
    "letter": "T",
    "segment": "Casual & Diner",
    "headquarters": "Calabasas Hills, CA",
    "signatureItem": "Seasonal Cheesecake Slices, Brown Bread & 250-Item Menu",
    "description": "Iconic restaurant and bakery launching new signature cheesecake flavors, seasonal slices, and grocery-aisle brown bread & dessert lines.",
    "accentColor": "#92400e"
  },
  {
    "name": "Casey's",
    "slug": "caseys",
    "letter": "C",
    "segment": "Casual & Diner",
    "headquarters": "Ankeny, IA",
    "signatureItem": "Handmade Breakfast Pizza, Taco Pizza & Limited-Time Pies",
    "description": "Midwest convenience-store legend with a cult following for its scratch-made Breakfast Pizza, seasonal specialty pies, and bakery donuts.",
    "accentColor": "#dc2626"
  },
  {
    "name": "QuikTrip",
    "slug": "quiktrip",
    "letter": "Q",
    "segment": "Casual & Diner",
    "headquarters": "Tulsa, OK",
    "signatureItem": "QT Kitchens Pretzels, Roller Grill Items & Frozen Drinks",
    "description": "Beloved convenience-kitchen chain serving made-to-order flatbreads, soft pretzels, rotating roller-grill snacks, and signature frozen drinks.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Scooter's Coffee",
    "slug": "scooters-coffee",
    "letter": "S",
    "segment": "Coffee & Bakery",
    "headquarters": "Omaha, NE",
    "signatureItem": "Caramelicious, Red Bull Infusions & Seasonal Bakery Drops",
    "description": "Fast-growing drive-thru coffee chain rolling out playful seasonal latte lineups, Red Bull Infusions, and limited-time cake bites.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Peet's Coffee",
    "slug": "peets-coffee",
    "letter": "P",
    "segment": "Coffee & Bakery",
    "headquarters": "Emeryville, CA",
    "signatureItem": "Dark Roast Espresso, Seasonal Lattes & Grocery Coffee Roasts",
    "description": "West Coast specialty coffee roaster unveiling seasonal cafe drink menus, sparkling espresso tonics, and holiday grocery coffee blends.",
    "accentColor": "#78350f"
  },
  {
    "name": "Blue Bottle Coffee",
    "slug": "blue-bottle",
    "letter": "B",
    "segment": "Coffee & Bakery",
    "headquarters": "Oakland, CA",
    "signatureItem": "NOLA Iced Coffee, Craft Espresso & Seasonal Cafe Drinks",
    "description": "Specialty coffee roaster introducing small-batch seasonal cafe lattes, NOLA craft cold brews, and limited-release single-origin beans.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Jamba",
    "slug": "jamba",
    "letter": "J",
    "segment": "Coffee & Bakery",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Fruit Smoothies, Acai Bowls & Seasonal Refreshers",
    "description": "Smoothie and bowl staple rolling out limited-time fruit blends, popping-boba refreshers, and seasonal waffle & pastry pairings.",
    "accentColor": "#ea580c"
  },
  {
    "name": "Häagen-Dazs",
    "slug": "haagen-dazs",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Luxury Pints, Ice Cream Bars & Seasonal Scoop Shop Drops",
    "description": "Super-premium ice cream maker launching seasonal pint flavors, crunchy dipped ice cream bars, and indulgent scoop-shop creations.",
    "accentColor": "#7f1d1d"
  },
  {
    "name": "Talenti",
    "slug": "talenti",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Englewood Cliffs, NJ",
    "signatureItem": "Clear-Jar Gelato, Gelato Layers & Mini Gelato Bars",
    "description": "Grocery-freezer favorite famous for its reusable clear jars, multi-layer Gelato Layers flavors, sorbettos, and seasonal drops.",
    "accentColor": "#78350f"
  },
  {
    "name": "Red Bull",
    "slug": "red-bull",
    "letter": "R",
    "segment": "Packaged Snacks",
    "headquarters": "Santa Monica, CA",
    "signatureItem": "Seasonal Winter, Summer & Spring Edition Energy Drinks",
    "description": "Energy drink giant sparking nationwide hunts every season with limited-time Winter, Spring, and Summer Edition flavor launches.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Nerds",
    "slug": "nerds",
    "letter": "N",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Nerds Gummy Clusters & Seasonal Crunchy Candy Drops",
    "description": "Breakout candy phenomenon behind viral Nerds Gummy Clusters, launching new tangy flavor mashups and holiday editions.",
    "accentColor": "#db2777"
  },
  {
    "name": "Snickers",
    "slug": "snickers",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Chocolate Peanut Caramel Bars, Hi-Protein & Limited Flavors",
    "description": "Classic candy bar giant dropping limited-edition flavors (Pecan, Butterscotch Scoop, Brownie) and ice cream bar spin-offs.",
    "accentColor": "#78350f"
  },
  {
    "name": "Twix",
    "slug": "twix",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Caramel Cookie Bars, Cookie Dough & Seasonal Editions",
    "description": "Crunchy caramel-cookie candy bar launching limited-time flavors like Snickerdoodle, Salted Caramel, and Cookie Dough.",
    "accentColor": "#b45309"
  },
  {
    "name": "Skittles",
    "slug": "skittles",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Fruity Chews, Skittles Pop'd Freeze-Dried & Gummies",
    "description": "Rainbow candy staple expanding into freeze-dried Skittles Pop'd, sour gummies, and playful limited-time flavor packs.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Haribo",
    "slug": "haribo",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Rosemont, IL",
    "signatureItem": "Goldbears, Twin Snakes & Limited-Edition Gummy Shapes",
    "description": "Global gummy leader rolling out limited-edition seasonal mixes, wild flavor twists, and new chewy shapes across U.S. candy aisles.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Milano",
    "slug": "milano",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Camden, NJ",
    "signatureItem": "Pepperidge Farm Milano Cookies & Seasonal Filling Drops",
    "description": "Pepperidge Farm's crisp-cookie favorite releasing seasonal limited editions like White Chocolate Peppermint, Chai Latte, and Lemon.",
    "accentColor": "#78350f"
  },
  {
    "name": "Ruffles",
    "slug": "ruffles",
    "letter": "R",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Ridged Potato Chips, Flamin' Hot & Athlete Flavor Collabs",
    "description": "Ridged potato-chip icon dropping bold NBA/chef collaborations, spicy limited-edition flavors, and loaded-dip pairings.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Fritos",
    "slug": "fritos",
    "letter": "F",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Original Corn Chips, Chili Cheese, Flavor Twists & Scoops",
    "description": "Crunchy corn-chip classic rolling out bold Flavor Twists, spicy limited editions, and fast-food chili-pie collaborations.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Tostitos",
    "slug": "tostitos",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "Scoops! Tortilla Chips, Seasoned Flavors & Dips",
    "description": "Tortilla-chip and dip heavyweight dropping zesty seasonal flavors, street-corn twists, and game-day limited-edition salsas & quesos.",
    "accentColor": "#15803d"
  },
  {
    "name": "Cinnamon Toast Crunch",
    "slug": "cinnamon-toast-crunch",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Cinnadust Cereal, Seasonal Flavors & Viral Brand Collabs",
    "description": "Cereal-aisle powerhouse behind nonstop Cinnadust crossovers — from limited-edition holiday cereals to Insomnia Cookies & popcorn collabs.",
    "accentColor": "#b45309"
  },
  {
    "name": "Chobani",
    "slug": "chobani",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Norwich, NY",
    "signatureItem": "Seasonal Coffee Creamers, Chobani Flip & Greek Yogurt Drops",
    "description": "Dairy and coffee-creamer favorite dropping cult seasonal flavors like Peppermint Mocha, Pumpkin Spice, and limited-edition Flip cups.",
    "accentColor": "#166534"
  },
  {
    "name": "Target (Favorite Day)",
    "slug": "target",
    "letter": "T",
    "segment": "Grocery",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Favorite Day Bakery & Seasonal Snacks, Good & Gather Finds",
    "description": "Retail giant's cult Favorite Day and Good & Gather grocery aisles rolling out seasonal trail mixes, ice creams, cookies, and holiday treats.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Sam's Club",
    "slug": "sams-club",
    "letter": "S",
    "segment": "Grocery",
    "headquarters": "Bentonville, AR",
    "signatureItem": "Member's Mark Seasonal Snacks, Cafe Deals & Bakery Drops",
    "description": "Warehouse club favorite releasing viral Member's Mark seasonal treats, oversized bakery items, and budget-friendly food-court specials.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Airheads",
    "slug": "airheads",
    "letter": "A",
    "segment": "Packaged Snacks",
    "headquarters": "Erlanger, KY",
    "signatureItem": "White Mystery Bar, Xtremes & Filled Bites",
    "description": "Playfully tangy taffy bar famous for White Mystery, Blue Raspberry, Watermelon, and Xtremes rainbow belts.",
    "accentColor": "#2563eb"
  },
  {
    "name": "Buc-ee's",
    "slug": "buc-ees",
    "letter": "B",
    "segment": "Grocery",
    "headquarters": "Lake Jackson, TX",
    "signatureItem": "Beaver Nuggets, Brisket Sandwiches & Homemade Fudge",
    "description": "Texas-born road-trip mega-destination famous for sweet caramel Beaver Nuggets, chopped brisket sandwiches, jerky walls, and seasonal bakery treats.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Butterfinger",
    "slug": "butterfinger",
    "letter": "B",
    "segment": "Packaged Snacks",
    "headquarters": "Parsippany, NJ",
    "signatureItem": "Crispety Peanut-Butter Bar, Minis & Marshmallow Drops",
    "description": "Flaky peanut-butter candy bar known for its signature crispety, crunchety layers and seasonal flavor twists.",
    "accentColor": "#eab308"
  },
  {
    "name": "Hi-Chew",
    "slug": "hi-chew",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Irvine, CA",
    "signatureItem": "Fruit Chews, Fantasy Mix, Dessert Mix & Reduced Sugar",
    "description": "Japanese fruit-chew favorite loved for true-to-fruit flavors like Mango, Green Apple, Grape, Strawberry, and limited-edition mystery mixes.",
    "accentColor": "#16a34a"
  },
  {
    "name": "Life Savers",
    "slug": "life-savers",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Five Flavors, Gummies, Collisions & Holiday Storybooks",
    "description": "Classic ring-shaped candy and gummies famous for Five Flavors, Wild Berries, Wint-O-Green mints, and holiday sweet storybooks.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Mike and Ike",
    "slug": "mike-and-ike",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Bethlehem, PA",
    "signatureItem": "Original Fruits, Mega Mix, Sour & Tropical Typhoon",
    "description": "Movie-theater chewy fruit candy icon rolling out Mega Mixes, Sour varieties, and seasonal holiday boxes.",
    "accentColor": "#15803d"
  },
  {
    "name": "Milky Way",
    "slug": "milky-way",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Original Caramel Nougat Bar, Midnight & Salted Caramel",
    "description": "Classic chocolate-covered nougat and caramel bar featuring Midnight dark chocolate, Salted Caramel, and seasonal spreads.",
    "accentColor": "#78350f"
  },
  {
    "name": "Peeps",
    "slug": "peeps",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Bethlehem, PA",
    "signatureItem": "Marshmallow Chicks, Holiday Shapes & Wild Soda Collabs",
    "description": "Seasonal marshmallow icon dropping Easter, Halloween, and holiday shapes alongside playful soda, cereal, and dessert collabs.",
    "accentColor": "#facc15"
  },
  {
    "name": "Rice Krispies Treats",
    "slug": "rice-krispies-treats",
    "letter": "R",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Original Marshmallow Squares, Homestyle & Blasted Flavors",
    "description": "Gooey puffed-rice marshmallow squares dropping Homestyle slabs, Chocolatey Drizzle, and limited-edition holiday varieties.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Swedish Fish",
    "slug": "swedish-fish",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "East Hanover, NJ",
    "signatureItem": "Original Red Fish, Assorted, Tails & Glow Ups",
    "description": "Unmistakable soft-and-chewy berry-flavored candy fish branching into dual-flavor Tails, Mini bags, and seasonal shapes.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Trolli",
    "slug": "trolli",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Sour Brite Crawlers, Gummy Pops & Gaming Collabs",
    "description": "Wildly sour gummy maker behind Sour Brite Crawlers, Peachie O's, and bold limited-edition flavors and gaming crossovers.",
    "accentColor": "#9333ea"
  },
  {
    "name": "Twizzlers",
    "slug": "twizzlers",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Hershey, PA",
    "signatureItem": "Strawberry Twists, Pull 'n' Peel, Nibs & Filled Twists",
    "description": "Iconic licorice-style twists famous for Strawberry, Cherry Pull 'n' Peel, Sweet & Sour Filled Twists, and seasonal mystery flavors.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Tastykake",
    "slug": "tastykake",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Philadelphia, PA",
    "signatureItem": "Butterscotch Krimpets, Kandy Kakes, Glazed Pies & Mini Donuts",
    "description": "Beloved Philly-born bakery brand famous for Butterscotch Krimpets, Peanut Butter Kandy Kakes, Junior Cakes, and seasonal holiday mini donuts.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Oatly",
    "slug": "oatly",
    "letter": "O",
    "segment": "Packaged Snacks",
    "headquarters": "Malmö, Sweden / New York, NY",
    "signatureItem": "Barista Edition Oatmilk, Dairy-Free Pints & Creamers",
    "description": "Oat-milk trailblazer behind Barista Edition oatmilk, dairy-free frozen desserts, creamers, and coffeehouse oat-milk collabs.",
    "accentColor": "#0f766e"
  },
  {
    "name": "Planet Oat",
    "slug": "planet-oat",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Lynnfield, MA",
    "signatureItem": "Extra Creamy Oatmilk, Seasonal Creamers & Non-Dairy Pints",
    "description": "America's #1 oatmilk brand found in grocery aisles and Dunkin' cafes nationwide, rolling out seasonal oatmilk creamers and dairy-free pints.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Blue Bell",
    "slug": "blue-bell",
    "letter": "B",
    "segment": "Packaged Snacks",
    "headquarters": "Brenham, TX",
    "signatureItem": "Homemade Vanilla, Christmas Cookies & Rotational Flavors",
    "description": "Cult-beloved Texas creamery famous for limited-edition seasonal tubs like Christmas Cookies, Gooey Butter Cake, and Dr Pepper Float.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Tillamook",
    "slug": "tillamook",
    "letter": "T",
    "segment": "Packaged Snacks",
    "headquarters": "Tillamook, OR",
    "signatureItem": "Extra Creamy Ice Cream, Waffle Cone Swirls & Aged Cheddar",
    "description": "Pacific Northwest dairy co-op prized for extra-creamy ice cream flavors, seasonal Holiday Sugar Cookie tubs, and specialty cheeses.",
    "accentColor": "#0369a1"
  },
  {
    "name": "Graeter's",
    "slug": "graeters",
    "letter": "G",
    "segment": "Packaged Snacks",
    "headquarters": "Cincinnati, OH",
    "signatureItem": "Black Raspberry Chocolate Chip & French Pot Pints",
    "description": "Small-batch Cincinnati French Pot ice cream maker famous for massive dark chocolate chips, Chunky Chunky Hippo, and seasonal bonus flavors.",
    "accentColor": "#7e22ce"
  },
  {
    "name": "Halo Top",
    "slug": "halo-top",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Mix-Ins Pints, Seasonal Flavors & Baking Mixes",
    "description": "Lighter ice cream favorite rolling out chunky Mix-Ins pints, limited-time holiday flavors, and single-serve mug cake mixes.",
    "accentColor": "#eab308"
  },
  {
    "name": "Magnum",
    "slug": "magnum",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Englewood Cliffs, NJ",
    "signatureItem": "Belgian Chocolate Bars, Double Caramel & Non-Dairy Almond",
    "description": "Indulgent Belgian-chocolate-dipped ice cream bar maker with Double Caramel, Ruby, BonBons, and creamy plant-based Non-Dairy bars.",
    "accentColor": "#92400e"
  },
  {
    "name": "Olipop",
    "slug": "olipop",
    "letter": "O",
    "segment": "Packaged Snacks",
    "headquarters": "Oakland, CA",
    "signatureItem": "Vintage Cola, Strawberry Vanilla & Seasonal Prebiotic Sodas",
    "description": "Modern prebiotic soda leader launching nostalgic flavors like Cream Soda, Crisp Apple, and limited-edition holiday & movie collabs.",
    "accentColor": "#0d9488"
  },
  {
    "name": "Poppi",
    "slug": "poppi",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Austin, TX",
    "signatureItem": "Strawberry Lemon, Doc Pop & Prebiotic Soda Drops",
    "description": "Boldly packaged prebiotic soda brand dropping viral limited-edition flavors, Punch Pop, and seasonal multipacks.",
    "accentColor": "#ec4899"
  },
  {
    "name": "Alani Nu",
    "slug": "alani-nu",
    "letter": "A",
    "segment": "Packaged Snacks",
    "headquarters": "Louisville, KY",
    "signatureItem": "Witch's Brew, Cherry Slush & Limited-Edition Energy Cans",
    "description": "Cult-favorite energy drink brand famous for fast-selling seasonal drops like Witch's Brew, Winter Wonderland, and Pink Slush.",
    "accentColor": "#db2777"
  },
  {
    "name": "AriZona",
    "slug": "arizona",
    "letter": "A",
    "segment": "Packaged Snacks",
    "headquarters": "Woodbury, NY",
    "signatureItem": "99¢ Tallboys, Green Tea, Mucho Mango & Fruit Snacks",
    "description": "Iconic 99-cent big-can iced tea and juice brand expanding into fruit snacks, hard teas, and playful limited-edition flavors.",
    "accentColor": "#14b8a6"
  },
  {
    "name": "Liquid Death",
    "slug": "liquid-death",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Los Angeles, CA",
    "signatureItem": "Sparkling Water, Dead Billionaire Tea & Wild Flavor Collabs",
    "description": "Comedic tallboy beverage brand known for Severed Lime, Sweet Reaper iced teas, electrolyte mixes, and outrageous flavor stunts.",
    "accentColor": "#18181b"
  },
  {
    "name": "Monster",
    "slug": "monster",
    "letter": "M",
    "segment": "Packaged Snacks",
    "headquarters": "Corona, CA",
    "signatureItem": "Monster Ultra, Juice Monster & Java Coffee Cans",
    "description": "Energy drink powerhouse constantly dropping new zero-sugar Ultra flavors, tropical Juice blends, and limited-edition collabs.",
    "accentColor": "#16a34a"
  },
  {
    "name": "Celsius",
    "slug": "celsius",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Boca Raton, FL",
    "signatureItem": "Sparkling Fizz-Free, Vibe Series & Essentials Energy",
    "description": "Fast-growing sparkling energy brand releasing fruity Vibe series cans, Essentials 16oz flavors, and seasonal drops.",
    "accentColor": "#f97316"
  },
  {
    "name": "Uncrustables",
    "slug": "uncrustables",
    "letter": "U",
    "segment": "Packaged Snacks",
    "headquarters": "Orrville, OH",
    "signatureItem": "Peanut Butter & Jelly, Hazelnut & Limited-Edition Fillings",
    "description": "Billion-dollar crustless freezer-aisle sandwich phenomenon expanding with Raspberry, Honey, Chocolate Flavored Hazelnut, and bright seasonal drops.",
    "accentColor": "#2563eb"
  },
  {
    "name": "Chex Mix",
    "slug": "chex-mix",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Traditional, Bold Party Blend & Muddy Buddies Drops",
    "description": "Crunchy party-mix classic constantly remixing savory seasonings and sweet Muddy Buddies limited-edition bags.",
    "accentColor": "#b45309"
  },
  {
    "name": "Smartfood",
    "slug": "smartfood",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Plano, TX",
    "signatureItem": "White Cheddar Popcorn, Movie Theater Butter & Sweet Collabs",
    "description": "Iconic black-bag White Cheddar popcorn brand dropping seasonal kettle corn, Doritos mashups, and sweet-and-salty collabs.",
    "accentColor": "#18181b"
  },
  {
    "name": "Keebler",
    "slug": "keebler",
    "letter": "K",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Fudge Stripes, E.L. Fudge & Limited-Edition Collabs",
    "description": "Hollow Tree cookie staple rolling out seasonal Fudge Stripes flavors, movie tie-ins, and nostalgic shortbread treats.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Slim Jim",
    "slug": "slim-jim",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Original Meat Sticks, Monster Sticks & Spicy Collabs",
    "description": "Convenience-store meat-stick legend launching bold spicy flavors, Sonic/Buffalo Wild Wings collabs, and Savage-sized sticks.",
    "accentColor": "#eab308"
  },
  {
    "name": "Combos",
    "slug": "combos",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Newark, NJ",
    "signatureItem": "Cheddar Cheese Pretzel, Pizzeria & Buffalo Blue Cheese",
    "description": "Road-trip stuffed pretzel and cracker classic known for Pizzeria, Cheddar Cheese, and limited-time bold savory fillings.",
    "accentColor": "#2563eb"
  },
  {
    "name": "KIND",
    "slug": "kind",
    "letter": "K",
    "segment": "Packaged Snacks",
    "headquarters": "New York, NY",
    "signatureItem": "Dark Chocolate Nuts & Sea Salt Bars, Frozen Bars & Granola",
    "description": "Nut-bar and frozen-treat brand launching dairy-free KIND Frozen bars, seasonal flavors, and crunchy breakfast clusters.",
    "accentColor": "#18181b"
  },
  {
    "name": "Waffle House",
    "slug": "waffle-house",
    "letter": "W",
    "segment": "Casual & Diner",
    "headquarters": "Norcross, GA",
    "signatureItem": "All-Star Special, Scattered & Smothered Hashbrowns & Pecan Waffles",
    "description": "24/7 Southern diner icon beloved for golden waffles, custom hashbrown combos, patty melts, and occasional seasonal pie & syrup drops.",
    "accentColor": "#facc15"
  },
  {
    "name": "Church's Texas Chicken",
    "slug": "churchs-texas-chicken",
    "letter": "C",
    "segment": "Fast Food",
    "headquarters": "Atlanta, GA",
    "signatureItem": "Honey-Butter Biscuits, Spicy Fried Chicken & Fried Okra",
    "description": "Bold Southern fried chicken chain famous for Honey-Butter Biscuits, jalapeño bombers, and value-packed Texas chicken deals.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Wetzel's Pretzels",
    "slug": "wetzels-pretzels",
    "letter": "W",
    "segment": "Coffee & Bakery",
    "headquarters": "Pasadena, CA",
    "signatureItem": "Wetzel Bitz, Sinful Cinnamon & Pizza Bitz",
    "description": "Mall and boardwalk soft-pretzel favorite dropping limited-time sweet and savory Bitz, frozen lemonades, and boba drinks.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Jelly Belly",
    "slug": "jelly-belly",
    "letter": "J",
    "segment": "Packaged Snacks",
    "headquarters": "Fairfield, CA",
    "signatureItem": "50 Official Flavors, BeanBoozled & Pop-Culture Collabs",
    "description": "Gourmet jelly bean pioneer behind Buttered Popcorn, Very Cherry, BeanBoozled mystery challenges, and playful licensed flavor drops.",
    "accentColor": "#dc2626"
  },
  {
    "name": "SunnyD",
    "slug": "sunny-d",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Cincinnati, OH",
    "signatureItem": "Tangy Original Orange, Vodka Seltzer & Seasonal Punches",
    "description": "Nostalgic citrus punch icon branching into bold seasonal punches, sparkling collabs, and grocery aisle refreshments.",
    "accentColor": "#f97316"
  },
  {
    "name": "Lunchables",
    "slug": "lunchables",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Cracker Stackers, Pizza Kits, Nachos & Uploaded Trays",
    "description": "Lunchbox staple rolling out new snackable trays, grilled-cheese and pizza twists, and fun limited-edition collabs.",
    "accentColor": "#eab308"
  },
  {
    "name": "Spindrift",
    "slug": "spindrift",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Newton, MA",
    "signatureItem": "Real Squeezed Fruit Sparkling Water & Spindrift Soda",
    "description": "Cult-favorite sparkling water made with real squeezed fruit, dropping seasonal cans like Nojito, Blood Orange Tangerine, and Spindrift Soda.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Campbell's",
    "slug": "campbells",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Camden, NJ",
    "signatureItem": "Chunky Soups, Grilled Cheese & Tomato Collabs & Seasonal Cans",
    "description": "Iconic red-and-white soup maker dropping bold Chunky collabs, Ghost Pepper Chicken Noodle, and limited-edition nostalgic flavors.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Progresso",
    "slug": "progresso",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Rich & Hearty Soups, Soup Drops & Pitmaster Flavors",
    "description": "Pantry soup staple making headlines with viral Chicken Noodle Soup Drops hard candies, Pitmaster BBQ soups, and seasonal bowls.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Snyder's of Hanover",
    "slug": "snyders-of-hanover",
    "letter": "S",
    "segment": "Packaged Snacks",
    "headquarters": "Hanover, PA",
    "signatureItem": "Honey Mustard & Onion Pretzel Pieces, Twisted Sticks & Pounds",
    "description": "America's pretzel bakery leader famous for ultra-seasoned Honey Mustard & Onion Pieces, Hot Buffalo Wing, and seasonal flavors.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "DiGiorno",
    "slug": "digiorno",
    "letter": "D",
    "segment": "Packaged Snacks",
    "headquarters": "Solon, OH",
    "signatureItem": "Rising Crust, Croissant Crust, Classic Crust & Holiday Pizzas",
    "description": "Freezer-aisle pizza heavyweight known for Croissant Crust, Stuffed Crust, Detroit Style, and playful limited-edition collabs.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Hot Pockets",
    "slug": "hot-pockets",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Solon, OH",
    "signatureItem": "Pepperoni Pizza, Philly Steak & Cheese & Deliwich Melts",
    "description": "Microwaveable stuffed-sandwich staple launching Big & Bold flavors, Spicy Chicken, and creative limited-edition collabs.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Kraft Mac & Cheese",
    "slug": "kraft-mac-and-cheese",
    "letter": "K",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Original Blue Box, Shapes, Plant-Based NotMac&Cheese & Wild Flavors",
    "description": "Iconic blue-box mac & cheese rolling out bold flavor drops like Jalapeño, Pizza, Apple Pie stunts, and dairy-free NotMac&Cheese.",
    "accentColor": "#2563eb"
  },
  {
    "name": "Heinz",
    "slug": "heinz",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Pittsburgh, PA",
    "signatureItem": "Tomato Ketchup, Sauce Mashups, Pickle Ketchup & Limited Drops",
    "description": "Condiment giant constantly dropping viral flavor mashups like Kranch, Mayochup, Pickle Ketchup, and pop-culture sauce collabs.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "Hidden Valley",
    "slug": "hidden-valley",
    "letter": "H",
    "segment": "Packaged Snacks",
    "headquarters": "Oakland, CA",
    "signatureItem": "Original Ranch, Secret Sauce, Seasoning Shakers & Wild Collabs",
    "description": "Ranch dressing icon dropping spicy ranch variations, Garlic Ranch, Cheez-It/ice cream collabs, and limited-edition holiday merch.",
    "accentColor": "#15803d"
  },
  {
    "name": "Frank's RedHot",
    "slug": "franks-redhot",
    "letter": "F",
    "segment": "Packaged Snacks",
    "headquarters": "Hunt Valley, MD",
    "signatureItem": "Original Cayenne, Buffalo Wing Sauce, Dill Pickle & Dry Seasonings",
    "description": "Buffalo-wing hot sauce pioneer branching into Dill Pickle Hot Sauce, Nashville Hot, frozen appetizers, and snack collabs.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Nutella",
    "slug": "nutella",
    "letter": "N",
    "segment": "Packaged Snacks",
    "headquarters": "Parsippany, NJ",
    "signatureItem": "Hazelnut Spread, Nutella Biscuits, B-ready & Plant-Based Jars",
    "description": "Cult-beloved chocolate-hazelnut spread expanding into Nutella Biscuits, Nutella & Go, Peanut spread, and bakery collabs.",
    "accentColor": "#78350f"
  },
  {
    "name": "Jif",
    "slug": "jif",
    "letter": "J",
    "segment": "Packaged Snacks",
    "headquarters": "Orrville, OH",
    "signatureItem": "Creamy Peanut Butter, Peanut Butter & Chocolate Spread & Squeezables",
    "description": "Pantry peanut-butter icon launching Peanut Butter & Chocolate flavored spread, Squeeze pouches, and seasonal baking collabs.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Cheerios",
    "slug": "cheerios",
    "letter": "C",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Honey Nut, Veggie Blends, Protein Shakes & Seasonal O's",
    "description": "Breakfast-aisle icon releasing Cheerios Protein, Pumpkin Spice, Frosted Lemon, and limited-edition seasonal flavors.",
    "accentColor": "#eab308"
  },
  {
    "name": "Lucky Charms",
    "slug": "lucky-charms",
    "letter": "L",
    "segment": "Packaged Snacks",
    "headquarters": "Minneapolis, MN",
    "signatureItem": "Marshmallow Cereal, Just Magical Marshmallows & S'mores",
    "description": "Marshmallow-packed cereal favorite dropping Just Magical Marshmallows pouches, seasonal shapes, and ice cream/bakery collabs.",
    "accentColor": "#16a34a"
  },
  {
    "name": "Frosted Flakes",
    "slug": "frosted-flakes",
    "letter": "F",
    "segment": "Packaged Snacks",
    "headquarters": "Battle Creek, MI",
    "signatureItem": "Original Flakes, Cinnamon French Toast, Chocolate & Strawberry Milkshake",
    "description": "Tony the Tiger's crunchy corn-flake classic expanding with Milkshake flavors, Cinnamon French Toast, and limited-edition collabs.",
    "accentColor": "#0284c7"
  },
  {
    "name": "Froot Loops",
    "slug": "froot-loops",
    "letter": "F",
    "segment": "Packaged Snacks",
    "headquarters": "Battle Creek, MI",
    "signatureItem": "Original Fruit Rings, Marshmallow Froot Loops & Color-Changing Drops",
    "description": "Toucan Sam's colorful cereal staple rolling out Wild Berry, Marshmallow, Pop-Tarts, and candy/ice cream collabs.",
    "accentColor": "#db2777"
  },
  {
    "name": "Quaker",
    "slug": "quaker",
    "letter": "Q",
    "segment": "Packaged Snacks",
    "headquarters": "Chicago, IL",
    "signatureItem": "Instant Oatmeal, Chewy Granola Bars, Rice Crisps & Seasonal Oats",
    "description": "Oat-powered breakfast and snack brand launching seasonal Chewy bars, crispy Rice Crisps flavors, and limited-time oatmeal drops.",
    "accentColor": "#1d4ed8"
  },
  {
    "name": "Utz",
    "slug": "utz",
    "letter": "U",
    "segment": "Packaged Snacks",
    "headquarters": "Hanover, PA",
    "signatureItem": "Original Potato Chips, Pub Mix, Cheese Balls & Mike's Hot Honey",
    "description": "East Coast snack powerhouse famous for giant Cheese Ball barrels, Pub Mix, Crab Chips, and bold limited-edition flavors.",
    "accentColor": "#dc2626"
  },
  {
    "name": "Kettle Brand",
    "slug": "kettle-brand",
    "letter": "K",
    "segment": "Packaged Snacks",
    "headquarters": "Salem, OR",
    "signatureItem": "Sea Salt & Vinegar, Jalapeño, Air Fried & Gochujang Chips",
    "description": "Thick-cut kettle-cooked chip pioneer dropping bold culinary flavors like Spicy Queso, Chamoy, Air Fried, and Truffle Sea Salt.",
    "accentColor": "#ca8a04"
  },
  {
    "name": "Planters",
    "slug": "planters",
    "letter": "P",
    "segment": "Packaged Snacks",
    "headquarters": "Austin, MN",
    "signatureItem": "Dry Roasted Peanuts, Nut-rition Mixes, Cheez Balls & Flavored Cashews",
    "description": "Mr. Peanut's snack-aisle staple rolling out Dill Pickle Cashews, Cinnamon Brown Sugar cashews, and nostalgic Cheez Balls.",
    "accentColor": "#eab308"
  },
  {
    "name": "Wheat Thins",
    "slug": "wheat-thins",
    "letter": "W",
    "segment": "Packaged Snacks",
    "headquarters": "East Hanover, NJ",
    "signatureItem": "Original, Sundried Tomato & Basil, Ranch & Spicy Sweet Chili",
    "description": "Crispy toasted wheat cracker favorite launching bold seasonal flavors, Big Wheat Thins, and snack-aisle collabs.",
    "accentColor": "#d97706"
  },
  {
    "name": "Outback Steakhouse",
    "slug": "outback-steakhouse",
    "letter": "O",
    "segment": "Casual & Diner",
    "headquarters": "Tampa, FL",
    "signatureItem": "Bloomin' Onion, Aussie Cheese Fries, Ribeye & Seasonal Cocktails",
    "description": "Steakhouse chain famous for the Bloomin' Onion, Walkabout Wednesday deals, Three-Course Aussie meals, and limited-time desserts.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "LongHorn Steakhouse",
    "slug": "longhorn-steakhouse",
    "letter": "L",
    "segment": "Casual & Diner",
    "headquarters": "Orlando, FL",
    "signatureItem": "Outlaw Ribeye, Wild West Shrimp, Parmesan Crusted Chicken & Molten Cake",
    "description": "Grill-focused steakhouse known for bold signature steaks, Wild West Shrimp, seasonal cocktails, and generous lunch combos.",
    "accentColor": "#78350f"
  },
  {
    "name": "P.F. Chang's",
    "slug": "pf-changs",
    "letter": "P",
    "segment": "Casual & Diner",
    "headquarters": "Scottsdale, AZ",
    "signatureItem": "Chang's Chicken Lettuce Wraps, Dynamite Shrimp & Seasonal Wok Drops",
    "description": "Asian bistro favorite famous for Chicken Lettuce Wraps, Mongolian Beef, seasonal wok-fired menus, and freezer-aisle meals.",
    "accentColor": "#b91c1c"
  },
  {
    "name": "TGI Fridays",
    "slug": "tgi-fridays",
    "letter": "T",
    "segment": "Casual & Diner",
    "headquarters": "Dallas, TX",
    "signatureItem": "Loaded Potato Skins, Whiskey-Glaze Ribs, Wings & Freezer Snacks",
    "description": "Classic casual-dining hangout known for Whiskey-Glaze burgers, Loaded Potato Skins, big drink specials, and supermarket frozen apps.",
    "accentColor": "#dc2626"
  }
];

// Original BrandBite editorial dispatches & first-hand taste tests.
// Never add fabricated taste-test scores; roundups omit `review` until tasted in person.
export const ARTICLES: Article[] = [
  {
    id: "orig-airheads-candy-chicken-sandy-brand-stunt",
    slug: "airheads-candy-chicken-sandy-brand-stunt",
    title:
      "Move Over, Popeyes: We Are Ready to Review the Airheads Candy Chicken Sandy (Yes, It's a Joke Drop)",
    seoTitle:
      "Airheads Candy Chicken Sandy: Playful Brand Stunt in the Chicken Sandwich Wars",
    seoDescription:
      "Heads up — not a real menu item! Airheads proudly entered the Chicken Sandwich Wars with a crispy chicken sandwich on a bun woven from sour rainbow Airheads Xtremes Belts.",
    subtitle:
      "Airheads proudly entered the Chicken Sandwich Wars with a crispy chicken sandwich served on a bun woven out of sour rainbow Airheads Xtremes Belts — and honestly, our taste-test clipboard is ready.",
    type: "Brand Stunt",
    brand: "Airheads",
    brandSlug: "airheads",
    category: "Chicken & Wings",
    publishedAt: "2026-12-06",
    publishedTimestamp: "2026-12-06T11:20:00Z",
    publishedDateFormatted: "Dec 6, 2026",
    author: "BrandBite Desk",
    image: "/images/reviews/airheads-candy-chicken-sandy-brand-stunt.jpg",
    imageAlt:
      "Airheads Original Candy Chicken Sandy — crispy fried chicken sandwich served on a bun woven from sour rainbow Airheads Xtremes Belts",
    excerpt:
      "Heads up: not a real drive-thru item! Airheads proudly entered the Chicken Sandwich Wars with a crispy chicken sandwich on a bun woven out of sour rainbow Airheads Xtremes Belts.",
    tags: ["airheads", "brand-stunt", "chicken-sandwich-wars", "candy"],
    body: [
      "Popeyes, Chick-fil-A, and KFC have spent years trading blows in the Chicken Sandwich Wars — and apparently the entire time, they were sleeping on the most chaotic contender in the candy aisle.",
      "Right on the [official Airheads Latest page](https://www.airheads.com/latest/), the candy brand is still proudly celebrating **\"The Original Candy Chicken Sandy\"**: a crispy fried chicken sandwich stacked inside a bun made entirely out of sour rainbow **Airheads Xtremes Belts**. As Airheads puts it, it was *\"the first and only candy to enter the chicken wars and totally dominate for a whole day.\"*",
      "**Why we're ridiculously excited (strictly in spirit):** Look, we take our crispy chicken sandwiches seriously around here — brioche buns, dill pickles, spicy mayo, the whole deal. Naturally, the next logical culinary evolution is swapping toasted brioche for tart, sugar-dusted rainbow taffy belts that will absolutely glue your jaw shut before you finish bite two. Do we have questions? Several. Would we still bravely line up at the Airheads food truck with a 10-point scorecard if they ever bring it back? Without hesitation.",
    ],
  },
  {
    id: "orig-entenmanns-hot-cocoa-marshmallow-donuts-review-2026",
    slug: "entenmanns-hot-cocoa-marshmallow-donuts-review-2026",
    title:
      "Review: Entenmann's Hot Cocoa Marshmallow Donuts Bring Crunchy Lucky Charms-Style Bits to a Nostalgic Aisle Classic",
    seoTitle:
      "Entenmann's Hot Cocoa Marshmallow Donuts Review (2026): Taste Test, Price & Verdict",
    seoDescription:
      "First-hand BrandBite taste test of Entenmann's limited-edition 2026 Hot Cocoa Marshmallow Donuts (8-count, $6.99 SRP) — honest 3.25/5 score, crunchy marshmallow texture notes, and where to find them.",
    subtitle:
      "Our first-hand supermarket taste test of Entenmann's limited-edition winter donuts — classic chocolate coating, surprisingly crunchy marshmallows, and a solid 3.25/5 winter pick.",
    type: "Review",
    brand: "Entenmann's",
    brandSlug: "entenmanns",
    category: "Cookies & Sweets",
    publishedAt: "2026-12-05",
    publishedTimestamp: "2026-12-05T21:05:00Z",
    publishedDateFormatted: "Dec 5, 2026",
    author: "Matty B",
    image: "/images/posts/entenmanns-hot-cocoa-marshmallow-donuts-review-2026.jpg",
    imageAlt:
      "Box of limited-edition Entenmann's 8 Hot Cocoa Marshmallow Donuts held up in front of the supermarket bakery aisle",
    excerpt:
      "Entenmann's limited-edition Hot Cocoa Marshmallow Donuts are a fun winter shakeup on the classic grocery-aisle box — scoring 3.25/5 (6.5/10) with standard chocolate frosting and crunchy, Lucky Charms-style marshmallow bits.",
    tags: [
      "entenmanns",
      "donuts",
      "hot-cocoa",
      "marshmallow",
      "winter-2026",
      "taste-test",
      "grocery",
    ],
    isFeatured: true,
    ltoEndDate: "2027-01-31",
    quickFacts: {
      launchDate: "November 2026",
      endDate: "Through January 2027 (limited edition)",
      price: "$6.99 SRP (often ~$4.97–$5.99 on sale) • 8-count box",
      whereToGet: "Supermarkets nationwide (bakery & snack aisle)",
    },
    review: {
      rating: 6.5,
      verdict: "Worth Trying",
      pricePaid: "$6.99 SRP (8-count box)",
      availability: "Supermarkets nationwide through January 2027",
      pros: [
        "Fun winter shakeup on Entenmann's nostalgic grocery-aisle donut lineup",
        "Generous scatter of crunchy marshmallow bits across every chocolate-coated donut",
        "Easy, snackable 8-count box that holds up well for dunking in coffee or hot cocoa",
      ],
      cons: [
        "Noticeably drier cake texture than fresh donut-shop picks like Dunkin' or Krispy Kreme",
        "Marshmallow bits are crunchy like Lucky Charms rather than soft, gooey campfire marshmallows",
        "Still trails Entenmann's all-time Crumb Topped Donuts",
      ],
    },
    gallery: [
      {
        src: "/images/posts/entenmanns-hot-cocoa-marshmallow-donuts-review-2026-ig-2.jpg",
        alt: "Open 8-count holiday box of Entenmann's Hot Cocoa Marshmallow Donuts",
        caption: "All 8 chocolate-coated donuts inside the limited-edition red holiday box.",
      },
      {
        src: "/images/posts/entenmanns-hot-cocoa-marshmallow-donuts-review-2026-ig-3.jpg",
        alt: "Close-up of a single Entenmann's Hot Cocoa Marshmallow Donut covered in white crunchy marshmallow bits",
        caption: "Up close: glossy chocolate shell studded with crisp, Lucky Charms-style marshmallow bits.",
      },
      {
        src: "/images/posts/entenmanns-hot-cocoa-marshmallow-donuts-review-2026-ig-4.jpg",
        alt: "Cross-section bite of Entenmann's Hot Cocoa Marshmallow Donut showing dark cocoa cake crumb",
        caption: "Inside the bite: classic Entenmann's chocolate cake crumb — drier than a donut shop, built for dunking.",
      },
    ],
    body: [
      "**First-hand verdict: 3.25 / 5 (6.5 / 10) — Worth Trying.** [Entenmann's Hot Cocoa Marshmallow Donuts](https://www.entenmanns.com/p/hot-cocoa-marshmallow-donuts) are a fun seasonal winter variety of their classic boxed cake donuts. If you've never had an Entenmann's donut before, you'll notice right away that they're quite a bit drier than fresh-shop offerings from Dunkin' or Krispy Kreme — though if you grew up grabbing that white-and-blue box off the supermarket shelf, there's a built-in nostalgia factor that makes them easy to love.",
      "If you're reaching for an Entenmann's box on your next supermarket run, the Hot Cocoa Marshmallow Donuts are a genuinely fun shakeup on their usual lineup — even if their [Crumb Topped Donuts](https://www.entenmanns.com/p/8-crumb-donuts) still hold the crown as our personal favorite. The base donut delivers a pretty standard chocolate flavor, while the \"marshmallows\" sprinkled on top are surprisingly **crunchy**. Honestly, you might not even guess they were marshmallows unless someone told you — they lean far closer to **Lucky Charms cereal marshmallows** than soft, melty campfire ones.",
      "That crunch actually adds a nice bit of texture against the smooth chocolate coating and dense cocoa cake crumb. It's not going to unseat a fresh bakery cruller, but I'll definitely finish the box — and I'd happily pick up another next winter.",
      "**Where to find them & winter lineup:** [Entenmann's Hot Cocoa Marshmallow Donuts](https://www.entenmanns.com/p/hot-cocoa-marshmallow-donuts) are stocked in supermarkets nationwide through **January 2027** in an **8-count (17 oz) box** at a **$6.99 SRP** (frequently spotted around $4.97–$5.99 on store promo). They arrived alongside two other seasonal releases from Entenmann's and Little Bites: **Snow Puffs Powdered Donut Holes** ($5.69 SRP, through December) and **Little Bites Hot Cocoa Mini Muffins** ($5.69 SRP, through February 2027).",
      "**Dairy-Free & Oat Milk Watch:** Entenmann's Hot Cocoa Marshmallow Donuts contain milk (nonfat milk, buttermilk, and whey), eggs, wheat, and soy, and there is no dedicated dairy-free version in the winter lineup. That said, because these cake donuts lean slightly on the drier side, they're practically made for dunking into a hot **oat-milk latte** or creamy **oat-milk hot cocoa** on a cold morning.",
    ],
  },
  {
    id: "orig-ben-and-jerrys-razz-up-2026",
    slug: "ben-and-jerrys-razz-up-crackling-fudge-ice-cream-2026",
    title:
      "Ben & Jerry's 'Razz Up!' Pairs Black Raspberry Ice Cream With Crackling Fudge Chunks",
    seoTitle:
      "Ben & Jerry's Razz Up! Ice Cream: Flavors, Where to Buy & Dairy-Free Note",
    subtitle:
      "One of our all-time favorite pint makers dropped a Limited Batch black raspberry ice cream loaded with raspberry swirls and popping crackling fudge chunks — plus our favorite oat-milk dairy-free picks.",
    type: "Limited-Time Offer",
    brand: "Ben & Jerry's",
    brandSlug: "ben-and-jerrys",
    category: "Cookies & Sweets",
    publishedAt: "2026-12-03",
    publishedTimestamp: "2026-12-04T03:26:00Z",
    publishedDateFormatted: "Dec 3, 2026",
    author: "BrandBite Desk",
    image: "/images/posts/ben-and-jerrys-razz-up-2026.jpg",
    imageAlt:
      "Ben & Jerry's Limited Batch Razz Up! pint and chocolate-dipped waffle cone filled with black raspberry ice cream, raspberry swirls, and crackling fudge chunks",
    excerpt:
      "Ben & Jerry's Limited Batch Razz Up! mixes black raspberry ice cream, raspberry swirls, and popping crackling fudge chunks — plus our oat-milk non-dairy picks.",
    ltoEndDate: "Limited Batch (while supplies last)",
    quickFacts: {
      launchDate: "Available now (Limited Batch)",
      endDate: "While supplies last",
      price: "~$5.49–$6.99 per pint (varies by retailer)",
      whereToGet: "Grocery freezers nationwide & Ben & Jerry's Scoop Shops",
    },
    tags: [
      "ben-and-jerrys",
      "razz-up",
      "ice-cream",
      "limited-batch",
      "black-raspberry",
      "gluten-free",
      "dairy-free-watch",
      "oat-milk",
    ],
    isFeatured: true,
    body: [
      "We make zero secret of how much we love **Ben & Jerry's** around here — whenever Vermont's finest drops a fresh Limited Batch pint, our freezer door is basically already open. Their bold Limited Batch release, [Razz Up!](https://www.benjerry.com/flavors/razz-up-ice-cream), brings a genuinely fun textural twist we haven't seen in a pint in a long time: **black raspberry ice cream** layered with bright **raspberry swirls** and **all-new crackling fudge chunks**.",
      "**What makes those crackling fudge chunks special:** Instead of standard chocolate chips, Ben & Jerry's packed rich cocoa fudge chunks with popping-candy crackle (carbon dioxide bubbles sealed inside the fudge), so each bite gives you tart-sweet black raspberry puree, jammy raspberry ribbons, and a playful little fizz-and-pop as the chocolate melts. Bonus for gluten-free scoopers: Razz Up! is also **Certified Gluten-Free** and Fairtrade certified, wrapped in vibrant \"People Power\" pint artwork created by Chicago-based artist Monica Trinidad.",
      "**Where to grab a pint (or a cone):** Razz Up! is a **Limited Batch** release, meaning once freezers clear out, it's headed for the Flavor Graveyard. You can hunt down 16 oz pints in grocery store freezers nationwide (typically around **$5.49–$6.99** depending on the store), check local stock through [Ben & Jerry's flavor finder](https://www.benjerry.com/ice-cream-near-me/instant-ice-cream-delivery-near-me), or order it fresh in a chocolate-dipped waffle cone at participating [Ben & Jerry's Scoop Shops](https://www.benjerry.com/scoop-shops/menu).",
      "**Dairy-Free & Oat Milk Watch:** Since we always keep an eye out for plant-based options on exciting dairy drops — and we are **huge oat milk fans** — here's the scoop: **Razz Up! is currently dairy-only** (made with cream, skim milk, and egg yolks), with no Non-Dairy Razz Up! pint announced yet. That said, Ben & Jerry's upgraded its entire [Non-Dairy lineup](https://www.benjerry.com/flavors/non-dairy) to a super-creamy **oat milk base**, and it's easily one of the best dairy-free bases in the freezer aisle. If you're skipping dairy and craving that berry-and-fudge energy, grab their Oat Milk [Cherry Garcia Non-Dairy](https://www.benjerry.com/flavors/cherry-garcia-non-dairy) (sweet cherries + fudge flakes) or [Strawberry Swirl Non-Dairy](https://www.benjerry.com/flavors/strawberry-swirl-non-dairy) — and fingers crossed Ben & Jerry's brings crackling fudge chunks to an oat milk pint next!",
      "Have you tracked down a pint of Razz Up! yet — and are you team black raspberry + popping fudge, or holding out for an oat milk non-dairy version? Let us know in the comments below!",
    ],
  },
  {
    id: "roundup-national-cookie-day-2026-deals",
    slug: "national-cookie-day-2026-free-cookies-and-deals",
    title:
      "National Cookie Day 2026: Every Free Cookie, BOGO Deal & Promo Code for Dec. 4",
    seoTitle: "National Cookie Day 2026: Free Cookies & Promo Codes (Dec 4)",
    subtitle:
      "From free cookies at Great American Cookies, Subway, and Circle K (code COOKIE26) to Insomnia's one-day-only Chocolate Meltdown and Pepperidge Farm's free Holiday Cookie Courier drops — here's your full Dec. 4 game plan.",
    type: "Deal",
    brand: "National Cookie Day Deals",
    brandSlug: "insomnia-cookies",
    category: "Cookies & Sweets",
    publishedAt: "2026-12-03",
    publishedTimestamp: "2026-12-04T02:38:00Z",
    publishedDateFormatted: "Dec 3, 2026",
    author: "BrandBite Desk",
    image: "/images/posts/national-cookie-day-2026-deals.jpg",
    imageAlt:
      "Stack of Insomnia Cookies' one-day-only Chocolate Meltdown brown sugar cookies filled with melty chocolate for National Cookie Day 2026",
    excerpt:
      "National Cookie Day 2026 (Dec. 4) freebies & codes: Circle K code COOKIE26, free Great American Cookies, Insomnia Chocolate Meltdown, Subway, Panera BOGO & more.",
    dealCode: "COOKIE26",
    ltoEndDate: "Dec 4, 2026 (select offers through Dec 23)",
    quickFacts: {
      launchDate: "Friday, Dec 4, 2026",
      endDate: "Dec 4 (select promos through Dec 23)",
      promoCode: "COOKIE26 (Circle K) · JOY10 (Mrs. Fields)",
      promoCodes: [
        { code: "COOKIE26", label: "Circle K" },
        { code: "JOY10", label: "Mrs. Fields" },
      ],
      whereToGet:
        "Great American Cookies, Insomnia, Subway, Circle K, Panera, Pepperidge Farm & more",
    },
    tags: [
      "national-cookie-day",
      "deals",
      "freebies",
      "promo-codes",
      "insomnia-cookies",
      "subway",
      "panera-bread",
      "crumbl",
      "7-eleven",
      "dairy-queen",
      "milano",
    ],
    isFeatured: true,
    body: [
      "**National Cookie Day** lands on **Friday, December 4, 2026**, and chains nationwide are rolling out straight-up freebies, one-day-only flavors, BOGO offers, and app promo codes. **Quick tip before you head out:** Most of these perks run through free loyalty apps, so downloading and signing up tonight means your rewards are ready to scan first thing Friday morning.",
      "1. [Great American Cookies](https://www.greatamericancookies.com/rewards/) — **FREE Original Chocolate Chip or Sugar Cookie (No Purchase Needed):** Kicking off its 50th birthday celebrations, Great American Cookies is treating Rewards members to one free Regular Original Chocolate Chip or Sugar Cookie on Dec. 4. Redeem in-store through the Great American Cookies app at participating bakeries while supplies last.",
      "2. [Insomnia Cookies](https://insomniacookies.com/) — **24-Hour-Only Chocolate Meltdown + FREE Classic Cookie:** On Dec. 4 only, Insomnia is debuting the **Chocolate Meltdown** — a warm brown sugar cookie stuffed with creamy chocolate filling and melty chocolate chunks. Order one in-store or online and you'll score a **free Classic Cookie** right alongside it while supplies last.",
      "3. [Pepperidge Farm Holiday Cookie Courier](https://pepperidgefarmholiday.com/) — **Send a FREE Holiday Cookie Box Online (3 Drops):** Pepperidge Farm is bringing back its Holiday Cookie Courier with Lacey Chabert so you can surprise someone with a free festive box containing two full-size bags (**Chessmen** and **Milano Mint Chocolate**) plus a personalized note. Drops go live on Dec. 4 at **9 a.m., noon, and 2 p.m. ET** while supplies last — set an alarm because they go fast.",
      "4. [Subway Sub Club](https://www.subway.com/en-us/rewards) — **FREE Freshly Baked Cookie With Any Purchase:** Sub Club rewards members can add a free freshly baked cookie (Chocolate Chip, Double Chocolate Chip, Oatmeal Raisin, White Chocolate Macadamia Nut, or Raspberry Cheesecake, depending on location) to any purchase on Dec. 4 at participating restaurants.",
      "5. [Circle K Inner Circle](https://www.circlek.com/inner-circle) — **App Cookie Offer With Code** `COOKIE26` **:** Open the Circle K app on Dec. 4, head to **Account > Redeem Code**, and enter promo code `COOKIE26` to unlock Circle K's National Cookie Day cookie deal (check your app screen at redemption, as local Inner Circle markets vary between a straight free cookie and a BOGO free cookie).",
      "6. [Panera Bread (MyPanera)](https://www.panerabread.com/en-us/mypanera/meet-mypanera.html) — **BOGO Free Cookie:** MyPanera members automatically get a **Buy One, Get One Free** cookie reward loaded to their account on Friday, Dec. 4 (limit one per customer at participating cafés).",
      "7. [7-Eleven / 7NOW Delivery](https://www.7-eleven.com/7now) — **Two Freshly Baked Cookies for $1:** Ordering in? Grab two freshly baked cookies for **$1** via 7NOW Delivery on Dec. 4 — choose from semisweet chocolate chunk, red velvet, peanut butter, and sugar cookies.",
      "8. [Freddy's Frozen Custard & Steakburgers](https://www.freddys.com/rewards) — **BOGO Free Chocolate Chip Custard Cookies (Dec. 4–10):** Freddy's is stretching the celebration a full week. Rewards members can score BOGO free individual Chocolate Chip Custard Cookies or BOGO free 4-packs from Dec. 4 through Dec. 10.",
      "9. [Mrs. Fields](https://www.mrsfields.com/) — **$10 Off Cookie Cakes With Code** `JOY10` **+ Free Dozen Nibblers In-Shop:** Planning a holiday party? Take **$10 off** online Cookie Cake orders of $50+ through Dec. 23 using promo code `JOY10` at checkout, or grab a **free dozen Nibblers** in-shop when you buy a medium holiday tin.",
      "10. [Dairy Queen](https://www.dairyqueen.com/en-us/dq-rewards/) & [Crumbl](https://crumblcookies.com/) — **App Savings & Sweet Bonus Stops:** DQ Rewards members get **$3 off a $10+ app order** through Dec. 4 plus **free direct delivery** through Dec. 6 (prime timing for the Holiday Cookie Swap Blizzard lineup). Over at Crumbl, check your local bakery and app on Dec. 4 for reported in-store **Buy a 6-Pack, Get a 7th Treat Free** offers (alongside Crumbl's new 99¢ value-menu bites).",
      "**Bonus holiday cookie stops worth knowing:** In New York or Chicago, the first 100 guests at [Harry Potter Shops](https://www.harrypottershop.com/) on Dec. 4 get a free Weasley-inspired Sweater Cookie; [Sam's Club](https://www.samsclub.com/) is running its daily 10 a.m.–2 p.m. in-club holiday cookie hunt through Dec. 24; and [Nestlé Toll House](https://www.tollhouse.com/adventcalendar) drops the final batch of its $29.99 12-Day Advent Calendar on Dec. 4 at 2 p.m. ET.",
      "Which stop are you hitting first on Friday — a warm Chocolate Meltdown from Insomnia, a free Great American cookie, or trying your luck on the 9 a.m. Pepperidge Farm drop? Let us know in the comments below!",
    ],
  },
  {
    id: "orig-cinnamon-toast-crunch-big-squares-2026-12-02",
    slug: "cinnamon-toast-crunch-big-squares-snack-pouch-2026",
    title:
      "Cinnamon Toast Crunch Is Tripling the Size of Its Squares — and Ditching the Cereal Box",
    seoTitle: "Cinnamon Toast Crunch Big Squares (2027): Flavors & Price",
    subtitle:
      "General Mills is turning the cult-favorite cereal into handheld Big Squares in resealable snack pouches, launching in Original and S'mores in January 2027.",
    type: "News",
    brand: "Cinnamon Toast Crunch",
    brandSlug: "cinnamon-toast-crunch",
    category: "Breakfast & Diners",
    publishedAt: "2026-12-02",
    publishedTimestamp: "2026-12-03T03:32:57Z",
    publishedDateFormatted: "Dec 2, 2026",
    author: "BrandBite Desk",
    image:
      "https://www.foodbeast.com/wp-content/uploads/2026/12/epub_CinnamonToastCrunch_BigSquares_900_q72_webp_jpg.jpg",
    imageAlt:
      "Cinnamon Toast Crunch Big Squares resealable snack pouches in Original and S'mores flavors",
    excerpt:
      "Cinnamon Toast Crunch Big Squares launch Jan 2027 in Original and S'mores resealable pouches (~$3.29) at Walmart and Target — 3x the original cereal size.",
    quickFacts: {
      launchDate: "January 2027",
      price: "~$3.29 (5.25 oz pouch)",
      whereToGet: "Walmart, Target & select convenience stores",
    },
    tags: [
      "cinnamon-toast-crunch",
      "general-mills",
      "big-squares",
      "snacks",
      "cereal",
      "smores",
      "grocery",
    ],
    isFeatured: true,
    body: [
      "If you have ever treated a dry handful of Cinnamon Toast Crunch straight from the box as a legitimate afternoon snack, General Mills just made it official. The company is moving one of its biggest cereal icons straight into the snack aisle with **Cinnamon Toast Crunch Big Squares** — supersized squares that are roughly **three times the size** of the original pieces, packed inside a resealable pouch instead of a cardboard box.",
      "**Two flavors at launch:** Big Squares are debuting in **Original** (heavily dusted with the brand's signature real-cinnamon CINNADUST) and **S'mores** (layering campfire chocolate and marshmallow notes onto that crispy cinnamon-sugar base). Because each piece is built to be picked up like a chip or cracker, there is no bowl, spoon, or milk required — though nobody is stopping you from pouring a pouch into cold milk anyway.",
      "**Why General Mills is supersizing it now:** According to [General Mills](https://www.generalmills.com/), **1 in 5 households** already eat Cinnamon Toast Crunch outside of breakfast. \"Everyone loves snacking on Cinnamon Toast Crunch. Fans can't get enough of it, and even our cereal squares are so delicious that they can't resist eating each other. So naturally, we decided to make them three times bigger,\" said Megan Brooks, Business Unit Director for Cinnamon Toast Crunch at General Mills. As [Food Dive](https://www.fooddive.com/news/cinnamon-toast-crunch-snack-cereal-general-mills/875900/) noted, traditional boxed cereal sales have softened across grocery aisles while portable daytime snacks keep surging — making a dedicated grab-and-go format a natural next step for a brand that has already spun CINNADUST into seasoning shakers, creamers, and bakery collabs.",
      "**Price, bag sizes & when to look for them:** Big Squares are scheduled to roll out nationwide in **January 2027** at [Walmart](https://www.walmart.com/), [Target](https://www.target.com/), and select convenience stores. Look for **5.25 oz resealable snack pouches** (with smaller convenience-store grab bags around 2.65 oz also reported), with retail pricing expected around **$3.29** depending on store and format. You can keep an eye on the brand's full lineup on the [official Cinnamon Toast Crunch site](https://www.cinnamontoastcrunch.com/), alongside early coverage from [Foodbeast](https://www.foodbeast.com/news/cinnamon-toast-crunch-big-squares/) and [Sporked](https://sporked.com/article/cinnamon-toast-crunch-is-about-to-be-bigger-than-ever-literally/).",
      "Which pouch are you grabbing first once these hit shelves in January — classic Original or S'mores? And be honest: are you strictly a dry-handful snacker, or are you still pouring giant squares into a bowl of milk? Drop your take in the comments below.",
    ],
  },
  ...(autoOriginalsJson as Article[]),
  {
    id: "roundup-black-friday-2026-deals",
    slug: "black-friday-2026-fast-food-deals",
    title: "Black Friday 2026 Fast-Food Deals & Promo Codes",
    seoTitle: "Black Friday 2026 Fast-Food Deals & Promo Codes",
    subtitle:
      "A quick, helpful guide to today's best drive-thru and delivery offers — including free Dunkin' donuts, 7NOW promo codes, Carl's Jr. & Hardee's 'Snack Friday', and $1 Arby's fries.",
    type: "Deal",
    brand: "Black Friday Deals",
    brandSlug: "dunkin",
    category: "Burgers & Sandwiches",
    publishedAt: "2026-11-27",
    publishedTimestamp: "2026-11-27T15:20:17Z",
    publishedDateFormatted: "Nov 27, 2026",
    author: "BrandBite Desk",
    image: "/images/posts/black-friday-2026-deals.jpg",
    imageAlt:
      "Overhead spread of a stacked double cheeseburger, crispy chicken tenders, curly fries, glazed holiday donut, and iced coffee",
    excerpt:
      "Verified Black Friday 2026 fast-food deals: 7NOW free pizza (code BLKFRI), Dunkin' Free Donut Fridays through Dec 11, $1 Arby's fries & more.",
    tags: ["black-friday", "deals", "dunkin", "carls-jr", "burger-king", "arbys", "chipotle"],
    isFeatured: true,
    dealCode: "BLKFRI",
    ltoEndDate: "Dec 11, 2026 (select offers)",
    quickFacts: {
      launchDate: "Nov 27, 2026",
      endDate: "Through Dec 11 (Dunkin' Fridays)",
      promoCode: "BLKFRI",
      whereToGet: "7NOW, Dunkin', Arby's, Carl's Jr. & Burger King apps",
    },
    body: [
      "Whether you're out running Black Friday errands or just ready for a quick break from Thanksgiving leftovers, a bunch of chains are running great app deals and promo codes through the weekend. Here are the best ones live right now:",
      "1. [7-Eleven / 7NOW Delivery](https://www.7-eleven.com/7now) — Free Large Pizza & $25 Off Cyber Monday (Codes Inside): On Black Friday (Nov 27), get a free large pizza with any $30+ 7NOW delivery order using promo code `BLKFRI` at checkout (participating 7-Eleven, Speedway, and Stripes locations). For Cyber Monday (Nov 30), you can also take $25 off delivery orders of $50+ with code `LOADUP`.",
      "2. [Dunkin' Rewards](https://www.dunkindonuts.com/en/dunkinrewards) — Free Donut Fridays & 'Donutcracker' Merch: Dunkin' is bringing back Free Donut Fridays starting Black Friday (Nov 27 through Dec 11), giving Rewards members a free Classic Donut with any beverage purchase — alongside limited-edition Donutcracker holiday merch.",
      "3. [Arby's Loaded Rewards](https://www.arbys.com/rewards/) — $1 Any-Size Fries: Loaded Rewards members can grab any size fries for $1 on Black Friday with a $5 minimum purchase — a nice easy add-on if you're passing a drive-thru.",
      "4. [Carl's Jr.](https://www.carlsjr.com/) & [Hardee's](https://www.hardees.com/) — 'Snack Friday' (Nov 27–29): Both chains are celebrating 'Snack Friday' all weekend with member discounts on select menu favorites and holiday gift cards.",
      "5. [Church's Texas Chicken](https://www.churchs.com/), [Burger King](https://www.bk.com/), [Chipotle](https://www.chipotle.com/) & [Mrs. Fields](https://www.mrsfields.com/): Church's is running Black Friday through Cyber Monday fried-chicken savings; check the Burger King and Chipotle apps for weekend member offers, and stop by Mrs. Fields for holiday cookie promos and online Cookie Cake discounts.",
      "Looking for more weekend offers as Cyber Monday approaches? Filter our live feed by Deals or Last Day — we keep new promo codes and limited-time menus updated live all weekend.",
    ],
  },
  {
    id: "roundup-christmas-2026-drops",
    slug: "2026-holiday-fast-food-and-snack-drops",
    title: "2026 Christmas & Holiday Fast-Food Menu Drops and Snack Aisle Guide",
    seoTitle: "2026 Christmas Fast-Food Menus & Holiday Snack Drops",
    subtitle:
      "From Krispy Kreme's Rudolph Doughnuts and McDonald's Home Alone Meal to Chick-fil-A's Peppermint Cream Cold Brew and Trader Joe's Holiday Ice Cream Sandwiches — everything festive hitting drive-thrus and shelves right now.",
    type: "Limited-Time Offer",
    brand: "Holiday Menu Guide",
    brandSlug: "krispy-kreme",
    category: "Cookies & Sweets",
    publishedAt: "2026-11-27",
    publishedTimestamp: "2026-11-27T11:36:21Z",
    publishedDateFormatted: "Nov 27, 2026",
    author: "BrandBite Desk",
    image: "/images/posts/christmas-2026-roundup.jpg",
    imageAlt:
      "Festive holiday spread of reindeer doughnuts, peppermint cream cold brew, holiday burger box, and seasonal cookies",
    excerpt:
      "2026 Christmas fast-food guide: Krispy Kreme Rudolph Doughnuts, McDonald's Home Alone Meal, BK Peanuts Meal, Chick-fil-A Peppermint Cold Brew & Trader Joe's.",
    quickFacts: {
      launchDate: "Late Nov / Dec 2026",
      endDate: "Limited holiday run (while supplies last)",
      whereToGet: "Krispy Kreme, McDonald's, Burger King, Chick-fil-A & Trader Joe's",
    },
    tags: ["christmas", "holiday-2026", "lto", "krispy-kreme", "mcdonalds", "chick-fil-a", "snacks"],
    isFeatured: true,
    body: [
      "The Thanksgiving leftovers are barely packed away, which means fast-food drive-thrus and grocery snack aisles have officially flipped the switch to full Christmas mode. Across hundreds of chains and snack makers we track daily on BrandBite, this year's holiday wave leans hard into nostalgia collabs, peppermint drinks, and over-the-top seasonal sweets.",
      "1. [Krispy Kreme](https://www.krispykreme.com/) — Rudolph the Red-Nosed Reindeer Doughnut Collection: Krispy Kreme kicked off the season with a themed Rudolph assortment featuring reindeer-decorated glazed and filled doughnuts alongside festive holiday sprinkles. It's an easy centerpiece box for office parties or weekend coffee runs.",
      "2. [McDonald's](https://www.mcdonalds.com/) Home Alone Meal, [Burger King](https://www.bk.com/) Peanuts Meal & [Wendy's](https://www.wendys.com/) Holiday Boxes: Nostalgia rules the burger drive-thrus this December. McDonald's rolled out a Home Alone-themed meal, Burger King countered with its Peanuts Holiday Meal complete with Snoopy toys and merch, and Wendy's dropped Holiday Boxes bundled with retro beanies.",
      "3. [Chick-fil-A](https://www.chick-fil-a.com/) Peppermint Cream Cold Brew & [Paris Baguette](https://parisbaguette.com/) Holiday Menu: On the sip-and-warm-up front, Chick-fil-A paired its new Peppermint Cream Cold Brew with the winter return of Chicken Tortilla Soup, while Paris Baguette unveiled its full 2026 Holiday Menu of soft cream cakes and seasonal pastries.",
      "4. Grocery & Snack Aisle Standouts: On your next [Trader Joe's](https://www.traderjoes.com/) or [Aldi](https://www.aldi.us/) run, watch for Trader Joe's Euro-Christmas ice cream sandwiches and seasonal cold foam, [Hershey's](https://www.hersheyland.com/) Kisses Strawberry Sugar Cookie, M&M's Holiday Blend, and Coca-Cola's classic Sundblom Santa bottles.",
      "Tried a regional Christmas shake, seasonal doughnut, or holiday chip flavor at your local store? Drop a comment below with what's worth grabbing (or skipping) — and stay tuned for our first hands-on holiday taste-test verdicts!",
    ],
  },
];

// Sort in place strictly newest-first so ARTICLES[0] is always the true Latest Original
// while preserving the exact `export const ARTICLES: Article[] = [` literal for build scripts.
ARTICLES.sort((a, b) => {
  const aTs = Date.parse(a.publishedTimestamp || `${a.publishedAt}T12:00:00Z`) || 0;
  const bTs = Date.parse(b.publishedTimestamp || `${b.publishedAt}T12:00:00Z`) || 0;
  return bTs - aTs;
});

export const CATEGORIES = [
  "All Categories",
  "Burgers & Sandwiches",
  "Chicken & Wings",
  "Tacos & Burritos",
  "Pizza & Italian",
  "Breakfast & Diners",
  "Coffee & Drinks",
  "Cookies & Sweets",
  "Chips & Crisps",
  "Frozen & Grocery",
] as const;

export const ARTICLE_TYPES: ("All" | ArticleType)[] = [
  "All",
  "Review",
  "News",
  "Limited-Time Offer",
  "Deal",
  "Brand Stunt",
];
