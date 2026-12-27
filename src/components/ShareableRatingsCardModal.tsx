"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Share2, Sparkles, X } from "lucide-react";
import { showCopyToast } from "@/components/CopyToastHost";
import { recordShareClick } from "@/lib/telemetry";

export interface ShareCardRatingItem {
  name: string;
  brand?: string;
  rating: number; // 1..5 (can be fractional for community avg)
  note?: string;
}

export type ShareCardFormat = "story" | "feed" | "square";
export type ShareCardPalette = "midnight" | "crimson" | "cream";

interface ShareableRatingsCardModalProps {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  subtitle?: string;
  handle?: string | null;
  items: ShareCardRatingItem[];
  averageScore?: number | null;
  totalRatedCount?: number;
  footerUrl: string;
  fileSlug: string;
}

const FORMAT_SPECS: Record<
  ShareCardFormat,
  { label: string; hint: string; width: number; height: number; maxItems: number }
> = {
  story: {
    label: "IG Story (9:16)",
    hint: "1080×1920",
    width: 1080,
    height: 1920,
    maxItems: 8,
  },
  feed: {
    label: "IG Feed (4:5)",
    hint: "1080×1350",
    width: 1080,
    height: 1350,
    maxItems: 6,
  },
  square: {
    label: "Square (1:1)",
    hint: "1080×1080",
    width: 1080,
    height: 1080,
    maxItems: 5,
  },
};

const PALETTES: Record<
  ShareCardPalette,
  {
    label: string;
    bgTop: string;
    bgBottom: string;
    glow: string;
    cardBg: string;
    cardBorder: string;
    rowBg: string;
    textPrimary: string;
    textSecondary: string;
    accent: string;
    pillBg: string;
    pillText: string;
    starGold: string;
    starMuted: string;
  }
> = {
  midnight: {
    label: "Midnight Gold",
    bgTop: "#0c1220",
    bgBottom: "#172035",
    glow: "rgba(250, 204, 21, 0.16)",
    cardBg: "rgba(255, 255, 255, 0.05)",
    cardBorder: "rgba(255, 255, 255, 0.12)",
    rowBg: "rgba(255, 255, 255, 0.06)",
    textPrimary: "#f8fafc",
    textSecondary: "#94a3b8",
    accent: "#facc15",
    pillBg: "rgba(250, 204, 21, 0.16)",
    pillText: "#fde047",
    starGold: "#facc15",
    starMuted: "rgba(255, 255, 255, 0.18)",
  },
  crimson: {
    label: "BrandBite Red",
    bgTop: "#2b0b0e",
    bgBottom: "#12090b",
    glow: "rgba(239, 68, 68, 0.24)",
    cardBg: "rgba(255, 255, 255, 0.05)",
    cardBorder: "rgba(255, 255, 255, 0.13)",
    rowBg: "rgba(255, 255, 255, 0.065)",
    textPrimary: "#fffbeb",
    textSecondary: "#d6c5bc",
    accent: "#f87171",
    pillBg: "rgba(239, 68, 68, 0.22)",
    pillText: "#fca5a5",
    starGold: "#fbbf24",
    starMuted: "rgba(255, 255, 255, 0.18)",
  },
  cream: {
    label: "Warm Cream",
    bgTop: "#fdf8ef",
    bgBottom: "#f3e9d8",
    glow: "rgba(185, 28, 28, 0.09)",
    cardBg: "rgba(255, 255, 255, 0.86)",
    cardBorder: "rgba(24, 21, 18, 0.1)",
    rowBg: "#ffffff",
    textPrimary: "#181512",
    textSecondary: "#575049",
    accent: "#b91c1c",
    pillBg: "rgba(185, 28, 28, 0.1)",
    pillText: "#b91c1c",
    starGold: "#d97706",
    starMuted: "rgba(24, 21, 18, 0.14)",
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxWidth && last.length > 4) {
      last = last.slice(0, -1).trimEnd();
    }
    if (words.join(" ").length > lines.join(" ").length + 1) {
      lines[maxLines - 1] = `${last.replace(/[.,!?:;\s]*$/, "")}…`;
    }
  }
  return lines;
}

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1).trimEnd();
  }
  return `${out}…`;
}

export function ShareableRatingsCardModal({
  open,
  onClose,
  eyebrow,
  title,
  subtitle,
  handle,
  items,
  averageScore,
  totalRatedCount,
  footerUrl,
  fileSlug,
}: ShareableRatingsCardModalProps) {
  const [format, setFormat] = useState<ShareCardFormat>("story");
  const [palette, setPalette] = useState<ShareCardPalette>("midnight");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const spec = FORMAT_SPECS[format];
  const topItems = useMemo(
    () =>
      [...items]
        .sort((a, b) => b.rating - a.rating)
        .slice(0, spec.maxItems),
    [items, spec.maxItems]
  );

  const renderCard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { width, height } = FORMAT_SPECS[format];
    const pal = PALETTES[palette];
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const fontStack =
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

    // 1. Rich gradient background
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, pal.bgTop);
    bgGrad.addColorStop(1, pal.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Ambient radial spotlight glow
    const glowGrad = ctx.createRadialGradient(
      width * 0.82,
      height * 0.14,
      20,
      width * 0.82,
      height * 0.14,
      width * 0.62
    );
    glowGrad.addColorStop(0, pal.glow);
    glowGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle decorative corner glow bottom-left
    const glow2 = ctx.createRadialGradient(
      width * 0.14,
      height * 0.88,
      20,
      width * 0.14,
      height * 0.88,
      width * 0.55
    );
    glow2.addColorStop(0, pal.glow);
    glow2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, width, height);

    const padX = 76;
    const padY = format === "story" ? 136 : 72;
    const innerW = width - padX * 2;
    let cursorY = padY;

    // 2. Top BrandBite Masthead Row
    ctx.font = `900 34px ${fontStack}`;
    ctx.fillStyle = pal.textPrimary;
    ctx.textBaseline = "middle";
    const brandWord = "BRAND";
    ctx.fillText(brandWord, padX, cursorY + 20);
    const brandWordW = ctx.measureText(brandWord).width;
    ctx.fillStyle = "#ef4444";
    ctx.fillText("BITE", padX + brandWordW, cursorY + 20);

    // Eyebrow pill on right
    ctx.font = `800 22px ${fontStack}`;
    const pillLabel = eyebrow.toUpperCase().slice(0, 24);
    const pillTextW = ctx.measureText(pillLabel).width;
    const pillW = pillTextW + 44;
    const pillH = 46;
    drawRoundedRect(ctx, width - padX - pillW, cursorY - 3, pillW, pillH, 23);
    ctx.fillStyle = pal.pillBg;
    ctx.fill();
    ctx.fillStyle = pal.pillText;
    ctx.fillText(pillLabel, width - padX - pillW + 22, cursorY + 20);

    cursorY += format === "story" ? 104 : 78;

    // 3. Title & Subtitle
    const titleFontSize = format === "square" ? 54 : 62;
    ctx.font = `900 ${titleFontSize}px ${fontStack}`;
    ctx.fillStyle = pal.textPrimary;
    const titleLines = wrapTextLines(ctx, title, innerW, 2);
    for (const line of titleLines) {
      ctx.fillText(line, padX, cursorY + titleFontSize * 0.45);
      cursorY += titleFontSize * 1.18;
    }

    if (subtitle || handle) {
      cursorY += 8;
      ctx.font = `600 28px ${fontStack}`;
      ctx.fillStyle = pal.textSecondary;
      const metaParts = [
        handle ? `@${handle.replace(/^@/, "")}` : null,
        subtitle || null,
      ].filter(Boolean);
      ctx.fillText(truncateToWidth(ctx, metaParts.join(" · "), innerW), padX, cursorY + 14);
      cursorY += 44;
    }

    // 4. Summary Stat Strip (Total Rated + Avg Score)
    cursorY += format === "story" ? 28 : 18;
    const statH = 92;
    drawRoundedRect(ctx, padX, cursorY, innerW, statH, 24);
    ctx.fillStyle = pal.cardBg;
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    const ratedTotal = totalRatedCount ?? items.length;
    const avgVal =
      typeof averageScore === "number" && averageScore > 0
        ? averageScore
        : items.length > 0
          ? items.reduce((s, i) => s + i.rating, 0) / items.length
          : 0;

    ctx.font = `800 32px ${fontStack}`;
    ctx.fillStyle = pal.textPrimary;
    ctx.fillText(`${ratedTotal} Rated`, padX + 34, cursorY + statH / 2);

    if (avgVal > 0) {
      const avgLabel = `★ ${avgVal.toFixed(1)} avg`;
      ctx.font = `900 34px ${fontStack}`;
      const avgW = ctx.measureText(avgLabel).width;
      ctx.fillStyle = pal.starGold;
      ctx.fillText(avgLabel, width - padX - 34 - avgW, cursorY + statH / 2);
    }

    cursorY += statH + (format === "story" ? 38 : 26);

    // 5. Ranked Ratings List
    const footerReserve = format === "story" ? 165 : 108;
    const availH = height - cursorY - footerReserve;
    const rowGap = format === "story" ? 18 : 14;
    const count = Math.max(1, topItems.length);
    const rowH = Math.min(
      format === "story" ? 132 : 104,
      Math.max(78, Math.floor((availH - rowGap * (count - 1)) / count))
    );

    if (topItems.length === 0) {
      drawRoundedRect(ctx, padX, cursorY, innerW, 180, 26);
      ctx.fillStyle = pal.rowBg;
      ctx.fill();
      ctx.strokeStyle = pal.cardBorder;
      ctx.stroke();
      ctx.font = `700 30px ${fontStack}`;
      ctx.fillStyle = pal.textSecondary;
      ctx.fillText("Rate items on BrandBite to build your card!", padX + 36, cursorY + 90);
    } else {
      topItems.forEach((item, idx) => {
        const y = cursorY + idx * (rowH + rowGap);
        drawRoundedRect(ctx, padX, y, innerW, rowH, 24);
        ctx.fillStyle = pal.rowBg;
        ctx.fill();
        ctx.strokeStyle = pal.cardBorder;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Rank badge
        const rankSize = rowH >= 110 ? 52 : 44;
        const rankX = padX + 24;
        const rankY = y + (rowH - rankSize) / 2;
        drawRoundedRect(ctx, rankX, rankY, rankSize, rankSize, 16);
        ctx.fillStyle = idx === 0 ? pal.starGold : pal.pillBg;
        ctx.fill();

        ctx.font = `900 ${rowH >= 110 ? 28 : 24}px ${fontStack}`;
        ctx.fillStyle = idx === 0 ? "#181512" : pal.pillText;
        ctx.textAlign = "center";
        ctx.fillText(`#${idx + 1}`, rankX + rankSize / 2, y + rowH / 2 + 1);
        ctx.textAlign = "left";

        // Star score pill on right
        const filled = Math.round(item.rating);
        const starsStr = "★".repeat(Math.max(1, Math.min(5, filled)));
        const scoreNum = item.rating.toFixed(1);
        ctx.font = `900 28px ${fontStack}`;
        const scoreText = `${starsStr} ${scoreNum}`;
        const scoreW = ctx.measureText(scoreText).width;
        const scorePillW = scoreW + 34;
        const scorePillH = 48;
        const scoreX = width - padX - 24 - scorePillW;
        const scoreY = y + (rowH - scorePillH) / 2;
        drawRoundedRect(ctx, scoreX, scoreY, scorePillW, scorePillH, 16);
        ctx.fillStyle = pal.pillBg;
        ctx.fill();
        ctx.fillStyle = pal.starGold;
        ctx.fillText(scoreText, scoreX + 17, y + rowH / 2 + 1);

        // Item name + optional brand/note
        const textX = rankX + rankSize + 24;
        const textMaxW = Math.max(180, scoreX - textX - 22);
        const hasSub = Boolean(item.brand || item.note);
        ctx.font = `800 ${rowH >= 110 ? 31 : 27}px ${fontStack}`;
        ctx.fillStyle = pal.textPrimary;
        ctx.fillText(
          truncateToWidth(ctx, item.name, textMaxW),
          textX,
          hasSub ? y + rowH * 0.38 : y + rowH / 2 + 1
        );

        if (hasSub) {
          ctx.font = `600 22px ${fontStack}`;
          ctx.fillStyle = pal.textSecondary;
          const subStr = item.note ? `"${item.note}"` : item.brand || "";
          ctx.fillText(truncateToWidth(ctx, subStr, textMaxW), textX, y + rowH * 0.7);
        }
      });
    }

    // 6. Bottom Footer CTA Bar
    const footerY = height - (format === "story" ? 102 : 58);
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footerY - 34);
    ctx.lineTo(width - padX, footerY - 34);
    ctx.stroke();

    ctx.font = `700 26px ${fontStack}`;
    ctx.fillStyle = pal.textSecondary;
    ctx.fillText("Rate & track drops at", padX, footerY + 2);

    const cleanUrl = footerUrl.replace(/^https?:\/\//i, "");
    ctx.font = `900 28px ${fontStack}`;
    const urlW = ctx.measureText(cleanUrl).width;
    ctx.fillStyle = pal.accent;
    ctx.fillText(cleanUrl, width - padX - urlW, footerY + 2);

    try {
      setPreviewUrl(canvas.toDataURL("image/png"));
    } catch {
      // Ignore canvas serialization error
    }
  }, [averageScore, eyebrow, footerUrl, format, handle, items, palette, subtitle, title, topItems, totalRatedCount]);

  useEffect(() => {
    if (!open) return;
    renderCard();
  }, [open, renderCard]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const getPngBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      const canvas = canvasRef.current;
      if (!canvas) return resolve(null);
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });

  const handleDownload = async () => {
    setBusy(true);
    try {
      const blob = await getPngBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `brandbite-${fileSlug}-${format}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      recordShareClick({ path: window.location.pathname, channel: `ratings_card_download_${format}` });
      showCopyToast("Saved your shareable ratings card!");
    } finally {
      setBusy(false);
    }
  };

  const handleNativeShare = async () => {
    setBusy(true);
    try {
      const blob = await getPngBlob();
      if (!blob) return;
      const file = new File([blob], `brandbite-${fileSlug}-${format}.png`, {
        type: "image/png",
      });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `${title} — BrandBite`,
          text: `${title} on BrandBite (${footerUrl})`,
          files: [file],
        });
        recordShareClick({ path: window.location.pathname, channel: `ratings_card_share_${format}` });
        return;
      }
      await handleDownload();
    } catch {
      // User dismissed native share sheet
    } finally {
      setBusy(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-card-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
            <h2
              id="share-card-modal-title"
              className="text-base font-black text-[var(--text-primary)] truncate"
            >
              Shareable Ratings Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shareable card modal"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body: Controls + Live Preview */}
        <div className="overflow-y-auto p-4 sm:p-5 grid grid-cols-1 md:grid-cols-[1fr_250px] gap-4 sm:gap-5 items-start">
          {/* Live Card Preview */}
          <div className="rounded-2xl bg-[var(--bg-muted-card)] border border-[var(--border-subtle)] p-2.5 sm:p-3 flex items-center justify-center min-h-[200px] sm:min-h-[280px]">
            <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
            {previewUrl && (
              <img
                src={previewUrl}
                alt={`${title} shareable ratings card preview`}
                className="max-h-[250px] sm:max-h-[420px] w-auto rounded-xl shadow-lg border border-black/10"
              />
            )}
          </div>

          {/* Right Controls */}
          <div className="space-y-3.5 sm:space-y-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Size / Platform
              </p>
              <div className="flex flex-col gap-1.5">
                {(Object.keys(FORMAT_SPECS) as ShareCardFormat[]).map((key) => {
                  const s = FORMAT_SPECS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFormat(key)}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        format === key
                          ? "bg-[var(--pill-active-bg)] text-[var(--pill-active-text)]"
                          : "bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      }`}
                    >
                      <span>{s.label}</span>
                      <span className="opacity-75 font-mono text-[10px]">{s.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Card Style
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(PALETTES) as ShareCardPalette[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPalette(key)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-extrabold transition-colors cursor-pointer text-center ${
                      palette === key
                        ? "bg-[var(--accent-brand)] text-white"
                        : "bg-[var(--bg-muted-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {PALETTES[key].label.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleNativeShare}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-brand)] hover:opacity-95 px-4 py-2.5 text-xs font-extrabold text-white transition-opacity cursor-pointer disabled:opacity-60"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                Share to IG / Socials
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-muted-card)] hover:bg-[var(--bg-subtle)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Download PNG ({spec.hint})
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : null;
}
