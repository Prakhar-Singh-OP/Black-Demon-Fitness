import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  CreditCard,
  Dumbbell,
  Flame,
  IdCard,
  LayoutDashboard,
  Pause,
  PauseCircle,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Sparkles,
  Tag,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, Card, Input, StatusText } from "@/src/components/ui/Primitives";
import { MemberDigitalCard } from "@/src/components/shared/MemberDigitalCard";
import { addDays, formatCountdownDays, money, todayISO } from "@/src/lib/format";
import type { GymSettings, Member, MembershipPlan, PlanAddOn, PublicRoute } from "@/src/types";

type DemoView = "owner" | "member" | "plans";

interface DemoEvent {
  id: string;
  time: string;
  kind: "checkin" | "payment" | "pr" | "class" | "freeze" | "pass";
  title: string;
  detail: string;
  amount?: number;
}

interface DemoClass {
  id: string;
  name: string;
  day: string;
  time: string;
  trainer: string;
  capacity: number;
  booked: number;
  waitlist: number;
  userStatus: "none" | "confirmed" | "waitlisted";
}

interface DemoFreeze {
  id: string;
  memberName: string;
  dates: string;
  days: number;
  reason: string;
  status: "Pending" | "Approved" | "Declined";
}

interface DemoPr {
  id: string;
  lift: string;
  weight: number;
  reps: number;
  date: string;
}

const DEMO_CHECKIN_NAMES = [
  "Aarav Mehta",
  "Riya Sharma",
  "Kabir Verma",
  "Ananya Nair",
  "Dev Patel",
  "Simran Kaur",
  "Vikram Rao",
  "Neha Joshi",
];

const DEMO_LIFTS = ["Bench Press", "Back Squat", "Deadlift", "Overhead Press", "Barbell Row"];

const INITIAL_DEMO_SETTINGS: GymSettings = {
  name: "Black Demon Fitness · Demo Club",
  owner: "Demo Owner",
  phone: "",
  email: "",
  address: "Obsidian Floor · Main Arena",
  upi: "blackdemon@upi",
  invoicePrefix: "BDF",
  nextInvoiceNumber: 1408,
  dateFormat: "readable",
  messageLanguage: "en",
  currency: "INR",
  floorCapacity: 40,
};

function nowTimeShort(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function createInitialPlans(): MembershipPlan[] {
  const endSoon = addDays(todayISO(), 5);
  return [
    {
      id: "demo_m",
      name: "Monthly",
      durationMonths: 1,
      fee: 1500,
      originalFee: 0,
      promoLabel: "",
      promoEndsAt: "",
      subtitle: "Full floor access",
      description: "Flexible 30-day access to strength, cardio, and free weights.",
      features: ["Full gym floor & free weights", "Cardio & functional zone", "Locker room & QR check-in"],
      featured: false,
    },
    {
      id: "demo_q",
      name: "Quarterly",
      durationMonths: 3,
      fee: 3800,
      originalFee: 4500,
      promoLabel: "Live Demo · 15% Off",
      promoEndsAt: endSoon,
      subtitle: "Most popular choice",
      description: "90-day commitment built for measurable strength progression.",
      features: ["Everything in Monthly", "1-on-1 onboarding assessment", "PR & streak tracking", "2 guest passes"],
      featured: true,
    },
    {
      id: "demo_h",
      name: "Half-Yearly",
      durationMonths: 6,
      fee: 7200,
      originalFee: 8400,
      promoLabel: "Save ₹1,200",
      promoEndsAt: addDays(todayISO(), 10),
      subtitle: "Serious transformation",
      description: "Six months of coached momentum and priority class booking.",
      features: ["Everything in Quarterly", "Monthly body-comp review", "Plan freeze flexibility", "Priority class slots"],
      featured: false,
    },
    {
      id: "demo_y",
      name: "Annual",
      durationMonths: 12,
      fee: 13200,
      originalFee: 16800,
      promoLabel: "Best Value",
      promoEndsAt: addDays(todayISO(), 14),
      subtitle: "Lowest monthly rate",
      description: "Year-round floor access, coaching checkpoints, and full perks.",
      features: ["Everything in Half-Yearly", "Unlimited PR logging", "Up to 30 days freeze", "Guest passes all year"],
      featured: false,
    },
  ];
}

const INITIAL_ADDONS: PlanAddOn[] = [
  { id: "ao_pt", name: "Personal Training (12 sessions)", price: 4500, billing: "monthly", description: "1-on-1 form coaching & progressive split.", active: true },
  { id: "ao_diet", name: "Custom Nutrition Plan", price: 1200, billing: "one-time", description: "Tailored macros & weekly check-ins.", active: true },
  { id: "ao_lock", name: "Dedicated Locker", price: 400, billing: "monthly", description: "Reserved full-size locker near racks.", active: true },
];

function createInitialClasses(): DemoClass[] {
  return [
    { id: "dcls_1", name: "HIIT Burn", day: "Daily", time: "06:30 AM", trainer: "Coach Rohan", capacity: 16, booked: 14, waitlist: 0, userStatus: "none" },
    { id: "dcls_2", name: "Barbell Strength", day: "Daily", time: "08:00 AM", trainer: "Coach Meera", capacity: 12, booked: 12, waitlist: 2, userStatus: "none" },
    { id: "dcls_3", name: "Conditioning & Sleds", day: "Daily", time: "06:30 PM", trainer: "Coach Kabir", capacity: 18, booked: 11, waitlist: 0, userStatus: "none" },
    { id: "dcls_4", name: "Mobility & Core", day: "Daily", time: "08:00 PM", trainer: "Coach Ananya", capacity: 20, booked: 9, waitlist: 0, userStatus: "none" },
  ];
}

function createInitialFreezes(): DemoFreeze[] {
  return [
    {
      id: "dfr_1",
      memberName: "Riya Sharma",
      dates: `${addDays(todayISO(), 2)} – ${addDays(todayISO(), 8)}`,
      days: 7,
      reason: "Work travel week",
      status: "Pending",
    },
    {
      id: "dfr_2",
      memberName: "Dev Patel",
      dates: `${addDays(todayISO(), 5)} – ${addDays(todayISO(), 9)}`,
      days: 5,
      reason: "Exam schedule",
      status: "Pending",
    },
  ];
}

function createInitialEvents(): DemoEvent[] {
  const t = nowTimeShort();
  return [
    { id: "ev_1", time: t, kind: "checkin", title: "Aarav Mehta checked in", detail: "Counter QR · 12-day streak" },
    { id: "ev_2", time: t, kind: "payment", title: "Renewal received · Quarterly", detail: "Vikram Rao · UPI verified", amount: 3800 },
    { id: "ev_3", time: t, kind: "pr", title: "New PR logged!", detail: "Kabir Verma · Deadlift 140 kg × 3" },
  ];
}

const INITIAL_DEMO_MEMBER: Member = {
  id: "demo_member_01",
  memberCode: "BDF-2048",
  name: "Arjun Malhotra",
  phone: "",
  plan: "Quarterly",
  durationMonths: 3,
  fee: 3800,
  paid: 3800,
  pending: 0,
  joinDate: addDays(todayISO(), -45),
  startDate: addDays(todayISO(), -45),
  endDate: addDays(todayISO(), 45),
};

export function LiveDemoSession({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const [view, setView] = useState<DemoView>("owner");
  const [autoLive, setAutoLive] = useState(true);
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<number | null>(null);

  // Isolated sandbox state (never touches real database)
  const [activeMembers, setActiveMembers] = useState(214);
  const [checkInsToday, setCheckInsToday] = useState(68);
  const [crowdNow, setCrowdNow] = useState(21);
  const [revenueToday, setRevenueToday] = useState(19400);
  const [events, setEvents] = useState<DemoEvent[]>(() => createInitialEvents());
  const [plans, setPlans] = useState<MembershipPlan[]>(() => createInitialPlans());
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>(["ao_lock"]);
  const [chosenPlanId, setChosenPlanId] = useState("demo_q");
  const [classes, setClasses] = useState<DemoClass[]>(() => createInitialClasses());
  const [freezes, setFreezes] = useState<DemoFreeze[]>(() => createInitialFreezes());

  // Member Portal sandbox state
  const [memberStreak, setMemberStreak] = useState(11);
  const [memberCheckedIn, setMemberCheckedIn] = useState(false);
  const [prs, setPrs] = useState<DemoPr[]>([
    { id: "pr_1", lift: "Bench Press", weight: 90, reps: 5, date: addDays(todayISO(), -2) },
    { id: "pr_2", lift: "Back Squat", weight: 120, reps: 3, date: addDays(todayISO(), -5) },
  ]);
  const [prLift, setPrLift] = useState("Bench Press");
  const [prWeight, setPrWeight] = useState(95);
  const [prReps, setPrReps] = useState(3);

  const [revenueSeries, setRevenueSeries] = useState([
    { day: "Mon", rev: 14200 },
    { day: "Tue", rev: 16800 },
    { day: "Wed", rev: 13500 },
    { day: "Thu", rev: 21400 },
    { day: "Fri", rev: 18900 },
    { day: "Sat", rev: 24600 },
    { day: "Today", rev: 19400 },
  ]);

  const [crowdSeries, setCrowdSeries] = useState([
    { hour: "6 AM", count: 24 },
    { hour: "8 AM", count: 31 },
    { hour: "10 AM", count: 14 },
    { hour: "1 PM", count: 9 },
    { hour: "5 PM", count: 18 },
    { hour: "Now", count: 21 },
  ]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 2800);
  }, []);

  const pushEvent = useCallback((evt: Omit<DemoEvent, "id" | "time">) => {
    setEvents((prev) => [
      { ...evt, id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: nowTimeShort() },
      ...prev.slice(0, 17),
    ]);
  }, []);

  const simulateCheckIn = useCallback(
    (explicitName?: string) => {
      const name = explicitName || DEMO_CHECKIN_NAMES[Math.floor(Math.random() * DEMO_CHECKIN_NAMES.length)];
      setCheckInsToday((c) => c + 1);
      setCrowdNow((prev) => {
        const next = Math.min(40, prev + 1);
        setCrowdSeries((s) => s.map((item) => (item.hour === "Now" ? { ...item, count: next } : item)));
        return next;
      });
      pushEvent({ kind: "checkin", title: `${name} checked in`, detail: "Counter QR scan · Access granted" });
    },
    [pushEvent],
  );

  const simulatePayment = useCallback(() => {
    const pick = plans[Math.floor(Math.random() * plans.length)] || plans[1];
    const name = DEMO_CHECKIN_NAMES[Math.floor(Math.random() * DEMO_CHECKIN_NAMES.length)];
    const amt = Number(pick?.fee || 3800);
    setRevenueToday((r) => {
      const next = r + amt;
      setRevenueSeries((s) => s.map((item) => (item.day === "Today" ? { ...item, rev: next } : item)));
      return next;
    });
    pushEvent({
      kind: "payment",
      title: `${pick?.name || "Quarterly"} renewal paid`,
      detail: `${name} · Verified UPI`,
      amount: amt,
    });
  }, [plans, pushEvent]);

  const simulatePr = useCallback(() => {
    const name = DEMO_CHECKIN_NAMES[Math.floor(Math.random() * DEMO_CHECKIN_NAMES.length)];
    const lift = DEMO_LIFTS[Math.floor(Math.random() * DEMO_LIFTS.length)];
    const weight = 60 + Math.floor(Math.random() * 14) * 5;
    pushEvent({
      kind: "pr",
      title: `New ${lift} PR logged`,
      detail: `${name} · ${weight} kg × 3`,
    });
  }, [pushEvent]);

  const simulateClassOrPass = useCallback(() => {
    const name = DEMO_CHECKIN_NAMES[Math.floor(Math.random() * DEMO_CHECKIN_NAMES.length)];
    if (Math.random() > 0.5) {
      pushEvent({ kind: "pass", title: "Guest pass redeemed", detail: `${name} brought a trial guest` });
    } else {
      pushEvent({ kind: "class", title: "Class seat reserved", detail: `${name} joined HIIT Burn (06:30 AM)` });
    }
  }, [pushEvent]);

  // Real-time background simulation tick
  useEffect(() => {
    if (!autoLive) return;
    const id = window.setInterval(() => {
      const r = Math.random();
      if (r < 0.45) simulateCheckIn();
      else if (r < 0.72) simulatePayment();
      else if (r < 0.88) simulatePr();
      else simulateClassOrPass();
    }, 4200);
    return () => window.clearInterval(id);
  }, [autoLive, simulateCheckIn, simulatePayment, simulatePr, simulateClassOrPass]);

  const resetDemo = () => {
    setActiveMembers(214);
    setCheckInsToday(68);
    setCrowdNow(21);
    setRevenueToday(19400);
    setEvents(createInitialEvents());
    setPlans(createInitialPlans());
    setSelectedAddOnIds(["ao_lock"]);
    setChosenPlanId("demo_q");
    setClasses(createInitialClasses());
    setFreezes(createInitialFreezes());
    setMemberStreak(11);
    setMemberCheckedIn(false);
    setPrs([
      { id: "pr_1", lift: "Bench Press", weight: 90, reps: 5, date: addDays(todayISO(), -2) },
      { id: "pr_2", lift: "Back Squat", weight: 120, reps: 3, date: addDays(todayISO(), -5) },
    ]);
    setRevenueSeries([
      { day: "Mon", rev: 14200 },
      { day: "Tue", rev: 16800 },
      { day: "Wed", rev: 13500 },
      { day: "Thu", rev: 21400 },
      { day: "Fri", rev: 18900 },
      { day: "Sat", rev: 24600 },
      { day: "Today", rev: 19400 },
    ]);
    setCrowdSeries([
      { hour: "6 AM", count: 24 },
      { hour: "8 AM", count: 31 },
      { hour: "10 AM", count: 14 },
      { hour: "1 PM", count: 9 },
      { hour: "5 PM", count: 18 },
      { hour: "Now", count: 21 },
    ]);
    showToast("Demo session reset to fresh state.");
  };

  const crowdPct = Math.min(100, Math.round((crowdNow / 40) * 100));
  const pendingFreezes = freezes.filter((f) => f.status === "Pending").length;
  const featuredPlan = plans.find((p) => p.id === chosenPlanId) || plans[1] || plans[0];

  const handleToggleClassBooking = (id: string) => {
    setClasses((prev) =>
      prev.map((cls) => {
        if (cls.id !== id) return cls;
        if (cls.userStatus === "none") {
          const full = cls.booked >= cls.capacity;
          const nextStatus = full ? "waitlisted" : "confirmed";
          pushEvent({
            kind: "class",
            title: full ? `Waitlist joined · ${cls.name}` : `Seat booked · ${cls.name}`,
            detail: `Arjun Malhotra · ${cls.time}`,
          });
          showToast(full ? `Added to waitlist for ${cls.name}.` : `Seat confirmed for ${cls.name}!`);
          return {
            ...cls,
            booked: full ? cls.booked : cls.booked + 1,
            waitlist: full ? cls.waitlist + 1 : cls.waitlist,
            userStatus: nextStatus,
          };
        }
        const wasConfirmed = cls.userStatus === "confirmed";
        showToast(`Cancelled booking for ${cls.name}.`);
        return {
          ...cls,
          booked: wasConfirmed ? Math.max(0, cls.booked - 1) : cls.booked,
          waitlist: wasConfirmed ? cls.waitlist : Math.max(0, cls.waitlist - 1),
          userStatus: "none",
        };
      }),
    );
  };

  const handleReviewFreeze = (id: string, decision: "Approved" | "Declined") => {
    const target = freezes.find((f) => f.id === id);
    setFreezes((prev) => prev.map((f) => (f.id === id ? { ...f, status: decision } : f)));
    if (target) {
      pushEvent({
        kind: "freeze",
        title: `Freeze ${decision.toLowerCase()}`,
        detail: `${target.memberName} · ${target.days} days`,
      });
      showToast(`${decision} freeze request for ${target.memberName}.`);
    }
  };

  const handleMemberSelfCheckin = () => {
    if (memberCheckedIn) {
      showToast("You're already checked in today in this demo!");
      return;
    }
    setMemberCheckedIn(true);
    setMemberStreak((s) => s + 1);
    simulateCheckIn(INITIAL_DEMO_MEMBER.name);
    showToast(`Checked in! Streak hit ${memberStreak + 1} days.`);
  };

  const handleLogPr = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(1, Number(prWeight) || 0);
    const r = Math.max(1, Number(prReps) || 1);
    setPrs((prev) => [{ id: `pr_${Date.now()}`, lift: prLift, weight: w, reps: r, date: todayISO() }, ...prev]);
    pushEvent({ kind: "pr", title: `New ${prLift} PR logged`, detail: `${INITIAL_DEMO_MEMBER.name} · ${w} kg × ${r}` });
    showToast(`Saved ${prLift}: ${w} kg × ${r} reps!`);
  };

  const updateDemoPlan = (id: string, patch: Partial<MembershipPlan>) => {
    setPlans((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const totalWithAddOns = useMemo(() => {
    const addOnSum = INITIAL_ADDONS.filter((a) => selectedAddOnIds.includes(a.id)).reduce(
      (sum, a) => sum + a.price,
      0,
    );
    return (featuredPlan?.fee || 0) + addOnSum;
  }, [featuredPlan, selectedAddOnIds]);

  return (
    <div className="min-h-screen bg-[#090909] text-white hero-dark-zone flex flex-col">
      {/* Top Interactive Sandbox Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0b0b0d]/92 backdrop-blur-xl px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Button variant="ghost" size="sm" onClick={() => onNavigate("/")}>
                <ArrowLeft className="h-4 w-4" />
                Exit
              </Button>
              <div className="h-5 w-px bg-white/15 hidden sm:block" />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E32636]/20 border border-[#E32636]/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCA5A5]">
                    <Radio className={`h-3 w-3 ${autoLive ? "animate-pulse text-[#E32636]" : ""}`} />
                    {autoLive ? "Live Sandbox" : "Paused"}
                  </span>
                  <span className="font-display text-xl font-bold uppercase tracking-wide text-white truncate">
                    Black Demon Demo Session
                  </span>
                </div>
                <p className="text-[11px] text-[#A1A1AA] hidden sm:block">
                  Real-time interactive sandbox — zero real gym records are changed.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* View Switcher */}
            <div className="inline-flex items-center gap-1 rounded-xl bg-black/70 border border-white/12 p-1">
              {(
                [
                  { id: "owner", label: "Owner", icon: LayoutDashboard },
                  { id: "member", label: "Member Portal", icon: IdCard },
                  { id: "plans", label: "Live Plans", icon: Tag },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = view === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setView(tab.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      active ? "bg-[#E32636] text-white" : "text-[#A1A1AA] hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <Button variant="secondary" size="sm" onClick={() => setAutoLive((v) => !v)}>
              {autoLive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {autoLive ? "Pause" : "Resume"}
            </Button>
            <Button variant="secondary" size="sm" onClick={resetDemo} aria-label="Reset demo">
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button variant="primary" size="sm" onClick={() => onNavigate("/join")}>
              Book Free Trial
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl w-full flex-1 px-4 sm:px-6 py-6 space-y-6">
        {/* Guided Live Event Trigger Strip */}
        <div className="rounded-2xl border border-[#E32636]/35 bg-[linear-gradient(145deg,rgba(42,10,16,0.55),rgba(12,12,15,0.85))] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#E4E4E7]">
            <Sparkles className="h-4 w-4 text-[#E32636] shrink-0" />
            <span>
              <strong>Trigger instant live events:</strong> watch KPIs, charts, floor crowd, and the activity feed react across Owner &amp; Member views.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => { simulateCheckIn(); showToast("Simulated QR check-in!"); }}>
              <QrCode className="h-3.5 w-3.5 text-[#E32636]" />
              + Check-In
            </Button>
            <Button variant="secondary" size="sm" onClick={() => { simulatePayment(); showToast("Simulated verified UPI renewal!"); }}>
              <Wallet className="h-3.5 w-3.5 text-[#4ADE80]" />
              + Payment
            </Button>
            <Button variant="secondary" size="sm" onClick={() => { simulatePr(); showToast("Simulated Lift PR!"); }}>
              <Trophy className="h-3.5 w-3.5 text-[#FBBF24]" />
              + Lift PR
            </Button>
            <Button variant="secondary" size="sm" onClick={() => { setActiveMembers((m) => m + 1); pushEvent({ kind: "pass", title: "New member joined online", detail: "Online trial converted to Annual" }); showToast("Simulated new member signup!"); }}>
              <Users className="h-3.5 w-3.5 text-[#38BDF8]" />
              + New Member
            </Button>
          </div>
        </div>

        {/* OWNER VIEW */}
        {view === "owner" ? (
          <div className="space-y-6">
            {/* Live KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-white/12 bg-[#121215] p-4 sm:p-5">
                <div className="text-xs text-[#A1A1AA] flex items-center justify-between">
                  Active Members
                  <Users className="h-4 w-4 text-[#E32636]" />
                </div>
                <div className="mt-2 font-display text-4xl sm:text-5xl font-bold text-white tabular-nums">
                  {activeMembers}
                </div>
                <div className="text-[11px] text-[#4ADE80] mt-1">+12% this month</div>
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#121215] p-4 sm:p-5">
                <div className="text-xs text-[#A1A1AA] flex items-center justify-between">
                  Checked In Today
                  <CalendarCheck className="h-4 w-4 text-[#4ADE80]" />
                </div>
                <div className="mt-2 font-display text-4xl sm:text-5xl font-bold text-white tabular-nums">
                  {checkInsToday}
                </div>
                <div className="text-[11px] text-[#A1A1AA] mt-1">Counter QR &amp; Biometric</div>
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#121215] p-4 sm:p-5">
                <div className="text-xs text-[#A1A1AA] flex items-center justify-between">
                  Today&apos;s Revenue
                  <CreditCard className="h-4 w-4 text-[#FBBF24]" />
                </div>
                <div className="mt-2 font-display text-4xl sm:text-5xl font-bold text-white tabular-nums">
                  {money(revenueToday)}
                </div>
                <div className="text-[11px] text-[#4ADE80] mt-1">Auto-verified UPI / PhonePe</div>
              </div>
              <div className="rounded-2xl border border-[#E32636]/45 bg-[linear-gradient(155deg,#24080c,#121215)] p-4 sm:p-5">
                <div className="text-xs text-[#FCA5A5] flex items-center justify-between">
                  Floor Crowd Live
                  <Activity className="h-4 w-4 text-[#E32636]" />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="font-display text-4xl sm:text-5xl font-bold text-white tabular-nums">
                    {crowdPct}%
                  </span>
                  <span className="text-xs text-[#A1A1AA] tabular-nums">{crowdNow}/40 on floor</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      crowdPct >= 80 ? "bg-[#E32636]" : crowdPct >= 50 ? "bg-[#F59E0B]" : "bg-[#22C55E]"
                    }`}
                    style={{ width: `${crowdPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Charts + Live Event Stream */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="rounded-2xl border border-white/12 bg-[#121215] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] mb-1">
                      Revenue Pulse (7 Days)
                    </div>
                    <div className="font-display text-2xl font-bold uppercase text-white mb-4">
                      Collections Climbing
                    </div>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={revenueSeries}>
                          <defs>
                            <linearGradient id="demoRedFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#E32636" stopOpacity={0.55} />
                              <stop offset="95%" stopColor="#E32636" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="day" stroke="#71717A" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis hide />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0e0e11",
                              border: "1px solid rgba(255,255,255,0.12)",
                              borderRadius: "12px",
                              fontSize: "12px",
                            }}
                            formatter={(val) => [money(Number(val)), "Revenue"]}
                          />
                          <Area type="monotone" dataKey="rev" stroke="#E32636" strokeWidth={2.5} fill="url(#demoRedFill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/12 bg-[#121215] p-5">
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] mb-1">
                      Hourly Traffic
                    </div>
                    <div className="font-display text-2xl font-bold uppercase text-white mb-4">
                      Live Floor Load
                    </div>
                    <div className="h-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={crowdSeries}>
                          <XAxis dataKey="hour" stroke="#71717A" fontSize={11} tickLine={false} axisLine={false} />
                          <YAxis hide />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "#0e0e11",
                              border: "1px solid rgba(255,255,255,0.12)",
                              borderRadius: "12px",
                              fontSize: "12px",
                            }}
                            formatter={(val) => [`${val} members`, "Floor"]}
                          />
                          <Bar dataKey="count" fill="#E32636" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                {/* Freeze Request Approval Queue */}
                <div className="rounded-2xl border border-white/12 bg-[#121215] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PauseCircle className="h-4 w-4 text-[#E32636]" />
                      <h3 className="font-display text-2xl font-bold uppercase text-white">
                        Freeze Approval Queue
                      </h3>
                    </div>
                    <span className="text-xs text-[#A1A1AA] tabular-nums">{pendingFreezes} pending</span>
                  </div>
                  <div className="divide-y divide-white/10">
                    {freezes.map((fr) => (
                      <div key={fr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white">
                            {fr.memberName} <span className="text-xs font-normal text-[#A1A1AA]">· {fr.days} days</span>
                          </div>
                          <div className="text-xs text-[#A1A1AA]">
                            {fr.dates} · {fr.reason}
                          </div>
                        </div>
                        {fr.status === "Pending" ? (
                          <div className="flex items-center gap-2">
                            <Button variant="primary" size="sm" onClick={() => handleReviewFreeze(fr.id, "Approved")}>
                              Approve
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => handleReviewFreeze(fr.id, "Declined")}>
                              Decline
                            </Button>
                          </div>
                        ) : (
                          <StatusText tone={fr.status === "Approved" ? "ok" : "err"}>{fr.status}</StatusText>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Activity Feed */}
              <div className="lg:col-span-4 rounded-2xl border border-white/12 bg-[#121215] p-5 flex flex-col max-h-[540px]">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-2xl font-bold uppercase text-white flex items-center gap-2">
                    <Radio className={`h-4 w-4 text-[#E32636] ${autoLive ? "animate-pulse" : ""}`} />
                    Live Floor Feed
                  </h3>
                  <span className="text-[11px] text-[#A1A1AA] tabular-nums">{events.length} events</span>
                </div>
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  <AnimatePresence initial={false}>
                    {events.map((ev) => (
                      <motion.div
                        key={ev.id}
                        initial={{ opacity: 0, y: -12, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="rounded-xl border border-white/10 bg-black/45 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">{ev.title}</span>
                          <span className="text-[10px] font-mono-num text-[#71717A] shrink-0">{ev.time}</span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
                          <span className="truncate">{ev.detail}</span>
                          {ev.amount ? (
                            <span className="font-mono-num font-semibold text-[#4ADE80] shrink-0">
                              +{money(ev.amount)}
                            </span>
                          ) : null}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* MEMBER PORTAL VIEW */}
        {view === "member" ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <MemberDigitalCard
                  member={INITIAL_DEMO_MEMBER}
                  settings={INITIAL_DEMO_SETTINGS}
                  currentStreak={memberStreak}
                  onToast={(msg) => showToast(msg)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="primary" size="lg" onClick={handleMemberSelfCheckin}>
                    <CalendarCheck className="h-4 w-4" />
                    {memberCheckedIn ? "Checked In Today!" : "Check In Today (+1 Streak)"}
                  </Button>
                  <div className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-black/50 px-3.5 py-2.5 text-sm">
                    <Flame className="h-4 w-4 text-[#E32636]" />
                    <span className="font-mono-num font-bold text-white">{memberStreak} days</span>
                    <span className="text-xs text-[#A1A1AA]">active streak</span>
                  </div>
                </div>
              </div>

              {/* Quick PR Logger */}
              <Card className="lg:col-span-5 bg-[#121215] border-white/12 space-y-4">
                <div className="flex items-center gap-2">
                  <Dumbbell className="h-5 w-5 text-[#E32636]" />
                  <h3 className="font-display text-2xl font-bold uppercase text-white">Log a Personal Record</h3>
                </div>
                <form onSubmit={handleLogPr} className="space-y-3">
                  <select
                    value={prLift}
                    onChange={(e) => setPrLift(e.target.value)}
                    className="neu-input h-11 w-full px-3.5 text-sm bg-[#0e0e0e] text-white"
                  >
                    {DEMO_LIFTS.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-3">
                    <Input type="number" min={1} value={prWeight} onChange={(e) => setPrWeight(Number(e.target.value))} placeholder="Weight kg" />
                    <Input type="number" min={1} value={prReps} onChange={(e) => setPrReps(Number(e.target.value))} placeholder="Reps" />
                  </div>
                  <Button type="submit" variant="primary" className="w-full">
                    <TrendingUp className="h-4 w-4" />
                    Save PR &amp; Broadcast Live
                  </Button>
                </form>

                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Your Trophy Board</div>
                  {prs.slice(0, 4).map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs rounded-xl bg-black/45 px-3 py-2">
                      <span className="text-white font-medium">{p.lift}</span>
                      <span className="font-mono-num text-[#E32636] font-bold">
                        {p.weight} kg × {p.reps}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            {/* Interactive Class Seat Booking */}
            <div className="space-y-3">
              <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-[#E32636]" />
                One-Tap Class Booking &amp; Waitlist
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {classes.map((cls) => {
                  const full = cls.booked >= cls.capacity;
                  return (
                    <div key={cls.id} className="rounded-2xl border border-white/12 bg-[#121215] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#E32636] font-semibold">{cls.time}</span>
                          <span className={cls.userStatus === "confirmed" ? "text-[#4ADE80]" : cls.userStatus === "waitlisted" ? "text-[#FBBF24]" : full ? "text-[#F59E0B]" : "text-[#A1A1AA]"}>
                            {cls.userStatus === "confirmed" ? "Booked" : cls.userStatus === "waitlisted" ? "Waitlisted" : full ? "Full" : `${cls.capacity - cls.booked} left`}
                          </span>
                        </div>
                        <div className="mt-1 font-display text-2xl font-bold uppercase text-white">{cls.name}</div>
                        <div className="text-xs text-[#A1A1AA]">{cls.trainer} · {cls.booked}/{cls.capacity} booked</div>
                      </div>
                      <Button
                        variant={cls.userStatus !== "none" ? "danger" : full ? "secondary" : "primary"}
                        size="sm"
                        onClick={() => handleToggleClassBooking(cls.id)}
                      >
                        {cls.userStatus !== "none" ? "Cancel Spot" : full ? "Join Waitlist" : "Reserve Seat"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {/* LIVE PLANS & PROMO SANDBOX VIEW */}
        {view === "plans" ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#121215] p-5 space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-white">
                  Edit Live Promo (Sandbox)
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Change the featured plan price or promo label below and watch the public card update instantaneously.
                </p>
              </div>
              {featuredPlan ? (
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-[#A1A1AA] mb-1">Select plan to edit</div>
                    <div className="flex flex-wrap gap-1.5">
                      {plans.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setChosenPlanId(p.id)}
                          className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                            p.id === featuredPlan.id ? "bg-[#E32636] text-white" : "bg-black/60 text-[#A1A1AA] hover:text-white"
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#A1A1AA] mb-1">Offer Price (INR)</div>
                    <Input
                      type="number"
                      min={0}
                      value={featuredPlan.fee}
                      onChange={(e) => updateDemoPlan(featuredPlan.id, { fee: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div>
                    <div className="text-xs text-[#A1A1AA] mb-1">Promo Label</div>
                    <Input
                      value={featuredPlan.promoLabel || ""}
                      placeholder="e.g. Weekend Flash · 20% Off"
                      onChange={(e) => updateDemoPlan(featuredPlan.id, { promoLabel: e.target.value })}
                    />
                  </div>
                  <div className="pt-2 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      Optional Add-Ons
                    </div>
                    {INITIAL_ADDONS.map((ao) => {
                      const checked = selectedAddOnIds.includes(ao.id);
                      return (
                        <label key={ao.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/45 p-3 cursor-pointer text-xs">
                          <span className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedAddOnIds((prev) =>
                                  prev.includes(ao.id) ? prev.filter((x) => x !== ao.id) : [...prev, ao.id],
                                )
                              }
                              className="accent-[#E32636]"
                            />
                            <span className="text-white">{ao.name}</span>
                          </span>
                          <span className="font-mono-num text-[#E32636]">+{money(ao.price)}</span>
                        </label>
                      );
                    })}
                    <div className="rounded-xl bg-black/70 border border-[#E32636]/40 p-3 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-[#D4D4D8]">Estimated Total</span>
                      <span className="font-mono-num text-base font-bold text-white">{money(totalWithAddOns)}</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {plans.map((p) => {
                const showStrike = (p.originalFee || 0) > p.fee;
                const countdown = formatCountdownDays(p.promoEndsAt);
                return (
                  <div
                    key={p.id}
                    className={`rounded-3xl p-5 flex flex-col border ${
                      p.id === featuredPlan?.id
                        ? "bg-[linear-gradient(155deg,#2a0b10_0%,#110809_100%)] border-[#E32636]/80 shadow-[0_20px_50px_rgba(227,38,54,0.22)]"
                        : "bg-[#121215] border-white/12"
                    }`}
                  >
                    {p.promoLabel || showStrike ? (
                      <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#E32636]/20 border border-[#E32636]/50 px-2.5 py-1 text-[11px]">
                        <span className="font-semibold text-[#FCA5A5] truncate">{p.promoLabel || "Special Offer"}</span>
                        {countdown ? <span className="font-mono-num text-white shrink-0">{countdown}</span> : null}
                      </div>
                    ) : null}
                    <div className="font-display text-2xl font-bold uppercase text-white">{p.name}</div>
                    <div className="mt-2 flex items-baseline gap-2">
                      {showStrike ? <span className="text-xs text-[#A1A1AA] line-through tabular-nums">{money(p.originalFee || 0)}</span> : null}
                      <span className="font-display text-4xl font-bold text-white tabular-nums">{money(p.fee)}</span>
                    </div>
                    <ul className="mt-3 space-y-1.5 flex-1">
                      {(p.features || []).map((f) => (
                        <li key={f} className="flex items-start gap-2 text-xs text-[#E4E4E7]">
                          <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                    <Button
                      variant="primary"
                      size="sm"
                      className="mt-4 w-full"
                      onClick={() => onNavigate("/join")}
                    >
                      Try Real Plan
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </main>

      {/* Live Toast */}
      <AnimatePresence>
        {toastMsg ? (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-2xl border border-[#E32636]/55 bg-[#120608]/95 backdrop-blur-xl px-4 py-2.5 text-xs font-semibold text-white shadow-[0_14px_40px_rgba(0,0,0,0.75)]"
          >
            {toastMsg}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
