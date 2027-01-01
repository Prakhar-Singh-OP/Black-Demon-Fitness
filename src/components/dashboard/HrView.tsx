import React, { useMemo, useState } from "react";
import { CalendarCheck, Clock, Plus, Trash2, Wallet } from "lucide-react";
import { Button, Card, FieldLabel, Input, Modal } from "@/src/components/ui/Primitives";
import { money, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

type AttCode = "P" | "½" | "A" | "L" | "Off";
const CODES: AttCode[] = ["P", "½", "A", "L", "Off"];

export function HrView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const [tab, setTab] = useState<"attendance" | "shifts" | "salary">("attendance");
  const [attDate, setAttDate] = useState(today);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("06:00 AM");
  const [shiftEnd, setShiftEnd] = useState("02:00 PM");

  const staffList = useMemo(() => {
    const raw = (state.records.staff || []) as GenericRecord[];
    if (raw.length > 0) return raw;
    return [
      {
        id: "owner-default",
        name: state.settings.owner || "Owner",
        role: "Owner",
        salary: 0,
      } as GenericRecord,
    ];
  }, [state.records.staff, state.settings.owner]);

  const attRecords = useMemo(() => (state.records.staffAttendance || []) as GenericRecord[], [state.records.staffAttendance]);
  const shifts = useMemo(() => (state.records.staffShifts || []) as GenericRecord[], [state.records.staffShifts]);
  const salaries = useMemo(() => (state.records.staffSalaries || []) as GenericRecord[], [state.records.staffSalaries]);

  const getStatusFor = (staffId: string): AttCode | null => {
    const found = attRecords.find((r) => r.staffId === staffId && r.date === attDate);
    return found ? (found.status as AttCode) : null;
  };

  const counts = useMemo(() => {
    const c = { P: 0, "½": 0, A: 0, L: 0, Off: 0, unmarked: 0 };
    for (const s of staffList) {
      const st = getStatusFor(s.id);
      if (!st) c.unmarked += 1;
      else c[st] += 1;
    }
    return c;
  }, [staffList, attRecords, attDate]);

  const setStaffStatus = (s: GenericRecord, code: AttCode) => {
    const current = getStatusFor(s.id);
    const filtered = attRecords.filter((r) => !(r.staffId === s.id && r.date === attDate));
    const next =
      current === code
        ? filtered
        : [
            {
              id: uid("sa"),
              staffId: s.id,
              staffName: String(s.name || "Staff"),
              date: attDate,
              status: code,
              updatedAt: new Date().toISOString(),
            },
            ...filtered,
          ];
    onSaveState({ ...state, records: { ...state.records, staffAttendance: next } });
  };

  const markRemainingPresent = () => {
    const toAdd: GenericRecord[] = [];
    for (const s of staffList) {
      if (!getStatusFor(s.id)) {
        toAdd.push({
          id: uid("sa"),
          staffId: s.id,
          staffName: String(s.name || "Staff"),
          date: attDate,
          status: "P",
          updatedAt: new Date().toISOString(),
        });
      }
    }
    if (toAdd.length === 0) return;
    onSaveState(
      { ...state, records: { ...state.records, staffAttendance: [...toAdd, ...attRecords] } },
      `Marked ${toAdd.length} staff present on ${attDate}`,
    );
    onToast(`Marked ${toAdd.length} staff present.`, "ok");
  };

  const handleAddShift = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: GenericRecord = {
      id: uid("shf"),
      name: shiftName.trim(),
      start: shiftStart.trim(),
      end: shiftEnd.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveState({ ...state, records: { ...state.records, staffShifts: [...shifts, rec] } }, `Added shift ${String(rec.name)}`);
    setShiftOpen(false);
    setShiftName("");
    onToast("Shift added.", "ok");
  };

  const monthPrefix = attDate.slice(0, 7);
  const daysInMonth = new Date(Number(attDate.slice(0, 4)), Number(attDate.slice(5, 7)), 0).getDate() || 30;

  const markSalaryPaid = (s: GenericRecord, payable: number) => {
    const existing = salaries.find((x) => x.staffId === s.id && x.month === monthPrefix);
    if (existing) {
      onToast("Salary already marked paid for this month.", "info");
      return;
    }
    const rec: GenericRecord = {
      id: uid("sal"),
      staffId: s.id,
      staffName: String(s.name || "Staff"),
      month: monthPrefix,
      amount: payable,
      paidAt: today,
    };
    onSaveState(
      { ...state, records: { ...state.records, staffSalaries: [rec, ...salaries] } },
      `Marked salary paid for ${String(s.name)} (${money(payable)})`,
    );
    onToast(`Salary marked paid for ${String(s.name)}.`, "ok");
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--text-secondary)]">
        Track daily attendance, shifts, and monthly salary for all your staff.
      </p>

      {/* Top tabs matching screenshot */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("attendance")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === "attendance"
              ? "bg-[#E32636] text-white border-[#E32636]"
              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          <CalendarCheck className="h-3.5 w-3.5" /> Staff ({staffList.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("shifts")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === "shifts"
              ? "bg-[#E32636] text-white border-[#E32636]"
              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          <Clock className="h-3.5 w-3.5" /> Shifts ({shifts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("salary")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
            tab === "salary"
              ? "bg-[#E32636] text-white border-[#E32636]"
              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          <Wallet className="h-3.5 w-3.5" /> Salary
        </button>
      </div>

      {tab === "attendance" ? (
        <>
          <div className="flex flex-wrap items-center gap-2.5">
            <Input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="w-40" />
            <Button
              variant="primary"
              size="sm"
              disabled={counts.unmarked === 0}
              onClick={markRemainingPresent}
              className="!bg-[#16A34A] hover:!bg-[#15803D]"
            >
              Mark remaining {counts.unmarked} present
            </Button>
            <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Present: <strong className="text-[var(--text-primary)]">{counts.P}</strong>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Half day: <strong className="text-[var(--text-primary)]">{counts["½"]}</strong>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Absent: <strong className="text-[var(--text-primary)]">{counts.A}</strong>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Leave: <strong className="text-[var(--text-primary)]">{counts.L}</strong>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Week off: <strong className="text-[var(--text-primary)]">{counts.Off}</strong>
            </span>
            <span className="text-xs px-2.5 py-1 rounded-full bg-amber-500/15 text-[#D97706] font-medium">
              Not marked: {counts.unmarked}
            </span>
          </div>

          <Card padding="p-0" className="overflow-hidden">
            <div className="divide-y divide-[var(--border-divider)]">
              {staffList.map((s) => {
                const st = getStatusFor(s.id);
                return (
                  <div key={s.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm text-[var(--text-primary)]">{String(s.name || "Staff")}</div>
                      <div className="text-xs text-[var(--text-muted)]">{String(s.role || "Team member")}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {CODES.map((code) => {
                        const active = st === code;
                        const activeCls =
                          code === "P"
                            ? "bg-[#16A34A] text-white border-[#16A34A]"
                            : code === "A"
                              ? "bg-[#DC2626] text-white border-[#DC2626]"
                              : code === "½"
                                ? "bg-[#D97706] text-white border-[#D97706]"
                                : code === "Off"
                                  ? "bg-[#0284C7] text-white border-[#0284C7]"
                                  : "bg-[#64748B] text-white border-[#64748B]";
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setStaffStatus(s, code)}
                            className={`h-8 min-w-[36px] px-2.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                              active
                                ? activeCls
                                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
          <p className="text-xs text-[var(--text-muted)]">
            P = Present · ½ = Half day · A = Absent · L = Leave (unpaid) · Off = Week off (paid). Tap again to clear.
          </p>
        </>
      ) : null}

      {tab === "shifts" ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => setShiftOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Add shift
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shifts.map((sh) => (
              <Card key={sh.id} padding="p-5" className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)]">{String(sh.name || "Shift")}</h3>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                    {String(sh.start || "")} — {String(sh.end || "")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSaveState({ ...state, records: { ...state.records, staffShifts: shifts.filter((x) => x.id !== sh.id) } })
                  }
                  className="text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Card>
            ))}
            {shifts.length === 0 ? (
              <Card className="sm:col-span-2 lg:col-span-3">
                <p className="text-sm text-[var(--text-muted)] text-center py-6">No shifts configured yet.</p>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {tab === "salary" ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 pl-5 pr-3">Staff</th>
                  <th className="py-3 pr-3">Base Salary</th>
                  <th className="py-3 pr-3">Paid Days ({monthPrefix})</th>
                  <th className="py-3 pr-3">Payable</th>
                  <th className="py-3 pr-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {staffList.map((s) => {
                  const base = Number(s.salary || 0);
                  const monthAtt = attRecords.filter(
                    (a) => a.staffId === s.id && String(a.date || "").startsWith(monthPrefix),
                  );
                  const paidDays = monthAtt.reduce((sum, a) => {
                    if (a.status === "P" || a.status === "Off") return sum + 1;
                    if (a.status === "½") return sum + 0.5;
                    return sum;
                  }, 0);
                  const payable = base > 0 ? Math.round((base / daysInMonth) * paidDays) : 0;
                  const alreadyPaid = salaries.some((x) => x.staffId === s.id && x.month === monthPrefix);
                  return (
                    <tr key={s.id}>
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-medium text-[var(--text-primary)]">{String(s.name || "Staff")}</div>
                        <div className="text-xs text-[var(--text-muted)]">{String(s.role || "Team")}</div>
                      </td>
                      <td className="py-3 pr-3 font-mono-num text-[var(--text-secondary)]">{money(base)}</td>
                      <td className="py-3 pr-3 font-mono-num text-[var(--text-secondary)]">{paidDays} / {daysInMonth}</td>
                      <td className="py-3 pr-3 font-mono-num font-semibold text-[var(--text-primary)]">{money(payable)}</td>
                      <td className="py-3 pr-5 text-right">
                        {alreadyPaid ? (
                          <span className="text-xs font-semibold text-[#16A34A]">Paid</span>
                        ) : (
                          <Button variant="secondary" size="sm" onClick={() => markSalaryPaid(s, payable)}>
                            Mark paid
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Modal open={shiftOpen} title="Add shift" onClose={() => setShiftOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAddShift} className="space-y-4">
          <div>
            <FieldLabel htmlFor="shf-name">Shift Name</FieldLabel>
            <Input id="shf-name" required value={shiftName} onChange={(e) => setShiftName(e.target.value)} placeholder="Morning Shift" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="shf-s">Start</FieldLabel>
              <Input id="shf-s" value={shiftStart} onChange={(e) => setShiftStart(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="shf-e">End</FieldLabel>
              <Input id="shf-e" value={shiftEnd} onChange={(e) => setShiftEnd(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShiftOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Add Shift</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
