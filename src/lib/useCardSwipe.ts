"use client";

import { useEffect, useRef, useState } from "react";
import type React from "react";

interface UseCardSwipeOptions {
  hasPrev: boolean;
  hasNext: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onDismiss?: () => void;
  scrollRef?: React.RefObject<HTMLElement | null>;
}

const EDGE_GUARD_PX = 22; // Leave browser left/right edge zones untouched for native Back/Forward nav
const LOCK_THRESHOLD_PX = 10; // Movement before locking axis
const HORIZONTAL_RATIO = 1.2; // Forgive natural thumb arc while never hijacking vertical scrolling
const DISMISS_RATIO = 1.4; // Require clearly downward pull when at top of card
const COMMIT_DISTANCE_PX = 68; // Deliberate horizontal swipe distance
const FLICK_DISTANCE_PX = 42; // Shorter distance allowed for a quick horizontal flick
const FLICK_MAX_MS = 320;
const DISMISS_DISTANCE_PX = 100; // Deliberate pull-down distance to dismiss
const DISMISS_FLICK_PX = 68; // Quick downward flick threshold
const DISMISS_FLICK_MAX_MS = 260;

export function useCardSwipe({
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onDismiss,
  scrollRef,
}: UseCardSwipeOptions) {
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [rawDx, setRawDx] = useState(0);
  const [rawDy, setRawDy] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stateRef = useRef<{
    active: boolean;
    axis: "none" | "horizontal" | "dismiss" | "scroll";
    startedAtTop: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastDx: number;
    lastDy: number;
  }>({
    active: false,
    axis: "none",
    startedAtTop: false,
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
    setDragOffsetY(0);
    setRawDx(0);
    setRawDy(0);
  };

  // Prevent vertical scroll jitter only while an active horizontal/dismiss drag is locked
  useEffect(() => {
    if (!isDragging) return;
    const preventNativeScroll = (e: TouchEvent) => {
      const s = stateRef.current;
      if (s.active && (s.axis === "horizontal" || s.axis === "dismiss") && e.cancelable) {
        e.preventDefault();
      }
    };
    window.addEventListener("touchmove", preventNativeScroll, { passive: false });
    return () => {
      window.removeEventListener("touchmove", preventNativeScroll);
    };
  }, [isDragging]);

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

    const currentScrollTop = scrollRef?.current?.scrollTop ?? 0;
    stateRef.current = {
      active: true,
      axis: "none",
      startedAtTop: currentScrollTop <= 2,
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
      } else if (
        onDismiss &&
        s.startedAtTop &&
        dy > 0 &&
        dy > Math.abs(dx) * DISMISS_RATIO &&
        (scrollRef?.current?.scrollTop ?? 0) <= 2
      ) {
        s.axis = "dismiss";
        setIsDragging(true);
      } else {
        // Normal vertical scroll — ignore the rest of this touch
        s.axis = "scroll";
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
    } else if (s.axis === "dismiss") {
      const clampedY = Math.max(0, Math.min(115, dy * 0.48));
      setRawDy(Math.max(0, dy));
      setDragOffsetY(clampedY);
    }
  };

  const onTouchEnd = () => {
    const s = stateRef.current;
    if (!s.active) return;

    const { axis, lastDx, lastDy, startTime } = s;
    const elapsed = Date.now() - startTime;
    reset();

    if (axis === "horizontal") {
      const isDeliberate =
        Math.abs(lastDx) >= COMMIT_DISTANCE_PX ||
        (Math.abs(lastDx) >= FLICK_DISTANCE_PX && elapsed <= FLICK_MAX_MS);
      if (!isDeliberate) return;

      if (lastDx > 0 && hasPrev && onPrev) {
        onPrev();
      } else if (lastDx < 0 && hasNext && onNext) {
        onNext();
      }
    } else if (axis === "dismiss" && onDismiss) {
      if (lastDy <= 0 || lastDy <= Math.abs(lastDx) * DISMISS_RATIO) return;
      const isDeliberate =
        lastDy >= DISMISS_DISTANCE_PX ||
        (lastDy >= DISMISS_FLICK_PX && elapsed <= DISMISS_FLICK_MAX_MS);
      if (isDeliberate) {
        onDismiss();
      }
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

  const isPullingToDismiss = isDragging && rawDy > 14;
  const dismissProgress = Math.min(1, rawDy / DISMISS_DISTANCE_PX);
  const dismissReady = dismissProgress >= 1;

  return {
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel,
    },
    dragOffsetX,
    dragOffsetY,
    isDragging,
    swipeDirection,
    swipeProgress,
    swipeReady,
    isPullingToDismiss,
    dismissProgress,
    dismissReady,
  };
}
