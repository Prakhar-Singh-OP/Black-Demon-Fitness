import { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { Download } from "lucide-react";
import { Button, Card, FieldLabel, Input } from "@/src/components/ui/Primitives";
import { csvCell, downloadFile, memberStatus, money, todayISO } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

const PIE_COLORS = ["#E32636", "#22C55E", "#F59E0B", "#38BDF8", "#71717A"];

function BreakdownCard({ title, rows, isMoney = true }: { title: string; rows: { label: string; value: number }[]; isMoney?: boolean }) {
  return (
    <Card padding="p-5">
      <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] py-2">No data</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between text-sm">
              <span className="text-[var(--text-secondary)] truncate pr-2">{r.label}</span>
              <span className="font-mono-num font-semibold text-[var(--text-primary)] shrink-0">
                {isMoney ? money(r.value) : r.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function ReportsView({ state }: { state: GymState }) {
  const today = todayISO();
  const now = new Date();
  const thisMonthStart = `${today.slice(0, 7)}-01`;
  const [fromDate, setFromDate] = useState(thisMonthStart);
  const [toDate, setToDate] = useState(today);

  const setPreset = (preset: "this-month" | "last-month" | "this-year") => {
    if (preset === "this-month") {
      setFromDate(thisMonthStart);
      setToDate(today);
    } else if (preset === "last-month") {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0);
      setFromDate(start.toISOString().slice(0, 10));
      setToDate(end.toISOString().slice(0, 10));
    } else {
      setFromDate(`${now.getFullYear()}-01-01`);
      setToDate(today);
    }
  };

  const inRange = (d?: string) => {
    const val = (d || "").slice(0, 10);
    if (fromDate && val < fromDate) return false;
    if (toDate && val > toDate) return false;
    return true;
  };

  const rangePayments = useMemo(
    () => state.payments.filter((p) => p.status.toLowerCase() === "paid" && inRange(p.date)),
    [state.payments, fromDate, toDate],
  );
  const rangeExpenses = useMemo(
    () => ((state.records.expenses || []) as GenericRecord[]).filter((e) => inRange(String(e.date || ""))),
    [state.records.expenses, fromDate, toDate],
  );

  const collection = rangePayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const expensesTotal = rangeExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const netProfit = collection - expensesTotal;

  const joinedCount = state.members.filter((m) => inRange(m.joinDate || m.startDate)).length;
  const leftCount = state.archivedMembers.filter((m) => inRange(m.archivedAt)).length;

  const methodRows = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rangePayments) {
      const k = p.method || "Other";
      map.set(k, (map.get(k) || 0) + Number(p.amount || 0));
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [rangePayments]);

  const incomeTypeRows = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rangePayments) {
      const k = p.incomeType || "Membership";
      map.set(k, (map.get(k) || 0) + Number(p.amount || 0));
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [rangePayments]);

  const ptRows = useMemo(() => {
    const logs = (state.records.ptLogs || []) as GenericRecord[];
    const map = new Map<string, number>();
    for (const l of logs) {
      if (!inRange(String(l.date || l.createdAt || ""))) continue;
      const trainer = String(l.trainer || "Unassigned");
      map.set(trainer, (map.get(trainer) || 0) + Number(l.sessions || 1));
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [state.records.ptLogs, fromDate, toDate]);

  const planSalesRows = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of rangePayments) {
      const k = p.plan || "General";
      map.set(k, (map.get(k) || 0) + Number(p.amount || 0));
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [rangePayments]);

  const notInterestedRows = useMemo(() => {
    const inqs = (state.records.enquiries || []) as GenericRecord[];
    const map = new Map<string, number>();
    for (const e of inqs) {
      if (String(e.status || "") !== "Not interested") continue;
      const r = String(e.reason || "No reason specified");
      map.set(r, (map.get(r) || 0) + 1);
    }
    return Array.from(map.entries()).map(([label, value]) => ({ label, value }));
  }, [state.records.enquiries]);

  const monthlySeries = useMemo(() => {
    const out: { month: string; revenue: number; expenses: number; net: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short" });
      const revenue = state.payments
        .filter((p) => p.status.toLowerCase() === "paid" && (p.date || "").startsWith(key))
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const expenses = (state.records.expenses || [])
        .filter((e) => String(e.date || "").startsWith(key))
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      out.push({ month: label, revenue, expenses, net: revenue - expenses });
    }
    return out;
  }, [state.payments, state.records.expenses]);

  const statusBreakdown = useMemo(() => {
    const counts: Record<string, number> = { Active: 0, Expiring: 0, Expired: 0, Frozen: 0 };
    for (const m of state.members) {
      const st = memberStatus(m, today);
      if (st in counts) counts[st] += 1;
    }
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .filter((x) => x.value > 0);
  }, [state.members, today]);

  const exportMembers = () => {
    const headers = ["Name", "Code", "Phone", "Email", "Plan", "Start Date", "End Date", "Fee", "Paid", "Pending", "WhatsApp Opt-In"];
    const rows = state.members.map((m) =>
      [m.name, m.memberCode || "", m.phone, m.email || "", m.plan, m.startDate, m.endDate, m.fee, m.paid, m.pending, m.whatsappOptIn ? "Yes" : "No"]
        .map(csvCell)
        .join(","),
    );
    downloadFile(`bdf-members-${today}.csv`, [headers.map(csvCell).join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  const exportPayments = () => {
    const headers = ["Invoice", "Member", "Date", "Plan", "Type", "Method", "Status", "Amount", "Note"];
    const rows = state.payments.map((p) =>
      [p.invoiceNumber || p.id, p.memberName, p.date, p.plan || "", p.incomeType || "Membership", p.method, p.status, p.amount, p.note || ""]
        .map(csvCell)
        .join(","),
    );
    downloadFile(`bdf-payments-${today}.csv`, [headers.map(csvCell).join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  const exportAttendance = () => {
    const headers = ["Member", "Date", "Time", "Source"];
    const rows = state.attendance.map((a) => [a.memberName, a.date, a.time, a.source || "Desk"].map(csvCell).join(","));
    downloadFile(`bdf-attendance-${today}.csv`, [headers.map(csvCell).join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  const exportExpenses = () => {
    const headers = ["Title", "Category", "Date", "Paid By", "Amount", "Note"];
    const rows = (state.records.expenses || []).map((e) =>
      [e.title || e.name || "", e.category || "", e.date || "", e.paidBy || "", e.amount || 0, e.notes || e.note || ""]
        .map(csvCell)
        .join(","),
    );
    downloadFile(`bdf-expenses-${today}.csv`, [headers.map(csvCell).join(","), ...rows].join("\n"), "text/csv;charset=utf-8");
  };

  return (
    <div className="space-y-6">
      {/* Top range controls + Excel/CSV export matching screenshot */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <FieldLabel htmlFor="rep-from">From</FieldLabel>
            <Input id="rep-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
          </div>
          <div>
            <FieldLabel htmlFor="rep-to">To</FieldLabel>
            <Input id="rep-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
          </div>
          <Button variant="secondary" size="sm" onClick={() => setPreset("this-month")}>This month</Button>
          <Button variant="secondary" size="sm" onClick={() => setPreset("last-month")}>Last month</Button>
          <Button variant="secondary" size="sm" onClick={() => setPreset("this-year")}>This year</Button>
        </div>
        <Button variant="primary" size="sm" onClick={exportPayments}>
          <Download className="h-4 w-4" />
          Excel / CSV
        </Button>
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="p-5">
          <div className="text-xs text-[var(--text-secondary)]">Collection</div>
          <div className="mt-2 font-mono-num text-3xl font-bold text-[#16A34A]">{money(collection)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs text-[var(--text-secondary)]">Expenses</div>
          <div className="mt-2 font-mono-num text-3xl font-bold text-[#DC2626]">{money(expensesTotal)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs text-[var(--text-secondary)]">Net Profit</div>
          <div className={`mt-2 font-mono-num text-3xl font-bold ${netProfit >= 0 ? "text-[var(--text-primary)]" : "text-[#DC2626]"}`}>
            {money(netProfit)}
          </div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs text-[var(--text-secondary)]">Members</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--text-primary)]">
            +{joinedCount} joined · −{leftCount} left
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {rangePayments.length} plans sold · {money(collection)}
          </div>
        </Card>
      </div>

      {/* Breakdown cards matching screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <BreakdownCard title="Payment method" rows={methodRows} />
        <BreakdownCard title="Income type" rows={incomeTypeRows} />
        <BreakdownCard title="PT sessions taken (by)" rows={ptRows} isMoney={false} />
        <BreakdownCard title="Plan sales" rows={planSalesRows} />
        <BreakdownCard title="Not interested reasons" rows={notInterestedRows} isMoney={false} />
        <Card padding="p-5" className="flex flex-col justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Additional CSV exports</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={exportMembers}>
              <Download className="h-3.5 w-3.5" /> Members
            </Button>
            <Button variant="secondary" size="sm" onClick={exportAttendance}>
              <Download className="h-3.5 w-3.5" /> Attendance
            </Button>
            <Button variant="secondary" size="sm" onClick={exportExpenses}>
              <Download className="h-3.5 w-3.5" /> Expenses
            </Button>
          </div>
        </Card>
      </div>

      {/* Existing 6-month trend & status mix */}
      <div className="liquid-glass-elevated rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] mb-5">
          6-Month Revenue &amp; Expense Trend
        </h2>
        <div className="h-72 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthlySeries} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#E32636" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#E32636" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="expFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#71717A" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#71717A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
              <XAxis dataKey="month" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)", borderRadius: "12px", fontSize: "12px" }}
                formatter={(v: unknown) => money(Number(v))}
              />
              <Area type="monotone" dataKey="revenue" name="Collections" stroke="#E32636" fill="url(#revFill)" strokeWidth={2.5} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#71717A" fill="url(#expFill)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="liquid-glass-elevated rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] mb-4">Membership Status Mix</h2>
        {statusBreakdown.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-8 text-center">No active roster members yet.</p>
        ) : (
          <div className="h-64 w-full min-w-0 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusBreakdown} dataKey="value" nameKey="name" innerRadius={56} outerRadius={86} paddingAngle={4}>
                  {statusBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)", borderRadius: "12px", fontSize: "12px" }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 pr-4 shrink-0 text-xs">
              {statusBreakdown.map((item, idx) => (
                <div key={item.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                  <span className="text-[var(--text-secondary)]">{item.name}</span>
                  <span className="font-mono-num text-[var(--text-primary)] font-semibold">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
