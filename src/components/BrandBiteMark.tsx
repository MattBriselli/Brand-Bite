import React, { useId } from "react";
import { getActiveSeasonalTheme, type MascotHatStyle } from "@/config/seasonal-theme";

interface BrandBiteMarkProps {
  className?: string;
  hat?: MascotHatStyle;
}

// Seasonal Circular Chomp Emblem (Crimson circle + top-right bite + burger + plug-and-play seasonal hat)
export function BrandBiteMark({ className = "w-11 h-11", hat }: BrandBiteMarkProps) {
  const uid = useId();
  const gradId = `${uid}-grad`;
  const clipId = `${uid}-clip`;
  const maskId = `${uid}-chomp`;
  const activeHat = hat ?? getActiveSeasonalTheme().mascotHat;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id={gradId} cx="38%" cy="30%" r="72%">
          <stop offset="0%" style={{ stopColor: "var(--logo-bg-1, #ff5a79)" }} />
          <stop offset="55%" style={{ stopColor: "var(--logo-bg-2, #ff385c)" }} />
          <stop offset="100%" style={{ stopColor: "var(--logo-bg-3, #be123c)" }} />
        </radialGradient>
        <clipPath id={clipId}>
          <circle cx="256" cy="256" r="244" />
        </clipPath>
        <mask id={maskId}>
          <rect width="512" height="512" fill="white" />
          <circle cx="428" cy="92" r="58" fill="black" />
          <circle cx="366" cy="52" r="42" fill="black" />
          <circle cx="464" cy="152" r="42" fill="black" />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`} clipPath={`url(#${clipId})`}>
        {/* Circular crimson emblem with signature top-right bite */}
        <circle cx="256" cy="256" r="244" fill={`url(#${gradId})`} />
        <circle
          cx="256"
          cy="256"
          r="235"
          fill="none"
          stroke="#181512"
          strokeWidth="18"
        />
        <circle cx="428" cy="92" r="58" fill="none" stroke="#181512" strokeWidth="32" />
        <circle cx="366" cy="52" r="42" fill="none" stroke="#181512" strokeWidth="32" />
        <circle cx="464" cy="152" r="42" fill="none" stroke="#181512" strokeWidth="32" />

        <g transform="translate(0, 14)">
          {/* Sesame Top Bun */}
          <path
            d="M118 254 C118 144, 394 144, 394 254 Z"
            fill="#fbbf24"
            stroke="#181512"
            strokeWidth="16"
            strokeLinejoin="round"
          />
          <path
            d="M286 186 C322 192, 348 208, 360 232"
            fill="none"
            stroke="#fde68a"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.65"
          />
          <ellipse cx="272" cy="197" rx="14" ry="7.5" transform="rotate(8 272 197)" fill="#fffbeb" />
          <ellipse cx="322" cy="213" rx="13.5" ry="7" transform="rotate(20 322 213)" fill="#fffbeb" />
          <ellipse cx="232" cy="222" rx="13" ry="7" transform="rotate(-12 232 222)" fill="#fffbeb" />

          {activeHat === "party-hat" && (
            <>
              {/* New Year's gold starburst sparkles & champagne confetti dots (cleanly clear of hat & bun) */}
              <path
                d="M92 134 L98 118 L104 134 L120 140 L104 146 L98 162 L92 146 L76 140 Z"
                fill="#fde047"
                stroke="#181512"
                strokeWidth="5.5"
                strokeLinejoin="round"
              />
              <path
                d="M414 218 L419 204 L424 218 L438 223 L424 228 L419 242 L414 228 L400 223 Z"
                fill="#fef08a"
                stroke="#181512"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <path
                d="M90 358 L95 345 L100 358 L113 363 L100 368 L95 381 L90 368 L77 363 Z"
                fill="#fde047"
                stroke="#181512"
                strokeWidth="5"
                strokeLinejoin="round"
              />
              <circle cx="294" cy="108" r="10" fill="#fde047" stroke="#181512" strokeWidth="5" />
              <circle cx="416" cy="350" r="10" fill="#facc15" stroke="#181512" strokeWidth="5" />
              <circle cx="76" cy="218" r="7.5" fill="#fef08a" stroke="#181512" strokeWidth="4.5" />

              {/* Midnight-navy & gold New Year's party hat */}
              <path
                d="M126 184 L162 84 L236 164 Z"
                fill="#1e293b"
                stroke="#181512"
                strokeWidth="15"
                strokeLinejoin="round"
              />
              <path
                d="M144 136 L204 128"
                stroke="#facc15"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <circle cx="174" cy="154" r="8" fill="#fde047" />
              <circle cx="152" cy="164" r="6.5" fill="#fde047" />
              <rect
                x="116"
                y="162"
                width="132"
                height="30"
                rx="15"
                transform="rotate(-11 182 177)"
                fill="#facc15"
                stroke="#181512"
                strokeWidth="14"
              />
              <circle
                cx="162"
                cy="78"
                r="20"
                fill="#fde047"
                stroke="#181512"
                strokeWidth="13"
              />
            </>
          )}

          {activeHat === "santa-hat" && (
            <>
              {/* Deep velvet cranberry separates cleanly from both Electric Coral (#ff385c) and Cobalt (#2563eb) */}
              <path
                d="M128 182 C136 112, 206 86, 266 106 C284 112, 294 122, 290 130 C266 128, 244 144, 240 174 Z"
                fill="#881337"
                stroke="#181512"
                strokeWidth="15"
                strokeLinejoin="round"
              />
              <rect
                x="114"
                y="162"
                width="136"
                height="34"
                rx="17"
                transform="rotate(-11 182 179)"
                fill="#ffffff"
                stroke="#181512"
                strokeWidth="14"
              />
              <circle
                cx="296"
                cy="126"
                r="22"
                fill="#ffffff"
                stroke="#181512"
                strokeWidth="14"
              />
            </>
          )}

          {activeHat === "beanie" && (
            <>
              {/* Crisp winter snowflakes & gentle falling snow (cleanly clear of beanie & bun) */}
              <g stroke="#e0f2fe" strokeWidth="7" strokeLinecap="round">
                {/* Upper-left snowflake */}
                <line x1="92" y1="124" x2="92" y2="160" />
                <line x1="76" y1="133" x2="108" y2="151" />
                <line x1="108" y1="133" x2="76" y2="151" />
                {/* Right-side snowflake below chomp */}
                <line x1="422" y1="208" x2="422" y2="240" />
                <line x1="408" y1="216" x2="436" y2="232" />
                <line x1="436" y1="216" x2="408" y2="232" />
                {/* Lower-left snowflake */}
                <line x1="94" y1="348" x2="94" y2="376" />
                <line x1="82" y1="355" x2="106" y2="369" />
                <line x1="106" y1="355" x2="82" y2="369" />
              </g>
              <circle cx="92" cy="142" r="5" fill="#ffffff" />
              <circle cx="422" cy="224" r="4.5" fill="#ffffff" />
              <circle cx="94" cy="362" r="4" fill="#ffffff" />
              <circle cx="294" cy="112" r="10" fill="#ffffff" opacity="0.95" />
              <circle cx="416" cy="350" r="10" fill="#e0f2fe" opacity="0.95" />
              <circle cx="76" cy="224" r="7.5" fill="#ffffff" opacity="0.9" />
              <circle cx="332" cy="142" r="6.5" fill="#bae6fd" opacity="0.9" />

              {/* Midnight slate & snow-frost knit beanie pops crisply on both Coral & Ink and Cobalt & Butter */}
              <path
                d="M124 180 C130 110, 224 98, 244 166 Z"
                fill="#1e293b"
                stroke="#181512"
                strokeWidth="15"
                strokeLinejoin="round"
              />
              <path
                d="M138 148 Q184 134 228 146"
                fill="none"
                stroke="#7dd3fc"
                strokeWidth="12"
                strokeLinecap="round"
              />
              <rect
                x="114"
                y="160"
                width="136"
                height="34"
                rx="17"
                transform="rotate(-11 182 177)"
                fill="#f8fafc"
                stroke="#181512"
                strokeWidth="14"
              />
              <circle
                cx="176"
                cy="102"
                r="21"
                fill="#f8fafc"
                stroke="#181512"
                strokeWidth="13"
              />
            </>
          )}

          {/* Crisp Lettuce Wave */}
          <path
            d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273"
            fill="none"
            stroke="#181512"
            strokeWidth="40"
            strokeLinecap="round"
          />
          <path
            d="M110 273 Q146 254 183 273 T256 273 T329 273 T402 273"
            fill="none"
            stroke="#22c55e"
            strokeWidth="23"
            strokeLinecap="round"
          />

          {/* Juicy Patty */}
          <rect
            x="114"
            y="293"
            width="284"
            height="52"
            rx="26"
            fill="#451a03"
            stroke="#181512"
            strokeWidth="16"
          />

          {/* Melted Cheddar Drip */}
          <path
            d="M142 293 L370 293 L310 341 Q298 350 287 340 L244 301 Z"
            fill="#facc15"
            stroke="#181512"
            strokeWidth="14"
            strokeLinejoin="round"
          />

          {/* Bottom Bun */}
          <path
            d="M128 358 H384 C384 400, 350 416, 256 416 C162 416, 128 400, 128 358 Z"
            fill="#f59e0b"
            stroke="#181512"
            strokeWidth="16"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </svg>
  );
}
