#!/usr/bin/env node
/**
 * Discovers and verifies official Press Room / Newsroom URLs across all BrandBite brands.
 * Uses fast parallel HEAD/GET probing against canonical newsroom subdomains & paths
 * plus curated verified press-room URLs, writing live HTTP 200 results to scripts/brand-press-rooms.json.
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRAND_DOMAINS_PATH = path.resolve(__dirname, "../src/data/brand-domains.ts");
const ARTICLES_PATH = path.resolve(__dirname, "../src/data/articles.ts");
const OUT_PATH = path.resolve(__dirname, "./brand-press-rooms.json");

// Curated known official press rooms / newsrooms (verified corporate URLs that use non-obvious domains)
const KNOWN_PRESS_ROOMS = {
  mcdonalds: "https://corporate.mcdonalds.com/corpmcd/our-stories.html",
  "burger-king": "https://www.bk.com/newsroom",
  wendys: "https://www.wendys.com/blog",
  "taco-bell": "https://www.tacobell.com/news",
  kfc: "https://global.kfc.com/press-releases/",
  popeyes: "https://news.popeyes.com/",
  "chick-fil-a": "https://www.chick-fil-a.com/press-room",
  starbucks: "https://about.starbucks.com/press/",
  dunkin: "https://news.dunkindonuts.com/news",
  "dutch-bros": "https://www.dutchbros.com/news-events/",
  chipotle: "https://newsroom.chipotle.com/news-releases",
  subway: "https://newsroom.subway.com/press-releases",
  dominos: "https://ir.dominos.com/news-releases",
  "papa-johns": "https://ir.papajohns.com/news-releases",
  "pizza-hut": "https://www.pizzahut.com/blog",
  "little-caesars": "https://littlecaesars.com/en-us/press-room/",
  "red-lobster": "https://www.redlobster.com/news-press/",
  "ben-and-jerrys": "https://www.benjerry.com/about-us/media-center",
  "trader-joes": "https://www.traderjoes.com/home/announcements",
  "krispy-kreme": "https://investors.krispykreme.com/news/news-releases",
  "shake-shack": "https://investor.shakeshack.com/news/default.aspx",
  "panera-bread": "https://www.panerabread.com/en-us/company/press-room.html",
  "tim-hortons": "https://news.timhortons.ca/",
  wingstop: "https://ir.wingstop.com/news-releases",
  "sweetgreen": "https://investor.sweetgreen.com/news/default.aspx",
  cava: "https://investor.cava.com/news/default.aspx",
  "dairy-queen": "https://www.dairyqueen.com/en-us/news/",
  sonic: "https://www.sonicdrivein.com/newsroom/",
  arbys: "https://www.arbys.com/newsroom/",
  "jack-in-the-box": "https://investors.jackinthebox.com/news-releases",
  "panda-express": "https://www.pandaexpress.com/newsroom",
  "olive-garden": "https://investor.darden.com/news/default.aspx",
  "longhorn-steakhouse": "https://investor.darden.com/news/default.aspx",
  "outback-steakhouse": "https://www.bloominbrands.com/news-releases",
  "cracker-barrel": "https://investor.crackerbarrel.com/news-releases",
  "cheesecake-factory": "https://investors.thecheesecakefactory.com/news-releases",
  "general-mills": "https://www.generalmills.com/news-and-stories/press-releases",
  cheerios: "https://www.generalmills.com/news-and-stories/press-releases",
  "lucky-charms": "https://www.generalmills.com/news-and-stories/press-releases",
  pillsbury: "https://www.generalmills.com/news-and-stories/press-releases",
  progresso: "https://www.generalmills.com/news-and-stories/press-releases",
  "chex-mix": "https://www.generalmills.com/news-and-stories/press-releases",
  "cinnamon-toast-crunch": "https://www.generalmills.com/news-and-stories/press-releases",
  "frosted-flakes": "https://newsroom.wkkellogg.com/News-Releases",
  "froot-loops": "https://newsroom.wkkellogg.com/News-Releases",
  "rice-krispies-treats": "https://newsroom.kellanova.com/news-releases",
  pringles: "https://newsroom.kellanova.com/news-releases",
  "cheez-it": "https://newsroom.kellanova.com/news-releases",
  "pop-tarts": "https://newsroom.kellanova.com/news-releases",
  heinz: "https://news.kraftheinzcompany.com/press-releases",
  "kraft-mac-and-cheese": "https://news.kraftheinzcompany.com/press-releases",
  lunchables: "https://news.kraftheinzcompany.com/press-releases",
  hersheys: "https://www.thehersheycompany.com/en_us/home/newsroom/press-releases.html",
  reeses: "https://www.thehersheycompany.com/en_us/home/newsroom/press-releases.html",
  "kit-kat": "https://www.thehersheycompany.com/en_us/home/newsroom/press-releases.html",
  "jolly-rancher": "https://www.thehersheycompany.com/en_us/home/newsroom/press-releases.html",
  twizzlers: "https://www.thehersheycompany.com/en_us/home/newsroom/press-releases.html",
  campbells: "https://www.thecampbellscompany.com/newsroom/press-releases/",
  goldfish: "https://www.thecampbellscompany.com/newsroom/press-releases/",
  "snyders-of-hanover": "https://www.thecampbellscompany.com/newsroom/press-releases/",
  "kettle-brand": "https://www.thecampbellscompany.com/newsroom/press-releases/",
  milano: "https://www.thecampbellscompany.com/newsroom/press-releases/",
  oreo: "https://www.mondelezinternational.com/news/",
  "chips-ahoy": "https://www.mondelezinternational.com/news/",
  "sour-patch-kids": "https://www.mondelezinternational.com/news/",
  "swedish-fish": "https://www.mondelezinternational.com/news/",
  "wheat-thins": "https://www.mondelezinternational.com/news/",
  ritz: "https://www.mondelezinternational.com/news/",
  doritos: "https://www.pepsico.com/our-stories/press-release",
  cheetos: "https://www.pepsico.com/our-stories/press-release",
  lays: "https://www.pepsico.com/our-stories/press-release",
  ruffles: "https://www.pepsico.com/our-stories/press-release",
  fritos: "https://www.pepsico.com/our-stories/press-release",
  tostitos: "https://www.pepsico.com/our-stories/press-release",
  smartfood: "https://www.pepsico.com/our-stories/press-release",
  quaker: "https://www.pepsico.com/our-stories/press-release",
  pepsi: "https://www.pepsico.com/our-stories/press-release",
  "mountain-dew": "https://www.pepsico.com/our-stories/press-release",
  "coca-cola": "https://www.coca-colacompany.com/media-center",
  "dr-pepper": "https://www.keurigdrpepper.com/media-center/",
  mms: "https://www.mars.com/news-and-stories/press-releases",
  snickers: "https://www.mars.com/news-and-stories/press-releases",
  twix: "https://www.mars.com/news-and-stories/press-releases",
  skittles: "https://www.mars.com/news-and-stories/press-releases",
  starburst: "https://www.mars.com/news-and-stories/press-releases",
  "milky-way": "https://www.mars.com/news-and-stories/press-releases",
  "life-savers": "https://www.mars.com/news-and-stories/press-releases",
  combos: "https://www.mars.com/news-and-stories/press-releases",
  jif: "https://www.jmsmucker.com/news-releases",
  uncrustables: "https://www.jmsmucker.com/news-releases",
  hostess: "https://www.jmsmucker.com/news-releases",
  digiorno: "https://www.nestleusa.com/media/pressreleases",
  "hot-pockets": "https://www.nestleusa.com/media/pressreleases",
  "franks-redhot": "https://www.mccormickcorporation.com/en/news-center",
  "hidden-valley": "https://www.thecloroxcompany.com/news/",
  nutella: "https://www.ferreronorthamerica.com/news",
  butterfinger: "https://www.ferreronorthamerica.com/news",
  keebler: "https://www.ferreronorthamerica.com/news",
  "slim-jim": "https://www.conagrabrands.com/news-room",
  planters: "https://www.hormelfoods.com/newsroom/news/",
  utz: "https://investors.utzsnacks.com/news/default.aspx",
  target: "https://corporate.target.com/press",
  walmart: "https://corporate.walmart.com/news",
  aldi: "https://corporate.aldi.us/newsroom/news-releases/",
  costco: "https://investor.costco.com/news/default.aspx",
  "sams-club": "https://corporate.walmart.com/news/sams-club",
  "whole-foods": "https://media.wholefoodsmarket.com/",
  kroger: "https://www.thekrogerco.com/newsroom/",
  publix: "https://corporate.publix.com/newsroom",
  "7-eleven": "https://corp.7-eleven.com/corp-press-releases",
  wawa: "https://www.wawa.com/about/newsroom",
  sheetz: "https://www.sheetz.com/newsroom",
  oatly: "https://investors.oatly.com/news-releases",
  chobani: "https://www.chobani.com/newsroom",
  "blue-bell": "https://www.bluebell.com/press-room/",
  tillamook: "https://www.tillamook.com/newsroom",
  "salt-and-straw": "https://saltandstraw.com/pages/press",
  "jenis-ice-cream": "https://jenis.com/pages/press",
};

async function checkUrl(url) {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok) return { ok: false, status: res.status };
    const text = (await res.text()).slice(0, 6000);
    const title = (text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);
    // Reject soft-404s
    if (/page not found|404\b|not found/i.test(title)) {
      return { ok: false, status: 404 };
    }
    return { ok: true, status: res.status, finalUrl: res.url, title };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function main() {
  const articlesSrc = await fs.readFile(ARTICLES_PATH, "utf8");
  const domainsSrc = await fs.readFile(BRAND_DOMAINS_PATH, "utf8");

  const brands = [];
  const brandRe = /"name":\s*"([^"]+)"[\s\S]{0,80}?"slug":\s*"([^"]+)"/g;
  let m;
  while ((m = brandRe.exec(articlesSrc))) {
    brands.push({ name: m[1], slug: m[2] });
  }

  const domains = new Map();
  const domRe = /"([a-z0-9-]+)":\s*"([a-z0-9.-]+\.[a-z]{2,})"/g;
  while ((m = domRe.exec(domainsSrc))) {
    if (!m[2].includes("/")) domains.set(m[1], m[2]);
  }

  const results = [];
  const uniqueChecked = new Map();
  const cachedCheck = async (url) => {
    if (uniqueChecked.has(url)) return uniqueChecked.get(url);
    const r = await checkUrl(url);
    uniqueChecked.set(url, r);
    return r;
  };

  // Process in batches of 15 for speed
  const BATCH = 15;
  for (let i = 0; i < brands.length; i += BATCH) {
    const slice = brands.slice(i, i + BATCH);
    const batchOut = await Promise.all(
      slice.map(async (b) => {
        const known = KNOWN_PRESS_ROOMS[b.slug];
        if (known) {
          const check = await cachedCheck(known);
          return {
            slug: b.slug,
            name: b.name,
            pressUrl: check.ok ? check.finalUrl || known : known,
            verified: check.ok,
            status: check.status,
            source: "curated",
          };
        }
        const dom = domains.get(b.slug);
        if (!dom) return null;
        const candidates = [
          `https://newsroom.${dom}/`,
          `https://www.${dom}/newsroom`,
          `https://www.${dom}/press`,
          `https://www.${dom}/press-room`,
          `https://www.${dom}/news-press`,
          `https://www.${dom}/news`,
        ];
        for (const c of candidates) {
          const check = await cachedCheck(c);
          if (
            check.ok &&
            /news|press|media|stories|announcements|blog|release/i.test(
              `${check.finalUrl || c} ${check.title || ""}`
            )
          ) {
            return {
              slug: b.slug,
              name: b.name,
              pressUrl: check.finalUrl || c,
              verified: true,
              status: check.status,
              source: "discovered",
            };
          }
        }
        return null;
      })
    );
    for (const item of batchOut) {
      if (item) results.push(item);
    }
  }

  // Deduplicate summary stats
  const uniqueUrls = new Set(results.map((r) => r.pressUrl));
  const verifiedCount = results.filter((r) => r.verified).length;
  const payload = {
    updatedAt: new Date().toISOString().slice(0, 10),
    totalBrandsScanned: brands.length,
    brandsWithPressRoom: results.length,
    verifiedLiveCount: verifiedCount,
    uniquePressRooms: uniqueUrls.size,
    pressRooms: results.sort((a, b) => a.name.localeCompare(b.name)),
  };

  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `✅ Scanned ${brands.length} brands -> found ${results.length} press-room mappings (${verifiedCount} HTTP 200 verified, ${uniqueUrls.size} unique official newsrooms) -> scripts/brand-press-rooms.json`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
