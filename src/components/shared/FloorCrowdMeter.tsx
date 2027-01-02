import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import { apiRequest } from "@/src/lib/api";
import type { FloorCrowdStatus } from "@/src/types";

function statusToneClasses(status: FloorCrowdStatus["status"]) {
  if (status === "Busy") {
    return {
      text: "text-[#F87171]",
      textLightAware: "text-[#DC2626] dark:text-[#F87171]",
      bar: "bg-[#E32636]",
      track: "bg-[#E32636]/20",
      hint: "Peak floor hours — expect busy racks.",
    };
  }
  if (status === "Moderate") {
    return {
      text: "text-[#FBBF24]",
      textLightAware: "text-[#D97706] dark:text-[#FBBF24]",
      bar: "bg-[#F59E0B]",
      track: "bg-[#F59E0B]/20",
      hint: "Comfortable energy — machines moving well.",
    };
  }
  return {
    text: "text-[#4ADE80]",
    textLightAware: "text-[#059669] dark:text-[#4ADE80]",
    bar: "bg-[#10B981]",
    track: "bg-[#10B981]/20",
    hint: "Open floor — great time for a focused session.",
  };
}

export function FloorCrowdMeter({
  variant = "card",
  authenticated = false,
  refreshKey,
}: {
  variant?: "glass" | "card";
  authenticated?: boolean;
  refreshKey?: number;
}) {
  const [data, setData] = useState<FloorCrowdStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      setError("");
      try {
        const endpoint = authenticated ? "/api/crowd-status" : "/api/public/crowd-status";
        const res = await apiRequest<FloorCrowdStatus>(endpoint);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load floor status.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authenticated],
  );

  useEffect(() => {
    load(false);
    const id = window.setInterval(() => load(false), 60_000);
    return () => window.clearInterval(id);
  }, [load, refreshKey]);

  const status = data?.status || "Quiet";
  const tone = statusToneClasses(status);
  const pct = data?.occupancyPct ?? 0;
  const maxBar = Math.max(
    1,
    ...(data?.hourly || []).flatMap((h) => [h.avg, h.today]),
  );
  const updatedLabel = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "";

  if (variant === "glass") {
    return (
      <div className="liquid-glass glass-sheen rounded-2xl p-4 sm:p-5 text-left">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
              <Activity className={`h-4 w-4 ${tone.text}`} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                Live Floor Crowd
              </div>
              {loading ? (
                <div className="h-6 w-28 rounded bg-white/10 mt-0.5 animate-pulse" />
              ) : error ? (
                <div className="text-sm font-medium text-[#D4D4D8]">Temporarily unavailable</div>
              ) : (
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className={`font-display text-2xl font-bold uppercase tracking-wide leading-none ${tone.text}`}>
                    {status}
                  </span>
                  <span className="text-xs font-mono-num text-[#D4D4D8]">
                    {pct}% full
                  </span>
                  {updatedLabel ? (
                    <span className="text-[11px] text-[#94A3B8] tabular-nums">
                      · Updated {updatedLabel}
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => load(true)}
              aria-label="Refresh floor status"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[#D4D4D8] cursor-pointer transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-medium text-white cursor-pointer transition-colors whitespace-nowrap"
            >
              <span>Peak hours</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Occupancy Bar */}
        {!loading && !error ? (
          <div className="mt-3.5 space-y-1.5">
            <div className={`h-1.5 w-full rounded-full overflow-hidden ${tone.track}`}>
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: Math.max(0.03, pct / 100) }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: "left" }}
                className={`h-full w-full rounded-full ${tone.bar}`}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
              <span>{tone.hint}</span>
              <span className="font-mono-num">
                Rolling {data?.windowMinutes ?? 75}m window · {data?.todayTotal ?? 0} visits today
              </span>
            </div>
          </div>
        ) : null}

        {/* Expandable Peak Hours Curve */}
        <AnimatePresence initial={false}>
          {expanded && data?.hourly ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="mt-4 pt-4 border-t border-white/12">
                <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mb-3">
                  <span>Typical 30-day average vs today</span>
                  <span className="font-mono-num">6 AM – 9 PM</span>
                </div>
                <div className="grid grid-cols-9 gap-1.5 sm:gap-2 items-end h-20">
                  {data.hourly.map((h) => {
                    const avgH = Math.max(6, Math.round((h.avg / maxBar) * 100));
                    const todayH = h.today > 0 ? Math.max(8, Math.round((h.today / maxBar) * 100)) : 0;
                    return (
                      <div key={h.hour} className="flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full flex items-end justify-center gap-0.5 h-14">
                          <div
                            title={`${h.label} typical avg: ${h.avg}`}
                            style={{ height: `${avgH}%` }}
                            className="w-1.5 sm:w-2 rounded-t bg-white/25"
                          />
                          {todayH > 0 ? (
                            <div
                              title={`${h.label} today: ${h.today}`}
                              style={{ height: `${todayH}%` }}
                              className="w-1.5 sm:w-2 rounded-t bg-[#E32636]"
                            />
                          ) : null}
                        </div>
                        <span className="text-[10px] font-mono-num text-[#94A3B8]">{h.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    );
  }

  // Standard Dual-Theme Card for Dashboard & Member Portal
  return (
    <div className="neu-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
            <Activity className={`h-4 w-4 ${tone.textLightAware}`} />
            <span>Live floor crowd</span>
          </div>
          {loading ? (
            <div className="h-8 w-28 rounded bg-[var(--bg-inset)] mt-2 animate-pulse" />
          ) : error ? (
            <div className="mt-2 text-xs text-[var(--text-muted)]">{error}</div>
          ) : (
            <div className="mt-1.5 flex items-baseline gap-2.5">
              <span className={`text-2xl font-bold tracking-tight ${tone.textLightAware}`}>{status}</span>
              <span className="font-mono-num text-sm font-semibold text-[var(--text-primary)]">{pct}%</span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          aria-label="Refresh floor status"
          className="h-9 w-9 inline-flex items-center justify-center rounded-xl neu-btn cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      {!loading && !error && data ? (
        <div className="mt-3 space-y-2.5">
          <div className={`h-2 w-full rounded-full overflow-hidden ${tone.track}`}>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: Math.max(0.03, pct / 100) }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: "left" }}
              className={`h-full w-full rounded-full ${tone.bar}`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
            <span>
              ~{data.activeCount} / {data.capacity} active ({data.windowMinutes}m)
            </span>
            <span>{data.todayTotal} check-ins today</span>
          </div>
          <div className="grid grid-cols-9 gap-1 items-end h-14 pt-2 border-t border-[var(--border-divider)]">
            {data.hourly.map((h) => {
              const avgH = Math.max(8, Math.round((h.avg / maxBar) * 100));
              const todayH = h.today > 0 ? Math.max(10, Math.round((h.today / maxBar) * 100)) : 0;
              return (
                <div key={h.hour} className="flex flex-col items-center gap-0.5 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-0.5 h-10">
                    <div
                      title={`${h.label} avg: ${h.avg}`}
                      style={{ height: `${avgH}%` }}
                      className="w-1.5 rounded-t bg-[var(--text-muted)]/30"
                    />
                    {todayH > 0 ? (
                      <div
                        title={`${h.label} today: ${h.today}`}
                        style={{ height: `${todayH}%` }}
                        className="w-1.5 rounded-t bg-[#E32636]"
                      />
                    ) : null}
                  </div>
                  <span className="text-[9px] font-mono-num text-[var(--text-muted)]">{h.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
