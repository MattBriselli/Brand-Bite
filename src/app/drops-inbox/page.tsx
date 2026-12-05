import React from "react";
import type { Metadata } from "next";
import { DropsInboxClient } from "@/components/DropsInboxClient";

export const metadata: Metadata = {
  title: "Drops Inbox | BrandBite",
  description: "Private BrandBite drops@eatbrandbite.com web inbox.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function DropsInboxPage() {
  return <DropsInboxClient />;
}
