import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Welcome to The Weekly Bite | BrandBite",
  description: "Your subscription to BrandBite's free Friday fast-food and snack digest is confirmed.",
  alternates: {
    canonical: "/newsletter/welcome",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function NewsletterWelcomeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
