import React, { useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { CalendarCheck, Printer, QrCode, RefreshCw, Search, Trash2, UserCheck } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select } from "@/src/components/ui/Primitives";
import { currentTimeShort, formatDate, todayISO, uid } from "@/src/lib/format";
import { apiRequest } from "@/src/lib/api";
import type { AttendanceEntry, GymState, Member, UserRole } from "@/src/types";

function parseHour(entry: AttendanceEntry): number {
  const raw = String(entry.time || entry.checkIn || "");
  const m = raw.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!m) {
    if (entry.createdAt) {
      const d = new Date(entry.createdAt);
      if (!Number.isNaN(d.getTime())) return d.getHours();
    }
    return 18;
  }
  let h = Number(m[1]);
  const ampm = (m[3] || "").toLowerCase();
  if (ampm === "pm" && h < 12) h += 12;
  if (ampm === "am" && h === 12) h = 0;
  return h;
}

export function AttendanceView({
  state,
  initialTab = "log",
  role,
  checkinTrigger,
  onSaveState,
  onToast,
  onOpenCounterQr,
}: {
  state: GymState;
  initialTab?: "log" | "qr";
  role: UserRole;
  checkinTrigger: number;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenCounterQr?: () => void;
}) {
  const today = todayISO();
  const [tab, setTab] = useState<"log" | "qr">(initialTab);
  const [modalOpen, setModalOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState(state.members[0]?.id || "");
  const [qrSvg, setQrSvg] = useState("");
  const [qrUrl, setQrUrl] = useState("");
  const [qrLoading, setQrLoading] = useState(false);

  const canManage = ["admin", "manager", "trainer", "frontdesk"].includes(role);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (checkinTrigger > 0 && canManage) {
      setSelectedMemberId(state.members[0]?.id || "");
      setModalOpen(true);
    }
  }, [checkinTrigger, canManage, state.members]);

  const loadQr = async () => {
    setQrLoading(true);
    try {
      const svgText = await apiRequest<string>("/api/attendance-qr.svg");
      setQrSvg(svgText);
      setQrUrl(`${window.location.origin}/?checkin=1`);
    } catch {
      setQrSvg("");
    } finally {
      setQrLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "qr") loadQr();
  }, [tab]);

  const todayCount = state.attendance.filter((a) => a.date === today).length;
  const monthPrefix = today.slice(0, 7);
  const monthCount = state.attendance.filter((a) => (a.date || "").startsWith(monthPrefix)).length;

  const sortedLog = useMemo(
    () => [...state.attendance].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
    [state.attendance],
  );

  // Hourly distribution 6a..9p
  const hourlySeries = useMemo(() => {
    const buckets: { hour: number; label: string; count: number }[] = [];
    for (let h = 6; h <= 21; h++) {
      const label = h === 12 ? "12p" : h < 12 ? `${h}a` : `${h - 12}p`;
      buckets.push({ hour: h, label, count: 0 });
    }
    const todayEntries = state.attendance.filter((a) => a.date === today);
    const source = todayEntries.length > 0 ? todayEntries : state.attendance;
    for (const a of source) {
      const hr = parseHour(a);
      const b = buckets.find((x) => x.hour === hr);
      if (b) b.count += 1;
    }
    return buckets;
  }, [state.attendance, today]);

  const checkinMember = (member: Member, sourceLabel = "Desk") => {
    const duplicate = state.attendance.find((a) => a.memberId === member.id && a.date === today);
    if (duplicate) {
      onToast(`${member.name} is already checked in today (${duplicate.time}).`, "warn");
      return;
    }
    const nowTime = currentTimeShort();
    const entry: AttendanceEntry = {
      id: uid("att"),
      memberId: member.id,
      memberName: member.name,
      date: today,
      time: nowTime,
      checkIn: nowTime,
      source: sourceLabel,
      createdAt: new Date().toISOString(),
    };
    onSaveState({ ...state, attendance: [entry, ...state.attendance] }, `Checked in ${member.name} at desk`);
    onToast(`${member.name} checked in.`, "ok");
  };

  const quickMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    return state.members
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.phone || "").toLowerCase().includes(q) ||
          (m.memberCode || "").toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [state.members, quickQuery]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickMatches.length) {
      onToast("No member matched your search.", "warn");
      return;
    }
    checkinMember(quickMatches[0], "Quick desk");
    setQuickQuery("");
  };

  const handleManualCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.members.find((m) => m.id === selectedMemberId);
    if (!member) return;
    checkinMember(member, "Desk");
    setModalOpen(false);
  };

  const handleDeleteEntry = (entry: AttendanceEntry) => {
    onSaveState(
      { ...state, attendance: state.attendance.filter((a) => a.id !== entry.id) },
      `Removed attendance entry for ${entry.memberName}`,
    );
    onToast("Attendance entry removed.", "info");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex gap-2 p-1 rounded-xl neu-inset">
          <button
            type="button"
            onClick={() => setTab("log")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              tab === "log" ? "bg-[#E32636] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Attendance Log
          </button>
          <button
            type="button"
            onClick={() => setTab("qr")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              tab === "qr" ? "bg-[#E32636] text-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            QR Standee
          </button>
        </div>

        <div className="flex items-center gap-2">
          {onOpenCounterQr ? (
            <Button variant="secondary" size="sm" onClick={onOpenCounterQr}>
              <QrCode className="h-3.5 w-3.5" />
              Counter QR
            </Button>
          ) : null}
          {canManage ? (
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <UserCheck className="h-3.5 w-3.5" />
              Desk Check-In
            </Button>
          ) : null}
        </div>
      </div>

      {tab === "log" ? (
        <>
          {/* Quick check-in bar matching reference */}
          {canManage ? (
            <Card padding="p-4">
              <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="Search member or code, press Enter"
                    className="pl-10"
                  />
                  {quickMatches.length > 0 ? (
                    <div className="absolute left-0 right-0 top-full mt-1 z-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-xl overflow-hidden">
                      {quickMatches.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            checkinMember(m, "Quick desk");
                            setQuickQuery("");
                          }}
                          className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        >
                          <span className="font-medium text-[var(--text-primary)]">{m.name}</span>
                          <span className="text-xs text-[var(--text-muted)] font-mono-num">
                            {m.memberCode || m.phone}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <Button variant="primary" type="submit">
                  <UserCheck className="h-4 w-4" />
                  Check-in
                </Button>
                <div className="text-xs font-semibold text-[var(--text-secondary)] px-2 whitespace-nowrap">
                  Today: <span className="text-[var(--text-primary)] font-mono-num">{todayCount}</span> came
                </div>
              </form>
            </Card>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card padding="p-5">
              <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Today&apos;s Check-Ins</div>
              <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{todayCount}</div>
            </Card>
            <Card padding="p-5">
              <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">This Month</div>
              <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{monthCount}</div>
            </Card>
            <Card padding="p-5">
              <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">All-Time Records</div>
              <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{state.attendance.length}</div>
            </Card>
          </div>

          {/* Hourly bar chart 6a..9p */}
          <Card padding="p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Peak hours ({todayCount > 0 ? "today" : "all recorded visits"})
              </h3>
              <span className="text-xs text-[var(--text-muted)]">6 AM – 9 PM</span>
            </div>
            <div className="h-48 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlySeries} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} stroke="var(--text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-subtle)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Check-ins" fill="#E32636" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card padding="p-0" className="overflow-hidden">
            {sortedLog.length === 0 ? (
              <EmptyState
                icon={<CalendarCheck className="h-5 w-5" />}
                title="No attendance entries"
                description="Use Desk Check-In or share your QR Standee to start tracking daily visits."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="py-3.5 pl-5 pr-4 font-medium">Member</th>
                      <th className="py-3.5 pr-4 font-medium">Date</th>
                      <th className="py-3.5 pr-4 font-medium">Time</th>
                      <th className="py-3.5 pr-4 font-medium">Source</th>
                      <th className="py-3.5 pr-5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)]">
                    {sortedLog.slice(0, 120).map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 pl-5 pr-4 font-medium text-[var(--text-primary)]">{entry.memberName}</td>
                        <td className="py-3 pr-4 text-[var(--text-secondary)] tabular-nums">
                          {formatDate(entry.date, state.settings.dateFormat)}
                        </td>
                        <td className="py-3 pr-4 font-mono-num text-xs text-[var(--text-secondary)]">{entry.time}</td>
                        <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">{entry.source || "Desk"}</td>
                        <td className="py-3 pr-5 text-right">
                          {canManage ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry)}
                              title="Remove entry"
                              className="h-8 w-8 rounded-lg neu-ghost inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card elevated className="max-w-xl mx-auto text-center p-8 sm:p-10">
          <div className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
            {state.settings.name || "Black Demon Fitness"}
          </div>
          <p className="mt-1.5 text-sm uppercase tracking-[0.14em] text-[#E32636] font-semibold">
            Scan to Check In
          </p>

          <div className="mt-8 mx-auto w-64 h-64 rounded-3xl bg-white p-5 flex items-center justify-center shadow-2xl border border-slate-200">
            {qrLoading ? (
              <RefreshCw className="h-8 w-8 text-[#090909] animate-spin" />
            ) : qrSvg ? (
              <img
                src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`}
                alt="Gym QR check-in code"
                className="w-full h-full object-contain"
              />
            ) : (
              <QrCode className="h-24 w-24 text-[#090909]" />
            )}
          </div>

          <p className="mt-6 text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            Members scan this reception standee with their phone camera to open the authenticated self
            check-in portal. Duplicate check-ins on the same day are blocked automatically.
          </p>
          {qrUrl ? <div className="mt-3 font-mono-num text-[11px] text-[var(--text-muted)] break-all">{qrUrl}</div> : null}

          <div className="mt-8 flex flex-wrap justify-center gap-3 no-print">
            <Button variant="secondary" size="sm" onClick={loadQr}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh QR
            </Button>
            <Button variant="primary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print Standee
            </Button>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} title="Desk Check-In" subtitle="Record a member arrival with same-day duplicate guard." onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        {state.members.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">Add at least one active member before recording attendance.</p>
        ) : (
          <form onSubmit={handleManualCheckin} className="space-y-4">
            <div>
              <FieldLabel htmlFor="att-member">Select Member</FieldLabel>
              <Select id="att-member" value={selectedMemberId} onChange={(e) => setSelectedMemberId(e.target.value)}>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.phone})
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button variant="primary" type="submit">Confirm Check-In</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
