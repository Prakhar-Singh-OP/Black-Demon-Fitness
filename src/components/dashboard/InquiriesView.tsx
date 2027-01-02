import React, { useMemo, useState } from "react";
import { MessageSquare, Phone, Plus, Search, Trash2, UserCheck, UserPlus } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select, Textarea } from "@/src/components/ui/Primitives";
import { formatDate, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

type InquiryStatus = "New" | "Follow-up" | "Trial" | "Joined" | "Not interested";

const STATUS_LIST: InquiryStatus[] = ["New", "Follow-up", "Trial", "Joined", "Not interested"];

export function InquiriesView({
  state,
  onSaveState,
  onToast,
  onOpenWhatsAppPhone,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenWhatsAppPhone: (phone: string, name: string, body: string) => void;
}) {
  const today = todayISO();
  const [filter, setFilter] = useState<"All" | InquiryStatus>("All");
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GenericRecord | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [source, setSource] = useState("Walk-in");
  const [status, setStatus] = useState<InquiryStatus>("New");
  const [followUpDate, setFollowUpDate] = useState(today);
  const [planInterest, setPlanInterest] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const enquiries = useMemo(() => (state.records.enquiries || []) as GenericRecord[], [state.records.enquiries]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: enquiries.length };
    for (const st of STATUS_LIST) map[st] = 0;
    for (const e of enquiries) {
      const st = String(e.status || "New");
      map[st] = (map[st] || 0) + 1;
    }
    return map;
  }, [enquiries]);

  const openLeads = (counts["New"] || 0) + (counts["Follow-up"] || 0) + (counts["Trial"] || 0);
  const joinedCount = counts["Joined"] || 0;
  const conversion = enquiries.length > 0 ? Math.round((joinedCount / enquiries.length) * 100) : 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (filter !== "All" && String(e.status || "New") !== filter) return false;
      if (!q) return true;
      return (
        String(e.name || "").toLowerCase().includes(q) ||
        String(e.phone || "").toLowerCase().includes(q) ||
        String(e.source || "").toLowerCase().includes(q) ||
        String(e.notes || "").toLowerCase().includes(q)
      );
    });
  }, [enquiries, filter, query]);

  const openNew = () => {
    setEditing(null);
    setName("");
    setPhone("");
    setSource("Walk-in");
    setStatus("New");
    setFollowUpDate(today);
    setPlanInterest("");
    setReason("");
    setNotes("");
    setModalOpen(true);
  };

  const openEdit = (rec: GenericRecord) => {
    setEditing(rec);
    setName(String(rec.name || ""));
    setPhone(String(rec.phone || ""));
    setSource(String(rec.source || "Walk-in"));
    setStatus((rec.status as InquiryStatus) || "New");
    setFollowUpDate(String(rec.followUpDate || today));
    setPlanInterest(String(rec.planInterest || ""));
    setReason(String(rec.reason || ""));
    setNotes(String(rec.notes || ""));
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const record: GenericRecord = {
      id: editing?.id || uid("inq"),
      name: name.trim(),
      phone: phone.trim(),
      source,
      status,
      followUpDate,
      planInterest: planInterest.trim(),
      reason: status === "Not interested" ? reason.trim() : "",
      notes: notes.trim(),
      createdAt: (editing?.createdAt as string) || new Date().toISOString(),
    };
    const nextList = editing
      ? enquiries.map((x) => (x.id === editing.id ? record : x))
      : [record, ...enquiries];
    onSaveState(
      { ...state, records: { ...state.records, enquiries: nextList } },
      editing ? `Updated inquiry ${record.name}` : `Added inquiry ${record.name}`,
    );
    setModalOpen(false);
    onToast(editing ? "Inquiry updated." : "Inquiry saved.", "ok");
  };

  const handleStatusChange = (rec: GenericRecord, nextStatus: InquiryStatus) => {
    const nextList = enquiries.map((x) => (x.id === rec.id ? { ...x, status: nextStatus } : x));
    onSaveState(
      { ...state, records: { ...state.records, enquiries: nextList } },
      `Moved inquiry ${String(rec.name || "")} to ${nextStatus}`,
    );
    onToast(`Status updated to ${nextStatus}.`, "ok");
  };

  const handleDelete = (rec: GenericRecord) => {
    onSaveState(
      { ...state, records: { ...state.records, enquiries: enquiries.filter((x) => x.id !== rec.id) } },
      `Removed inquiry ${String(rec.name || "")}`,
    );
    onToast("Inquiry removed.", "info");
  };

  const handleConvertToMember = (rec: GenericRecord) => {
    const defaultPlan = ((state.records.plans || [])[0] as { name?: string; durationMonths?: number; fee?: number }) || {
      name: "Monthly",
      durationMonths: 1,
      fee: 1500,
    };
    const d = new Date(today);
    d.setMonth(d.getMonth() + Number(defaultPlan.durationMonths || 1));
    const endDate = d.toISOString().slice(0, 10);
    const newMember = {
      id: uid("mem"),
      memberCode: `BDF${Math.floor(1000 + Math.random() * 9000)}`,
      name: String(rec.name || "New Member"),
      phone: String(rec.phone || ""),
      plan: String(rec.planInterest || defaultPlan.name || "Monthly"),
      durationMonths: Number(defaultPlan.durationMonths || 1),
      fee: Number(defaultPlan.fee || 1500),
      paid: 0,
      pending: Number(defaultPlan.fee || 1500),
      joinDate: today,
      startDate: today,
      endDate,
      notes: String(rec.notes || "Converted from inquiry"),
      createdAt: new Date().toISOString(),
    };
    const nextList = enquiries.map((x) => (x.id === rec.id ? { ...x, status: "Joined" } : x));
    onSaveState(
      {
        ...state,
        members: [newMember, ...state.members],
        records: { ...state.records, enquiries: nextList },
      },
      `Converted inquiry ${newMember.name} to member`,
    );
    onToast(`${newMember.name} converted to active member roster.`, "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search leads..." className="pl-10" />
        </div>
        <Button variant="primary" onClick={openNew}>
          <Plus className="h-4 w-4" />
          New inquiry
        </Button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Total Inquiries</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{enquiries.length}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Open Leads</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#D97706]">{openLeads}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Joined</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#16A34A]">{joinedCount}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Conversion</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{conversion}%</div>
        </Card>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {(["New", "Follow-up", "Trial", "Joined", "Not interested", "All"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              filter === st
                ? "bg-[#E32636] text-white border-[#E32636]"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {st} ({counts[st] || 0})
          </button>
        ))}
      </div>

      <Card padding="p-0" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Phone className="h-5 w-5" />}
            title="No inquiries yet"
            description="Track walk-ins, Instagram DMs, phone calls, and free trials here."
            action={
              <Button variant="primary" size="sm" onClick={openNew}>
                <UserPlus className="h-4 w-4" />
                Add inquiry
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 pl-5 pr-3 font-medium">Lead</th>
                  <th className="py-3 pr-3 font-medium">Source</th>
                  <th className="py-3 pr-3 font-medium">Follow-up</th>
                  <th className="py-3 pr-3 font-medium">Status</th>
                  <th className="py-3 pr-5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {filtered.map((rec) => {
                  const st = (rec.status as InquiryStatus) || "New";
                  return (
                    <tr key={rec.id}>
                      <td className="py-3 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="text-left cursor-pointer hover:underline font-medium text-[var(--text-primary)]"
                        >
                          {String(rec.name || "Unnamed")}
                        </button>
                        <div className="text-xs text-[var(--text-muted)] font-mono-num">
                          {String(rec.phone || "No phone")}
                          {rec.planInterest ? ` · ${String(rec.planInterest)}` : ""}
                        </div>
                        {rec.reason ? (
                          <div className="text-[11px] text-[#DC2626]">Reason: {String(rec.reason)}</div>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[var(--text-secondary)]">{String(rec.source || "Walk-in")}</td>
                      <td className="py-3 pr-3 text-xs text-[var(--text-secondary)] tabular-nums">
                        {rec.followUpDate ? formatDate(String(rec.followUpDate), state.settings.dateFormat) : "—"}
                      </td>
                      <td className="py-3 pr-3">
                        <select
                          value={st}
                          onChange={(e) => handleStatusChange(rec, e.target.value as InquiryStatus)}
                          className="text-xs rounded-lg border border-[var(--border-subtle)] bg-transparent px-2 py-1 text-[var(--text-primary)]"
                        >
                          {STATUS_LIST.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          {rec.phone ? (
                            <button
                              type="button"
                              title="WhatsApp"
                              onClick={() =>
                                onOpenWhatsAppPhone(
                                  String(rec.phone),
                                  String(rec.name || "there"),
                                  `Hi ${String(rec.name || "")}, thanks for your interest in ${state.settings.name || "Black Demon Fitness"}! Let us know when you'd like to visit for a trial.`,
                                )
                              }
                              className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#16A34A] cursor-pointer"
                            >
                              <MessageSquare className="h-4 w-4" />
                            </button>
                          ) : null}
                          {st !== "Joined" ? (
                            <button
                              type="button"
                              title="Convert to Member"
                              onClick={() => handleConvertToMember(rec)}
                              className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] text-[11px] font-medium inline-flex items-center gap-1 text-[var(--text-primary)] hover:border-[#16A34A] cursor-pointer"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Join
                            </button>
                          ) : null}
                          <button
                            type="button"
                            title="Delete"
                            onClick={() => handleDelete(rec)}
                            className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} title={editing ? "Edit inquiry" : "New inquiry"} onClose={() => setModalOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="inq-name">Name</FieldLabel>
              <Input id="inq-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="inq-phone">Phone</FieldLabel>
              <Input id="inq-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="inq-source">Source</FieldLabel>
              <Select id="inq-source" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="Walk-in">Walk-in</option>
                <option value="Phone call">Phone call</option>
                <option value="Instagram">Instagram</option>
                <option value="Google Maps">Google Maps</option>
                <option value="Referral">Referral</option>
                <option value="Website">Website</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="inq-status">Status</FieldLabel>
              <Select id="inq-status" value={status} onChange={(e) => setStatus(e.target.value as InquiryStatus)}>
                {STATUS_LIST.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="inq-follow">Follow-up Date</FieldLabel>
              <Input id="inq-follow" type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="inq-plan" hint="Optional">Plan Interest</FieldLabel>
              <Input id="inq-plan" value={planInterest} onChange={(e) => setPlanInterest(e.target.value)} placeholder="Monthly / PT" />
            </div>
          </div>
          {status === "Not interested" ? (
            <div>
              <FieldLabel htmlFor="inq-reason">Reason not interested</FieldLabel>
              <Input id="inq-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Price, timing, distance..." />
            </div>
          ) : null}
          <div>
            <FieldLabel htmlFor="inq-notes" hint="Optional">Notes</FieldLabel>
            <Textarea id="inq-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[80px]" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">{editing ? "Save Inquiry" : "Add Inquiry"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
