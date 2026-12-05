"use client";

import React from "react";
import { recordOutboundClick, type OutboundSurface } from "@/lib/telemetry";

interface OutboundLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  surface: OutboundSurface;
  brandSlug?: string;
  itemSlug?: string;
}

export function OutboundLink({
  href,
  surface,
  brandSlug,
  itemSlug,
  onClick,
  children,
  ...rest
}: OutboundLinkProps) {
  return (
    <a
      href={href}
      onClick={(e) => {
        recordOutboundClick({
          surface,
          brandSlug,
          itemSlug,
          targetUrl: href,
        });
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
