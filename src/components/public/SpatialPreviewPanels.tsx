import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  CheckCircle2,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { SpatialGlassStage, SpatialModeToggle } from "@/src/components/public/SpatialGlassStage";

const QR_HOURLY_SCANS = [
  { slot: "6A", pct: 68 },
  { slot: "8A", pct: 84 },
  { slot: "10A", pct: 46 },
  { slot: "4P", pct: 52 },
  { slot: "6P", pct: 96 },
  { slot: "8P", pct: 78 },
];

const WA_THREADS = [
  {
    id: "renewal",
    title: "Renewal Enquiry",
    meta: "Opt-in verified · Cloud API",
    inbound: "Hi, my quarterly membership ends this Friday. Can I renew via UPI?",
    outbound:
      "Yes! Renew from your Member Portal or visit the desk anytime. We will send your updated card right away.",
    status: "Delivered · Read",
  },
  {
    id: "receipt",
    title: "Payment Receipt",
    meta: "Verified webhook · Invoice PDF",
    inbound: "I just completed my ₹4,000 renewal using PhonePe. Did it go through?",
    outbound:
      "Received and verified server-side. Receipt BDF-1041 has been added to your Member Portal.",
    status: "Sent · Confirmed",
  },
  {
    id: "schedule",
    title: "Schedule Question",
    meta: "Front desk · Instant draft",
    inbound: "What are tomorrow morning's gym opening hours and PT slot times?",
    outbound:
      "We open at 6:00 AM through 10:00 PM. Morning strength PT slots are open at 7:00 AM and 8:30 AM.",
    status: "Draft ready",
  },
] as const;

const PAYMENT_ROWS = [
  {
    inv: "BDF-1041",
    member: "Sample Member A",
    method: "PhonePe UPI",
    plan: "Quarterly",
    amt: "₹4,000",
    raw: 4000,
    status: "Paid" as const,
    note: "Verified server-side callback · Receipt issued",
  },
  {
    inv: "BDF-1042",
    member: "Sample Member B",
    method: "Cash Desk",
    plan: "Monthly",
    amt: "₹1,500",
    raw: 1500,
    status: "Paid" as const,
    note: "Logged at reception · Balance settled",
  },
  {
    inv: "BDF-1043",
    member: "Sample Member C",
    method: "UPI Transfer",
    plan: "Half-Yearly",
    amt: "₹7,500",
    raw: 7500,
    status: "Pending" as const,
    note: "Awaiting confirmation · Reminder ready",
  },
];

export function SpatialQrPreview() {
  const [spatial3D, setSpatial3D] = useState(true);
  const [scanned, setScanned] = useState(false);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#A1A1AA]">
          Interactive QR Check-In preview · Sample layout · Move or touch to tilt
        </div>
        <SpatialModeToggle spatial3D={spatial3D} onToggle={() => setSpatial3D((v) => !v)} />
      </div>

      <SpatialGlassStage spatial3D={spatial3D}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Floating QR Standee */}
          <div className="lg:col-span-5 spatial-layer-2 flex flex-col">
            <motion.div
              whileHover={spatial3D ? { y: -4, transition: { duration: 0.18 } } : undefined}
              whileTap={spatial3D ? { scale: 0.985, transition: { duration: 0.12 } } : undefined}
              className="liquid-glass glass-sheen rounded-2xl p-6 sm:p-7 flex-1 flex flex-col items-center justify-center text-center"
            >
              <div className="relative h-32 w-32 sm:h-40 sm:w-40 rounded-2xl bg-white p-3 sm:p-3.5 flex items-center justify-center shadow-[0_18px_40px_rgba(0,0,0,0.45)] overflow-hidden">
                <QrCode className="h-full w-full text-[#090909]" strokeWidth={1.5} />
                <motion.div
                  aria-hidden="true"
                  animate={{ y: [-52, 52, -52] }}
                  transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                  className="pointer-events-none absolute inset-x-2 h-0.5 bg-[#E32636] shadow-[0_0_12px_rgba(227,38,54,0.9)]"
                />
              </div>

              <div className="mt-5 font-display text-2xl font-bold uppercase tracking-wide text-white">
                Printable Reception Standee
              </div>
              <p className="mt-2 text-xs text-[#A1A1AA] max-w-xs leading-relaxed">
                Real SVG QR codes are generated dynamically inside your dashboard for check-in, join online, and fitness tips.
              </p>

              <button
                type="button"
                onClick={() => setScanned((v) => !v)}
                className="mt-5 min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E32636] hover:brightness-110 text-white keep-white text-xs font-semibold cursor-pointer shadow-[0_8px_22px_rgba(227,38,54,0.35)] transition"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {scanned ? "Reset Preview" : "Preview Scan Flow"}
              </button>

              <AnimatePresence>
                {scanned ? (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2 }}
                    className="mt-3 text-xs text-[#4ADE80] font-medium"
                  >
                    Check-in logged · Duplicate scan guard active
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </motion.div>
          </div>

          {/* Right Spatial Features & Mini Scan Depth Bars */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4 spatial-layer-1">
            <div className="grid grid-cols-1 gap-3">
              {[
                {
                  title: "Duplicate-Scan Protection",
                  desc: "Prevents accidental double check-ins on the same day while keeping desk history clean.",
                },
                {
                  title: "Two-Click Offline Desk Fallback",
                  desc: "Front desk staff can mark attendance manually whenever a member's phone battery dies.",
                },
                {
                  title: "Biometric-Ready Webhook Slot",
                  desc: "Future fingerprint terminals plug straight into the same unified attendance log.",
                },
              ].map((item, idx) => (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={spatial3D ? { y: -2, transition: { duration: 0.16 } } : undefined}
                  className="liquid-glass glass-sheen rounded-xl p-4 flex items-start gap-3"
                >
                  <Check className="h-4 w-4 text-[#E32636] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <p className="mt-1 text-xs text-[#A1A1AA] leading-relaxed">{item.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Mini Spatial Bar Strip */}
            <div className="liquid-glass rounded-xl p-4">
              <div className="flex items-center justify-between text-xs mb-3">
                <span className="font-medium text-white">Hourly Gate Scan Density</span>
                <span className="font-mono-num text-[#A1A1AA]">Sample day</span>
              </div>
              <div className="grid grid-cols-6 gap-2.5 items-end h-20">
                {QR_HOURLY_SCANS.map((b, idx) => (
                  <div key={b.slot} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.55, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                      style={{ height: `${b.pct}%`, transformOrigin: "bottom" }}
                      className="spatial-bar spatial-bar-rev w-full max-w-[34px]"
                    />
                    <span className="text-[11px] font-mono-num text-[#A1A1AA]">{b.slot}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </SpatialGlassStage>
    </div>
  );
}

export function SpatialWhatsAppPreview() {
  const [spatial3D, setSpatial3D] = useState(true);
  const [activeId, setActiveId] = useState<string>(WA_THREADS[0].id);
  const activeThread = WA_THREADS.find((t) => t.id === activeId) || WA_THREADS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#A1A1AA]">
          Interactive WhatsApp Center preview · Sample layout · Tap a thread or tilt
        </div>
        <SpatialModeToggle spatial3D={spatial3D} onToggle={() => setSpatial3D((v) => !v)} />
      </div>

      <SpatialGlassStage spatial3D={spatial3D}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Floating Thread List (horizontal scroll on mobile/tablet, stacked on PC) */}
          <div className="lg:col-span-4 liquid-glass rounded-2xl p-3.5 sm:p-4 spatial-layer-1">
            <div className="flex items-center justify-between px-1 mb-2.5">
              <span className="text-xs font-semibold text-white">Inbox Threads</span>
              <MessageSquare className="h-3.5 w-3.5 text-[#E32636]" />
            </div>
            <div className="flex lg:flex-col overflow-x-auto lg:overflow-visible no-scrollbar gap-2.5 pb-1 lg:pb-0">
              {WA_THREADS.map((thread) => {
                const selected = thread.id === activeId;
                return (
                  <motion.button
                    key={thread.id}
                    type="button"
                    onClick={() => setActiveId(thread.id)}
                    whileHover={spatial3D ? { x: 3, transition: { duration: 0.15 } } : undefined}
                    whileTap={spatial3D ? { scale: 0.98, transition: { duration: 0.12 } } : undefined}
                    className={`min-w-[200px] lg:min-w-0 lg:w-full text-left p-3 sm:p-3.5 rounded-xl cursor-pointer transition-all shrink-0 ${
                      selected
                        ? "bg-[#E32636]/18 border border-[#E32636]/45 shadow-[0_8px_24px_rgba(227,38,54,0.2)]"
                        : "bg-slate-900/[0.04] dark:bg-white/[0.04] border border-transparent hover:border-slate-900/10 dark:hover:border-white/12"
                    }`}
                  >
                    <div className="text-sm font-semibold text-white whitespace-nowrap lg:whitespace-normal">{thread.title}</div>
                    <div className="text-xs text-[#A1A1AA] mt-0.5 whitespace-nowrap lg:whitespace-normal">{thread.meta}</div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Right Floating Conversation Plane */}
          <div className="lg:col-span-8 liquid-glass glass-sheen rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-5 sm:gap-6 spatial-layer-2">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeThread.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-900/10 dark:border-white/10">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white">{activeThread.title}</div>
                    <div className="text-xs text-[#A1A1AA]">{activeThread.meta}</div>
                  </div>
                  <span className="text-xs font-mono-num text-[#4ADE80] whitespace-nowrap">{activeThread.status}</span>
                </div>

                <div className="max-w-md rounded-2xl bg-slate-900/[0.06] dark:bg-white/[0.06] border border-slate-900/10 dark:border-white/12 p-4 text-sm text-[#D4D4D8] leading-relaxed">
                  {activeThread.inbound}
                </div>
                <div className="max-w-md ml-auto rounded-2xl bg-[#E32636]/22 border border-[#E32636]/40 p-4 text-sm text-white leading-relaxed shadow-[0_12px_30px_rgba(227,38,54,0.18)]">
                  {activeThread.outbound}
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
              <span>Strict opt-in enforcement on all bulk campaigns</span>
              <span className="font-mono-num text-white">HMAC Webhook Verified</span>
            </div>
          </div>
        </div>
      </SpatialGlassStage>
    </div>
  );
}

export function SpatialPaymentsPreview() {
  const [spatial3D, setSpatial3D] = useState(true);
  const [selectedInv, setSelectedInv] = useState(PAYMENT_ROWS[0].inv);
  const activePayment = PAYMENT_ROWS.find((p) => p.inv === selectedInv) || PAYMENT_ROWS[0];

  const paidTotal = PAYMENT_ROWS.filter((p) => p.status === "Paid").reduce((s, p) => s + p.raw, 0);
  const allTotal = PAYMENT_ROWS.reduce((s, p) => s + p.raw, 0);
  const paidRatio = allTotal > 0 ? paidTotal / allTotal : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#A1A1AA]">
          Interactive Payments preview · Sample layout · Select an invoice or tilt
        </div>
        <SpatialModeToggle spatial3D={spatial3D} onToggle={() => setSpatial3D((v) => !v)} />
      </div>

      <SpatialGlassStage spatial3D={spatial3D}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Clickable Invoice Glass Stack */}
          <div className="lg:col-span-6 space-y-3 spatial-layer-1">
            {PAYMENT_ROWS.map((p, idx) => {
              const selected = p.inv === selectedInv;
              return (
                <motion.button
                  key={p.inv}
                  type="button"
                  onClick={() => setSelectedInv(p.inv)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={spatial3D ? { y: -3, transition: { duration: 0.16 } } : undefined}
                  whileTap={spatial3D ? { scale: 0.98, transition: { duration: 0.12 } } : undefined}
                  className={`w-full text-left liquid-glass glass-sheen rounded-xl px-4 py-4 flex items-center justify-between gap-4 cursor-pointer transition-all ${
                    selected ? "border-[#E32636]/50 shadow-[0_12px_30px_rgba(227,38,54,0.18)]" : ""
                  }`}
                >
                  <div>
                    <div className="text-sm font-mono-num font-semibold text-white">{p.inv}</div>
                    <div className="text-xs text-[#A1A1AA] mt-0.5">
                      {p.method} · {p.plan}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono-num font-semibold text-white">{p.amt}</div>
                    <div className={`text-xs font-medium ${p.status === "Paid" ? "text-[#4ADE80]" : "text-[#FBBF24]"}`}>
                      {p.status}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Right Floating Receipt & Verification Card */}
          <div className="lg:col-span-6 spatial-layer-2 flex flex-col">
            <div className="liquid-glass glass-sheen rounded-2xl p-6 flex-1 flex flex-col justify-between gap-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePayment.inv}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
                      <Wallet className="h-4 w-4 text-[#E32636]" />
                      <span className="font-mono-num">{activePayment.inv}</span>
                    </div>
                    <span className={`text-xs font-semibold ${activePayment.status === "Paid" ? "text-[#4ADE80]" : "text-[#FBBF24]"}`}>
                      {activePayment.status}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-3xl font-bold uppercase text-white leading-none">
                    Verified Reconciliation &amp; Receipts
                  </h3>
                  <p className="mt-3 text-sm text-[#A1A1AA] leading-relaxed">
                    {activePayment.note}. Every payment links directly to member balances and printable numbered receipts with server-side PhonePe verification.
                  </p>
                  <div className="mt-4 pt-3 border-t border-slate-900/10 dark:border-white/10 flex items-center justify-between text-xs">
                    <span className="text-[#A1A1AA]">{activePayment.member} · {activePayment.plan}</span>
                    <span className="font-mono-num text-base font-bold text-white">{activePayment.amt}</span>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="space-y-2.5 pt-3 border-t border-slate-900/10 dark:border-white/10">
                <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                    Sample batch verified
                  </span>
                  <span className="font-mono-num text-white font-semibold">
                    ₹{paidTotal.toLocaleString("en-IN")} / ₹{allTotal.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: paidRatio }}
                    transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: "left" }}
                    className="h-full w-full rounded-full bg-gradient-to-r from-[#E32636] to-[#4ADE80]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </SpatialGlassStage>
    </div>
  );
}
