"use client";

import { useRef, useState } from "react";
import type React from "react";

interface UseCardSwipeOptions {
  hasPrev: boolean;
  hasNext: boolean;
  onPrev?: () => void;
  onNext?: () => void;
}

const EDGE_GUARD_PX = 36; // Leave browser left/right edge zones untouched for native Back/Forward nav
const LOCK_THRESHOLD_PX = 14; // Movement before locking axis
const HORIZONTAL_RATIO = 1.6; // Require clearly horizontal drag so vertical scrolling is never hijacked
const COMMIT_DISTANCE_PX = 85; // Deliberate swipe distance
const FLICK_DISTANCE_PX = 55; // Shorter distance allowed for a quick deliberate flick
const FLICK_MAX_MS = 280;

export function useCardSwipe({
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: UseCardSwipeOptions) {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [rawDx, setRawDx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stateRef = useRef<{
    active: boolean;
    axis: "none" | "horizontal" | "vertical";
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    lastDy: number;
  }>({
    active: false,
    axis: "none",
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDx: 0,
    lastDy: 0,
  });

  const reset = () => {
    stateRef.current.active = false;
    stateRef.current.axis = "none";
    setIsDragging(false);
    setDragOffsetX(0);
    setRawDx(0);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) {
      reset();
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [data-no-swipe]")) {
      return;
    }
    const touch = e.touches[0];
    const vw = typeof window !== "undefined" ? window.innerWidth : 0;
    // Never intercept touches starting near the left or right screen edges
    if (touch.clientX < EDGE_GUARD_PX || (vw > 0 && touch.clientX > vw - EDGE_GUARD_PX)) {
      return;
    }

    stateRef.current = {
      active: true,
      axis: "none",
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      lastDx: 0,
      lastDy: 0,
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const s = stateRef.current;
    if (!s.active || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const dx = touch.clientX - s.startX;
    const dy = touch.clientY - s.startY;
    s.lastDx = dx;
    s.lastDy = dy;

    if (s.axis === "none") {
      if (Math.abs(dx) < LOCK_THRESHOLD_PX && Math.abs(dy) < LOCK_THRESHOLD_PX) {
        return;
      }
      if (Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO) {
        s.axis = "horizontal";
        setIsDragging(true);
      } else {
        // Vertical scroll won — ignore the rest of this touch
        s.axis = "vertical";
        s.active = false;
        return;
      }
    }

    if (s.axis === "horizontal") {
      const canGo = dx > 0 ? hasPrev : hasNext;
      const resistance = canGo ? 0.42 : 0.14;
      const clamped = Math.max(-68, Math.min(68, dx * resistance));
      setRawDx(dx);
      setDragOffsetX(clamped);
    }
  };

  const onTouchEnd = () => {
    const s = stateRef.current;
    if (!s.active) return;

    const { axis, lastDx, lastDy, startTime } = s;
    const elapsed = Date.now() - startTime;
    reset();

    if (axis !== "horizontal") return;
    if (Math.abs(lastDx) <= Math.abs(lastDy) * HORIZONTAL_RATIO) return;

    const isDeliberate =
      Math.abs(lastDx) >= COMMIT_DISTANCE_PX ||
      (Math.abs(lastDx) >= FLICK_DISTANCE_PX && elapsed <= FLICK_MAX_MS);

    if (!isDeliberate) return;

    if (lastDx > 0 && hasPrev && onPrev) {
      onPrev();
    } else if (lastDx < 0 && hasNext && onNext) {
      onNext();
    }
  };

  const onTouchCancel = () => {
    reset();
  };

  const swipeDirection: "prev" | "next" | null =
    isDragging && Math.abs(rawDx) > 10 ? (rawDx > 0 ? "prev" : "next") : null;
  const swipeProgress = Math.min(1, Math.abs(rawDx) / COMMIT_DISTANCE_PX);
  const swipeReady =
    swipeProgress >= 1 &&
    ((swipeDirection === "prev" && hasPrev) ||
      (swipeDirection === "next" && hasNext));

  return {
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
    dragOffsetX,
    isDragging,
    swipeDirection,
    swipeProgress,
    swipeReady,
  };
}
