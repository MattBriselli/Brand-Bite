import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";
import { ScrollPositionRestorer } from "@/components/ScrollPositionRestorer";
import { CopyToastHost } from "@/components/CopyToastHost";
import { PseudonymAuthModalHost } from "@/components/PseudonymAuthModalHost";
import { ADSENSE_CLIENT_ID } from "@/data/monetization";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://eatbrandbite.com"),
  title: "BrandBite — New Fast Food Menu Drops, Deals & Weekly Specials",
  description:
    "Live fast-food menu drops, verified promo codes, weekly Crumbl, Trader Joe's & PopUp Bagels specials, brand crossovers, and new grocery snacks across 168 brands.",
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
    title: "BrandBite — New Fast Food Menu Drops, Deals & Weekly Specials",
    description:
      "Live fast-food menu drops, verified promo codes, weekly rotating specials, brand crossovers, and new grocery snacks.",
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
    title: "BrandBite — New Fast Food Menu Drops, Deals & Weekly Specials",
    description:
      "Live fast-food menu drops, verified promo codes, weekly rotating specials, brand crossovers, and new grocery snacks.",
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
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        {ADSENSE_CLIENT_ID && (
          <meta name="google-adsense-account" content={ADSENSE_CLIENT_ID} />
        )}
        <link
          rel="alternate"
          type="text/markdown"
          title="BrandBite — LLM & AI Agent Feed (llms.txt)"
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
                    "Live fast-food menu news, weekly rotating specials, brand crossovers, weekly polls, verified promo codes, and packaged snack drops across 168 chains and brands.",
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
            __html: `try{if("scrollRestoration"in history){history.scrollRestoration="manual";}var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content",s);document.documentElement.dataset.theme=s;}}catch(e){}`,
          }}
        />
      </head>
      <body>
        <div className="snow-backdrop" aria-hidden="true" />
        <AnalyticsProvider />
        <ScrollPositionRestorer />
        <SiteHeader />
        <main className="relative z-10 flex-1">{children}</main>
        <SiteFooter />
        <CopyToastHost />
        <PseudonymAuthModalHost />
      </body>
    </html>
  );
}
