export interface CountryMenuItem {
  name: string;
  category: "Signature" | "Sides & Dips" | "Sweets & Drinks" | "Breakfast" | "Plant-Based";
  note: string;
  seasonal?: boolean;
}

export interface CountryMenuProfile {
  countryCode: string;
  countryName: string;
  flag: string;
  vibe: string;
  plantBasedNote: string;
  officialMenuUrl: string;
  exclusives: CountryMenuItem[];
}

export interface GlobalChainComparison {
  brandSlug: string;
  brandName: string;
  tagline: string;
  countries: CountryMenuProfile[];
}

export const GLOBAL_MENU_COMPARISONS: GlobalChainComparison[] = [
  {
    brandSlug: "mcdonalds",
    brandName: "McDonald's",
    tagline: "Compare regional burgers, dipping sauces, pies & plant-based staples around the world.",
    countries: [
      {
        countryCode: "US",
        countryName: "United States",
        flag: "🇺🇸",
        vibe: "Classic drive-thru staples, McGriddles breakfast & the deepest dipping-sauce lineup.",
        plantBasedNote: "No permanent plant-based burger nationwide; fries contain natural beef flavoring in the US.",
        officialMenuUrl: "https://www.mcdonalds.com/us/en-us/full-menu.html",
        exclusives: [
          { name: "McGriddles (Sausage, Bacon & Egg)", category: "Breakfast", note: "Sweet maple-flavored griddle cakes as breakfast buns" },
          { name: "McRib", category: "Signature", note: "Cult-favorite boneless pork sandwich with BBQ sauce & pickles", seasonal: true },
          { name: "Shamrock Shake", category: "Sweets & Drinks", note: "Mint-flavored soft-serve shake returning every March", seasonal: true },
          { name: "7-Sauce Dipping Lineup", category: "Sides & Dips", note: "Tangy BBQ, Creamy Ranch, Buffalo, Honey Mustard, Sweet 'N Sour, Spicy Pepper & Honey" },
          { name: "Quarter Pounder with Cheese (Fresh Beef)", category: "Signature", note: "Cooked-to-order fresh beef patty across contiguous US stores" },
        ],
      },
      {
        countryCode: "IE",
        countryName: "Ireland",
        flag: "🇮🇪",
        vibe: "Chip-shop curry sauce, loaded Cheese Melt Dippers, Big Tasty & a full vegan menu.",
        plantBasedNote: "Dedicated vegan/vegetarian menu including the permanent McPlant burger, Veggie Dippers, and fries cooked separately.",
        officialMenuUrl: "https://www.mcdonalds.com/ie/en-ie/menu.html",
        exclusives: [
          { name: "McPlant Burger", category: "Plant-Based", note: "Permanent Beyond Meat patty with vegan cheese & sandwich sauce" },
          { name: "Curry Dipping Sauce", category: "Sides & Dips", note: "Iconic sweet chip-shop-style curry dip for fries and McNuggets" },
          { name: "Big Tasty (Single & Double)", category: "Signature", note: "Smoky Big Tasty sauce, Emmental cheese & slivered onions", seasonal: true },
          { name: "Cheese Melt Dippers & Pizza McShaker Fries", category: "Sides & Dips", note: "Breaded camembert/cheddar bites & seasoned shake-bag fries", seasonal: true },
          { name: "Spicy Veggie One Wrap & Veggie Dippers", category: "Plant-Based", note: "Crispy red-pepper & pesto dippers tucked in a toasted tortilla" },
        ],
      },
      {
        countryCode: "TH",
        countryName: "Thailand",
        flag: "🇹🇭",
        vibe: "Sweet-savory pork burgers, fiery Thai basil rice bowls, Corn Pie & fried dough sticks.",
        plantBasedNote: "Mostly meat- and rice-forward; Corn Pie and steamed jasmine rice are popular lighter picks.",
        officialMenuUrl: "https://www.mcdonalds.co.th/ourFood",
        exclusives: [
          { name: "Samurai Pork Burger", category: "Signature", note: "Juicy pork patty glazed in sweet teriyaki sauce with mayo & crisp lettuce" },
          { name: "Kaprao Chicken Rice", category: "Signature", note: "Spicy Thai holy-basil & chili stir-fried chicken served over steamed rice" },
          { name: "Corn Pie", category: "Sweets & Drinks", note: "Crispy fried turnover filled with warm, creamy sweet corn" },
          { name: "McPatongko with Condensed Milk Dip", category: "Breakfast", note: "Crunchy Thai fried dough sticks served with sweet condensed milk" },
          { name: "Pork & Fluffy Egg McPorridge", category: "Breakfast", note: "Comforting savory rice congee topped with seasoned pork & egg" },
        ],
      },
      {
        countryCode: "JP",
        countryName: "Japan",
        flag: "🇯🇵",
        vibe: "Teriyaki & shrimp classics, crispy savory pies, and wild seasonal anime/winter drops.",
        plantBasedNote: "Soy-based and meat-light options are limited; watch seasonal fruit pies and Shaka Shaka Fries.",
        officialMenuUrl: "https://www.mcdonalds.co.jp/en/menu/",
        exclusives: [
          { name: "Teriyaki McBurger", category: "Signature", note: "Sweet ginger-soy glazed pork patty topped with lemony mayo" },
          { name: "Ebi Filet-O", category: "Signature", note: "Whole crispy panko-breaded shrimp patty with tangy aurora sauce" },
          { name: "Gracoro Burger", category: "Signature", note: "Beloved winter macaroni-and-shrimp gratin croquette burger", seasonal: true },
          { name: "Samurai Mac", category: "Signature", note: "Thick beef patty with roasted soy-sauce glaze & white cheddar" },
          { name: "Bacon Potato Pie", category: "Sides & Dips", note: "Flaky fried turnover stuffed with creamy smoky bacon mashed potato", seasonal: true },
        ],
      },
      {
        countryCode: "UK",
        countryName: "United Kingdom",
        flag: "🇬🇧",
        vibe: "Permanent McPlant, Curry Dip, rotating British chocolate McFlurries & McSpicy.",
        plantBasedNote: "Full vegan-certified lineup featuring McPlant, Veggie Dippers, and fries with zero beef flavoring.",
        officialMenuUrl: "https://www.mcdonalds.com/gb/en-gb/menu.html",
        exclusives: [
          { name: "McPlant Burger", category: "Plant-Based", note: "Co-developed with Beyond Meat and served nationwide year-round" },
          { name: "Galaxy / Aero / Maltesers McFlurry", category: "Sweets & Drinks", note: "Rotating British chocolate bar McFlurry collaborations", seasonal: true },
          { name: "Curry Dipping Sauce", category: "Sides & Dips", note: "Fan-favorite fruity-spiced curry dip cup alongside Sweet & Sour" },
          { name: "Mozzarella Dippers & Cheese Melt Dippers", category: "Sides & Dips", note: "Hot breaded cheese bites with salsa or tomato dip", seasonal: true },
          { name: "Breakfast Wrap", category: "Breakfast", note: "Pork sausage, folded egg, bacon, hash brown & cheese in a tortilla" },
        ],
      },
      {
        countryCode: "CA",
        countryName: "Canada",
        flag: "🇨🇦",
        vibe: "Real cheese-curd Poutine, Junior Chicken & summer Atlantic McLobster.",
        plantBasedNote: "Canadian fries are vegan-friendly (no beef flavoring), unlike US fries.",
        officialMenuUrl: "https://www.mcdonalds.com/ca/en-ca/full-menu.html",
        exclusives: [
          { name: "McDonald's Poutine", category: "Sides & Dips", note: "Classic fries smothered in real Quebec-style cheese curds & hot gravy" },
          { name: "McLobster", category: "Signature", note: "Atlantic lobster roll with diced celery & lemon mayo in Maritime stores", seasonal: true },
          { name: "Junior Chicken", category: "Signature", note: "Crisp peppery chicken sandwich staple across Canada" },
          { name: "Smarties & SKOR McFlurry", category: "Sweets & Drinks", note: "Canadian candy-coated chocolate & toffee McFlurry mainstays" },
        ],
      },
      {
        countryCode: "IN",
        countryName: "India",
        flag: "🇮🇳",
        vibe: "Zero beef or pork — half the menu is vegetarian, packed with bold masala & paneer.",
        plantBasedNote: "One of the most vegetarian-friendly McDonald's menus on Earth with separate veg/non-veg kitchens.",
        officialMenuUrl: "https://mcdindia.com/",
        exclusives: [
          { name: "McAloo Tikki", category: "Plant-Based", note: "Iconic spiced potato & pea patty with tangy tomato mayo" },
          { name: "Maharaja Mac (Chicken or Veg)", category: "Signature", note: "Double-decker Big Mac reinvention with spicy habanero sauce" },
          { name: "McSpicy Paneer", category: "Plant-Based", note: "Thick slab of crispy spiced cottage cheese with creamy tandoori mayo" },
          { name: "Pizza McPuff", category: "Sides & Dips", note: "Crispy baked-style pocket loaded with spiced tomato sauce, veggies & mozzarella" },
        ],
      },
      {
        countryCode: "AU",
        countryName: "Australia",
        flag: "🇦🇺",
        vibe: "Home of McCafé, beetroot-topped McOz burgers & Frozen Coke floats.",
        plantBasedNote: "Australian McCafé locations offer oat, soy, and almond milk for barista espresso drinks.",
        officialMenuUrl: "https://mcdonalds.com.au/menu",
        exclusives: [
          { name: "McOz Burger", category: "Signature", note: "Aussie beef burger stacked with sliced beetroot, cheddar & grilled onions", seasonal: true },
          { name: "Frozen Coke & McSpider Float", category: "Sweets & Drinks", note: "Slushie Coca-Cola topped with vanilla soft serve" },
          { name: "McCafé Barista Flat White", category: "Sweets & Drinks", note: "Espresso-bar menu invented in Melbourne with oat-milk swaps" },
          { name: "Chicken McBites", category: "Sides & Dips", note: "Popcorn-sized crispy seasoned chicken bites" },
        ],
      },
    ],
  },
  {
    brandSlug: "starbucks",
    brandName: "Starbucks",
    tagline: "Compare regional Frappuccinos, local tea infusions & alt-milk favorites across countries.",
    countries: [
      {
        countryCode: "US",
        countryName: "United States",
        flag: "🇺🇸",
        vibe: "Cold Foam customization capital, Refresher lemonades & seasonal PSL hype.",
        plantBasedNote: "Oat, almond, soy & coconut milk available nationwide (with zero upcharge for nondairy milk!).",
        officialMenuUrl: "https://www.starbucks.com/menu",
        exclusives: [
          { name: "Brown Sugar Oatmilk Shaken Espresso", category: "Plant-Based", note: "Blonde espresso shaken with brown sugar, cinnamon & oat milk" },
          { name: "Pink Drink & Dragon Drink Refreshers", category: "Sweets & Drinks", note: "Fruit-juice Refreshers shaken with creamy coconut milk" },
          { name: "Specialty Cold Foam Lineup", category: "Sweets & Drinks", note: "Pumpkin, Lavender, Pistachio & nondairy oat-based cold foams" },
          { name: "Sous Vide Egg Bites", category: "Breakfast", note: "Velvety Bacon & Gruyère and Kale & Mushroom breakfast bites" },
        ],
      },
      {
        countryCode: "JP",
        countryName: "Japan",
        flag: "🇯🇵",
        vibe: "Ultra-creative monthly Frappuccinos, Sakura cherry blossom season & roasted teas.",
        plantBasedNote: "Oat milk, almond milk, and soy milk widely available — Hojicha & Matcha Tea Lattes shine with oat milk!",
        officialMenuUrl: "https://menu.starbucks.co.jp/",
        exclusives: [
          { name: "Sakura Cherry Blossom Frappuccino", category: "Sweets & Drinks", note: "Annual spring cherry-blossom & strawberry celebration drink", seasonal: true },
          { name: "Hojicha (Roasted Green Tea) Latte", category: "Sweets & Drinks", note: "Toasty, nutty roasted Japanese tea latte — incredible with oat milk" },
          { name: "Yaki Imo (Roasted Sweet Potato) Frappuccino", category: "Sweets & Drinks", note: "Autumn bruised sweet-potato & crispy brûlée-chip Frappuccino", seasonal: true },
          { name: "Earl Grey Chocolate & Tea-Party Frappuccinos", category: "Sweets & Drinks", note: "Japan-exclusive holiday & winter specialty tea-dessert blends", seasonal: true },
        ],
      },
      {
        countryCode: "TH",
        countryName: "Thailand",
        flag: "🇹🇭",
        vibe: "Tropical lychee & butterfly-pea teas, Thai milk tea & locally grown Muan Jai espresso.",
        plantBasedNote: "Oat milk and soy milk offered across Thailand stores; fruit-tea exclusives are naturally dairy-free.",
        officialMenuUrl: "https://www.starbucks.co.th/en/menu",
        exclusives: [
          { name: "Cha Yen (Starbucks Thai Milk Tea)", category: "Sweets & Drinks", note: "Rich spiced Thai tea poured over ice with sweet creamy finish" },
          { name: "Lychee Earl Grey Tea with Butterfly Pea", category: "Plant-Based", note: "Vibrant purple-blue iced Earl Grey with real lychee chunks" },
          { name: "Muan Jai Thai Espresso Drinks", category: "Signature", note: "Northern Thailand single-origin blend featured in local specials" },
          { name: "Earl Grey Jelly & Lychee Chai Soda", category: "Sweets & Drinks", note: "Sparkling spiced tea layered with bouncy Earl Grey tea jelly" },
        ],
      },
      {
        countryCode: "UK",
        countryName: "United Kingdom",
        flag: "🇬🇧",
        vibe: "Holiday Toffee Nut Latte, vegan-friendly Pumpkin Spice & hot café toasties.",
        plantBasedNote: "UK Pumpkin Spice sauce is dairy-free (unlike US!) and pairs great with oat milk + vegan whip.",
        officialMenuUrl: "https://www.starbucks.co.uk/menu",
        exclusives: [
          { name: "Toffee Nut Latte", category: "Sweets & Drinks", note: "Beloved UK winter staple with buttery sweet toffee & toasted nut", seasonal: true },
          { name: "Dairy-Free Pumpkin Spice Latte", category: "Plant-Based", note: "Made with dairy-free pumpkin spice sauce + oat milk option", seasonal: true },
          { name: "Caramel Waffle Latte", category: "Sweets & Drinks", note: "Spiced stroopwafel-inspired espresso drink with waffle crunch", seasonal: true },
          { name: "Warm Café Toasties & Crumpets", category: "Breakfast", note: "British-style grilled toasties and toasted buttered crumpets" },
        ],
      },
    ],
  },
  {
    brandSlug: "kfc",
    brandName: "KFC",
    tagline: "Compare fried chicken buckets, zesty Asian rice bowls & European veggie burgers.",
    countries: [
      {
        countryCode: "US",
        countryName: "United States",
        flag: "🇺🇸",
        vibe: "Original Recipe buckets, Famous Bowls & flaky buttermilk biscuits.",
        plantBasedNote: "Sides like sweet corn and green beans are meat-free; no permanent plant-based chicken entree.",
        officialMenuUrl: "https://www.kfc.com/menu",
        exclusives: [
          { name: "KFC Famous Bowl", category: "Signature", note: "Mashed potatoes, gravy, corn, popcorn chicken & shredded cheese" },
          { name: "Warm Buttermilk Biscuits", category: "Sides & Dips", note: "Southern-style flaky biscuits served with honey or butter" },
          { name: "Chicken Pot Pie", category: "Signature", note: "Flaky golden crust filled with chicken, peas, carrots & creamy gravy" },
        ],
      },
      {
        countryCode: "TH",
        countryName: "Thailand",
        flag: "🇹🇭",
        vibe: "Zesty chili-lime WingZ Zabb, crispy chicken rice bowls & warm Portuguese egg tarts.",
        plantBasedNote: "Egg tarts and corn soup are popular meat-free sides (contain dairy/egg).",
        officialMenuUrl: "https://www.kfc.co.th/menu",
        exclusives: [
          { name: "WingZ Zabb", category: "Signature", note: "Ultra-crispy wings dusted in tangy, fiery Thai chili-lime seasoning" },
          { name: "Khao Yum Gai Zabb (Spicy Chicken Rice Bowl)", category: "Signature", note: "Steamed rice topped with crispy chicken tossed in toasted rice & lime dressing" },
          { name: "Warm Portuguese Egg Tarts", category: "Sweets & Drinks", note: "Caramelized custard tarts in flaky puff pastry" },
        ],
      },
      {
        countryCode: "JP",
        countryName: "Japan",
        flag: "🇯🇵",
        vibe: "Iconic Christmas Party Barrels, honey-maple biscuits & Japanese-style chicken burgers.",
        plantBasedNote: "Japan KFC focuses on poultry and baked pastry biscuits; limited vegan mains.",
        officialMenuUrl: "https://www.kfc.co.jp/menu",
        exclusives: [
          { name: "Christmas Party Barrel", category: "Signature", note: "Pre-ordered holiday feast with chicken, cake & commemorative plate", seasonal: true },
          { name: "Honey Maple Biscuits", category: "Sides & Dips", note: "Ring-shaped crispy-outside biscuits drizzled with honey maple syrup" },
          { name: "Japanese-Style Chicken Katsu Burger", category: "Signature", note: "Teriyaki-glazed crispy cutlet with shredded cabbage & mayo" },
        ],
      },
      {
        countryCode: "UK",
        countryName: "United Kingdom",
        flag: "🇬🇧",
        vibe: "Hash-brown-stacked Zinger Tower, Gravy Mega Boxes & a permanent Vegan Burger.",
        plantBasedNote: "Features a permanent Quorn-based Original Recipe Vegan Burger with vegan mayo.",
        officialMenuUrl: "https://www.kfc.co.uk/menu",
        exclusives: [
          { name: "Original Recipe Vegan Burger", category: "Plant-Based", note: "11-herbs-and-spices Quorn fillet with crisp lettuce & vegan mayo" },
          { name: "Zinger Tower Burger", category: "Signature", note: "Spicy Zinger fillet stacked with a crispy hash brown, cheese & salsa" },
          { name: "Gravy Mega Box", category: "Sides & Dips", note: "Signature dipping box built around a big pot of KFC gravy" },
        ],
      },
      {
        countryCode: "IN",
        countryName: "India",
        flag: "🇮🇳",
        vibe: "Paneer Zingers, Biryani Buckets & the iconic fried-chicken-crust Chizza.",
        plantBasedNote: "Separate vegetarian menu with Veg Zinger, Paneer Zinger, and Veg Biryani Buckets.",
        officialMenuUrl: "https://online.kfc.co.in/menu",
        exclusives: [
          { name: "Paneer Zinger & Veg Zinger", category: "Plant-Based", note: "Crispy spiced paneer or vegetable patty with tandoori mayo" },
          { name: "KFC Biryani Bucket", category: "Signature", note: "Fragrant spiced basmati biryani topped with Popcorn Chicken or Smoky Grilled chicken" },
          { name: "Chizza", category: "Signature", note: "All-chicken crust topped with marinara, mozzarella & herbs" },
        ],
      },
    ],
  },
];

export const QUICK_COMPARE_PRESETS: Array<{
  label: string;
  brandSlug: string;
  countryA: string;
  countryB: string;
}> = [
  { label: "McDonald's: 🇺🇸 US vs. 🇮🇪 Ireland", brandSlug: "mcdonalds", countryA: "US", countryB: "IE" },
  { label: "McDonald's: 🇺🇸 US vs. 🇹🇭 Thailand", brandSlug: "mcdonalds", countryA: "US", countryB: "TH" },
  { label: "McDonald's: 🇺🇸 US vs. 🇯🇵 Japan", brandSlug: "mcdonalds", countryA: "US", countryB: "JP" },
  { label: "Starbucks: 🇺🇸 US vs. 🇯🇵 Japan", brandSlug: "starbucks", countryA: "US", countryB: "JP" },
  { label: "Starbucks: 🇺🇸 US vs. 🇹🇭 Thailand", brandSlug: "starbucks", countryA: "US", countryB: "TH" },
  { label: "KFC: 🇺🇸 US vs. 🇹🇭 Thailand", brandSlug: "kfc", countryA: "US", countryB: "TH" },
];
