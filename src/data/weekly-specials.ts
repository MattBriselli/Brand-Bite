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
    id: "crumbl-hostess-holiday-dec-2026",
    brand: "Crumbl",
    brandSlug: "crumbl",
    cadence: "Weekly Drop",
    headline: "Hostess® Holiday Collab & Weekly Pink-Box Lineup",
    flavors: [
      "Twinkies Cake",
      "Hostess Sno Ball Cookie",
      "Weekly Rotating Holiday Cookies & Cakes",
    ],
    summary:
      "Crumbl teamed up with Hostess® for a monthlong holiday collaboration alongside its rotating weekly pink-box menu — check the live menu for this week's full drop.",
    windowLabel: "Rotates Weekly • Dec 2026",
    goneByLabel: "New lineup drops every Monday — check before Saturday night.",
    verifiedAt: "Dec 2, 2026",
    expiresAt: "2027-01-04T05:00:00Z",
    menuUrl: "https://crumblcookies.com/",
    linkKind: "menu",
    accentColor: "#ec4899",
    image:
      "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgpMR7j4fsC7ESc8FX_8_tpX7PkD_dQc2pxRj_oFtwnlFuh_XFSsDicOngO1ZPEoT4VCYD2wC82NFnqtPFAedq2CAxqMGtXguOgO3O4fZP7Xl-Vud84TprdaX5LB3nzfrIKUN3BweviKYROZPDGX1jP4Y0HEAesohLta76zLpFkOcEwkeIAj1zI_Za0uqU/w800-h500-p-k-no-nu/crumbl-twinkies-cake.jpg",
  },
  {
    id: "popup-bagels-weekly-schmear",
    brand: "PopUp Bagels",
    brandSlug: "popup-bagels",
    cadence: "Weekly Drop",
    headline: "Brown Sugar Cinnamon & Brown Butter Sage Parmesan Schmears",
    flavors: [
      "Brown Sugar Cinnamon Cream Cheese",
      "Brown Butter Sage Parmesan Butter",
    ],
    summary:
      "PopUp Bagels' live Weekly Specials schmear lineup — featuring Brown Sugar Cinnamon Cream Cheese and Brown Butter Sage Parmesan Butter alongside Plain, Scallion, and Salted Butter.",
    windowLabel: "On Menus This Week",
    goneByLabel: "Weekly Specials rotate every week while local shop stock lasts.",
    verifiedAt: "Dec 2, 2026",
    expiresAt: "2026-12-09T05:00:00Z",
    menuUrl: "https://www.popupbagels.com/menu",
    linkKind: "menu",
    accentColor: "#d97706",
    image:
      "https://a.storyblok.com/f/285951749213749/1440x500/dd0fcff019/menu-hero.png",
  },
  {
    id: "trader-joes-whats-new-nov-2026",
    brand: "Trader Joe's",
    brandSlug: "trader-joes",
    cadence: "Weekly Drop",
    headline: "What's New & Holiday Aisle Drops",
    flavors: [
      "Gingerbread Mini Sheet Cake",
      "Candy Cane Joe-Joe's",
      "Orange Grove Hard Cheese",
      "Turkey & Stuffing En Croute",
      "Mini Cranberry Pistachio Biscotti",
    ],
    summary:
      "Trader Joe's rotates limited-run bakery treats, frozen shortcuts, and holiday snacks onto its What's New shelf every week while store stock lasts.",
    windowLabel: "Updated Weekly",
    goneByLabel: "Available while your local store's stock lasts.",
    verifiedAt: "Nov 27, 2026",
    expiresAt: "2027-01-05T05:00:00Z",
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
    headline: "Cinnamon Toast Crunch Limited Menu",
    flavors: ["Cinnamon Toast Crunch Cookies & Treats"],
    summary:
      "Late-night warm cookies and treats infused with Cinnamon Toast Crunch cereal — live across participating bakeries.",
    windowLabel: "On Menus Now",
    verifiedAt: "Nov 27, 2026",
    expiresAt: "2027-01-05T05:00:00Z",
    menuUrl: "https://insomniacookies.com/menu",
    linkKind: "menu",
    accentColor: "#7c3aed",
    image:
      "https://sporked.com/wp-content/uploads/2026/11/NEWS-INSOMNIA-COOKIES-CINNAMON-TOAST-CRUNCH-2026_HEADER.jpg",
  },
  {
    id: "krispy-kreme-rudolph",
    brand: "Krispy Kreme",
    brandSlug: "krispy-kreme",
    cadence: "Seasonal",
    headline: "Rudolph the Red-Nosed Reindeer Collection",
    flavors: ["Rudolph-Decorated & Holiday Sprinkle Doughnuts"],
    summary:
      "Festive reindeer-themed glazed and filled doughnuts rolling out nationwide starting Nov 28 while supplies last.",
    windowLabel: "Starts Nov 28",
    goneByLabel: "Try it before it's gone — runs through Dec 25.",
    verifiedAt: "Nov 27, 2026",
    expiresAt: "2026-12-26T05:00:00Z",
    menuUrl: "https://www.krispykreme.com/menu/doughnuts",
    linkKind: "menu",
    accentColor: "#15803d",
    image:
      "https://i0.wp.com/www.theimpulsivebuy.com/wordpress/wp-content/uploads/2026/11/kkrud01.jpeg?resize=600%2C450&ssl=1",
  },
  {
    id: "jenis-holiday-pints",
    brand: "Jeni's Splendid Ice Creams",
    brandSlug: "jenis-ice-cream",
    cadence: "Seasonal",
    headline: "Holiday Pint Drops ($20 Off 6+ Pints)",
    promoCode: "TAKE20",
    summary:
      "Seasonal small-batch holiday pints plus $20 off 6+ pints with free shipping using code TAKE20 directly on Jeni's flavor menu.",
    windowLabel: "Holiday 2026 Run",
    verifiedAt: "Nov 27, 2026",
    expiresAt: "2027-01-10T05:00:00Z",
    menuUrl: "https://jenis.com/collections/all-flavors",
    linkKind: "menu",
    accentColor: "#dc2626",
    image:
      "https://jenis.com/cdn/shop/files/Holiday2026-Collections-GrandHoliday_1500x.jpg?v=1792596244",
  },
  {
    id: "dirty-dough-menu",
    brand: "Dirty Dough",
    brandSlug: "dirty-dough",
    cadence: "Weekly Drop",
    headline: "Super-Stuffed Cookie Menu",
    flavors: ["The Reverse", "Brookie", "Cookies n' Creme", "Peanut Butter Pie"],
    summary:
      "Layered, center-stuffed gourmet cookies alongside cinnamon rolls, waffle bites, and dirty drinks.",
    windowLabel: "On Menus Now",
    verifiedAt: "Nov 27, 2026",
    menuUrl: "https://www.dirtydoughcookies.com/menu/",
    linkKind: "menu",
    accentColor: "#b45309",
    image: "https://www.dirtydoughcookies.com/assets/products/website-header-og.jpg",
  },
  {
    id: "salt-and-straw-monthly",
    brand: "Salt & Straw",
    brandSlug: "salt-and-straw",
    cadence: "Monthly Drop",
    headline: "Monthly 5-Flavor Limited Ice Cream Series",
    summary:
      "Five small-batch culinary flavors rotating on the first Friday of every month in scoop shops and nationwide shipping.",
    windowLabel: "Rotates Monthly",
    verifiedAt: "Nov 27, 2026",
    menuUrl: "https://saltandstraw.com/",
    linkKind: "site",
    accentColor: "#0f766e",
    image:
      "https://cdn.shopify.com/s/files/1/0092/2815/7033/files/SS_DEC26_PDP_PECAN_MACRO_1500x1500_11e94ff6-9147-451c-af76-87782c045f41.jpg?v=1795774614",
  },
  {
    id: "magnolia-bakery-monthly",
    brand: "Magnolia Bakery",
    brandSlug: "magnolia-bakery",
    cadence: "Monthly Drop",
    headline: "Banana Pudding Flavor of the Month",
    summary:
      "Magnolia Bakery rotates a specialty Banana Pudding flavor every month alongside seasonal holiday cupcakes.",
    windowLabel: "Rotates Monthly",
    verifiedAt: "Nov 27, 2026",
    menuUrl: "https://www.magnoliabakery.com/",
    linkKind: "site",
    accentColor: "#be185d",
    image:
      "https://www.magnoliabakery.com/cdn/shop/files/banner_1200x628_c7b96357-2dc3-414f-816b-f7bbd5d99216_1200x1200.png?v=1651263312",
  },
];
