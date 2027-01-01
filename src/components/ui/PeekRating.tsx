import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Heart, Star, Zap } from "lucide-react";

export type PeekRatingShape = "star" | "heart" | "bolt";

export interface PeekRatingProps {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  onPreview?: (value: number | null) => void;
  count?: number;
  shape?: PeekRatingShape;
  icon?: React.ReactNode;
  labels?: string[];
  activeColor?: string;
  idleColor?: string;
  tipColor?: string;
  tipTextColor?: string;
  size?: number;
  lift?: number;
  magnify?: number;
  riseDuration?: number;
  popScale?: number;
  showTip?: boolean;
  allowClear?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function renderBuiltInGlyph(shape: PeekRatingShape, size: number) {
  const props = {
    size,
    strokeWidth: 1.5,
    fill: "currentColor",
    "aria-hidden": true as const,
  };
  if (shape === "heart") return <Heart {...props} />;
  if (shape === "bolt") return <Zap {...props} />;
  return <Star {...props} />;
}

export function PeekRating({
  value,
  defaultValue = 0,
  onChange,
  onPreview,
  count = 5,
  shape = "star",
  icon,
  labels = [],
  activeColor = "#ffb627",
  idleColor = "#52525b",
  tipColor = "#202023",
  tipTextColor = "#f5f5f5",
  size = 28,
  lift = 6,
  magnify = 1.15,
  riseDuration = 320,
  popScale = 1.3,
  showTip = true,
  allowClear = true,
  readOnly = false,
  disabled = false,
  ariaLabel = "Rating",
  className = "",
}: PeekRatingProps) {
  const safeCount = Math.max(1, Math.floor(count));
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<number>(() =>
    clamp(Math.round(defaultValue), 0, safeCount),
  );
  const currentValue = isControlled
    ? clamp(Math.round(value), 0, safeCount)
    : clamp(internalValue, 0, safeCount);

  const [preview, setPreview] = useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [tipX, setTipX] = useState<number>(0);
  const [tipReady, setTipReady] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const slotRefs = useRef<Array<HTMLButtonElement | HTMLSpanElement | null>>([]);
  const glyphRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const draggingRef = useRef(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const lastPreviewRef = useRef<number | null>(null);
  const didMoveDuringDragRef = useRef(false);
  const startSlotRef = useRef<number | null>(null);

  const interactive = !readOnly && !disabled;
  const displayedValue = preview ?? currentValue;

  const emitPreview = useCallback(
    (next: number | null) => {
      if (lastPreviewRef.current === next) return;
      lastPreviewRef.current = next;
      setPreview(next);
      onPreview?.(next);
    },
    [onPreview],
  );

  const triggerPop = useCallback(
    (slotValue: number) => {
      if (readOnly || popScale <= 1 || prefersReducedMotion()) return;
      const el = glyphRefs.current[slotValue - 1];
      if (!el || typeof el.animate !== "function") return;
      try {
        el.animate(
          [
            { transform: `translate3d(0, ${-lift}px, 0) scale(1)` },
            { transform: `translate3d(0, ${-lift * 1.15}px, 0) scale(${popScale})`, offset: 0.42 },
            { transform: `translate3d(0, 0, 0) scale(0.95)`, offset: 0.78 },
            { transform: "translate3d(0, 0, 0) scale(1)" },
          ],
          {
            duration: Math.max(220, riseDuration * 1.15),
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          },
        );
      } catch {
        // Ignore animation errors in unsupported environments.
      }
    },
    [lift, popScale, readOnly, riseDuration],
  );

  const commitValue = useCallback(
    (rawNext: number, animateSlot?: number) => {
      if (!interactive) return;
      const clamped = clamp(rawNext, 0, safeCount);
      if (!isControlled) {
        setInternalValue(clamped);
      }
      onChange?.(clamped);
      if (clamped > 0 && animateSlot && animateSlot === clamped) {
        triggerPop(animateSlot);
      }
    },
    [interactive, isControlled, onChange, safeCount, triggerPop],
  );

  const updateTipPosition = useCallback((slotValue: number | null) => {
    const root = rootRef.current;
    if (!root || slotValue === null) return;
    const slot = slotRefs.current[slotValue - 1];
    if (!slot) return;
    const rootRect = root.getBoundingClientRect();
    const slotRect = slot.getBoundingClientRect();
    const nextX = slotRect.left - rootRect.left + slotRect.width / 2;
    setTipX(nextX);
    setTipReady(true);
  }, []);

  useLayoutEffect(() => {
    if (preview !== null) {
      updateTipPosition(preview);
    } else {
      setTipReady(false);
    }
  }, [preview, size, safeCount, updateTipPosition]);

  useEffect(() => {
    if (preview === null) return;
    const onResize = () => updateTipPosition(preview);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [preview, updateTipPosition]);

  const resolveSlotFromClientX = useCallback(
    (clientX: number): number => {
      const root = rootRef.current;
      if (!root) return 1;
      let closest = 1;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < safeCount; i += 1) {
        const el = slotRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientX >= rect.left && clientX <= rect.right) {
          return i + 1;
        }
        const center = rect.left + rect.width / 2;
        const dist = Math.abs(clientX - center);
        if (dist < bestDist) {
          bestDist = dist;
          closest = i + 1;
        }
      }
      return closest;
    },
    [safeCount],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const slot = resolveSlotFromClientX(e.clientX);
    draggingRef.current = true;
    dragPointerIdRef.current = e.pointerId;
    didMoveDuringDragRef.current = false;
    startSlotRef.current = slot;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable.
    }
    emitPreview(slot);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const slot = resolveSlotFromClientX(e.clientX);
    if (draggingRef.current && e.pointerId === dragPointerIdRef.current) {
      if (startSlotRef.current !== null && slot !== startSlotRef.current) {
        didMoveDuringDragRef.current = true;
      }
      emitPreview(slot);
      return;
    }
    if (e.pointerType === "mouse") {
      emitPreview(slot);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!draggingRef.current || e.pointerId !== dragPointerIdRef.current) return;
    const slot = resolveSlotFromClientX(e.clientX);
    const wasScrub = didMoveDuringDragRef.current;
    draggingRef.current = false;
    dragPointerIdRef.current = null;
    startSlotRef.current = null;
    didMoveDuringDragRef.current = false;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer capture is unavailable.
    }

    if (!cancelled) {
      const shouldClear = allowClear && !wasScrub && slot === currentValue;
      const next = shouldClear ? 0 : slot;
      commitValue(next, next > 0 ? next : undefined);
    }

    if (e.pointerType !== "mouse" || cancelled) {
      emitPreview(null);
    } else {
      const rootRect = e.currentTarget.getBoundingClientRect();
      const inside =
        e.clientX >= rootRect.left &&
        e.clientX <= rootRect.right &&
        e.clientY >= rootRect.top &&
        e.clientY <= rootRect.bottom;
      emitPreview(inside ? slot : null);
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || draggingRef.current) return;
    if (e.pointerType === "mouse") {
      emitPreview(null);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, slotValue: number) => {
    if (!interactive) return;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      next = clamp((currentValue || 0) + 1, 1, safeCount);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      const min = allowClear ? 0 : 1;
      next = clamp((currentValue || slotValue) - 1, min, safeCount);
    } else if (e.key === "Home") {
      e.preventDefault();
      next = 1;
    } else if (e.key === "End") {
      e.preventDefault();
      next = safeCount;
    } else if (e.key === "Backspace" || e.key === "Delete") {
      if (allowClear) {
        e.preventDefault();
        next = 0;
      }
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      next = allowClear && currentValue === slotValue ? 0 : slotValue;
    }

    if (next === null) return;
    commitValue(next, next > 0 ? next : undefined);
    const focusTarget = next > 0 ? next - 1 : 0;
    setFocusedIndex(focusTarget);
    slotRefs.current[focusTarget]?.focus();
  };

  const gap = Math.max(4, Math.round(size * 0.22));
  const tipFontSize = Math.max(11, Math.round(size * 0.36));
  const tipText =
    preview !== null
      ? labels[preview - 1] !== undefined && labels[preview - 1] !== ""
        ? labels[preview - 1]
        : String(preview)
      : "";

  const cssVars = {
    "--pr-active": activeColor,
    "--pr-idle": idleColor,
    "--pr-tip-bg": tipColor,
    "--pr-tip-ink": tipTextColor,
    "--pr-size": `${size}px`,
    "--pr-gap": `${gap}px`,
    "--pr-lift": `${lift}px`,
    "--pr-duration": `${Math.max(0, riseDuration)}ms`,
    "--pr-tip-fs": `${tipFontSize}px`,
  } as React.CSSProperties;

  const glyphNode = icon ?? renderBuiltInGlyph(shape, size);

  if (readOnly) {
    return (
      <div
        ref={rootRef}
        className={`peek-rating ${className}`.trim()}
        style={cssVars}
        role="img"
        aria-label={`${ariaLabel}: ${currentValue} out of ${safeCount}`}
        data-readonly=""
        data-disabled={disabled ? "" : undefined}
      >
        <div className="peek-rating__row">
          {Array.from({ length: safeCount }, (_, idx) => {
            const slotValue = idx + 1;
            const lit = slotValue <= currentValue;
            return (
              <span
                key={slotValue}
                ref={(el) => {
                  slotRefs.current[idx] = el;
                }}
                className="peek-rating__slot"
                data-lit={lit ? "" : undefined}
              >
                <span className="peek-rating__glyph">{glyphNode}</span>
              </span>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`peek-rating ${className}`.trim()}
      style={cssVars}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-disabled={disabled ? "" : undefined}
      data-previewing={preview !== null ? "" : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointerDrag(e, false)}
      onPointerCancel={(e) => finishPointerDrag(e, true)}
      onPointerLeave={handlePointerLeave}
    >
      {showTip ? (
        <div
          className="peek-rating__tip"
          aria-hidden="true"
          data-visible={preview !== null && tipReady ? "" : undefined}
          style={{
            transform: `translate3d(${tipX}px, 0, 0) translateX(-50%)`,
          }}
        >
          <span>{tipText}</span>
        </div>
      ) : null}

      <div className="peek-rating__row">
        {Array.from({ length: safeCount }, (_, idx) => {
          const slotValue = idx + 1;
          const lit = slotValue <= displayedValue;
          const isChecked = currentValue === slotValue;
          const isHovered = preview === slotValue;

          let translateY = 0;
          let scale = 1;
          let delayMs = 0;

          if (preview !== null && lift > 0) {
            const dist = Math.abs(slotValue - preview);
            if (slotValue === preview) {
              translateY = -lift;
              scale = magnify;
            } else if (slotValue < preview) {
              const factor = Math.max(0.28, 1 - dist * 0.24);
              translateY = -(lift * factor);
              scale = 1 + (magnify - 1) * Math.max(0, 0.35 - dist * 0.1);
              delayMs = Math.min(90, dist * 22);
            } else if (dist === 1) {
              translateY = -(lift * 0.22);
              scale = 1;
              delayMs = 28;
            }
          } else if (preview !== null && slotValue === preview) {
            scale = magnify;
          }

          const tabIndex = disabled
            ? -1
            : focusedIndex !== null
              ? focusedIndex === idx
                ? 0
                : -1
              : currentValue > 0
                ? isChecked
                  ? 0
                  : -1
                : idx === 0
                  ? 0
                  : -1;

          const slotLabel =
            labels[idx] !== undefined && labels[idx] !== ""
              ? `${slotValue} of ${safeCount}: ${labels[idx]}`
              : `${slotValue} ${slotValue === 1 ? "star" : "stars"}`;

          return (
            <button
              key={slotValue}
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={slotLabel}
              disabled={disabled}
              tabIndex={tabIndex}
              className="peek-rating__slot"
              data-lit={lit ? "" : undefined}
              data-hovered={isHovered ? "" : undefined}
              onFocus={() => {
                setFocusedIndex(idx);
                if (interactive) emitPreview(slotValue);
              }}
              onBlur={() => {
                setFocusedIndex((prev) => (prev === idx ? null : prev));
                if (interactive && !draggingRef.current) emitPreview(null);
              }}
              onKeyDown={(e) => handleKeyDown(e, slotValue)}
              onClick={(e) => {
                // Pointer flow handles commits on pointerup; detail === 0 covers assistive clicks.
                if (e.detail !== 0 || !interactive) return;
                const next = allowClear && currentValue === slotValue ? 0 : slotValue;
                commitValue(next, next > 0 ? next : undefined);
              }}
            >
              <span
                ref={(el) => {
                  glyphRefs.current[idx] = el;
                }}
                className="peek-rating__glyph"
                style={{
                  transform: `translate3d(0, ${translateY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
                  transitionDelay: `${delayMs}ms`,
                }}
              >
                {glyphNode}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default PeekRating;
