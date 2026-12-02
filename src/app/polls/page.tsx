import React from "react";
import type { Metadata } from "next";
import { PollsHubClient } from "@/components/PollsHubClient";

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
  return <PollsHubClient />;
}
