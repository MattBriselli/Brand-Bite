import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";
import { ScrollPositionRestorer } from "@/components/ScrollPositionRestorer";
import { CopyToastHost } from "@/components/CopyToastHost";
import { PseudonymAuthModalHost } from "@/components/PseudonymAuthModalHost";
import { SubmitSightingModal } from "@/components/SubmitSightingModal";
import { ADSENSE_CLIENT_ID } from "@/data/monetization";
import { BRANDS } from "@/data/articles";
import { getActiveSeasonalTheme } from "@/config/seasonal-theme";
import { getActiveBrandUniform } from "@/config/brand-uniform";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://eatbrandbite.com"),
  title: "BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials",
  description: `Track live fast-food drops, verified promo codes, weekly specials, polls & crossovers across ${BRANDS.length} brands — follow favorites for instant drop alerts.`,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials",
    description: `Follow your favorite chains & snack brands for drop alerts, verified promo codes, weekly rotating specials, polls, and crossovers across ${BRANDS.length} brands.`,
    url: "https://eatbrandbite.com",
    siteName: "BrandBite",
    type: "website",
    images: [
      {
        url: "/brandbite-avatar.png",
        width: 1024,
        height: 1024,
        alt: "BrandBite — Fast Food Menu Drops & Packaged Snack Feed",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BrandBite — Live Fast Food Menu Drops, Deals & Weekly Specials",
    description: `Follow your favorite chains & snack brands for drop alerts, verified promo codes, weekly rotating specials, polls, and crossovers across ${BRANDS.length} brands.`,
    images: ["/brandbite-avatar.png"],
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const seasonalTheme = getActiveSeasonalTheme();
  const brandUniform = getActiveBrandUniform();

  return (
    <html
      lang="en"
      data-uniform={brandUniform.id}
      data-season={seasonalTheme.id}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        {ADSENSE_CLIENT_ID && (
          <meta name="google-adsense-account" content={ADSENSE_CLIENT_ID} />
        )}
        <link
          rel="alternate"
          type="text/markdown"
          title="BrandBite — Structured Site Directory (llms.txt)"
          href="/llms.txt"
        />
        <link
          rel="alternate"
          type="text/markdown"
          title="BrandBite — LLM Full-Text Corpus (llms-full.txt)"
          href="/llms-full.txt"
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="BrandBite Originals RSS"
          href="/rss.xml"
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="BrandBite Live Wire RSS"
          href="/live.xml"
        />
        <link
          rel="alternate"
          type="application/feed+json"
          title="BrandBite JSON Feed"
          href="/feed.json"
        />
        <link
          rel="alternate"
          type="application/json"
          title="BrandBite Brand Menu Catalogs (JSON)"
          href="/catalogs.json"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://eatbrandbite.com/#organization",
                  name: "BrandBite",
                  url: "https://eatbrandbite.com",
                  logo: "https://eatbrandbite.com/brandbite-avatar.png",
                  email: "hello@eatbrandbite.com",
                  sameAs: [
                    "https://www.instagram.com/eat.brand.bite/",
                    "https://www.threads.com/@eat.brand.bite",
                    "https://bsky.app/profile/eatbrandbite.com",
                  ],
                  contactPoint: {
                    "@type": "ContactPoint",
                    contactType: "press",
                    email: "hello@eatbrandbite.com",
                    url: "https://eatbrandbite.com/press",
                  },
                },
                {
                  "@type": "WebSite",
                  "@id": "https://eatbrandbite.com/#website",
                  url: "https://eatbrandbite.com",
                  name: "BrandBite",
                  description:
                    `Live fast-food menu news, personalized brand following & drop alerts, weekly rotating specials, brand crossovers, community polls, verified promo codes, and packaged snack drops across ${BRANDS.length} chains and brands.`,
                  publisher: { "@id": "https://eatbrandbite.com/#organization" },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: {
                      "@type": "EntryPoint",
                      urlTemplate: "https://eatbrandbite.com/live?q={search_term_string}",
                    },
                    "query-input": "required name=search_term_string",
                  },
                },
              ],
            }),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if("scrollRestoration"in history){history.scrollRestoration="manual";}var u=new URLSearchParams(location.search).get("uniform");if(u==="alt"||u==="cobalt"||u==="cobalt-butter"){document.documentElement.dataset.uniform="cobalt-butter";}else if(u==="home"||u==="coral"||u==="coral-ink"){document.documentElement.dataset.uniform="coral-ink";}var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content",s);document.documentElement.dataset.theme=s;}var a=localStorage.getItem("brandbite:pseudo-auth-v4");if(a){var p=JSON.parse(a);if(p&&p.idToken&&p.pseudoId&&p.handle&&p.exp*1000>Date.now()+60000){document.documentElement.dataset.auth="in";}}if(!document.documentElement.dataset.auth){var f=localStorage.getItem("brandbite:followed-brands-v1");var r=localStorage.getItem("brandbite:item-ratings-v1");var w=localStorage.getItem("brandbite:flavor-watchlist-v1");if((f&&f.length>2&&f!=="[]")||(r&&r.length>2&&r!=="{}")||(w&&w.length>2&&w!=="{}")){document.documentElement.dataset.auth="saved";}}}catch(e){}(function(){var K="brandbite:stale-reload-ts";function reloadOnce(){try{var last=Number(sessionStorage.getItem(K)||"0");if(Date.now()-last<15000)return;sessionStorage.setItem(K,String(Date.now()));}catch(e){return;}window.location.reload();}function isStaleMsg(m){m=String(m||"").toLowerCase();return m.indexOf("chunkloaderror")>-1||m.indexOf("loading chunk")>-1||m.indexOf("loading css chunk")>-1||m.indexOf("dynamically imported module")>-1||m.indexOf("importing a module script failed")>-1;}window.addEventListener("error",function(ev){var t=ev&&ev.target;if(t&&(t.tagName==="SCRIPT"||t.tagName==="LINK")){var src=t.src||t.href||"";if(src.indexOf("/_next/static/")>-1){reloadOnce();return;}}if(ev&&isStaleMsg(ev.message||(ev.error&&ev.error.message))){reloadOnce();}},true);window.addEventListener("unhandledrejection",function(ev){var r=ev&&ev.reason;if(isStaleMsg((r&&r.name)+" "+(r&&r.message||r))){reloadOnce();}});})();`,
          }}
        />
      </head>
      <body>
        {seasonalTheme.showParticles && (
          <div className="snow-backdrop" aria-hidden="true" />
        )}
        <AnalyticsProvider />
        <ScrollPositionRestorer />
        <SiteHeader />
        <main className="relative z-10 flex-1">{children}</main>
        <SiteFooter />
        <CopyToastHost />
        <PseudonymAuthModalHost />
        <SubmitSightingModal />
      </body>
    </html>
  );
}
