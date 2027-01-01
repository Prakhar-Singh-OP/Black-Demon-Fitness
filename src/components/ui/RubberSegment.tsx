import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const SPRING_SNAP = { type: "spring" as const, stiffness: 480, damping: 32, mass: 0.8 };
const SPRING_FLICK = { type: "spring" as const, stiffness: 390, damping: 25, mass: 0.85 };
const SPRING_RELAX = { type: "spring" as const, stiffness: 560, damping: 36, mass: 0.65 };

const DILATE = 0.11;
const HANDOFF = 0.075;
const FLICK = 110;
const MAX_VELOCITY = 2000;
const DEADZONE = 4;
const SLOP = 10;
const RUBBER = 0.55;

const SIZES = {
  sm: { height: 28, font: 12, pad: 10, min: 36 },
  md: { height: 40, font: 13, pad: 15, min: 44 },
  lg: { height: 44, font: 14, pad: 18, min: 48 },
};

export interface RubberSegmentItem {
  value: string;
  label: ReactNode;
  icon?: ReactNode;
  activeIcon?: ReactNode;
}

export interface RubberSegmentProps {
  items: (string | RubberSegmentItem)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  trackColor?: string;
  thumbColor?: string;
  textColor?: string;
  activeTextColor?: string;
  size?: "sm" | "md" | "lg";
  radius?: number;
  inset?: number;
  equalSlots?: boolean;
  stretch?: number;
  squash?: number;
  speed?: number;
  glide?: number;
  draggable?: boolean;
  disabled?: boolean;
  stacked?: boolean;
  thumbClassName?: string;
  className?: string;
  "aria-label"?: string;
}

interface SlotBounds {
  l: number;
  r: number;
}

interface DragState {
  id: number;
  x0: number;
  slot: number;
  onThumb: boolean;
  live: boolean;
  offset: number;
  w: number;
  hist: [number, number][];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const rubber = (over: number, dim: number) => (over * dim * RUBBER) / (dim + RUBBER * Math.abs(over));
const project = (v: number, glide: number) => {
  const d = 1 - 0.1 * Math.pow(0.05, glide / 100);
  return ((v / 1000) * d) / (1 - d);
};
const velocityOf = (hist: [number, number][], now: number) => {
  const recent = hist.filter(([t]) => now - t <= 100);
  if (recent.length < 2) return 0;
  const [t0, x0] = recent[0];
  const [t1, x1] = recent[recent.length - 1];
  return t1 - t0 >= 8 ? ((x1 - x0) / (t1 - t0)) * 1000 : 0;
};
const nearestSlot = (slots: SlotBounds[], x: number) => {
  let best = 0;
  for (let i = 1; i < slots.length; i++) {
    if (Math.abs((slots[i].l + slots[i].r) / 2 - x) < Math.abs((slots[best].l + slots[best].r) / 2 - x)) {
      best = i;
    }
  }
  return best;
};

export function RubberSegment({
  items,
  value,
  defaultValue,
  onChange,
  trackColor = "#1c1c1e",
  thumbColor = "#fafafa",
  textColor = "#fafafa",
  activeTextColor = "#18181b",
  size = "md",
  radius = 13,
  inset = 4,
  equalSlots = true,
  stretch = 100,
  squash = 3,
  speed = 1,
  glide = 75,
  draggable = true,
  disabled = false,
  stacked = false,
  thumbClassName = "",
  className = "",
  "aria-label": ariaLabel = "Segmented control",
}: RubberSegmentProps) {
  const list: RubberSegmentItem[] = items.map((item) =>
    typeof item === "string" ? { value: item, label: item } : item,
  );
  const [inner, setInner] = useState(defaultValue ?? list[0]?.value);
  const current = value !== undefined ? value : inner;
  const rawIndex = list.findIndex((item) => item.value === current);
  const hasSelection = rawIndex >= 0;
  const index = hasSelection ? rawIndex : 0;
  const reduce = useReducedMotion();

  // Visual active index updates immediately on tap/drag so white text moves with the pill
  const [visualIndex, setVisualIndex] = useState<number>(rawIndex);
  const [pillBaseWidth, setPillBaseWidth] = useState<number>(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const slots = useRef<SlotBounds[]>([]);
  const box = useRef<DOMRect | null>(null);
  const innerWRef = useRef<number>(0);
  const baseWRef = useRef<number>(1);
  const committed = useRef<number>(rawIndex);
  const lastControlledProp = useRef<string | undefined>(value);
  const animating = useRef<boolean>(false);
  const handoff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useRef<DragState | null>(null);
  const gen = useRef(0);
  const stopFns = useRef<Array<() => void>>([]);

  // Pure GPU-composited motion values (transform: translate3d + scaleX + scaleY ONLY)
  const edgeL = useMotionValue(0);
  const edgeR = useMotionValue(0);
  const baseW = useMotionValue(1);

  const scaleX = useTransform(() => {
    const bw = Math.max(1, baseW.get());
    const w = Math.max(12, edgeR.get() - edgeL.get());
    return w / bw;
  });

  // Subtle volume-conserving rubber squash when stretching horizontally
  const scaleY = useTransform(() => {
    const bw = Math.max(1, baseW.get());
    const ratio = (edgeR.get() - edgeL.get()) / bw;
    if (ratio <= 1.02) return clamp(1 + (1 - ratio) * 0.12, 1, 1.04);
    return clamp(1 - (ratio - 1) * 0.06, 0.92, 1);
  });

  const thumbRadius = Math.max(0, radius - inset);
  const t = (seconds: number) => seconds / (speed || 1);

  const stopAnimations = () => {
    if (handoff.current !== undefined) {
      clearTimeout(handoff.current);
      handoff.current = undefined;
    }
    for (const stop of stopFns.current) stop();
    stopFns.current = [];
    edgeL.stop();
    edgeR.stop();
    animating.current = false;
  };

  const jumpTo = (i: number) => {
    const s = slots.current[i];
    if (!s) return;
    stopAnimations();
    gen.current += 1;
    edgeL.jump(s.l);
    edgeR.jump(s.r);
  };

  const measure = (force = false) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;

    const nextInnerW = rect.width - inset * 2;
    const widthChanged = Math.abs(nextInnerW - innerWRef.current) > 0.5;
    box.current = rect;

    if (!force && !widthChanged && slots.current.length === list.length) {
      return;
    }

    innerWRef.current = nextInnerW;
    slots.current = list.map((_, i) => {
      const el = itemRefs.current[i];
      if (!el) return { l: 0, r: 0 };
      const r = el.getBoundingClientRect();
      return { l: r.left - rect.left - inset, r: r.right - rect.left - inset };
    });

    const firstSlot = slots.current[0];
    const nextBaseW = firstSlot ? Math.max(1, firstSlot.r - firstSlot.l) : Math.max(1, nextInnerW / Math.max(1, list.length));
    baseWRef.current = nextBaseW;
    baseW.set(nextBaseW);
    setPillBaseWidth(nextBaseW);

    if (!drag.current && (!animating.current || widthChanged || force)) {
      if (committed.current >= 0 && committed.current < slots.current.length) {
        jumpTo(committed.current);
      }
    }
  };

  const listKey = list.map((item) => item.value).join("|");
  useLayoutEffect(() => {
    measure(true);
    const observer = new ResizeObserver(() => measure(false));
    if (trackRef.current) observer.observe(trackRef.current);
    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready
        .then(() => {
          if (!cancelled) measure(false);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, size, inset, equalSlots, stacked]);

  useEffect(() => {
    if (value === undefined) return;
    const prevProp = lastControlledProp.current;
    lastControlledProp.current = value;
    if (prevProp === value) return;
    if (drag.current) return;
    const nextIdx = list.findIndex((item) => item.value === value);
    if (nextIdx === committed.current) return;
    const fromIdx = committed.current;
    committed.current = nextIdx;
    setVisualIndex(nextIdx);
    if (nextIdx >= 0) {
      if (fromIdx >= 0 && slots.current.length > 0 && !reduce) {
        travel(fromIdx, nextIdx);
      } else {
        jumpTo(nextIdx);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, listKey]);

  useEffect(
    () => () => {
      stopAnimations();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const commit = (i: number) => {
    if (i === committed.current && i === rawIndex) return;
    committed.current = i;
    setVisualIndex(i);
    if (value === undefined) {
      setInner(list[i].value);
    } else {
      lastControlledProp.current = list[i].value;
    }
    onChange?.(list[i].value, i);
  };

  const land = (to: number, v: number | null, flick: boolean, withSquash: boolean) => {
    const b = slots.current[to];
    if (!b) return;
    const g = ++gen.current;
    animating.current = true;
    const dir = Math.sign((b.l + b.r) / 2 - (edgeL.get() + edgeR.get()) / 2) || 1;
    const [lead, leadTo, trail, trailTo] =
      dir > 0 ? [edgeR, b.r, edgeL, b.l] : [edgeL, b.l, edgeR, b.r];
    const velocityFor = (mv: typeof edgeL) =>
      clamp(v === null ? mv.getVelocity() : v, -MAX_VELOCITY, MAX_VELOCITY);

    const springCfg = flick ? SPRING_FLICK : SPRING_SNAP;
    const a1 = animate(lead, leadTo, {
      ...springCfg,
      velocity: velocityFor(lead),
    });
    const trailVelocity = velocityFor(trail);
    if (!withSquash || squash <= 0) {
      const a2 = animate(trail, trailTo, {
        ...SPRING_SNAP,
        velocity: trailVelocity,
      });
      stopFns.current = [() => a1.stop(), () => a2.stop()];
      Promise.all([a1, a2]).finally(() => {
        if (gen.current === g) animating.current = false;
      });
      return;
    }
    const a2 = animate(trail, trailTo + dir * squash, {
      ...SPRING_SNAP,
      velocity: trailVelocity,
    });
    stopFns.current = [() => a1.stop(), () => a2.stop()];
    a2.then(() => {
      if (gen.current !== g) return;
      const a3 = animate(trail, trailTo, SPRING_RELAX);
      stopFns.current = [() => a1.stop(), () => a3.stop()];
      Promise.all([a1, a3]).finally(() => {
        if (gen.current === g) animating.current = false;
      });
    });
  };

  const travel = (from: number, to: number) => {
    const a = slots.current[from];
    const b = slots.current[to];
    if (!b) return;
    if (!a || from < 0) {
      jumpTo(to);
      return;
    }
    stopAnimations();
    const g = ++gen.current;
    if (reduce) {
      edgeL.jump(b.l);
      edgeR.jump(b.r);
      return;
    }
    animating.current = true;
    const u = clamp(stretch / (100 * Math.sqrt(Math.abs(to - from) || 1)), 0, 1);
    const stretchL = b.l + (Math.min(a.l, b.l) - b.l) * u;
    const stretchR = b.r + (Math.max(a.r, b.r) - b.r) * u;
    const tween = { duration: t(DILATE), ease: EASE_OUT };
    const aL = animate(edgeL, stretchL, tween);
    const aR = animate(edgeR, stretchR, tween);
    stopFns.current = [() => aL.stop(), () => aR.stop()];
    handoff.current = setTimeout(() => {
      handoff.current = undefined;
      if (gen.current === g) land(to, null, false, true);
    }, t(HANDOFF) * 1000);
  };

  const localX = (e: ReactPointerEvent<HTMLElement>) =>
    e.clientX - (box.current ? box.current.left : 0) - inset;

  const handlePointerDown = (e: ReactPointerEvent<HTMLButtonElement>, i: number) => {
    if (disabled || drag.current || e.button !== 0) return;
    const track = trackRef.current;
    if (!track) return;
    box.current = track.getBoundingClientRect();
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failures on synthetic events
    }
    const x = localX(e);
    const onThumb = hasSelection && draggable && x >= edgeL.get() && x <= edgeR.get();
    drag.current = {
      id: e.pointerId,
      x0: x,
      slot: i,
      onThumb,
      live: false,
      offset: 0,
      w: 0,
      hist: [[e.timeStamp, x]],
    };
    if (onThumb) {
      stopAnimations();
      gen.current += 1;
    } else if (!reduce) {
      e.currentTarget.dataset.pressed = "";
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || !d.onThumb) return;
    const x = localX(e);
    d.hist.push([e.timeStamp, x]);
    if (d.hist.length > 8) d.hist.shift();
    if (!d.live) {
      if (Math.abs(x - d.x0) < DEADZONE) return;
      d.live = true;
      d.offset = d.x0 - edgeL.get();
      d.w = edgeR.get() - edgeL.get();
      if (trackRef.current) trackRef.current.dataset.held = "";
    }
    const width = innerWRef.current;
    const l = x - d.offset;
    const maxL = width - d.w;
    if (reduce) {
      const c = clamp(l, 0, maxL);
      edgeL.set(c);
      edgeR.set(c + d.w);
    } else if (l < 0) {
      edgeL.set(0);
      edgeR.set(d.w - rubber(-l, d.w));
    } else if (l > maxL) {
      edgeR.set(width);
      edgeL.set(maxL + rubber(l - maxL, d.w));
    } else {
      edgeL.set(l);
      edgeR.set(l + d.w);
    }

    const hovered = nearestSlot(slots.current, (edgeL.get() + edgeR.get()) / 2);
    setVisualIndex((prev) => (prev === hovered ? prev : hovered));
  };

  const release = (pointerId?: number) => {
    const d = drag.current;
    drag.current = null;
    const track = trackRef.current;
    if (track) {
      delete track.dataset.held;
      if (pointerId !== undefined) {
        try {
          if (track.hasPointerCapture(pointerId)) {
            track.releasePointerCapture(pointerId);
          }
        } catch {
          // Ignore release failures
        }
      }
    }
    if (d) {
      const el = itemRefs.current[d.slot];
      if (el) delete el.dataset.pressed;
    }
    return d;
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    release(e.pointerId);
    const x = localX(e);
    if (!d.live) {
      if (Math.abs(x - d.x0) <= SLOP && d.slot !== committed.current) {
        const from = committed.current;
        travel(from, d.slot);
        commit(d.slot);
      } else if (d.onThumb) {
        setVisualIndex(committed.current);
        if (reduce) jumpTo(committed.current);
        else land(committed.current, null, false, false);
      }
      return;
    }
    const v = velocityOf(d.hist, e.timeStamp);
    const flick = Math.abs(v) > FLICK;
    let to = nearestSlot(slots.current, (edgeL.get() + edgeR.get()) / 2 + project(v, glide));
    if (flick && to === committed.current) {
      to = clamp(to + Math.sign(v), 0, list.length - 1);
    }
    setVisualIndex(to);
    if (reduce) jumpTo(to);
    else land(to, v, flick, flick);
    commit(to);
  };

  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    release(e.pointerId);
    if (!d.onThumb) return;
    setVisualIndex(committed.current);
    if (reduce) jumpTo(committed.current);
    else land(committed.current, null, false, false);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const last = list.length - 1;
    let next: number | null = null;
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      next = clamp(index + (rtl && e.key === "ArrowRight" ? -1 : 1), 0, last);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      next = clamp(index + (rtl && e.key === "ArrowLeft" ? 1 : -1), 0, last);
    } else if (e.key === "Home") {
      next = 0;
    } else if (e.key === "End") {
      next = last;
    }
    if (next === null) return;
    e.preventDefault();
    if (next === committed.current) return;
    const from = committed.current;
    travel(from, next);
    commit(next);
    itemRefs.current[next]?.focus();
  };

  const preset = SIZES[size] || SIZES.md;
  const styleVars = {
    "--rs-track": trackColor,
    "--rs-thumb": thumbColor,
    "--rs-ink": textColor,
    "--rs-ink-active": activeTextColor,
    "--rs-radius": `${radius}px`,
    "--rs-inset": `${inset}px`,
    "--rs-thumb-radius": `${thumbRadius}px`,
    "--rs-h": `${preset.height}px`,
    "--rs-font": `${preset.font}px`,
    "--rs-pad": `${preset.pad}px`,
    "--rs-min": `${preset.min}px`,
  } as CSSProperties;

  const activeVis = visualIndex >= 0 ? visualIndex : rawIndex;

  return (
    <div
      ref={trackRef}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-equal={equalSlots ? "" : undefined}
      data-draggable={draggable && !disabled ? "" : undefined}
      data-stacked={stacked ? "" : undefined}
      className={`rubber-segment${className ? ` ${className}` : ""}`}
      style={styleVars}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
    >
      {/* Pure GPU-composited sliding rubber pill (ZERO clip-path, ZERO paint, ZERO layout reflow) */}
      <motion.div
        aria-hidden="true"
        className={`rubber-segment__pill${thumbClassName ? ` ${thumbClassName}` : ""}`}
        style={{
          width: pillBaseWidth > 0 ? pillBaseWidth : undefined,
          x: edgeL,
          scaleX,
          scaleY,
          transformOrigin: "0 50%",
          opacity: hasSelection && pillBaseWidth > 0 ? 1 : 0,
        }}
      />

      {list.map((item, i) => {
        const isActive = hasSelection && i === activeVis;
        const isChecked = hasSelection && i === index;
        return (
          <button
            key={item.value}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isChecked}
            data-active={isActive ? "" : undefined}
            tabIndex={i === index ? 0 : -1}
            disabled={disabled}
            className="rubber-segment__item"
            onPointerDown={(e) => handlePointerDown(e, i)}
            onKeyDown={handleKeyDown}
            onClick={(e) => {
              if (e.detail !== 0 || (hasSelection && i === committed.current)) return;
              const from = committed.current;
              travel(from, i);
              commit(i);
            }}
          >
            <span className="rubber-segment__face rubber-segment__face--idle" aria-hidden="true">
              {item.icon}
              <span className={stacked ? "truncate max-w-full" : undefined}>{item.label}</span>
            </span>
            <span className="rubber-segment__face rubber-segment__face--active" aria-hidden="true">
              {item.activeIcon ?? item.icon}
              <span className={stacked ? "truncate max-w-full" : undefined}>{item.label}</span>
            </span>
            <span className="sr-only">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default RubberSegment;
