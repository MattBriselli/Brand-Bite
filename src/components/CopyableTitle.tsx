"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { showCopyToast } from "@/components/CopyToastHost";
import { recordShareClick } from "@/lib/telemetry";

interface CopyableTitleProps {
  as?: "h1" | "h2" | "h3";
  id?: string;
  /** Optional short section anchor hash (e.g. "coming-soon") to append to current page URL instead of `id`. */
  anchor?: string;
  /** Optional relative path or absolute URL to copy; defaults to current page URL (+ #anchor or #id). */
  href?: string;
  className?: string;
  children: React.ReactNode;
}

export function CopyableTitle({
  as = "h2",
  id,
  anchor,
  href,
  className = "",
  children,
}: CopyableTitleProps) {
  const Tag = as;
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let urlToCopy = "";
    const hashTarget = anchor || id;
    if (typeof window !== "undefined") {
      if (href) {
        urlToCopy = href.startsWith("http")
          ? href
          : `${window.location.origin}${href.startsWith("/") ? href : `/${href}`}`;
      } else if (hashTarget) {
        const cleanHash = hashTarget.replace(/^#/, "");
        urlToCopy = `${window.location.origin}${window.location.pathname}${window.location.search}#${cleanHash}`;
        try {
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${cleanHash}`);
        } catch {
          // Ignore history errors
        }
      } else {
        urlToCopy = window.location.href;
      }
    }

    if (!urlToCopy) return;

    try {
      await navigator.clipboard.writeText(urlToCopy);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = urlToCopy;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        // Ignore clipboard errors
      }
    }

    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);

    recordShareClick({ path: urlToCopy, channel: "copy_title_link" });
    showCopyToast(hashTarget ? "Section link copied!" : "Link copied!");
  };

  const iconEl = copied ? (
    <Check
      className="inline-block w-[0.75em] h-[0.75em] ml-1.5 align-middle text-emerald-600 dark:text-emerald-400 transition-transform scale-105 shrink-0"
      aria-hidden="true"
    />
  ) : (
    <Link2
      className="inline-block w-[0.72em] h-[0.72em] ml-1.5 align-middle opacity-35 sm:opacity-25 group-hover/copy:opacity-95 group-focus-visible/copy:opacity-95 transition-opacity text-[var(--text-secondary)] group-hover/copy:text-[var(--accent-brand)] shrink-0"
      aria-hidden="true"
    />
  );

  // Bind the icon atomically to the final word so it never orphans onto a line by itself
  const renderWithBoundIcon = (nodes: React.ReactNode): React.ReactNode => {
    const arr = React.Children.toArray(nodes);
    const lastIdx = arr.length - 1;
    if (lastIdx >= 0 && typeof arr[lastIdx] === "string") {
      const str = arr[lastIdx] as string;
      const trimmedEnd = str.trimEnd();
      const match = trimmedEnd.match(/^(.*?)(\S+)$/s);
      if (match) {
        const [, prefix, lastWord] = match;
        return (
          <>
            {arr.slice(0, lastIdx)}
            {prefix}
            <span className="whitespace-nowrap">
              {lastWord}
              {iconEl}
            </span>
          </>
        );
      }
    }
    return (
      <>
        {nodes}
        <span className="whitespace-nowrap">{iconEl}</span>
      </>
    );
  };

  return (
    <Tag
      id={id}
      onClick={handleCopy}
      role="button"
      tabIndex={0}
      title="Copy link to this section"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          void handleCopy(e as unknown as React.MouseEvent);
        }
      }}
      className={`group/copy cursor-pointer hover:text-[var(--accent-brand)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-brand)]/40 focus-visible:rounded-md ${className}`}
    >
      {renderWithBoundIcon(children)}
    </Tag>
  );
}
