"use client";

import { ErrorFallbackView } from "@/components/ErrorFallbackView";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorFallbackView error={error} reset={reset} />;
}
