import React, { useState } from "react";
import { Plus, Trash2, UserPlus, MessageSquare, FileText, FolderOpen } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select, Textarea } from "@/src/components/ui/Primitives";
import { addMonths, money, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GenericRecordModule, GymState, Member } from "@/src/types";

interface FieldSpec {
  key: string;
  label: string;
  type: "text" | "number" | "date" | "select" | "textarea";
  options?: string[];
  required?: boolean;
  placeholder?: string;
}

interface ModuleConfig {
  title: string;
  description: string;
  addLabel: string;
  fields: FieldSpec[];
  columns: { key: string; label: string; format?: "money" }[];
}

const MODULE_CONFIGS: Partial<Record<GenericRecordModule, ModuleConfig>> = {
  plans: {
    title: "Membership Plans & Services",
    description: "Configure standard durations and fees available during member registration and renewal.",
    addLabel: "Add Plan",
    fields: [
      { key: "name", label: "Plan Name", type: "text", required: true, placeholder: "e.g. Quarterly Strength" },
      { key: "durationMonths", label: "Duration (Months)", type: "number", required: true },
      { key: "fee", label: "Fee (INR)", type: "number", required: true },
      { key: "description", label: "Description", type: "textarea" },
    ],
    columns: [
      { key: "name", label: "Plan" },
      { key: "durationMonths", label: "Months" },
      { key: "fee", label: "Fee", format: "money" },
      { key: "description", label: "Details" },
    ],
  },
  expenses: {
    title: "Gym Expenses",
    description: "Track rent, utilities, salaries, equipment maintenance, and supplies.",
    addLabel: "Log Expense",
    fields: [
      { key: "title", label: "Expense Title", type: "text", required: true, placeholder: "e.g. Electricity Bill" },
      { key: "category", label: "Category", type: "select", options: ["Rent", "Utilities", "Salaries", "Maintenance", "Marketing", "Supplies", "Other"] },
      { key: "amount", label: "Amount (INR)", type: "number", required: true },
      { key: "date", label: "Date", type: "date", required: true },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    columns: [
      { key: "title", label: "Title" },
      { key: "category", label: "Category" },
      { key: "date", label: "Date" },
      { key: "amount", label: "Amount", format: "money" },
    ],
  },
  enquiries: {
    title: "Enquiries & Walk-Ins",
    description: "Track prospective leads and convert walk-ins directly into active members.",
    addLabel: "Add Enquiry",
    fields: [
      { key: "name", label: "Lead Name", type: "text", required: true },
      { key: "phone", label: "Phone / WhatsApp", type: "text", required: true },
      { key: "source", label: "Source", type: "select", options: ["Walk-In", "Instagram", "WhatsApp", "Referral", "Website", "Phone"] },
      { key: "status", label: "Status", type: "select", options: ["New", "Follow-Up", "Trial Scheduled", "Converted", "Closed"] },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    columns: [
      { key: "name", label: "Name" },
      { key: "phone", label: "Phone" },
      { key: "source", label: "Source" },
      { key: "status", label: "Status" },
    ],
  },
  referrals: {
    title: "Referrals",
    description: "Track member referral rewards and incentives.",
    addLabel: "Add Referral",
    fields: [
      { key: "referrer", label: "Referring Member", type: "text", required: true },
      { key: "referred", label: "New Lead / Member", type: "text", required: true },
      { key: "reward", label: "Reward", type: "text", placeholder: "e.g. 15 free days" },
      { key: "status", label: "Status", type: "select", options: ["Pending", "Awarded", "Expired"] },
    ],
    columns: [
      { key: "referrer", label: "Referrer" },
      { key: "referred", label: "Referred" },
      { key: "reward", label: "Reward" },
      { key: "status", label: "Status" },
    ],
  },
  branches: {
    title: "Branches",
    description: "Manage studio locations and branch contacts.",
    addLabel: "Add Branch",
    fields: [
      { key: "name", label: "Branch Name", type: "text", required: true },
      { key: "address", label: "Address", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "manager", label: "Branch Manager", type: "text" },
    ],
    columns: [
      { key: "name", label: "Branch" },
      { key: "manager", label: "Manager" },
      { key: "phone", label: "Phone" },
      { key: "address", label: "Address" },
    ],
  },
  staff: {
    title: "Staff Roster",
    description: "Directory of coaches, front-desk staff, and managers.",
    addLabel: "Add Staff Entry",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "role", label: "Position", type: "text", required: true, placeholder: "e.g. Head Trainer" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "shift", label: "Shift", type: "select", options: ["Morning", "Evening", "Full Day", "Flexible"] },
    ],
    columns: [
      { key: "name", label: "Name" },
      { key: "role", label: "Position" },
      { key: "phone", label: "Phone" },
      { key: "shift", label: "Shift" },
    ],
  },
  templates: {
    title: "Quick Message Templates",
    description: "Reusable WhatsApp/SMS copy for renewal, dues, and welcome outreach.",
    addLabel: "New Template",
    fields: [
      { key: "name", label: "Template Title", type: "text", required: true },
      { key: "category", label: "Category", type: "select", options: ["Renewal", "Payment", "Welcome", "Offer", "Announcement"] },
      { key: "body", label: "Message Text", type: "textarea", required: true },
    ],
    columns: [
      { key: "name", label: "Title" },
      { key: "category", label: "Category" },
      { key: "body", label: "Preview" },
    ],
  },
  reminders: {
    title: "Renewal & Due Rules",
    description: "Internal reminder notes and scheduled desk follow-ups.",
    addLabel: "Add Reminder",
    fields: [
      { key: "title", label: "Reminder Title", type: "text", required: true },
      { key: "dueDate", label: "Target Date", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["Open", "Done"] },
      { key: "notes", label: "Details", type: "textarea" },
    ],
    columns: [
      { key: "title", label: "Title" },
      { key: "dueDate", label: "Target Date" },
      { key: "status", label: "Status" },
    ],
  },
  bulkMessages: {
    title: "Consent-Gated Bulk Drafts",
    description: "Save reusable broadcast drafts. For live Meta Cloud API campaigns, use WhatsApp Center.",
    addLabel: "Create Draft",
    fields: [
      { key: "title", label: "Campaign Title", type: "text", required: true },
      { key: "audience", label: "Audience", type: "select", options: ["Opted-in Active", "Expiring Soon", "Pending Dues", "All Opted-In"] },
      { key: "body", label: "Draft Message", type: "textarea", required: true },
    ],
    columns: [
      { key: "title", label: "Draft" },
      { key: "audience", label: "Audience" },
      { key: "body", label: "Preview" },
    ],
  },
  messageHistory: {
    title: "Legacy Message Log",
    description: "Manual message logs saved inside the gym workspace.",
    addLabel: "Log Message",
    fields: [
      { key: "recipient", label: "Recipient", type: "text", required: true },
      { key: "channel", label: "Channel", type: "select", options: ["WhatsApp Draft", "Phone Call", "SMS", "Email"] },
      { key: "date", label: "Date", type: "date" },
      { key: "body", label: "Summary", type: "textarea" },
    ],
    columns: [
      { key: "recipient", label: "Recipient" },
      { key: "channel", label: "Channel" },
      { key: "date", label: "Date" },
      { key: "body", label: "Summary" },
    ],
  },
  feedback: {
    title: "Member Feedback",
    description: "Log member suggestions, equipment requests, and satisfaction notes.",
    addLabel: "Record Feedback",
    fields: [
      { key: "member", label: "Member Name", type: "text", required: true },
      { key: "topic", label: "Topic", type: "select", options: ["Equipment", "Cleanliness", "Trainers", "Timings", "Billing", "Other"] },
      { key: "status", label: "Status", type: "select", options: ["Open", "Reviewed", "Resolved"] },
      { key: "notes", label: "Feedback", type: "textarea", required: true },
    ],
    columns: [
      { key: "member", label: "Member" },
      { key: "topic", label: "Topic" },
      { key: "status", label: "Status" },
      { key: "notes", label: "Summary" },
    ],
  },
  announcements: {
    title: "Announcements",
    description: "Notices shown inside the Member Portal.",
    addLabel: "Post Notice",
    fields: [
      { key: "title", label: "Headline", type: "text", required: true },
      { key: "date", label: "Date", type: "date" },
      { key: "body", label: "Message", type: "textarea", required: true },
    ],
    columns: [
      { key: "title", label: "Headline" },
      { key: "date", label: "Date" },
      { key: "body", label: "Message" },
    ],
  },
  support: {
    title: "Support Notes & Tickets",
    description: "Internal checklist of operational and software support requests.",
    addLabel: "New Ticket",
    fields: [
      { key: "title", label: "Issue Summary", type: "text", required: true },
      { key: "priority", label: "Priority", type: "select", options: ["Low", "Normal", "High"] },
      { key: "status", label: "Status", type: "select", options: ["Open", "In Progress", "Resolved"] },
      { key: "notes", label: "Details", type: "textarea" },
    ],
    columns: [
      { key: "title", label: "Issue" },
      { key: "priority", label: "Priority" },
      { key: "status", label: "Status" },
    ],
  },
};

export function GenericModuleView({
  moduleKey,
  state,
  onSaveState,
  onToast,
  onOpenWhatsAppPhone,
}: {
  moduleKey: GenericRecordModule;
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenWhatsAppPhone?: (phone: string, name: string, body: string) => void;
}) {
  const cfg = MODULE_CONFIGS[moduleKey] || {
    title: moduleKey,
    description: "Manage records in this module.",
    addLabel: "Add Record",
    fields: [{ key: "name", label: "Name", type: "text", required: true }],
    columns: [{ key: "name", label: "Name" }],
  };
  const rows = (state.records[moduleKey] || []) as GenericRecord[];
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string | number>>({});

  const openAdd = () => {
    const initial: Record<string, string | number> = {};
    for (const f of cfg.fields) {
      if (f.type === "date") initial[f.key] = todayISO();
      else if (f.type === "select" && f.options?.[0]) initial[f.key] = f.options[0];
      else if (f.type === "number") initial[f.key] = f.key === "durationMonths" ? 1 : 0;
      else initial[f.key] = "";
    }
    setDraft(initial);
    setModalOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const record: GenericRecord = {
      id: uid(moduleKey.slice(0, 4)),
      ...draft,
      createdAt: new Date().toISOString(),
    };
    const nextRecords = {
      ...state.records,
      [moduleKey]: [record, ...rows],
    };
    onSaveState({ ...state, records: nextRecords }, `Added ${cfg.title} entry`);
    setModalOpen(false);
    onToast(`${cfg.title} record saved.`, "ok");
  };

  const handleRemove = (id: string) => {
    const nextRecords = {
      ...state.records,
      [moduleKey]: rows.filter((r) => r.id !== id),
    };
    onSaveState({ ...state, records: nextRecords }, `Removed ${cfg.title} entry`);
    onToast("Entry removed.", "info");
  };

  const handleConvertEnquiry = (rec: GenericRecord) => {
    const today = todayISO();
    const defaultPlan = ((state.records.plans || [])[0] as { name?: string; durationMonths?: number; fee?: number } | undefined) || {
      name: "Monthly",
      durationMonths: 1,
      fee: 1500,
    };
    const member: Member = {
      id: uid("mem"),
      memberCode: `BDF${Math.floor(1000 + Math.random() * 9000)}`,
      name: String(rec.name || "New Member"),
      phone: String(rec.phone || ""),
      plan: String(defaultPlan.name || "Monthly"),
      durationMonths: Number(defaultPlan.durationMonths || 1),
      fee: Number(defaultPlan.fee || 1500),
      paid: 0,
      pending: Number(defaultPlan.fee || 1500),
      joinDate: today,
      startDate: today,
      endDate: addMonths(today, Number(defaultPlan.durationMonths || 1)),
      whatsappOptIn: false,
      notes: rec.notes ? `Converted from enquiry: ${String(rec.notes)}` : "Converted from enquiry",
      createdAt: new Date().toISOString(),
    };
    const updatedEnquiries = rows.map((r) => (r.id === rec.id ? { ...r, status: "Converted" } : r));
    onSaveState(
      {
        ...state,
        members: [member, ...state.members],
        records: { ...state.records, enquiries: updatedEnquiries },
      },
      `Converted enquiry ${member.name} to member`,
    );
    onToast(`${member.name} added to Members roster (mark payment & opt-in on profile).`, "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#A1A1AA] max-w-2xl">{cfg.description}</p>
        <Button variant="primary" size="sm" onClick={openAdd}>
          <Plus className="h-3.5 w-3.5" />
          {cfg.addLabel}
        </Button>
      </div>

      <Card padding="p-0" className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={moduleKey === "templates" ? <FileText className="h-5 w-5" /> : <FolderOpen className="h-5 w-5" />}
            title={`No ${cfg.title.toLowerCase()} yet`}
            description={cfg.description}
            action={
              <Button variant="secondary" size="sm" onClick={openAdd}>
                <Plus className="h-3.5 w-3.5" />
                {cfg.addLabel}
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#242424] bg-[#121212] text-left text-[11px] uppercase tracking-wider text-[#71717A]">
                  {cfg.columns.map((c) => (
                    <th key={c.key} className="py-3.5 px-5 font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th className="py-3.5 px-5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {rows.map((row) => (
                  <tr key={row.id}>
                    {cfg.columns.map((c) => {
                      const val = row[c.key];
                      return (
                        <td
                          key={c.key}
                          className={`py-3.5 px-5 ${
                            c.format === "money" ? "font-mono-num text-white" : "text-[#D4D4D8]"
                          } max-w-xs truncate`}
                        >
                          {c.format === "money" ? money(Number(val || 0)) : String(val ?? "—")}
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {moduleKey === "enquiries" && String(row.status || "") !== "Converted" ? (
                          <>
                            <button
                              type="button"
                              title="Convert to Member"
                              onClick={() => handleConvertEnquiry(row)}
                              className="h-8 px-2.5 rounded-lg neu-btn text-xs text-[#4ADE80] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Convert
                            </button>
                            {onOpenWhatsAppPhone && row.phone ? (
                              <button
                                type="button"
                                title="Message via WhatsApp Center"
                                onClick={() =>
                                  onOpenWhatsAppPhone(
                                    String(row.phone),
                                    String(row.name || ""),
                                    `Hi ${String(row.name || "")}, thank you for contacting ${state.settings.name || "Black Demon Fitness"}. Let us know when you'd like to schedule a tour!`,
                                  )
                                }
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                              >
                                <MessageSquare className="h-4 w-4" />
                              </button>
                            ) : null}
                          </>
                        ) : null}
                        <button
                          type="button"
                          title="Delete entry"
                          onClick={() => handleRemove(row.id)}
                          className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} title={cfg.addLabel} subtitle={cfg.title} onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleCreate} className="space-y-4">
          {cfg.fields.map((f) => (
            <div key={f.key}>
              <FieldLabel htmlFor={`fld-${f.key}`}>{f.label}</FieldLabel>
              {f.type === "select" ? (
                <Select
                  id={`fld-${f.key}`}
                  value={String(draft[f.key] ?? "")}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                >
                  {(f.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea
                  id={`fld-${f.key}`}
                  required={f.required}
                  value={String(draft[f.key] ?? "")}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [f.key]: e.target.value }))}
                />
              ) : (
                <Input
                  id={`fld-${f.key}`}
                  type={f.type}
                  required={f.required}
                  placeholder={f.placeholder}
                  value={String(draft[f.key] ?? "")}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value,
                    }))
                  }
                />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
