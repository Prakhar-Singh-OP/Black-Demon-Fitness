import React, { useMemo, useState } from "react";
import { CalendarCheck, CheckCircle2, Dumbbell, MinusCircle, Plus, Users } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select } from "@/src/components/ui/Primitives";
import { money, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState, Member, PaymentEntry, UserProfile } from "@/src/types";

function getTrainerNames(state: GymState): string[] {
  const names = new Set<string>();
  for (const s of (state.records.staff || []) as GenericRecord[]) {
    if (s.name) names.add(String(s.name));
  }
  for (const m of state.members) {
    if (m.trainer) names.add(m.trainer);
  }
  if (names.size === 0 && state.settings.owner) names.add(state.settings.owner);
  return Array.from(names);
}

export function MyClientsView({
  state,
  user,
  onSaveState,
  onToast,
}: {
  state: GymState;
  user: UserProfile;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const isTrainer = user.role === "trainer";
  const myClients = useMemo(
    () =>
      isTrainer
        ? state.members.filter((m) => (m.trainer || "").toLowerCase() === (user.name || "").toLowerCase())
        : state.members,
    [state.members, isTrainer, user.name],
  );

  const handleDeductPt = (m: Member) => {
    const left = Number(m.ptSessionsLeft || 0);
    if (left <= 0) {
      onToast("No PT sessions left for this member.", "warn");
      return;
    }
    const members = state.members.map((x) =>
      x.id === m.id ? { ...x, ptSessionsLeft: Math.max(0, left - 1) } : x,
    );
    const ptLog: GenericRecord = {
      id: uid("ptl"),
      memberId: m.id,
      memberName: m.name,
      trainer: m.trainer || user.name || "Trainer",
      sessions: 1,
      date: today,
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      {
        ...state,
        members,
        records: { ...state.records, ptLogs: [ptLog, ...((state.records.ptLogs || []) as GenericRecord[])] },
      },
      `Logged 1 PT session for ${m.name}`,
    );
    onToast(`1 PT session deducted for ${m.name}.`, "ok");
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--text-secondary)]">
        {isTrainer
          ? `Showing members assigned to ${user.name}.`
          : "All assigned clients across trainers. Use Trainers & PT to manage assignments and PT packs."}
      </p>

      {myClients.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Dumbbell className="h-5 w-5" />}
            title="No clients assigned yet"
            description="Assign members to trainers inside Trainers & PT to track sessions here."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {myClients.map((m) => (
            <Card key={m.id} padding="p-5" className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)]">{m.name}</h3>
                  <div className="text-xs text-[var(--text-muted)]">{m.plan} · {m.phone}</div>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/15 text-[#6366F1]">
                  {m.trainer || "Unassigned"}
                </span>
              </div>
              <div className="neu-inset p-3 flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">PT sessions left</span>
                <span className="font-mono-num font-bold text-[var(--text-primary)]">
                  {Number(m.ptSessionsLeft || 0)} / {Number(m.ptTotalSessions || 0)}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={Number(m.ptSessionsLeft || 0) <= 0}
                onClick={() => handleDeductPt(m)}
              >
                <MinusCircle className="h-3.5 w-3.5" />
                Log PT session (−1)
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function TrainersPtView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const monthName = new Date().toLocaleDateString("en-IN", { month: "long" });
  const trainers = useMemo(() => getTrainerNames(state), [state]);
  const ptLogs = useMemo(() => (state.records.ptLogs || []) as GenericRecord[], [state.records.ptLogs]);
  const staffAtt = useMemo(() => (state.records.staffAttendance || []) as GenericRecord[], [state.records.staffAttendance]);

  const [assignTrainer, setAssignTrainer] = useState<string | null>(null);
  const [assignMemberId, setAssignMemberId] = useState(state.members[0]?.id || "");
  const [ptSessions, setPtSessions] = useState(0);
  const [ptPrice, setPtPrice] = useState(0);
  const [ptMethod, setPtMethod] = useState("UPI");

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTrainer) return;
    const member = state.members.find((m) => m.id === assignMemberId);
    if (!member) return;
    const addSessions = Math.max(0, Math.floor(Number(ptSessions || 0)));
    const price = Math.max(0, Number(ptPrice || 0));

    const members = state.members.map((m) =>
      m.id === member.id
        ? {
            ...m,
            trainer: assignTrainer,
            ptSessionsLeft: Number(m.ptSessionsLeft || 0) + addSessions,
            ptTotalSessions: Number(m.ptTotalSessions || 0) + addSessions,
          }
        : m,
    );

    let payments = state.payments;
    let settings = state.settings;
    if (price > 0) {
      const invNum = `${settings.invoicePrefix || "BDF"}-${settings.nextInvoiceNumber || 1001}`;
      settings = { ...settings, nextInvoiceNumber: (settings.nextInvoiceNumber || 1001) + 1 };
      const pay: PaymentEntry = {
        id: uid("pay"),
        invoiceNumber: invNum,
        memberId: member.id,
        memberName: member.name,
        amount: price,
        method: ptMethod,
        status: "Paid",
        incomeType: "PT",
        date: today,
        plan: `PT Pack (${addSessions} sessions · ${assignTrainer})`,
        createdAt: new Date().toISOString(),
      };
      payments = [pay, ...payments];
    }

    onSaveState(
      { ...state, settings, members, payments },
      `Assigned ${member.name} to ${assignTrainer}${addSessions > 0 ? ` (+${addSessions} PT sessions)` : ""}`,
    );
    setAssignTrainer(null);
    setPtSessions(0);
    setPtPrice(0);
    onToast(`Assigned ${member.name} to ${assignTrainer}.`, "ok");
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--text-secondary)]">
        PT sessions and attendance are for <strong className="text-[var(--text-primary)]">{monthName}</strong>. Give members to a trainer here to track active clients and personal training revenue.
      </p>

      <div className="space-y-3">
        {trainers.map((tName) => {
          const clients = state.members.filter((m) => (m.trainer || "") === tName);
          const ptActive = clients.filter((m) => Number(m.ptSessionsLeft || 0) > 0).length;
          const sessionsLeft = clients.reduce((s, m) => s + Number(m.ptSessionsLeft || 0), 0);
          const ptGivenMonth = ptLogs
            .filter((l) => String(l.trainer || "") === tName && String(l.date || "").startsWith(monthPrefix))
            .reduce((s, l) => s + Number(l.sessions || 1), 0);
          const daysPresent = staffAtt.filter(
            (a) =>
              String(a.staffName || "") === tName &&
              String(a.date || "").startsWith(monthPrefix) &&
              ["P", "½"].includes(String(a.status || "")),
          ).length;

          return (
            <Card key={tName} padding="p-5" className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">{tName}</h3>
                <div className="mt-2 flex flex-wrap gap-2 text-xs font-medium">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/10 text-[#6366F1]">
                    <Users className="h-3.5 w-3.5" /> {clients.length} clients
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-500/10 text-[#9333EA]">
                    <Dumbbell className="h-3.5 w-3.5" /> {ptActive} PT · {sessionsLeft} sessions left
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-green-500/10 text-[#16A34A]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {ptGivenMonth} PT given in {monthName}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                    <CalendarCheck className="h-3.5 w-3.5" /> {daysPresent} days present
                  </span>
                </div>
              </div>
              {state.members.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAssignTrainer(tName);
                    setAssignMemberId(state.members[0]?.id || "");
                    setPtSessions(0);
                    setPtPrice(0);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Assign / Sell PT
                </Button>
              ) : null}
            </Card>
          );
        })}
      </div>

      <Modal
        open={Boolean(assignTrainer)}
        title={`Assign client to ${assignTrainer || ""}`}
        subtitle="Optionally sell a PT session pack at the same time."
        onClose={() => setAssignTrainer(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tr-mem">Member</FieldLabel>
            <Select id="tr-mem" value={assignMemberId} onChange={(e) => setAssignMemberId(e.target.value)}>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.phone})</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="tr-sess" hint="Optional">Add PT Sessions</FieldLabel>
              <Input id="tr-sess" type="number" min={0} value={ptSessions} onChange={(e) => setPtSessions(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="tr-amt" hint="Creates invoice">PT Fee (₹)</FieldLabel>
              <Input id="tr-amt" type="number" min={0} value={ptPrice} onChange={(e) => setPtPrice(Number(e.target.value))} />
            </div>
          </div>
          {ptPrice > 0 ? (
            <div>
              <FieldLabel htmlFor="tr-meth">Payment Method</FieldLabel>
              <Select id="tr-meth" value={ptMethod} onChange={(e) => setPtMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
              </Select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAssignTrainer(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Assignment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
