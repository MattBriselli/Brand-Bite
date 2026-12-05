import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Unsubscribed from The Weekly Bite | BrandBite",
  description: "You have been unsubscribed from BrandBite's Weekly Bite newsletter.",
  alternates: {
    canonical: "/newsletter/unsubscribed",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function NewsletterUnsubscribedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
