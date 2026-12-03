import React from "react";
import type { Metadata } from "next";
import { PollsHubClient } from "@/components/PollsHubClient";
import { POLLS } from "@/data/polls";

export const metadata: Metadata = {
  title: "Weekly Poll & Fast-Food Matchups | BrandBite",
  description:
    "Vote live in the BrandBite Weekly Poll and community fast-food & snack matchups. Instant results, no sign-in required.",
  alternates: {
    canonical: "/polls",
  },
  openGraph: {
    title: "Weekly Poll & Fast-Food Matchups | BrandBite",
    description:
      "Vote live in the BrandBite Weekly Poll and community fast-food & snack matchups.",
    url: "https://eatbrandbite.com/polls",
    siteName: "BrandBite",
    type: "website",
    images: [
      {
        url: "/brandbite-avatar.png",
        width: 1024,
        height: 1024,
        alt: "BrandBite Weekly Poll & Matchups",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Weekly Poll & Fast-Food Matchups | BrandBite",
    description:
      "Vote live in the BrandBite Weekly Poll and community fast-food & snack matchups.",
    images: ["/brandbite-avatar.png"],
  },
};

export default function PollsPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: "BrandBite Weekly Poll & Fast-Food Matchups",
        description:
          "Vote live in weekly fast-food drop polls and head-to-head community snack matchups on BrandBite.",
        url: "https://eatbrandbite.com/polls",
        isPartOf: { "@id": "https://eatbrandbite.com/#website" },
      },
      {
        "@type": "ItemList",
        name: "BrandBite Polls & Community Matchups",
        numberOfItems: POLLS.length,
        itemListElement: POLLS.map((poll, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: poll.question,
          description: `${poll.badge} — Options: ${poll.options.map((o) => o.label).join(", ")}`,
          url: `https://eatbrandbite.com/polls#${poll.id}`,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: "https://eatbrandbite.com/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Weekly Polls & Matchups",
            item: "https://eatbrandbite.com/polls",
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PollsHubClient />
    </>
  );
}
