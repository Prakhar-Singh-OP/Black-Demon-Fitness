import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Dumbbell, Plus, Trash2, Trophy } from "lucide-react";
import { Button, Card, FieldLabel, Input, Select } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { formatDate, todayISO } from "@/src/lib/format";
import type { GymState, ProgressLogEntry } from "@/src/types";

const PRESET_METRICS: Record<ProgressLogEntry["type"], { name: string; unit: string }[]> = {
  lift: [
    { name: "Bench Press", unit: "kg" },
    { name: "Back Squat", unit: "kg" },
    { name: "Deadlift", unit: "kg" },
    { name: "Overhead Press", unit: "kg" },
    { name: "Barbell Row", unit: "kg" },
  ],
  weight: [{ name: "Body Weight", unit: "kg" }],
  measurement: [
    { name: "Waist", unit: "in" },
    { name: "Chest", unit: "in" },
    { name: "Arms", unit: "in" },
    { name: "Thighs", unit: "in" },
    { name: "Body Fat", unit: "%" },
  ],
};

export function MemberProgressPanel({
  memberId,
  state,
  compact = false,
  onRefreshState,
  onToast,
}: {
  memberId: string;
  state: GymState;
  compact?: boolean;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const allLogs = useMemo(
    () =>
      ((state.records.progressLogs || []) as unknown as ProgressLogEntry[])
        .filter((l) => l.memberId === memberId)
        .sort((a, b) => `${b.date} ${b.createdAt}`.localeCompare(`${a.date} ${a.createdAt}`)),
    [state.records.progressLogs, memberId],
  );

  const [type, setType] = useState<ProgressLogEntry["type"]>("lift");
  const [metricName, setMetricName] = useState("Bench Press");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState("kg");
  const [reps, setReps] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const availableMetrics = useMemo(() => {
    const names = Array.from(new Set(allLogs.map((l) => l.metricName)));
    return names;
  }, [allLogs]);

  const [chartMetric, setChartMetric] = useState<string>("");
  const activeChartMetric = availableMetrics.includes(chartMetric)
    ? chartMetric
    : availableMetrics[0] || "";

  const chartData = useMemo(() => {
    if (!activeChartMetric) return [];
    return allLogs
      .filter((l) => l.metricName === activeChartMetric)
      .slice()
      .sort((a, b) => `${a.date} ${a.createdAt}`.localeCompare(`${b.date} ${b.createdAt}`))
      .map((l) => ({
        date: l.date.slice(5),
        value: Number(l.value),
        unit: l.unit,
      }));
  }, [allLogs, activeChartMetric]);

  const personalRecords = useMemo(() => {
    const best = new Map<string, ProgressLogEntry>();
    for (const entry of allLogs) {
      if (entry.type !== "lift") continue;
      const cur = best.get(entry.metricName);
      if (!cur || Number(entry.value) > Number(cur.value)) {
        best.set(entry.metricName, entry);
      }
    }
    return Array.from(best.values()).slice(0, 6);
  }, [allLogs]);

  const handleTypeChange = (next: ProgressLogEntry["type"]) => {
    setType(next);
    const first = PRESET_METRICS[next][0];
    setMetricName(first.name);
    setUnit(first.unit);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(value);
    if (!metricName.trim() || !Number.isFinite(num) || num <= 0) {
      onToast("Enter a metric name and a valid positive value.", "warn");
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ ok: boolean; isNewPR: boolean }>("/api/progress-logs", {
        method: "POST",
        body: {
          memberId,
          type,
          metricName: metricName.trim(),
          value: num,
          unit: unit.trim() || "kg",
          reps: type === "lift" && reps ? Number(reps) : null,
          date,
          note: note.trim(),
        },
      });
      setValue("");
      setReps("");
      setNote("");
      setChartMetric(metricName.trim());
      onToast(
        res.isNewPR ? `New personal record logged: ${metricName.trim()} ${num} ${unit}!` : "Progress entry saved.",
        "ok",
      );
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save progress entry.", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/progress-logs/${id}`, { method: "DELETE" });
      onToast("Entry removed.", "info");
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not delete entry.", "err");
    }
  };

  return (
    <div className="space-y-5">
      {/* Personal Records Summary Row */}
      {personalRecords.length > 0 ? (
        <div className={`grid ${compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 md:grid-cols-3 lg:grid-cols-6"} gap-3`}>
          {personalRecords.map((pr) => (
            <div key={pr.metricName} className="neu-inset p-3.5 rounded-xl">
              <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--text-muted)]">
                <span className="truncate">{pr.metricName}</span>
                <Trophy className="h-3 w-3 text-[#F59E0B] shrink-0" />
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[var(--text-primary)]">
                {pr.value} <span className="text-xs font-normal text-[var(--text-secondary)]">{pr.unit}</span>
              </div>
              <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                {pr.reps ? `${pr.reps} reps · ` : ""}{formatDate(pr.date, state.settings.dateFormat)}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Quick Log Form */}
      <Card padding={compact ? "p-4" : "p-5"}>
        <div className="flex items-center gap-2 mb-3.5">
          <Dumbbell className="h-4 w-4 text-[#E32636]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Log Progress or Personal Record</h3>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
            {(
              [
                { id: "lift", label: "Lift PR" },
                { id: "weight", label: "Body Weight" },
                { id: "measurement", label: "Measurements" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTypeChange(opt.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  type === opt.id
                    ? "bg-[#E32636] text-white keep-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="lg:col-span-2">
              <FieldLabel htmlFor={`prg-metric-${memberId}`}>Exercise / Metric</FieldLabel>
              <Input
                id={`prg-metric-${memberId}`}
                list={`prg-presets-${type}`}
                value={metricName}
                onChange={(e) => setMetricName(e.target.value)}
                placeholder="e.g. Bench Press"
                required
              />
              <datalist id={`prg-presets-${type}`}>
                {PRESET_METRICS[type].map((p) => (
                  <option key={p.name} value={p.name} />
                ))}
              </datalist>
            </div>
            <div>
              <FieldLabel htmlFor={`prg-val-${memberId}`}>Value ({unit})</FieldLabel>
              <Input
                id={`prg-val-${memberId}`}
                type="number"
                step="0.1"
                min="0.1"
                max="2000"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={type === "weight" ? "74.5" : "80"}
                required
              />
            </div>
            {type === "lift" ? (
              <div>
                <FieldLabel htmlFor={`prg-reps-${memberId}`} hint="Optional">Reps</FieldLabel>
                <Input
                  id={`prg-reps-${memberId}`}
                  type="number"
                  min="1"
                  max="500"
                  value={reps}
                  onChange={(e) => setReps(e.target.value)}
                  placeholder="5"
                />
              </div>
            ) : (
              <div>
                <FieldLabel htmlFor={`prg-unit-${memberId}`}>Unit</FieldLabel>
                <Select
                  id={`prg-unit-${memberId}`}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                >
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                  <option value="in">in</option>
                  <option value="cm">cm</option>
                  <option value="%">%</option>
                </Select>
              </div>
            )}
            <div>
              <FieldLabel htmlFor={`prg-date-${memberId}`}>Date</FieldLabel>
              <Input
                id={`prg-date-${memberId}`}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <FieldLabel htmlFor={`prg-note-${memberId}`} hint="Optional">Note</FieldLabel>
              <Input
                id={`prg-note-${memberId}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Clean form, paused reps, morning weigh-in..."
              />
            </div>
            <Button variant="primary" type="submit" disabled={saving} className="min-h-[42px] shrink-0">
              <Plus className="h-4 w-4" />
              {saving ? "Saving..." : "Log Entry"}
            </Button>
          </div>
        </form>
      </Card>

      {/* Trend Chart */}
      {chartData.length > 0 ? (
        <Card padding={compact ? "p-4" : "p-5"}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{activeChartMetric} Trend</h3>
              <p className="text-xs text-[var(--text-muted)]">
                {chartData.length} logged {chartData.length === 1 ? "entry" : "entries"} · {chartData[0].unit}
              </p>
            </div>
            {availableMetrics.length > 1 ? (
              <Select
                value={activeChartMetric}
                onChange={(e) => setChartMetric(e.target.value)}
                className="w-auto min-w-[160px]"
              >
                {availableMetrics.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </Select>
            ) : null}
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id={`prg-fill-${memberId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E32636" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#E32636" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                <XAxis dataKey="date" tick={{ fill: "#94A3B8", fontSize: 11 }} />
                <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} domain={["auto", "auto"]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "rgba(17,17,17,0.92)",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: "#FFFFFF",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke="#E32636"
                  strokeWidth={2}
                  fill={`url(#prg-fill-${memberId})`}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      ) : null}

      {/* History Table / Empty State */}
      <Card padding={compact ? "p-4" : "p-5"}>
        <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">Logged History</h3>
        {allLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            No progress or PR entries recorded yet. Log your first lift or body weight above to start tracking trends.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {allLogs.slice(0, compact ? 8 : 20).map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">
                    {entry.metricName}
                    {entry.reps ? <span className="text-xs text-[var(--text-muted)] ml-1.5">({entry.reps} reps)</span> : null}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] tabular-nums">
                    {formatDate(entry.date, state.settings.dateFormat)}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                    {entry.value} {entry.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    aria-label={`Delete ${entry.metricName} entry`}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
