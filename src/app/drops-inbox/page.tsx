import React from "react";
import type { Metadata } from "next";
import { DropsInboxClient } from "@/components/DropsInboxClient";

export const metadata: Metadata = {
  title: "Owner Inbox | BrandBite",
  description: "Private BrandBite owner workspace.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
    googleBot: {
      index: false,
      follow: false,
      noarchive: true,
      nosnippet: true,
      noimageindex: true,
    },
  },
};

export default function DropsInboxPage() {
  return <DropsInboxClient />;
}
