import React, { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUp,
  ChevronDown,
  Fingerprint,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Users,
  Wallet,
  BarChart3,
  KeyRound,
  Cpu,
  Lock,
} from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { SpatialChartsShowcase } from "@/src/components/public/SpatialChartsShowcase";
import { SpatialTiltBox } from "@/src/components/public/SpatialGlassStage";
import { FloorCrowdMeter } from "@/src/components/shared/FloorCrowdMeter";
import { GymFlythroughSection } from "@/src/components/public/GymFlythroughSection";
import { TransformationsAndCoachesSection } from "@/src/components/public/TransformationsAndCoachesSection";
import { PlanFinderQuizSection } from "@/src/components/public/PlanFinderQuizSection";
import { WeeklyTimetableSection } from "@/src/components/public/WeeklyTimetableSection";
import {
  SpatialPaymentsPreview,
  SpatialQrPreview,
  SpatialWhatsAppPreview,
} from "@/src/components/public/SpatialPreviewPanels";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import type { PublicRoute } from "@/src/types";

import heroGymFloorImg from "@/src/assets/images/hero_gym_floor_1798491762996.jpg";
import featureQrCheckinImg from "@/src/assets/images/feature_qr_checkin_1798491763564.jpg";
import featureStrengthFloorImg from "@/src/assets/images/feature_strength_floor_1798491764064.jpg";
import featurePersonalTrainingImg from "@/src/assets/images/feature_personal_training_1798491764483.jpg";

const HERO_IMG = heroGymFloorImg;
const QR_IMG = featureQrCheckinImg;
const STRENGTH_IMG = featureStrengthFloorImg;
const TRAINING_IMG = featurePersonalTrainingImg;
const GYM_LOGO = DEFAULT_LOGO_URL;

type PreviewTab = "spatial" | "qr" | "whatsapp" | "payments";

const FAQS = [
  {
    q: "How does authentication work for gym owners and staff?",
    a: "Accounts support email and password sign-in (hashed with scrypt), optional Google Sign-In via OAuth 2.0 with PKCE, and WebAuthn passkeys for device biometrics such as Face ID, Touch ID, or Windows Hello. Staff join through expiring single-use invite links.",
  },
  {
    q: "Does the app connect to physical fingerprint attendance machines?",
    a: "The backend ships with a vendor-agnostic biometric adapter registry and authenticated webhook ingestion endpoint with API-key hashing, replay protection, and duplicate filtering. Specific vendor protocols (ZKTeco, Hikvision, eSSL, Suprema) are kept cleanly modular until hardware credentials and specs are supplied.",
  },
  {
    q: "How is WhatsApp Business Cloud API handled?",
    a: "Every gym gets a central WhatsApp Center with inbox threads, opt-in enforcement, templates, configurable automation rules (disabled by default), and bulk campaign controls. Without Meta credentials configured, outbound actions save cleanly as drafts instead of faking delivery.",
  },
  {
    q: "Is PhonePe payment verification handled safely?",
    a: "Yes. Checkout orders are initiated server-side, callback authenticity is checked with constant-time comparison, payment amounts are matched against the stored order, and duplicate callbacks never double-record a payment.",
  },
  {
    q: "Can we switch between SQLite and PostgreSQL?",
    a: "Yes. Local and single-node installs run natively on Node SQLite with zero external setup, and production deployments switch directly to PostgreSQL using DATABASE_URL with the included migration script.",
  },
];

function SpatialLogoCard() {
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0.5);
  const my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 160, damping: 20 });
  const sy = useSpring(my, { stiffness: 160, damping: 20 });
  const rotateY = useTransform(sx, [0, 1], [-12, 12]);
  const rotateX = useTransform(sy, [0, 1], [10, -10]);
  const [logoFailed, setLogoFailed] = useState(false);

  const updateTilt = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    mx.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    my.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };

  const resetTilt = () => {
    mx.set(0.5);
    my.set(0.5);
  };

  return (
    <div
      ref={ref}
      onPointerDown={updateTilt}
      onPointerMove={updateTilt}
      onPointerUp={resetTilt}
      onPointerCancel={resetTilt}
      onPointerLeave={resetTilt}
      className="spatial-stage relative flex flex-col items-center justify-center py-4 sm:py-6"
    >
      {/* Floating translucent glass prisms behind the logo card (visible on mobile, tablet & PC) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-1 right-3 sm:-top-2 sm:right-6 lg:right-0 h-14 w-14 sm:h-20 sm:w-20 rounded-2xl floating-glass-prism rotate-12 animate-glass-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-14 left-3 sm:-bottom-3 sm:left-8 lg:left-2 h-12 w-12 sm:h-16 sm:w-16 rounded-full floating-glass-prism animate-glass-float-reverse"
      />

      <motion.div
        style={{ rotateX, rotateY }}
        initial={{ opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        whileTap={{ scale: 0.975, transition: { duration: 0.14 } }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        className="spatial-preserve animate-glass-float-slow relative w-full max-w-[260px] sm:max-w-[330px] lg:max-w-[360px] aspect-square rounded-[1.75rem] sm:rounded-[2rem] liquid-glass p-3 sm:p-4 logo-rim-glow glass-sheen-auto"
      >
        <div className="spatial-layer-1 h-full w-full rounded-[1.25rem] sm:rounded-[1.4rem] bg-black overflow-hidden border border-white/12 flex items-center justify-center">
          {!logoFailed ? (
            <img
              src={GYM_LOGO}
              alt="Black Demon Fitness — Unleash The Beast logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="font-display text-3xl font-bold uppercase tracking-wider text-white text-center px-6">
              Black <span className="text-[#E32636]">Demon</span> Fitness
            </div>
          )}
        </div>

        {/* Floating glass callout chips hovering at Z-depth (tablet & PC) */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="hidden sm:flex items-center gap-2.5 absolute -left-8 lg:-left-12 top-8 z-20 floating-glass rounded-2xl px-3.5 py-2.5 animate-glass-float spatial-layer-3"
        >
          <span className="h-7 w-7 rounded-lg bg-[#E32636]/22 border border-[#E32636]/40 flex items-center justify-center text-[#F87171]">
            <QrCode className="h-3.5 w-3.5" />
          </span>
          <div className="leading-tight">
            <div className="text-xs font-semibold text-white keep-white">QR Check-In</div>
            <div className="text-[10px] text-[#A1A1AA]">Instant desk scan</div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="hidden sm:flex items-center gap-2.5 absolute -right-6 lg:-right-10 bottom-10 z-20 floating-glass rounded-2xl px-3.5 py-2.5 animate-glass-float-reverse spatial-layer-3"
        >
          <span className="h-7 w-7 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-white keep-white">
            <Wallet className="h-3.5 w-3.5" />
          </span>
          <div className="leading-tight">
            <div className="text-xs font-semibold text-white keep-white">PhonePe &amp; UPI</div>
            <div className="text-[10px] text-[#A1A1AA]">Verified receipts</div>
          </div>
        </motion.div>
      </motion.div>

      {/* Mobile (< sm): Compact floating glass callout row right below the logo card */}
      <div className="sm:hidden mt-4 flex items-center justify-center gap-2.5 w-full max-w-[330px]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 flex items-center gap-2 floating-glass rounded-xl px-2.5 py-2 animate-glass-float"
        >
          <span className="h-6 w-6 rounded-md bg-[#E32636]/22 border border-[#E32636]/40 flex items-center justify-center text-[#F87171] shrink-0">
            <QrCode className="h-3 w-3" />
          </span>
          <div className="leading-tight min-w-0">
            <div className="text-[11px] font-semibold text-white keep-white truncate">QR Check-In</div>
            <div className="text-[10px] text-[#A1A1AA] truncate">Instant scan</div>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 flex items-center gap-2 floating-glass rounded-xl px-2.5 py-2 animate-glass-float-reverse"
        >
          <span className="h-6 w-6 rounded-md bg-white/10 border border-white/20 flex items-center justify-center text-white keep-white shrink-0">
            <Wallet className="h-3 w-3" />
          </span>
          <div className="leading-tight min-w-0">
            <div className="text-[11px] font-semibold text-white keep-white truncate">PhonePe &amp; UPI</div>
            <div className="text-[10px] text-[#A1A1AA] truncate">Verified pay</div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

const revealProps = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: "some" as const },
  transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
};

export function LandingPage({
  onNavigate,
}: {
  onNavigate: (route: PublicRoute) => void;
  authenticated?: boolean;
  onOpenApp?: () => void;
}) {
  const [previewTab, setPreviewTab] = useState<PreviewTab>("spatial");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showTop, setShowTop] = useState(false);
  const [quoteIdx, setQuoteIdx] = useState(0);

  const heroQuotes = [
    "Your only competition is the person you were yesterday. Walk in ready — walk out stronger.",
    "Discipline beats motivation every single day. Show up, put in the work, and watch the results follow.",
    "Every rep counts. Every drop of sweat builds the stronger version of you.",
    "Strong body. Unbreakable mind. Your transformation starts the moment you step onto the floor.",
  ];

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % heroQuotes.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [heroQuotes.length]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="w-full relative overflow-x-clip">
        {/* 1. Cinematic Spatial Hero */}
        <section className="relative isolate overflow-hidden hero-dark-zone">
          <div className="absolute inset-0 z-0 pointer-events-none">
            <img
              src={HERO_IMG}
              alt="Dramatic modern gym interior lit in dark obsidian and crimson highlights"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center opacity-48"
            />
            <div className="absolute inset-0 hero-vignette" />
            <div
              aria-hidden="true"
              className="absolute -top-24 left-1/4 h-72 w-72 sm:h-80 sm:w-80 rounded-full bg-[#E32636]/24 blur-[100px] sm:blur-[110px] animate-ambient-drift"
            />
            <div
              aria-hidden="true"
              className="absolute bottom-8 right-1/4 h-64 w-64 sm:h-72 sm:w-72 rounded-full bg-white/[0.1] blur-[90px] sm:blur-[100px] animate-ambient-drift-alt"
            />
          </div>

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 pb-14 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 text-center lg:text-left">
                <motion.h1
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display text-[2.65rem] min-[420px]:text-5xl sm:text-6xl lg:text-[5rem] font-bold uppercase tracking-[0.02em] leading-[0.95] text-white"
                  style={{ textWrap: "balance" }}
                >
                  TRAIN HARD.
                  <br />
                  <span className="text-[#E32636]">BECOME UNSTOPPABLE.</span>
                </motion.h1>
                <div className="mt-5 sm:mt-6 min-h-[3.5rem] sm:min-h-[3.25rem] max-w-2xl mx-auto lg:mx-0">
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={quoteIdx}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className="text-xs sm:text-sm lg:text-base font-medium tracking-[0.06em] sm:tracking-[0.08em] text-[#D4D4D8] leading-relaxed"
                    >
                      &ldquo;{heroQuotes[quoteIdx]}&rdquo;
                    </motion.p>
                  </AnimatePresence>
                  <div className="mt-2.5 flex items-center justify-center lg:justify-start gap-3 text-[11px] text-[#94A3B8]">
                    <span className="tabular-nums font-mono-num">
                      {String(quoteIdx + 1).padStart(2, "0")} / {String(heroQuotes.length).padStart(2, "0")}
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setQuoteIdx((prev) => (prev + 1) % heroQuotes.length)}
                      className="text-[#D4D4D8] hover:text-white underline-offset-4 hover:underline cursor-pointer transition-colors"
                    >
                      Next quote
                    </button>
                  </div>
                </div>
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-7 sm:mt-9 flex flex-col min-[460px]:flex-row flex-wrap items-stretch min-[460px]:items-center justify-center lg:justify-start gap-3"
                >
                  <Button
                    variant="primary"
                    size="lg"
                    className="min-h-[48px]"
                    onClick={() => onNavigate("/login")}
                  >
                    Login
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="min-h-[48px]"
                    onClick={() => onNavigate("/join")}
                  >
                    Book Free Trial
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="min-h-[48px] border-[#E32636]/55 hover:border-[#E32636]"
                    onClick={() => {
                      const target = document.getElementById("explore-plans");
                      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
                      else onNavigate("/plans");
                    }}
                  >
                    Explore Plans
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="min-h-[48px]"
                    onClick={() => onNavigate("/features")}
                  >
                    Explore Platform
                  </Button>
                </motion.div>
              </div>

              <div className="lg:col-span-5">
                <SpatialLogoCard />
              </div>
            </div>

            {/* 2. Liquid Glass Capability Strip */}
            <div className="mt-10 sm:mt-14 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                { label: "Role-Based Access", value: "6 Roles", detail: "Admin to member portal" },
                { label: "Authentication", value: "Passkeys + OAuth", detail: "Password, Google & WebAuthn" },
                { label: "Payments", value: "PhonePe Ready", detail: "Verified server-side webhooks" },
                { label: "Messaging", value: "WhatsApp Center", detail: "Cloud API, opt-in & drafts" },
              ].map((item, idx) => (
                <SpatialTiltBox
                  key={item.label}
                  immediate
                  delay={0.2 + idx * 0.06}
                  maxTilt={7}
                  contentClassName="p-4 sm:p-5"
                >
                  <div className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                    {item.label}
                  </div>
                  <div className="mt-1.5 font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-white leading-tight">
                    {item.value}
                  </div>
                  <div className="mt-1 text-xs text-[#94A3B8]">{item.detail}</div>
                </SpatialTiltBox>
              ))}
            </div>

            {/* Live Floor Crowd Meter (aggregate-only, zero PII) */}
            <div className="mt-4 sm:mt-5">
              <SpatialTiltBox immediate delay={0.44} maxTilt={3} contentClassName="p-0">
                <FloorCrowdMeter variant="glass" />
              </SpatialTiltBox>
            </div>
            <p className="mt-3 text-center lg:text-left text-xs text-[#94A3B8]">
              Inside your Member Portal: workout streaks · PR &amp; body progress logs · single-use guest pass QR · membership freeze requests.
            </p>
          </div>
        </section>

        {/* Scroll-Driven Black & Red Gym Flythrough + Live Membership Plans */}
        <GymFlythroughSection onNavigate={onNavigate} />

        {/* Interactive 3-Step Plan Finder Quiz & Macro/BMI Calculator */}
        <PlanFinderQuizSection onNavigate={onNavigate} />

        {/* Live Owner-Managed Member Transformations & Coach Spotlight */}
        <TransformationsAndCoachesSection onNavigate={onNavigate} />

        {/* Live Read-Only Weekly Class Timetable */}
        <WeeklyTimetableSection onNavigate={onNavigate} />

        {/* Ambient refraction layer behind lower sections */}
        <div className="relative overflow-x-clip">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-40 -left-32 h-80 sm:h-96 w-80 sm:w-96 rounded-full bg-[#E32636]/12 blur-[130px] animate-ambient-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[45%] -right-32 h-80 sm:h-96 w-80 sm:w-96 rounded-full bg-[#64748B]/14 blur-[130px] animate-ambient-drift-alt"
          />
          {/* Floating glass depth prisms behind sections */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-16 right-3 sm:top-24 sm:right-6 lg:top-28 lg:right-10 h-16 w-16 sm:h-24 sm:w-24 lg:h-28 lg:w-28 rounded-2xl sm:rounded-3xl floating-glass-prism -rotate-12 animate-glass-float-slow opacity-45 sm:opacity-60 lg:opacity-70"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[44%] -left-4 sm:left-4 lg:left-6 h-14 w-14 sm:h-20 sm:w-20 lg:h-24 lg:w-24 rounded-full floating-glass-prism animate-glass-float-reverse opacity-40 sm:opacity-55 lg:opacity-65"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-28 right-4 sm:bottom-36 sm:right-10 lg:bottom-44 lg:right-14 h-12 w-12 sm:h-16 sm:w-16 lg:h-20 lg:w-20 rounded-xl sm:rounded-2xl floating-glass-prism rotate-6 animate-glass-float opacity-40 sm:opacity-55 lg:opacity-60"
          />

          {/* 3. Spatial UI Graphs & Interactive Workspace Showcase */}
          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24">
            <motion.div
              {...revealProps}
              className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6 mb-8 sm:mb-10"
            >
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-wide text-white leading-none" style={{ textWrap: "balance" }}>
                  Built for the Floor. Ready for the Back Office.
                </h2>
                <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                  Replace scattered spreadsheets, paper registers, and disconnected chats with one unified workspace
                  designed for front-desk speed and owner visibility.
                </p>
              </div>
              <div
                className="inline-flex flex-nowrap overflow-x-auto no-scrollbar max-w-full items-center gap-1 p-1 rounded-xl liquid-glass-panel self-start lg:self-auto"
                role="tablist"
                aria-label="Workspace preview tabs"
              >
                {(
                  [
                    { id: "spatial", label: "Spatial Graphs" },
                    { id: "qr", label: "QR Check-In" },
                    { id: "whatsapp", label: "WhatsApp Center" },
                    { id: "payments", label: "Payments" },
                  ] as const
                ).map((tab) => {
                  const active = previewTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPreviewTab(tab.id)}
                      className={`relative min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        active ? "text-white keep-white" : "text-[#A1A1AA] hover:text-white"
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="landing-preview-tab"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-[#E32636] shadow-[0_6px_18px_rgba(227,38,54,0.35)]"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            <AnimatePresence mode="wait">
              {previewTab === "spatial" ? (
                <motion.div
                  key="spatial"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpatialChartsShowcase />
                </motion.div>
              ) : previewTab === "qr" ? (
                <motion.div
                  key="qr"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpatialQrPreview />
                </motion.div>
              ) : previewTab === "whatsapp" ? (
                <motion.div
                  key="whatsapp"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpatialWhatsAppPreview />
                </motion.div>
              ) : (
                <motion.div
                  key="payments"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SpatialPaymentsPreview />
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* 4. Asymmetric Feature Showcase with Liquid Glass & Motion */}
          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <motion.div {...revealProps} className="mb-8 sm:mb-10 max-w-2xl">
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-wide text-white leading-none" style={{ textWrap: "balance" }}>
                Every Workflow Under One Roof
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5">
              {/* Card 1: Wide feature with photo */}
              <SpatialTiltBox
                className="sm:col-span-2 lg:col-span-7"
                maxTilt={4.5}
                ambient
                contentClassName="flex flex-col justify-between"
              >
                <div className="p-5 sm:p-7 lg:p-8">
                  <Users className="h-6 w-6 text-[#E32636]" />
                  <h3 className="mt-4 font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                    Complete Membership Lifecycle
                  </h3>
                  <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed max-w-xl">
                    Register members with live photo capture, track plan renewals, freeze and resume memberships,
                    generate downloadable PNG membership cards, and keep full payment and attendance history in one
                    clean profile.
                  </p>
                </div>
                <div className="relative h-52 sm:h-60 lg:h-64 w-full overflow-hidden border-t border-slate-900/10 dark:border-white/10">
                  <img
                    src={STRENGTH_IMG}
                    alt="Strength training equipment row in a moody modern gym"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 floating-glass rounded-xl px-3 py-2 text-xs font-medium text-white animate-glass-float">
                    Digital PNG cards · Renewal alerts
                  </div>
                </div>
              </SpatialTiltBox>

              {/* Card 2: QR Check-In */}
              <SpatialTiltBox
                className="sm:col-span-2 lg:col-span-5"
                delay={0.06}
                maxTilt={5.5}
                ambient
                contentClassName="flex flex-col justify-between"
              >
                <div className="p-5 sm:p-7 lg:p-8">
                  <QrCode className="h-6 w-6 text-[#E32636]" />
                  <h3 className="mt-4 font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                    Fast QR Check-In
                  </h3>
                  <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">
                    Print your gym QR standee straight from the app. Members scan, authenticate, and check in with
                    automatic duplicate-entry protection.
                  </p>
                </div>
                <div className="relative h-52 sm:h-60 lg:h-64 w-full overflow-hidden border-t border-slate-900/10 dark:border-white/10">
                  <img
                    src={QR_IMG}
                    alt="Member scanning a reception QR code check-in display"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 floating-glass rounded-xl px-3 py-2 text-xs font-medium text-white animate-glass-float-reverse">
                    Duplicate-scan guard active
                  </div>
                </div>
              </SpatialTiltBox>

              {/* Card 3–5 */}
              {[
                {
                  icon: Fingerprint,
                  title: "Google Sign-In & Passkeys",
                  body: "Offer frictionless biometric login through WebAuthn passkeys (public keys stored only, never raw biometrics), alongside Google OAuth 2.0 with PKCE and scrypt-hashed passwords.",
                  footer: "Multi-device passkey revocation included",
                  footerIcon: KeyRound,
                },
                {
                  icon: MessageSquare,
                  title: "WhatsApp Business Center",
                  body: "Unified inbox, Meta template sync, 10 configurable automation rules (disabled until you enable them), opt-in enforcement for bulk campaigns, and verified webhook delivery status tracking.",
                  footer: "English, Hindi & Hinglish message drafts",
                  footerIcon: null,
                },
                {
                  icon: Cpu,
                  title: "Biometric Device Architecture",
                  body: "Register access terminals with one-time hashed API keys and ingest events through our generic webhook adapter with replay protection. Vendor adapters are cleanly reserved pending hardware specifications.",
                  footer: "ZKTeco · Hikvision · eSSL · Suprema ready slots",
                  footerIcon: null,
                },
              ].map((card, idx) => {
                const Icon = card.icon;
                const FootIcon = card.footerIcon;
                return (
                  <SpatialTiltBox
                    key={card.title}
                    className={idx === 2 ? "sm:col-span-2 lg:col-span-4" : "sm:col-span-1 lg:col-span-4"}
                    delay={idx * 0.06}
                    maxTilt={6}
                    contentClassName="p-5 sm:p-6 flex flex-col justify-between"
                  >
                    <div>
                      <Icon className="h-6 w-6 text-[#E32636]" />
                      <h3 className="mt-4 font-display text-2xl font-bold uppercase text-white">
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{card.body}</p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-slate-900/10 dark:border-white/10 flex items-center gap-2 text-xs text-[#D4D4D8]">
                      {FootIcon ? <FootIcon className="h-4 w-4 text-[#E32636] shrink-0" /> : null}
                      <span>{card.footer}</span>
                    </div>
                  </SpatialTiltBox>
                );
              })}

              {/* Card 6: Coaching & Reports with photo */}
              <SpatialTiltBox
                className="sm:col-span-2 lg:col-span-12"
                maxTilt={3}
                ambient
                contentClassName="grid grid-cols-1 lg:grid-cols-12 items-stretch"
              >
                <div className="relative lg:col-span-5 h-56 sm:h-72 lg:h-full overflow-hidden">
                  <img
                    src={TRAINING_IMG}
                    alt="Trainer reviewing workout and membership analytics on a tablet inside a gym"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-700 hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 floating-glass rounded-xl px-3.5 py-2 text-xs font-medium text-white animate-glass-float-slow">
                    CSV &amp; JSON backup export
                  </div>
                </div>
                <div className="lg:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-center">
                  <BarChart3 className="h-6 w-6 text-[#E32636]" />
                  <h3 className="mt-4 font-display text-2xl sm:text-3xl lg:text-4xl font-bold uppercase text-white">
                    Clear Financials, Enquiries &amp; Audit Trail
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#A1A1AA] leading-relaxed max-w-2xl">
                    Track monthly collections against gym expenses, spot overdue balances and expiring plans before
                    members churn, convert enquiries in one click, and export clean CSV or full JSON backups at any
                    time.
                  </p>
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-sm">
                    <div className="flex items-center gap-2 text-[#E4E4E7]">
                      <Wallet className="h-4 w-4 text-[#E32636] shrink-0" />
                      <span>PhonePe + Cash + UPI</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#E4E4E7]">
                      <ShieldCheck className="h-4 w-4 text-[#E32636] shrink-0" />
                      <span>Immutable audit logs</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#E4E4E7]">
                      <Lock className="h-4 w-4 text-[#E32636] shrink-0" />
                      <span>Server-enforced RBAC</span>
                    </div>
                  </div>
                </div>
              </SpatialTiltBox>
            </div>
          </section>

          {/* 5. How It Works */}
          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <motion.h2
              {...revealProps}
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold uppercase tracking-wide text-white leading-none mb-8 sm:mb-10"
            >
              How It Works
            </motion.h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {[
                {
                  step: "01",
                  title: "Initialize Your Gym",
                  desc: "Set up your admin account, gym profile, regional currency/date format, and membership plans — or import an existing JSON backup.",
                },
                {
                  step: "02",
                  title: "Invite Staff & Members",
                  desc: "Issue expiring 48-hour role invites for managers, trainers, front desk, accountants, or self-service member portal logins.",
                },
                {
                  step: "03",
                  title: "Run Daily Operations",
                  desc: "Check members in via QR or desk, collect verified payments, manage WhatsApp follow-ups, and track revenue from one place.",
                },
              ].map((item, idx) => (
                <SpatialTiltBox
                  key={item.step}
                  className={idx === 2 ? "sm:col-span-2 lg:col-span-1" : ""}
                  delay={idx * 0.08}
                  maxTilt={6}
                  ambient
                  contentClassName="p-5 sm:p-7 lg:p-8"
                >
                  <div className="font-display text-4xl font-bold text-[#E32636] leading-none">
                    {item.step}
                  </div>
                  <h3 className="mt-4 font-display text-2xl font-bold uppercase text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{item.desc}</p>
                </SpatialTiltBox>
              ))}
            </div>
          </section>

          {/* 6. FAQ */}
          <section className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <motion.h2
              {...revealProps}
              className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white text-center mb-8 sm:mb-10"
            >
              Frequently Asked Questions
            </motion.h2>
            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <SpatialTiltBox key={item.q} maxTilt={2.2} delay={idx * 0.04}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full min-h-[52px] px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-white/[0.02]"
                    >
                      <span className="text-sm sm:text-base font-medium text-white">{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#E32636]" : ""
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen ? (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="px-5 sm:px-6 pb-5 text-sm text-[#A1A1AA] leading-relaxed border-t border-slate-900/10 dark:border-white/10 pt-4">
                            {item.a}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </SpatialTiltBox>
                );
              })}
            </div>
          </section>

          {/* 7. Final CTA */}
          <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            <SpatialTiltBox
              elevated
              ambient
              maxTilt={3.5}
              contentClassName="p-6 sm:p-10 lg:p-14 text-center relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(227,38,54,0.16),transparent_68%)] pointer-events-none" />
              <div className="relative z-10 max-w-2xl mx-auto">
                <h2 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold uppercase tracking-wide text-white leading-[0.98]" style={{ textWrap: "balance" }}>
                  Take Full Command of Your Gym Operations.
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#A1A1AA]">
                  Sign in to your gym dashboard or reach out to discuss multi-branch setups and integrations.
                </p>
                <div className="mt-7 sm:mt-8 flex flex-col min-[460px]:flex-row flex-wrap items-stretch min-[460px]:items-center justify-center gap-3 sm:gap-4">
                  <Button
                    variant="primary"
                    size="lg"
                    className="min-h-[48px]"
                    onClick={() => onNavigate("/login")}
                  >
                    Login
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    className="min-h-[48px]"
                    onClick={() => onNavigate("/contact")}
                  >
                    Contact Us
                  </Button>
                </div>
              </div>
            </SpatialTiltBox>
          </section>
        </div>

        {/* Floating Glass Back-to-Top Action */}
        <AnimatePresence>
          {showTop ? (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.9 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Scroll back to top"
              className="fixed right-4 sm:right-6 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 h-11 w-11 rounded-2xl floating-glass flex items-center justify-center text-white hover:border-[#E32636]/50 cursor-pointer transition-colors"
            >
              <ArrowUp className="h-4 w-4" />
            </motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
