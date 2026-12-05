"use client";

import React, { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";

function SearchParamsObserver({
  onChange,
}: {
  onChange: (serialized: string) => void;
}) {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();

  useEffect(() => {
    onChange(serialized);
  }, [serialized, onChange]);

  return null;
}

/**
 * Isolates Next.js `useSearchParams()` inside a tiny `<Suspense fallback={null}>` leaf
 * so static-export pages (`/`, `/live`, `/brands`) prerender 100% of their HTML content
 * for search engines, AI crawlers, and instant First Contentful Paint instead of bailing
 * out to an empty loading fallback.
 */
export function SearchParamsSync({
  onChange,
}: {
  onChange: (serialized: string) => void;
}) {
  return (
    <Suspense fallback={null}>
      <SearchParamsObserver onChange={onChange} />
    </Suspense>
  );
}
