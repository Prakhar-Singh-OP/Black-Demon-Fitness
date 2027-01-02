import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Box, Layers, MessageSquare, TrendingUp } from "lucide-react";

type GraphMode = "revenue" | "checkins" | "plans";

const REVENUE_DATA = [
  { month: "Jul", rev: 162000, exp: 78000, revPct: 62, expPct: 30 },
  { month: "Aug", rev: 194000, exp: 88000, revPct: 74, expPct: 34 },
  { month: "Sep", rev: 178000, exp: 74000, revPct: 68, expPct: 28 },
  { month: "Oct", rev: 221000, exp: 96000, revPct: 85, expPct: 37 },
  { month: "Nov", rev: 234000, exp: 91000, revPct: 90, expPct: 35 },
  { month: "Dec", rev: 248500, exp: 102000, revPct: 96, expPct: 39 },
];

const CHECKIN_DATA = [
  { slot: "6 AM", count: 38, avg: 28 },
  { slot: "8 AM", count: 52, avg: 36 },
  { slot: "10 AM", count: 29, avg: 24 },
  { slot: "1 PM", count: 16, avg: 14 },
  { slot: "4 PM", count: 31, avg: 25 },
  { slot: "6 PM", count: 68, avg: 49 },
  { slot: "8 PM", count: 57, avg: 42 },
  { slot: "9 PM", count: 27, avg: 21 },
];

const PLAN_SPLIT = [
  { name: "Quarterly", value: 78, share: "42%", color: "#E32636" },
  { name: "Monthly", value: 52, share: "28%", color: "#F87171" },
  { name: "Annual", value: 36, share: "20%", color: "#94A3B8" },
  { name: "PT Add-On", value: 18, share: "10%", color: "#475569" },
];

function formatINR(value: number) {
  return `₹${value.toLocaleString("en-IN")}`;
}

export function SpatialChartsShowcase() {
  const [graphMode, setGraphMode] = useState<GraphMode>("revenue");
  const [spatial3D, setSpatial3D] = useState(true);
  const [activeMonthIdx, setActiveMonthIdx] = useState(REVENUE_DATA.length - 1);
  const [activePlanIdx, setActivePlanIdx] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);

  const smoothX = useSpring(pointerX, { stiffness: 180, damping: 24, mass: 0.5 });
  const smoothY = useSpring(pointerY, { stiffness: 180, damping: 24, mass: 0.5 });

  const rotateY = useTransform(smoothX, [0, 1], [-8, 8]);
  const rotateX = useTransform(smoothY, [0, 1], [7, -5]);

  const glareX = useTransform(smoothX, [0, 1], ["0%", "100%"]);
  const glareY = useTransform(smoothY, [0, 1], ["0%", "100%"]);
  const glareBg = useMotionTemplate`radial-gradient(520px circle at ${glareX} ${glareY}, rgba(255,255,255,0.12), transparent 62%)`;

  const updatePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!spatial3D || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    pointerX.set(x);
    pointerY.set(y);
  };

  const resetPointer = () => {
    pointerX.set(0.5);
    pointerY.set(0.5);
  };

  const activeMonth = REVENUE_DATA[activeMonthIdx] || REVENUE_DATA[REVENUE_DATA.length - 1];
  const activeNet = activeMonth.rev - activeMonth.exp;

  return (
    <div className="space-y-5">
      {/* Control Toolbar: Segmented graph switcher + Spatial 3D / Flat 2D switch */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-nowrap overflow-x-auto no-scrollbar max-w-full items-center gap-1 p-1 rounded-xl liquid-glass-panel"
          role="tablist"
          aria-label="Graph view switcher"
        >
          {(
            [
              { id: "revenue", label: "Revenue Depth" },
              { id: "checkins", label: "Check-In Flow" },
              { id: "plans", label: "Plan Split" },
            ] as const
          ).map((item) => {
            const active = graphMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGraphMode(item.id)}
                className={`relative min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active ? "text-white keep-white" : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                {active ? (
                  <motion.span
                    layoutId="spatial-graph-tab"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#E32636] shadow-[0_6px_18px_rgba(227,38,54,0.35)]"
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSpatial3D((v) => !v)}
          className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl liquid-glass-panel text-xs font-medium text-white hover:border-[#E32636]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          aria-pressed={spatial3D}
        >
          {spatial3D ? <Box className="h-3.5 w-3.5 text-[#E32636]" /> : <Layers className="h-3.5 w-3.5 text-[#A1A1AA]" />}
          <span>{spatial3D ? "Spatial 3D: On" : "Flat 2D View"}</span>
        </button>
      </div>

      {/* Spatial 3D Stage */}
      <div
        ref={stageRef}
        onPointerDown={updatePointer}
        onPointerMove={updatePointer}
        onPointerUp={resetPointer}
        onPointerCancel={resetPointer}
        onPointerLeave={resetPointer}
        className="spatial-stage relative py-2"
      >
        <motion.div
          style={spatial3D ? { rotateX, rotateY } : { rotateX: 0, rotateY: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
          className="spatial-preserve relative rounded-2xl liquid-glass-elevated overflow-hidden p-4 sm:p-6 lg:p-7"
        >
          {/* Specular liquid-glass cursor highlight */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-2xl opacity-75"
            style={{ background: glareBg }}
          />

          {/* Subtle ambient depth glows inside glass plane */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#E32636]/18 blur-3xl animate-ambient-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-white/[0.06] blur-3xl animate-ambient-drift-alt"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left / Main Spatial Graph Deck */}
            <div className="lg:col-span-8 flex flex-col justify-between gap-5">
              {/* Top 4 KPI Glass Tiles floating on Z-layer 1 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 spatial-layer-1">
                {[
                  { k: "Active Members", v: "184", note: "Renewals tracked" },
                  { k: "Today Check-Ins", v: "47", note: "QR & desk logs" },
                  { k: "Month Revenue", v: "₹2,48,500", note: "Verified paid" },
                  { k: "Pending Dues", v: "₹18,200", note: "Follow-up ready" },
                ].map((s, idx) => (
                  <motion.div
                    key={s.k}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: "some" }}
                    transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={spatial3D ? { y: -3, transition: { duration: 0.16 } } : undefined}
                    whileTap={spatial3D ? { scale: 0.97, transition: { duration: 0.12 } } : undefined}
                    className="liquid-glass glass-sheen rounded-xl p-3 sm:p-3.5"
                  >
                    <div className="text-[11px] font-medium text-[#A1A1AA] truncate">{s.k}</div>
                    <div className="mt-1 sm:mt-1.5 font-mono-num text-base sm:text-xl font-semibold text-white">
                      {s.v}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#71717A] truncate">{s.note}</div>
                  </motion.div>
                ))}
              </div>

              {/* Active Spatial Graph Surface */}
              <div className="relative rounded-2xl liquid-glass p-4 sm:p-5 overflow-hidden min-h-[270px] flex flex-col justify-between">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {graphMode === "revenue"
                        ? "6-Month Collections vs Expenses"
                        : graphMode === "checkins"
                          ? "Peak Hour Check-In Flow"
                          : "Membership Plan Distribution"}
                    </div>
                    <div className="text-xs text-[#A1A1AA] mt-0.5">
                      Sample workspace data · INR · Move or touch to tilt
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[#A1A1AA]">
                    {graphMode === "revenue" ? (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#E32636]" />
                          Collections
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#71717A]" />
                          Expenses
                        </span>
                      </>
                    ) : graphMode === "checkins" ? (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#E32636]" />
                          Today
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#94A3B8]" />
                          30-day avg
                        </span>
                      </>
                    ) : (
                      <span className="font-mono-num text-white">184 active plans</span>
                    )}
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {graphMode === "revenue" ? (
                    <motion.div
                      key="revenue"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="relative flex-1 flex flex-col justify-end pt-4"
                    >
                      {/* Tilted perspective grid floor */}
                      <div
                        aria-hidden="true"
                        className="spatial-grid-floor pointer-events-none absolute inset-x-0 bottom-6 h-32 rounded-xl opacity-60 transition-transform duration-500"
                        style={
                          spatial3D
                            ? {
                                transform: "perspective(520px) rotateX(62deg) scale(1.04)",
                                transformOrigin: "bottom center",
                              }
                            : undefined
                        }
                      />

                      <div className="relative z-10 grid grid-cols-6 gap-1.5 sm:gap-3 lg:gap-4 items-end h-40 sm:h-44 px-0.5 sm:px-3">
                        {REVENUE_DATA.map((bar, idx) => {
                          const selected = idx === activeMonthIdx;
                          return (
                            <button
                              key={bar.month}
                              type="button"
                              onMouseEnter={() => setActiveMonthIdx(idx)}
                              onFocus={() => setActiveMonthIdx(idx)}
                              onClick={() => setActiveMonthIdx(idx)}
                              className="group flex flex-col items-center gap-2 h-full justify-end cursor-pointer focus-visible:outline-none"
                              aria-label={`${bar.month}: collections ${formatINR(bar.rev)}, expenses ${formatINR(bar.exp)}`}
                            >
                              <div className="w-full max-w-[64px] flex items-end justify-center gap-1 sm:gap-1.5 h-32 sm:h-36">
                                <motion.div
                                  initial={{ scaleY: 0 }}
                                  animate={{
                                    scaleY: 1,
                                    filter: selected ? "brightness(1.18)" : "brightness(0.92)",
                                    y: selected && spatial3D ? -4 : 0,
                                  }}
                                  transition={{
                                    scaleY: { duration: 0.6, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] },
                                    y: { duration: 0.2 },
                                  }}
                                  style={{
                                    height: `${bar.revPct}%`,
                                    transformOrigin: "bottom",
                                  }}
                                  className="spatial-bar spatial-bar-rev w-1/2"
                                />
                                <motion.div
                                  initial={{ scaleY: 0 }}
                                  animate={{
                                    scaleY: 1,
                                    opacity: selected ? 1 : 0.78,
                                    y: selected && spatial3D ? -2 : 0,
                                  }}
                                  transition={{
                                    scaleY: { duration: 0.55, delay: 0.04 + idx * 0.05, ease: [0.16, 1, 0.3, 1] },
                                    y: { duration: 0.2 },
                                  }}
                                  style={{
                                    height: `${bar.expPct}%`,
                                    transformOrigin: "bottom",
                                  }}
                                  className="spatial-bar spatial-bar-exp w-1/2"
                                />
                              </div>
                              <span
                                className={`text-xs font-medium transition-colors ${
                                  selected ? "text-white font-semibold" : "text-[#71717A] group-hover:text-white"
                                }`}
                              >
                                {bar.month}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Live focus readout row */}
                      <div className="relative z-10 mt-4 pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#D4D4D8] font-medium">
                          {activeMonth.month} snapshot
                        </span>
                        <div className="flex flex-wrap items-center gap-4 font-mono-num">
                          <span className="text-[#F87171]">In {formatINR(activeMonth.rev)}</span>
                          <span className="text-[#A1A1AA]">Out {formatINR(activeMonth.exp)}</span>
                          <span className="text-white font-semibold">Net {formatINR(activeNet)}</span>
                        </div>
                      </div>
                    </motion.div>
                  ) : null}

                  {graphMode === "checkins" ? (
                    <motion.div
                      key="checkins"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="flex-1 flex flex-col justify-between"
                    >
                      <div className="h-48 w-full min-w-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={CHECKIN_DATA} margin={{ top: 10, right: 10, left: -24, bottom: 0 }}>
                            <defs>
                              <linearGradient id="spatialCheckinGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#E32636" stopOpacity={0.55} />
                                <stop offset="95%" stopColor="#E32636" stopOpacity={0.02} />
                              </linearGradient>
                              <linearGradient id="spatialAvgGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#94A3B8" stopOpacity={0.3} />
                                <stop offset="95%" stopColor="#94A3B8" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                            <XAxis dataKey="slot" stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                            <YAxis stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "rgba(18,18,22,0.88)",
                                borderColor: "rgba(255,255,255,0.14)",
                                borderRadius: "12px",
                                backdropFilter: "blur(14px)",
                                color: "#FFFFFF",
                                fontSize: "12px",
                              }}
                              itemStyle={{ color: "#FFFFFF" }}
                            />
                            <Area
                              type="monotone"
                              dataKey="avg"
                              name="30-day average"
                              stroke="#94A3B8"
                              strokeWidth={2}
                              fill="url(#spatialAvgGrad)"
                            />
                            <Area
                              type="monotone"
                              dataKey="count"
                              name="Check-ins"
                              stroke="#E32636"
                              strokeWidth={3}
                              fill="url(#spatialCheckinGrad)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-900/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A1A1AA]">
                        <span>Peak evening rush: 6 PM – 8 PM</span>
                        <span className="font-mono-num text-white">Peak 68 scans / hour</span>
                      </div>
                    </motion.div>
                  ) : null}

                  {graphMode === "plans" ? (
                    <motion.div
                      key="plans"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center"
                    >
                      <div
                        className="h-48 w-full min-w-0 transition-transform duration-500"
                        style={
                          spatial3D
                            ? { transform: "perspective(650px) rotateX(18deg) translateZ(16px)" }
                            : undefined
                        }
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={PLAN_SPLIT}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={52}
                              outerRadius={80}
                              paddingAngle={4}
                              onMouseEnter={(_, idx) => setActivePlanIdx(idx)}
                            >
                              {PLAN_SPLIT.map((entry, idx) => (
                                <Cell
                                  key={entry.name}
                                  fill={entry.color}
                                  opacity={activePlanIdx === idx ? 1 : 0.72}
                                  stroke="rgba(255,255,255,0.22)"
                                  strokeWidth={activePlanIdx === idx ? 2 : 1}
                                />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "rgba(18,18,22,0.9)",
                                borderColor: "rgba(255,255,255,0.16)",
                                borderRadius: "12px",
                                color: "#FFFFFF",
                                fontSize: "12px",
                              }}
                              itemStyle={{ color: "#FFFFFF" }}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-2">
                        {PLAN_SPLIT.map((p, idx) => {
                          const selected = idx === activePlanIdx;
                          return (
                            <button
                              key={p.name}
                              type="button"
                              onMouseEnter={() => setActivePlanIdx(idx)}
                              onClick={() => setActivePlanIdx(idx)}
                              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs transition-all cursor-pointer ${
                                selected
                                  ? "liquid-glass border-[#E32636]/40 text-white"
                                  : "bg-slate-900/[0.04] dark:bg-white/[0.03] hover:bg-slate-900/[0.07] dark:hover:bg-white/[0.06] text-[#A1A1AA]"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2.5 font-medium">
                                <span className="h-2.5 w-2.5 rounded-xs shrink-0" style={{ backgroundColor: p.color }} />
                                {p.name}
                              </span>
                              <span className="font-mono-num text-white">
                                {p.value} · {p.share}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            </div>

            {/* Right Floating Spatial Card */}
            <div className="lg:col-span-4 flex flex-col justify-between gap-4 spatial-layer-2">
              <div className="liquid-glass rounded-2xl p-5 flex-1 flex flex-col justify-between gap-5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span className="text-sm font-semibold text-white">Retention Follow-Ups</span>
                    <TrendingUp className="h-4 w-4 text-[#E32636]" />
                  </div>
                  <div className="divide-y divide-slate-900/10 dark:divide-white/10">
                    {[
                      { n: "Sample Member A", r: "Expires in 3 days", t: "text-[#FBBF24]" },
                      { n: "Sample Member B", r: "Balance due · ₹1,500", t: "text-[#F87171]" },
                      { n: "Sample Member C", r: "12 days since check-in", t: "text-[#38BDF8]" },
                    ].map((row) => (
                      <div key={row.n} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{row.n}</div>
                          <div className={`text-xs mt-0.5 ${row.t}`}>{row.r}</div>
                        </div>
                        <MessageSquare className="h-4 w-4 text-[#A1A1AA] shrink-0" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-900/10 dark:border-white/10">
                  <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
                    <span>Dec net margin</span>
                    <span className="font-mono-num text-[#4ADE80] font-semibold">+58.9%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 0.59 }}
                      viewport={{ once: true, amount: "some" }}
                      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                      style={{ transformOrigin: "left" }}
                      className="h-full w-full rounded-full bg-gradient-to-r from-[#E32636] to-[#F87171]"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
