import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  RefreshCw,
  Star,
  Tag,
} from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { formatCountdownDays, isPromoActive, money } from "@/src/lib/format";
import type { MembershipPlan, PlanAddOn, PublicRoute } from "@/src/types";

import heroGymFloorImg from "@/src/assets/images/hero_gym_floor_1798491762996.jpg";
import featureStrengthFloorImg from "@/src/assets/images/feature_strength_floor_1798491764064.jpg";
import featurePersonalTrainingImg from "@/src/assets/images/feature_personal_training_1798491764483.jpg";
import featureQrCheckinImg from "@/src/assets/images/feature_qr_checkin_1798491763564.jpg";

interface PublicJoinPlansPayload {
  gymName?: string;
  gymTimings?: string;
  renewalOffer?: string;
  referralBonus?: string;
  plans?: MembershipPlan[];
  addOns?: PlanAddOn[];
}

const FALLBACK_PLANS: MembershipPlan[] = [
  {
    id: "plan_monthly",
    name: "Monthly",
    durationMonths: 1,
    fee: 1500,
    subtitle: "Full floor access",
    description: "Flexible 30-day access to strength, cardio, and free weights.",
    features: ["Full gym floor & free weights", "Cardio & functional zone", "Locker room & QR check-in"],
    featured: false,
  },
  {
    id: "plan_quarterly",
    name: "Quarterly",
    durationMonths: 3,
    fee: 4000,
    subtitle: "Most popular · Save 11%",
    description: "90-day commitment built for measurable strength progression.",
    features: ["Everything in Monthly", "1-on-1 onboarding assessment", "Starter workout split & tracking", "2 single-use guest passes"],
    featured: true,
  },
  {
    id: "plan_halfyear",
    name: "Half-Yearly",
    durationMonths: 6,
    fee: 7500,
    subtitle: "Serious transformation",
    description: "Six months of coached momentum and priority class slots.",
    features: ["Everything in Quarterly", "Monthly body-composition review", "Membership freeze flexibility", "Priority group class booking"],
    featured: false,
  },
  {
    id: "plan_yearly",
    name: "Annual",
    durationMonths: 12,
    fee: 13500,
    subtitle: "Best value year-round",
    description: "Lowest monthly rate with year-round accountability.",
    features: ["Everything in Half-Yearly", "Unlimited PR & progress tracking", "Up to 30 days plan freeze", "Guest pass perks all year"],
    featured: false,
  },
];

const CHAPTERS = [
  { id: "entrance", label: "Entrance", target: 0.06 },
  { id: "strength", label: "Strength Zone", target: 0.36 },
  { id: "plans", label: "Plans", target: 0.65 },
  { id: "finale", label: "Tour", target: 0.94 },
] as const;

const FINALE_SLIDES = [
  {
    eyebrow: "Black Demon Standard",
    headline: "OUTWORK YESTERDAY.",
    body: "Heavy racks, disciplined coaching, and zero excuses under one obsidian roof.",
    ctaLabel: "Explore All Plans",
    action: "grid" as const,
  },
  {
    eyebrow: "First Visit",
    headline: "SEE EVERY ZONE BEFORE DAY ONE.",
    body: "Walk the floor, test the equipment, and claim a free trial session with our coaches.",
    ctaLabel: "Book a Free Tour",
    action: "join" as const,
  },
];

function formatDuration(months: number): string {
  const m = Math.max(1, Math.round(months));
  if (m === 1) return "1 month";
  if (m === 12) return "12 months";
  return `${m} months`;
}

function goToJoinWithPlan(onNavigate: (route: PublicRoute) => void, planName?: string) {
  if (planName) {
    window.history.replaceState({}, "", `/join?plan=${encodeURIComponent(planName)}`);
    try {
      window.sessionStorage.setItem("bdf_selected_plan", planName);
    } catch {
      // ignore storage restrictions
    }
  }
  onNavigate("/join");
}

function normalizePlans(raw: unknown): MembershipPlan[] {
  if (!Array.isArray(raw) || raw.length === 0) return FALLBACK_PLANS;
  return raw.map((p, idx) => {
    const obj = p as Record<string, unknown>;
    const rawFeatures = obj.features;
    const features = Array.isArray(rawFeatures)
      ? rawFeatures.map((x) => String(x ?? "").trim()).filter(Boolean).slice(0, 10)
      : typeof rawFeatures === "string"
        ? rawFeatures.split(/[\n\r;•]+/).map((x) => x.trim()).filter(Boolean).slice(0, 10)
        : [];
    return {
      id: String(obj.id || `plan_${idx + 1}`),
      name: String(obj.name || "Plan"),
      durationMonths: Math.max(1, Math.min(60, Number(obj.durationMonths || 1) || 1)),
      fee: Math.max(0, Number(obj.fee || 0) || 0),
      originalFee: Number(obj.originalFee || 0) > Number(obj.fee || 0) ? Number(obj.originalFee) : 0,
      promoLabel: String(obj.promoLabel || "").trim(),
      promoEndsAt: String(obj.promoEndsAt || "").trim(),
      subtitle: String(obj.subtitle || "").trim(),
      description: String(obj.description || "").trim(),
      features,
      featured: Boolean(obj.featured),
    };
  });
}

function FlythroughPlanCard({
  plan,
  offset,
  isActive,
  isMobile,
  onSelect,
  onChoose,
}: {
  plan: MembershipPlan;
  offset: number;
  isActive: boolean;
  isMobile: boolean;
  onSelect: () => void;
  onChoose: () => void;
}) {
  const perMonth = plan.durationMonths > 1 ? Math.round(plan.fee / plan.durationMonths) : null;
  const clampedOffset = Math.max(-2, Math.min(2, offset));
  const absOff = Math.abs(clampedOffset);

  const translateX = isMobile ? clampedOffset * 92 : clampedOffset * 255;
  const scale = isActive ? 1 : Math.max(0.76, 1 - absOff * 0.12);
  const rotateY = isMobile ? clampedOffset * -10 : clampedOffset * -18;
  const opacity = isMobile ? (isActive ? 1 : 0.25) : absOff > 2 ? 0 : Math.max(0.45, 1 - absOff * 0.28);
  const zIndex = 30 - absOff * 10 + (isActive ? 5 : 0);

  return (
    <motion.div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      animate={{
        x: translateX,
        scale,
        rotateY,
        opacity,
        y: isActive ? -8 : absOff * 10,
      }}
      transition={{ type: "spring", stiffness: 220, damping: 26, mass: 0.9 }}
      style={{
        zIndex,
        transformPerspective: 1200,
        transformStyle: "preserve-3d",
      }}
      className={`absolute w-[min(86vw,340px)] rounded-3xl p-5 sm:p-6 text-left cursor-pointer border backdrop-blur-xl transition-colors select-none ${
        plan.featured || isActive
          ? isActive
            ? "bg-[linear-gradient(155deg,rgba(46,10,16,0.94)_0%,rgba(14,8,10,0.96)_65%,rgba(9,9,9,0.98)_100%)] border-[#E32636]/80 shadow-[0_28px_70px_rgba(227,38,54,0.28)]"
            : "bg-[linear-gradient(155deg,rgba(36,10,14,0.9)_0%,rgba(12,10,12,0.94)_100%)] border-[#E32636]/45 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
          : "bg-[linear-gradient(155deg,rgba(24,24,27,0.9)_0%,rgba(10,10,12,0.94)_100%)] border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
      }`}
    >
      {isPromoActive(plan.promoEndsAt) && (plan.promoLabel || (plan.originalFee || 0) > plan.fee) ? (
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#E32636]/20 border border-[#E32636]/55 px-2.5 py-1 text-[11px]">
          <span className="font-semibold text-[#FCA5A5] truncate inline-flex items-center gap-1">
            <Tag className="h-3 w-3 shrink-0" />
            {plan.promoLabel || `Save ${money((plan.originalFee || 0) - plan.fee)}`}
          </span>
          {formatCountdownDays(plan.promoEndsAt) ? (
            <span className="text-white font-mono-num shrink-0">{formatCountdownDays(plan.promoEndsAt)}</span>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white leading-none truncate">
            {plan.name}
          </h3>
          {plan.subtitle ? (
            <p className="mt-1 text-xs font-medium text-[#FCA5A5] truncate">{plan.subtitle}</p>
          ) : null}
        </div>
        {plan.featured ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#E32636] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            <Star className="h-3 w-3 fill-white" />
            Popular
          </span>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-2">
        {isPromoActive(plan.promoEndsAt) && (plan.originalFee || 0) > plan.fee ? (
          <span className="text-sm text-[#A1A1AA] line-through tabular-nums">
            {money(plan.originalFee || 0)}
          </span>
        ) : null}
        <span className="font-display text-4xl sm:text-5xl font-bold text-white leading-none tabular-nums">
          {money(plan.fee)}
        </span>
        <span className="text-xs text-[#A1A1AA] tabular-nums">/ {formatDuration(plan.durationMonths)}</span>
      </div>
      {perMonth !== null ? (
        <div className="mt-1 text-[11px] text-[#A1A1AA] tabular-nums">
          Approx. {money(perMonth)} / month
        </div>
      ) : null}

      {plan.description ? (
        <p className="mt-3 text-xs sm:text-[13px] leading-relaxed text-[#D4D4D8] line-clamp-2">
          {plan.description}
        </p>
      ) : null}

      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] mb-2">
          What&apos;s Included
        </div>
        <ul className="space-y-1.5">
          {(plan.features && plan.features.length > 0
            ? plan.features
            : ["Full gym floor access", "Locker room & QR check-in"]
          )
            .slice(0, 4)
            .map((feat, i) => (
              <li key={`${plan.id}-p-${i}`} className="flex items-start gap-2 text-xs text-[#E4E4E7]">
                <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0 mt-0.5" />
                <span className="leading-snug">{feat}</span>
              </li>
            ))}
        </ul>
      </div>

      <Button
        variant="primary"
        size="md"
        className="mt-5 w-full min-h-[44px]"
        onClick={(e) => {
          e.stopPropagation();
          onChoose();
        }}
      >
        Choose {plan.name}
        <ArrowRight className="h-4 w-4" />
      </Button>
    </motion.div>
  );
}

export function GymFlythroughSection({
  onNavigate,
  standalone = false,
}: {
  onNavigate: (route: PublicRoute) => void;
  standalone?: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const [plans, setPlans] = useState<MembershipPlan[]>(FALLBACK_PLANS);
  const [addOns, setAddOns] = useState<PlanAddOn[]>([]);
  const [meta, setMeta] = useState<{
    gymName: string;
    gymTimings: string;
    renewalOffer: string;
    referralBonus: string;
  }>({
    gymName: "Black Demon Fitness",
    gymTimings: "6 AM – 10 PM",
    renewalOffer: "",
    referralBonus: "",
  });
  const [refreshing, setRefreshing] = useState(false);
  const [activePlanIdx, setActivePlanIdx] = useState(1);
  const [zoneExpanded, setZoneExpanded] = useState(false);
  const [finaleSlide, setFinaleSlide] = useState(0);
  const [activeChapter, setActiveChapter] = useState(0);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const fetchPlans = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const data = await apiRequest<PublicJoinPlansPayload>("/api/public/join-info");
      const nextPlans = normalizePlans(data.plans);
      setPlans(nextPlans);
      setAddOns(Array.isArray(data.addOns) ? data.addOns : []);
      setMeta({
        gymName: data.gymName || "Black Demon Fitness",
        gymTimings: data.gymTimings || "6 AM – 10 PM",
        renewalOffer: data.renewalOffer || "",
        referralBonus: data.referralBonus || "",
      });
      const featuredIdx = nextPlans.findIndex((p) => p.featured);
      setActivePlanIdx((prev) => {
        if (featuredIdx >= 0) return featuredIdx;
        return Math.min(prev, Math.max(0, nextPlans.length - 1));
      });
    } catch {
      // Keep fallback plans silently so public visitors always see clean cards
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchPlans(false);
    const onVis = () => {
      if (document.visibilityState === "visible") void fetchPlans(false);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [fetchPlans]);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  const smoothP = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 24,
    restDelta: 0.001,
  });

  useEffect(() => {
    return smoothP.on("change", (v) => {
      if (v < 0.25) setActiveChapter(0);
      else if (v < 0.5) setActiveChapter(1);
      else if (v < 0.8) setActiveChapter(2);
      else setActiveChapter(3);
    });
  }, [smoothP]);

  // Background crossfades & camera dolly zooms
  const bg1Opacity = useTransform(smoothP, [0, 0.22, 0.34], [0.72, 0.65, 0]);
  const bg1Scale = useTransform(smoothP, [0, 0.34], [1.0, 1.18]);
  const bg2Opacity = useTransform(smoothP, [0.18, 0.32, 0.52, 0.64], [0, 0.62, 0.58, 0]);
  const bg2Scale = useTransform(smoothP, [0.18, 0.64], [1.04, 1.2]);
  const bg3Opacity = useTransform(smoothP, [0.46, 0.6, 0.78, 0.9], [0, 0.48, 0.44, 0]);
  const bg3Scale = useTransform(smoothP, [0.46, 0.9], [1.02, 1.16]);
  const bg4Opacity = useTransform(smoothP, [0.74, 0.88, 1], [0, 0.62, 0.58]);
  const bg4Scale = useTransform(smoothP, [0.74, 1], [1.0, 1.14]);

  // Phase 1: Entrance & hanging signs
  const introOpacity = useTransform(smoothP, [0, 0.14, 0.24], [1, 1, 0]);
  const introY = useTransform(smoothP, [0, 0.24], [0, -48]);
  const signLeftX = useTransform(smoothP, [0, 0.1, 0.28], ["-8vw", "0vw", "-38vw"]);
  const signLeftScale = useTransform(smoothP, [0, 0.14, 0.28], [0.85, 1.05, 1.4]);
  const signLeftOpacity = useTransform(smoothP, [0, 0.08, 0.2, 0.28], [0.85, 1, 0.8, 0]);
  const signRightX = useTransform(smoothP, [0.02, 0.14, 0.3], ["10vw", "0vw", "38vw"]);
  const signRightScale = useTransform(smoothP, [0.02, 0.15, 0.3], [0.82, 1.04, 1.38]);
  const signRightOpacity = useTransform(smoothP, [0, 0.08, 0.22, 0.3], [0.7, 1, 0.78, 0]);

  // Phase 2: Wall slogan & Strength Zone glass card
  const sloganOpacity = useTransform(smoothP, [0.2, 0.32, 0.45, 0.54], [0, 0.22, 0.18, 0]);
  const sloganX = useTransform(smoothP, [0.2, 0.54], [60, -80]);
  const zoneOpacity = useTransform(smoothP, [0.22, 0.32, 0.46, 0.54], [0, 1, 1, 0]);
  const zoneY = useTransform(smoothP, [0.22, 0.32, 0.54], [55, 0, -45]);
  const zoneScale = useTransform(smoothP, [0.22, 0.33, 0.54], [0.92, 1, 0.96]);

  // Phase 3: Overlapping 3D perspective plan cards
  const plansOpacity = useTransform(smoothP, [0.46, 0.56, 0.76, 0.84], [0, 1, 1, 0]);
  const plansY = useTransform(smoothP, [0.46, 0.56, 0.84], [48, 0, -42]);
  const plansPointer = useTransform(plansOpacity, (v) => (v > 0.35 ? "auto" : "none"));
  const zonePointer = useTransform(zoneOpacity, (v) => (v > 0.35 ? "auto" : "none"));

  // Phase 4: Finale Carousel
  const finaleOpacity = useTransform(smoothP, [0.76, 0.86, 1], [0, 1, 1]);
  const finaleY = useTransform(smoothP, [0.76, 0.86, 1], [44, 0, 0]);
  const finalePointer = useTransform(finaleOpacity, (v) => (v > 0.35 ? "auto" : "none"));

  const progressScaleX = smoothP;

  const jumpToChapter = (targetProgress: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(0, el.offsetHeight - window.innerHeight);
    window.scrollTo({ top: docTop + scrollable * targetProgress, behavior: "smooth" });
  };

  const scrollToGrid = () => {
    gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const cyclePlan = (delta: number) => {
    setActivePlanIdx((prev) => (prev + delta + plans.length) % plans.length);
  };

  const activeSlide = FINALE_SLIDES[finaleSlide] || FINALE_SLIDES[0];

  return (
    <section
      id="explore-plans"
      aria-label="Gym flythrough and membership plans"
      className="relative bg-[#090909] text-white hero-dark-zone"
    >
      {/* Top obsidian/crimson divider seam */}
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-[#E32636]/60 to-transparent"
      />

      {/* Scroll-Driven 3D Flythrough Stage (Skipped cleanly when reduced motion is enabled) */}
      {!prefersReduced ? (
        <div
          ref={trackRef}
          className={`relative w-full ${standalone ? "h-[430vh] sm:h-[470vh]" : "h-[360vh] sm:h-[430vh]"}`}
        >
          <div
            className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#090909]"
            style={{ perspective: "1400px" }}
          >
            {/* Slim Crimson Progress Line */}
            <motion.div
              style={{ scaleX: progressScaleX }}
              className="origin-left absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#A80F20] via-[#E32636] to-[#FF6B78] z-40"
            />

            {/* Bundled Gym Floor Camera Journey Layers */}
            <motion.div
              aria-hidden="true"
              style={{ opacity: bg1Opacity, scale: bg1Scale }}
              className="absolute inset-0 pointer-events-none"
            >
              <img
                src={heroGymFloorImg}
                alt=""
                className="h-full w-full object-cover object-center"
              />
            </motion.div>
            <motion.div
              aria-hidden="true"
              style={{ opacity: bg2Opacity, scale: bg2Scale }}
              className="absolute inset-0 pointer-events-none"
            >
              <img
                src={featureStrengthFloorImg}
                alt=""
                className="h-full w-full object-cover object-center"
              />
            </motion.div>
            <motion.div
              aria-hidden="true"
              style={{ opacity: bg3Opacity, scale: bg3Scale }}
              className="absolute inset-0 pointer-events-none"
            >
              <img
                src={featurePersonalTrainingImg}
                alt=""
                className="h-full w-full object-cover object-center"
              />
            </motion.div>
            <motion.div
              aria-hidden="true"
              style={{ opacity: bg4Opacity, scale: bg4Scale }}
              className="absolute inset-0 pointer-events-none"
            >
              <img
                src={featureQrCheckinImg}
                alt=""
                className="h-full w-full object-cover object-center"
              />
            </motion.div>

            {/* Crimson & Obsidian Cinematic Vignette */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_68%_56%_at_50%_48%,rgba(227,38,54,0.18)_0%,rgba(14,4,6,0.68)_52%,rgba(9,9,9,0.95)_100%)]"
            />

            {/* Top Flythrough Chapter Jump Strip */}
            <div className="absolute top-16 sm:top-20 left-0 right-0 z-30 flex justify-center px-3">
              <div className="inline-flex items-center gap-1 rounded-2xl border border-white/15 bg-black/60 backdrop-blur-md p-1 max-w-full overflow-x-auto">
                {CHAPTERS.map((chap, idx) => {
                  const active = activeChapter === idx;
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => jumpToChapter(chap.target)}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? "bg-[#E32636] text-white"
                          : "text-[#D4D4D8] hover:text-white hover:bg-white/[0.08]"
                      }`}
                    >
                      {chap.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={scrollToGrid}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-medium whitespace-nowrap text-[#FCA5A5] hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors"
                >
                  Compare All
                </button>
              </div>
            </div>

            {/* PHASE 1: Hanging Perspective Signs + Opening Intro */}
            <motion.div
              style={{ opacity: introOpacity, y: introY }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 text-center pointer-events-none"
            >
              {/* Hanging Sign Left */}
              <motion.div
                style={{ x: signLeftX, scale: signLeftScale, opacity: signLeftOpacity }}
                className="hidden sm:flex absolute left-[7%] top-[24%] flex-col items-center"
              >
                <div className="flex gap-14">
                  <div className="h-12 w-[2px] bg-gradient-to-b from-transparent via-white/30 to-white/60" />
                  <div className="h-12 w-[2px] bg-gradient-to-b from-transparent via-white/30 to-white/60" />
                </div>
                <div
                  className="rounded-xl border border-[#E32636]/55 bg-[#120608]/90 backdrop-blur-md px-5 py-3 shadow-[0_20px_50px_rgba(227,38,54,0.22)]"
                  style={{ transform: "rotateY(18deg) rotateZ(-2deg)" }}
                >
                  <div className="font-display text-2xl font-bold uppercase tracking-[0.14em] text-white">
                    {meta.gymName}
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[#E32636] mt-0.5">
                    Performance Club
                  </div>
                </div>
              </motion.div>

              {/* Hanging Sign Right */}
              <motion.div
                style={{ x: signRightX, scale: signRightScale, opacity: signRightOpacity }}
                className="hidden sm:flex absolute right-[7%] top-[28%] flex-col items-center"
              >
                <div className="flex gap-14">
                  <div className="h-12 w-[2px] bg-gradient-to-b from-transparent via-white/30 to-white/60" />
                  <div className="h-12 w-[2px] bg-gradient-to-b from-transparent via-white/30 to-white/60" />
                </div>
                <div
                  className="rounded-xl border border-white/20 bg-black/85 backdrop-blur-md px-5 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
                  style={{ transform: "rotateY(-18deg) rotateZ(2deg)" }}
                >
                  <div className="font-display text-2xl font-bold uppercase tracking-[0.14em] text-[#E32636]">
                    Earn Every Rep.
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4D4D8] mt-0.5">
                    Strength · Conditioning · Grit
                  </div>
                </div>
              </motion.div>

              <div className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.28em] text-[#FCA5A5]">
                Virtual Gym Flythrough
              </div>
              <h2
                className="mt-3 font-display text-5xl sm:text-7xl lg:text-[5.5rem] font-bold uppercase tracking-[0.04em] leading-[0.92] text-white drop-shadow-[0_14px_40px_rgba(0,0,0,0.8)]"
                style={{ textWrap: "balance" }}
              >
                STEP INSIDE.
                <br />
                <span className="text-[#E32636]">PICK YOUR EDGE.</span>
              </h2>
              <p className="mt-4 max-w-md text-xs sm:text-sm text-[#D4D4D8]">
                Scroll through our obsidian training floor to inspect the Strength Zone and live membership plans.
              </p>
              <div className="mt-7 inline-flex flex-col items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-[#A1A1AA]">
                <span>Scroll to fly through</span>
                <ChevronDown className="h-4 w-4 text-[#E32636] animate-bounce" />
              </div>
            </motion.div>

            {/* PHASE 2: Wall Slogan + Glass Strength Zone Card */}
            <motion.div
              aria-hidden="true"
              style={{ opacity: sloganOpacity, x: sloganX }}
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden"
            >
              <div
                className="font-display text-[22vw] sm:text-[18vw] font-bold uppercase tracking-[0.06em] whitespace-nowrap text-white select-none"
                style={{ transform: "rotate(-6deg)" }}
              >
                EVERY REP.
              </div>
            </motion.div>

            <motion.div
              style={{ opacity: zoneOpacity, y: zoneY, scale: zoneScale, pointerEvents: zonePointer }}
              className="absolute inset-0 z-20 flex items-center justify-center lg:justify-end px-4 sm:px-8 lg:px-16"
            >
              <motion.div
                onHoverStart={() => setZoneExpanded(true)}
                onHoverEnd={() => setZoneExpanded(false)}
                onClick={() => setZoneExpanded((v) => !v)}
                className="w-full max-w-md rounded-3xl border border-[#E32636]/45 bg-[linear-gradient(145deg,rgba(28,8,12,0.82)_0%,rgba(10,10,12,0.88)_100%)] backdrop-blur-2xl p-6 sm:p-8 shadow-[0_28px_80px_rgba(0,0,0,0.75)] cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-[#E32636]/20 border border-[#E32636]/50 flex items-center justify-center text-[#E32636]">
                    <Dumbbell className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FCA5A5]">
                      Floor Highlight
                    </div>
                    <h3 className="font-display text-3xl font-bold uppercase tracking-wide text-white leading-none">
                      Strength Zone
                    </h3>
                  </div>
                </div>

                <p className="mt-4 text-sm text-[#D4D4D8] leading-relaxed">
                  Competition power racks, calibrated barbells, heavy dumbbells, and dedicated coaching lanes built for progressive overload.
                </p>

                <AnimatePresence initial={false}>
                  {zoneExpanded ? (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-4 pt-4 border-t border-white/15">
                        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#FCA5A5] mb-2">
                          Start a Program
                        </div>
                        <ul className="space-y-1.5 text-xs text-[#E4E4E7]">
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 text-[#E32636]" />
                            Strength &amp; hypertrophy periodization
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 text-[#E32636]" />
                            In-app PR logs &amp; streak tracking
                          </li>
                          <li className="flex items-center gap-2">
                            <Check className="h-3.5 w-3.5 text-[#E32636]" />
                            {meta.gymTimings} daily floor access
                          </li>
                        </ul>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="mt-3 text-xs text-[#A1A1AA]"
                    >
                      Tap or hover to expand program details.
                    </motion.p>
                  )}
                </AnimatePresence>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <Button
                    variant="primary"
                    size="md"
                    className="min-h-[44px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      goToJoinWithPlan(onNavigate);
                    }}
                  >
                    Book a Coach
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    className="min-h-[44px]"
                    onClick={(e) => {
                      e.stopPropagation();
                      jumpToChapter(0.65);
                    }}
                  >
                    See Plans
                  </Button>
                </div>
              </motion.div>
            </motion.div>

            {/* PHASE 3: Overlapping 3D Perspective Membership Plan Cards */}
            <motion.div
              style={{ opacity: plansOpacity, y: plansY, pointerEvents: plansPointer }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 pt-20 pb-8"
            >
              <div className="text-center mb-4 sm:mb-6">
                <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#FCA5A5]">
                  Live Pricing
                </div>
                <h3 className="mt-1 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
                  Membership Plans
                </h3>
                <p className="mt-1.5 text-xs text-[#A1A1AA]">
                  Tap a card to bring it forward. Prices update live from the gym dashboard.
                </p>
              </div>

              <div className="relative h-[390px] sm:h-[420px] w-full max-w-5xl flex items-center justify-center">
                {plans.map((plan, idx) => (
                  <FlythroughPlanCard
                    key={plan.id}
                    plan={plan}
                    offset={idx - activePlanIdx}
                    isActive={idx === activePlanIdx}
                    isMobile={isMobile}
                    onSelect={() => setActivePlanIdx(idx)}
                    onChoose={() => goToJoinWithPlan(onNavigate, plan.name)}
                  />
                ))}
              </div>

              {/* Card Carousel Controls */}
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => cyclePlan(-1)}
                  aria-label="Previous plan"
                  className="h-10 w-10 rounded-full border border-white/20 bg-black/70 text-white hover:border-[#E32636] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2">
                  {plans.map((plan, idx) => (
                    <button
                      key={`dot-${plan.id}`}
                      type="button"
                      onClick={() => setActivePlanIdx(idx)}
                      aria-label={`Focus ${plan.name} plan`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === activePlanIdx ? "w-6 bg-[#E32636]" : "w-2 bg-white/30 hover:bg-white/60"
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => cyclePlan(1)}
                  aria-label="Next plan"
                  className="h-10 w-10 rounded-full border border-white/20 bg-black/70 text-white hover:border-[#E32636] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </motion.div>

            {/* PHASE 4: Overview Finale Carousel */}
            <motion.div
              style={{ opacity: finaleOpacity, y: finaleY, pointerEvents: finalePointer }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center px-4 text-center"
            >
              <div className="max-w-2xl">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={finaleSlide}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <div className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.26em] text-[#FCA5A5]">
                      {activeSlide.eyebrow}
                    </div>
                    <h3
                      className="mt-3 font-display text-4xl sm:text-6xl lg:text-7xl font-bold uppercase tracking-wide leading-[0.94] text-white"
                      style={{ textWrap: "balance" }}
                    >
                      {activeSlide.headline}
                    </h3>
                    <p className="mt-4 max-w-lg mx-auto text-sm sm:text-base text-[#D4D4D8] leading-relaxed">
                      {activeSlide.body}
                    </p>
                    <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                      <Button
                        variant="primary"
                        size="lg"
                        className="min-h-[48px]"
                        onClick={() => {
                          if (activeSlide.action === "grid") scrollToGrid();
                          else goToJoinWithPlan(onNavigate);
                        }}
                      >
                        {activeSlide.ctaLabel}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="mt-8 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setFinaleSlide((prev) => (prev - 1 + FINALE_SLIDES.length) % FINALE_SLIDES.length)
                    }
                    aria-label="Previous highlight"
                    className="h-11 w-11 rounded-full border border-white/20 bg-black/60 text-white hover:border-[#E32636] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <div className="flex items-center gap-2">
                    {FINALE_SLIDES.map((s, idx) => (
                      <button
                        key={s.headline}
                        type="button"
                        onClick={() => setFinaleSlide(idx)}
                        aria-label={`Slide ${idx + 1}`}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          idx === finaleSlide ? "w-8 bg-[#E32636]" : "w-2 bg-white/30 hover:bg-white/60"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFinaleSlide((prev) => (prev + 1) % FINALE_SLIDES.length)}
                    aria-label="Next highlight"
                    className="h-11 w-11 rounded-full border border-white/20 bg-black/60 text-white hover:border-[#E32636] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      ) : null}

      {/* Full Live Plans Comparison Grid (Always accessible & readable at a glance) */}
      <div
        ref={gridRef}
        id="plans-grid"
        className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E32636]">
              All Membership Tiers
            </div>
            <h2 className="mt-2 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
              Compare Every Plan
            </h2>
            <p className="mt-2 text-sm text-[#A1A1AA] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#E32636]" />
                {meta.gymTimings}
              </span>
              {meta.renewalOffer ? <span>· {meta.renewalOffer}</span> : null}
              {meta.referralBonus ? <span>· {meta.referralBonus}</span> : null}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              className="min-h-[40px]"
              onClick={() => void fetchPlans(true)}
              disabled={refreshing}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh Plans
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="min-h-[40px]"
              onClick={() => goToJoinWithPlan(onNavigate)}
            >
              Book Free Trial
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {plans.map((plan) => {
            const perMonth = plan.durationMonths > 1 ? Math.round(plan.fee / plan.durationMonths) : null;
            const promoLive = isPromoActive(plan.promoEndsAt);
            const showStrike = promoLive && (plan.originalFee || 0) > plan.fee;
            const countdown = promoLive ? formatCountdownDays(plan.promoEndsAt) : "";
            return (
              <div
                key={`grid-${plan.id}`}
                className={`rounded-3xl p-5 sm:p-6 flex flex-col border transition-transform hover:-translate-y-1 ${
                  plan.featured
                    ? "bg-[linear-gradient(155deg,#2a0b10_0%,#120809_60%,#0a0a0a_100%)] border-[#E32636]/75 shadow-[0_20px_50px_rgba(227,38,54,0.2)]"
                    : "bg-[linear-gradient(155deg,#17171a_0%,#0c0c0e_100%)] border-white/12"
                }`}
              >
                {promoLive && (plan.promoLabel || showStrike) ? (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-[#E32636]/18 border border-[#E32636]/50 px-2.5 py-1 text-[11px]">
                    <span className="font-semibold text-[#FCA5A5] truncate inline-flex items-center gap-1">
                      <Tag className="h-3 w-3 shrink-0" />
                      {plan.promoLabel || `Save ${money((plan.originalFee || 0) - plan.fee)}`}
                    </span>
                    {countdown ? (
                      <span className="text-white font-mono-num shrink-0">{countdown}</span>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white truncate">
                      {plan.name}
                    </h3>
                    {plan.subtitle ? (
                      <p className="mt-0.5 text-xs font-medium text-[#FCA5A5] truncate">{plan.subtitle}</p>
                    ) : null}
                  </div>
                  {plan.featured ? (
                    <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#E32636] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                      <Star className="h-3 w-3 fill-white" />
                      Featured
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-2">
                  {showStrike ? (
                    <span className="text-sm text-[#A1A1AA] line-through tabular-nums">
                      {money(plan.originalFee || 0)}
                    </span>
                  ) : null}
                  <span className="font-display text-4xl font-bold text-white tabular-nums">
                    {money(plan.fee)}
                  </span>
                  <span className="text-xs text-[#A1A1AA] tabular-nums">
                    / {formatDuration(plan.durationMonths)}
                  </span>
                </div>
                {perMonth !== null ? (
                  <div className="text-[11px] text-[#A1A1AA] tabular-nums mt-0.5">
                    Approx. {money(perMonth)} / month
                  </div>
                ) : null}

                {plan.description ? (
                  <p className="mt-3 text-xs leading-relaxed text-[#D4D4D8]">{plan.description}</p>
                ) : null}

                <div className="mt-4 pt-3 border-t border-white/10 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] mb-2">
                    What&apos;s Included
                  </div>
                  <ul className="space-y-1.5">
                    {(plan.features && plan.features.length > 0
                      ? plan.features
                      : ["Full gym floor access", "Locker room & QR check-in"]
                    ).map((feat, i) => (
                      <li key={`${plan.id}-gf-${i}`} className="flex items-start gap-2 text-xs text-[#E4E4E7]">
                        <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  variant={plan.featured ? "primary" : "secondary"}
                  size="md"
                  className="mt-5 w-full min-h-[44px]"
                  onClick={() => goToJoinWithPlan(onNavigate, plan.name)}
                >
                  Choose {plan.name}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>

        {/* Live Optional Add-Ons Strip */}
        {addOns.length > 0 ? (
          <div className="mt-10 rounded-3xl border border-white/12 bg-[linear-gradient(155deg,#151518_0%,#0b0b0d_100%)] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#E32636]">
                  Customize Your Training
                </div>
                <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  Optional Add-Ons
                </h3>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goToJoinWithPlan(onNavigate)}
              >
                Add on Join Form
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {addOns.map((addon) => (
                <div
                  key={addon.id}
                  className="rounded-2xl border border-white/10 bg-black/45 p-4 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{addon.name}</span>
                      <span className="font-mono-num text-sm font-bold text-[#E32636] shrink-0">
                        +{money(addon.price)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#A1A1AA]">
                      {addon.billing === "one-time" ? "One-time" : "Per month"}
                    </div>
                  </div>
                  {addon.description ? (
                    <p className="text-xs text-[#D4D4D8] leading-snug">{addon.description}</p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom obsidian/crimson divider seam */}
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-white/15 to-transparent"
      />
    </section>
  );
}
