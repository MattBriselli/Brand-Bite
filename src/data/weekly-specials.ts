export type RotationCadence = "Weekly Drop" | "Monthly Drop" | "Seasonal";

export interface WeeklySpecial {
  id: string;
  brand: string;
  brandSlug: string;
  cadence: RotationCadence;
  headline: string;
  flavors?: string[];
  promoCode?: string;
  summary: string;
  windowLabel: string;
  goneByLabel?: string; // Prominent sardonic expiration callout (only when brand end date is verified!)
  verifiedAt: string;
  expiresAt?: string; // ISO date — expired dated specials auto-hide so nothing ever goes stale
  menuUrl: string;
  linkKind: "menu" | "site"; // Honest button label: "Live Menu" vs "Visit Site"
  accentColor: string;
  image?: string; // Verified real product/brand photo URL
}

export const WEEKLY_SPECIALS: WeeklySpecial[] = [
  {
    id: "crumbl-weekly-lineup",
    brand: "Crumbl",
    brandSlug: "crumbl",
    cadence: "Weekly Drop",
    headline: "HERSHEY’S Cookies ‘n’ Creme Collab & Weekly Pink-Box Lineup",
    flavors: [
      "Strawberry Tres Leches Cake",
      "White Drop Cookie ft. HERSHEY’S Cookies ‘n’ Creme",
      "Snickerdoodle Skillet Cookie",
      "Cookie Dough Cookie",
      "Pink Velvet Cake Cookie",
      "Galaxy Brownie Cookie",
      "Frosty Cocoa Cake: Caramel Toffee",
      "New Year's Eve Pink Sugar Cookie",
    ],
    summary:
      "Crumbl's Dec 28 – Jan 2 pink-box lineup is live featuring White Drop Cookie ft. HERSHEY’S Cookies ‘n’ Creme alongside 7 rotating weekly cookies and cakes.",
    windowLabel: "This Week • Dec 28 – Jan 2",
    goneByLabel: "New lineup drops every Monday — check before Saturday night.",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-04T00:59:59Z",
    menuUrl: "https://crumblcookies.com/",
    linkKind: "menu",
    accentColor: "#ec4899",
    image:
      "https://crumbl.video/4cc4305a-4114-4060-b13d-d886946ef7d2_WhiteChocolateCookiesCreamCookie_FlyingAerial_TECH.png",
  },
  {
    id: "popup-bagels-weekly",
    brand: "PopUp Bagels",
    brandSlug: "popup-bagels",
    cadence: "Weekly Drop",
    headline: "Limited Weekly Schmear & Butter Drops",
    flavors: [
      "Morning Mocha Schmear",
      "Roasted Garlic + Herb Butter",
    ],
    summary:
      "PopUp Bagels drops new limited-edition schmears and compound butters every Thursday alongside its hot rip-and-dip bagels.",
    windowLabel: "Rotates Weekly • On Menus Now",
    goneByLabel: "New schmear drop flips every Thursday — check before they rotate out.",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-09T05:00:00Z",
    menuUrl: "https://www.popupbagels.com/menu",
    linkKind: "menu",
    accentColor: "#2563eb",
    image:
      "https://a.storyblok.com/f/285951749213749/1440x500/dd0fcff019/menu-hero.png",
  },
  {
    id: "salt-and-straw-monthly",
    brand: "Salt & Straw",
    brandSlug: "salt-and-straw",
    cadence: "Monthly Drop",
    headline: "Monthly 5-Flavor Limited Ice Cream Series",
    flavors: [
      "Chocolate Pistachio Milk and Cookies (v)",
      "Toasted Coconut German Chocolate Cake (v)",
      "Mixed Berry Jam with Miso Blondies (v)",
      "Bananas Foster with Candied Pecans (v)",
      "Blood Orange Froyo Creamsicle (v)",
    ],
    summary:
      "Five small-batch monthly flavors on scoop-shop and nationwide shipping menus — including dairy-free/vegan Chocolate Pistachio Milk and Cookies (v).",
    windowLabel: "Rotates Monthly",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-31T05:00:00Z",
    menuUrl: "https://saltandstraw.com/collections/monthly-menu-series",
    linkKind: "menu",
    accentColor: "#0f766e",
    image:
      "https://cdn.shopify.com/s/files/1/0092/2815/7033/files/SAS_2A_27_Jan_PDP_Seasonal_Pack_1500x1500_25232345-364a-4bea-94aa-578f233f8b35.jpg?v=1798801482",
  },
  {
    id: "jenis-holiday-pints",
    brand: "Jeni's Splendid Ice Creams",
    brandSlug: "jenis-ice-cream",
    cadence: "Seasonal",
    headline: "Holiday Pint Drops + New Maple Whiskey Pecan",
    flavors: [
      "Maple Whiskey Pecan",
      "Sticky Toffee Pudding",
      "Black Tie Tiramisu",
      "Boozy Eggnog",
      "White Chocolate Peppermint",
    ],
    promoCode: "TAKE20",
    summary:
      "Jeni's small-batch winter lineup (including the Dec 22 Maple Whiskey Pecan release and dairy-free pints on the menu) plus $20 off 6+ pints with code TAKE20.",
    windowLabel: "Winter 2026 Run",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-12T05:00:00Z",
    menuUrl: "https://jenis.com/collections/all-flavors",
    linkKind: "menu",
    accentColor: "#dc2626",
    image:
      "https://jenis.com/cdn/shop/files/Holiday2026-Collections-GrandHoliday_1500x.jpg?v=1792596244",
  },
  {
    id: "trader-joes-winter-aisle-2026",
    brand: "Trader Joe's",
    brandSlug: "trader-joes",
    cadence: "Seasonal",
    headline: "Late-December Winter & New Year's Aisle Finds",
    flavors: [
      "Holiday Joe-Joe's",
      "Chocolat Glacé Frozen Dessert",
      "Chocolate Peppermint Cold Foam Creamer",
      "Mini Gingerbread Madeleine Cookies",
      "Cranberry Pistachio Orange Shortbread Cookies",
    ],
    summary:
      "Limited-run winter bakery treats, frozen desserts, and cold-foam creamers currently hitting Trader Joe's What's New shelves while store stock lasts.",
    windowLabel: "Winter Stock",
    goneByLabel: "Available while your local store's stock lasts.",
    verifiedAt: "Dec 28, 2026",
    expiresAt: "2027-01-15T05:00:00Z",
    menuUrl:
      "https://www.traderjoes.com/home/products/category/products-2?filters=%7B%22areNewProducts%22%3Atrue%7D",
    linkKind: "menu",
    accentColor: "#047857",
    image:
      "https://www.tastingtable.com/img/gallery/14-trader-joes-2026-winter-holiday-items-ranked/l-intro-1796078756.jpg",
  },
  {
    id: "insomnia-ctc-menu",
    brand: "Insomnia Cookies",
    brandSlug: "insomnia-cookies",
    cadence: "Seasonal",
    headline: "Holiday Celebration Pack & Cinnamon Toast Crunch Menu",
    flavors: [
      "Holiday Celebration Pack (Buy 24 Classics, Get 6 Free)",
      "Cinnamon Toast Crunch Cookies & Treats",
    ],
    summary:
      "Late-night warm cookies featuring the Holiday Celebration Pack deal alongside limited-time Cinnamon Toast Crunch treats across participating bakeries.",
    windowLabel: "On Menus Now",
    verifiedAt: "Dec 28, 2026",
    expiresAt: "2027-01-10T05:00:00Z",
    menuUrl: "https://insomniacookies.com/menu",
    linkKind: "menu",
    accentColor: "#7c3aed",
    image:
      "https://sporked.com/wp-content/uploads/2026/11/NEWS-INSOMNIA-COOKIES-CINNAMON-TOAST-CRUNCH-2026_HEADER.jpg",
  },
  {
    id: "dirty-dough-menu",
    brand: "Dirty Dough",
    brandSlug: "dirty-dough",
    cadence: "Seasonal",
    headline: "Super-Stuffed Cookie Menu",
    flavors: [
      "Chocolate Chip",
      "Cookies n' Creme",
      "The Reverse",
      "Brookie",
      "Peppermint Bark",
      "Oh SNAP",
    ],
    summary:
      "Layered, center-stuffed gourmet cookies alongside cinnamon rolls, waffle bites, and dirty drinks.",
    windowLabel: "On Menus Now",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-31T05:00:00Z",
    menuUrl: "https://www.dirtydoughcookies.com/menu/",
    linkKind: "menu",
    accentColor: "#b45309",
    image: "https://www.dirtydoughcookies.com/assets/products/website-header-og.jpg",
  },
  {
    id: "magnolia-bakery-monthly",
    brand: "Magnolia Bakery",
    brandSlug: "magnolia-bakery",
    cadence: "Monthly Drop",
    headline: "Banana Pudding of the Month: Red Velvet Banana Pudding Cup",
    summary:
      "Magnolia Bakery rotates a specialty Banana Pudding flavor every month alongside seasonal winter cupcakes.",
    windowLabel: "Rotates Monthly",
    verifiedAt: "Jan 1, 2027",
    expiresAt: "2027-01-31T05:00:00Z",
    flavors: [
      "Red Velvet Banana Pudding Cup",
      "Christmas Cupcakes",
      "Red Velvet Whiteout Cupcakes",
      "Red Velvet Whiteout Cake",
    ],
    menuUrl: "https://www.magnoliabakery.com/collections/banana-pudding",
    linkKind: "menu",
    accentColor: "#be185d",
    image:
      "https://cdn.shopify.com/s/files/1/0565/9757/7916/files/Pudding_Red_Velvet_Group_3_Count.jpg?v=1761156450",
  },
];
