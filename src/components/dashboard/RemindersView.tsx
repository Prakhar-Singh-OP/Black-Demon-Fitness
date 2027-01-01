import { useMemo, useState } from "react";
import { Bell, CheckCircle2, MessageSquare, Send, Settings2 } from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Textarea } from "@/src/components/ui/Primitives";
import { daysBetween, formatDate, memberStatus, money, todayISO, uid } from "@/src/lib/format";
import type { GymState, Member } from "@/src/types";

interface ReminderLogEntry {
  id: string;
  memberId?: string;
  memberName?: string;
  type?: string;
  sentAt?: string;
  date?: string;
  channel?: string;
  [key: string]: unknown;
}

export function RemindersView({
  state,
  onSaveState,
  onToast,
  onDraftWhatsApp,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onDraftWhatsApp: (member: Member, body: string) => void;
}) {
  const today = todayISO();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "expiring" | "expired" | "dues">("all");
  const [expiryDays, setExpiryDays] = useState(Number(state.settings.expiryReminderDays ?? 7));
  const [template, setTemplate] = useState(
    state.settings.reminderTemplate ||
      "Hi {name}, your {plan} membership at {gym} expires on {endDate}. Pending dues: {pending}. Reply to renew today!",
  );

  const logs = (state.records.reminderLogs || []) as ReminderLogEntry[];
  const sentTodayIds = useMemo(() => {
    const set = new Set<string>();
    for (const l of logs) {
      if ((l.date || String(l.sentAt || "").slice(0, 10)) === today && l.memberId) {
        set.add(l.memberId);
      }
    }
    return set;
  }, [logs, today]);

  const candidates = useMemo(() => {
    const windowDays = Number(state.settings.expiryReminderDays ?? 7);
    return state.members
      .map((m) => {
        const st = memberStatus(m, today);
        const daysLeft = m.endDate ? daysBetween(today, m.endDate) : null;
        const hasDues = Number(m.pending || 0) > 0;
        const isExpiring = daysLeft !== null && daysLeft >= 0 && daysLeft <= windowDays && !m.frozen;
        const isExpired = st === "Expired";
        if (!isExpiring && !isExpired && !hasDues) return null;
        const reason = isExpired
          ? `Expired ${daysLeft !== null ? Math.abs(daysLeft) : 0}d ago`
          : isExpiring
            ? daysLeft === 0
              ? "Expires today"
              : `Expires in ${daysLeft}d`
            : "Pending dues";
        const kind: "expired" | "expiring" | "dues" = isExpired
          ? "expired"
          : isExpiring
            ? "expiring"
            : "dues";
        return { member: m, daysLeft, hasDues, reason, kind };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
  }, [state.members, state.settings.expiryReminderDays, today]);

  const filtered = useMemo(() => {
    if (filter === "all") return candidates;
    if (filter === "dues") return candidates.filter((c) => c.hasDues);
    return candidates.filter((c) => c.kind === filter);
  }, [candidates, filter]);

  const optInCount = candidates.filter((c) => c.member.whatsappOptIn).length;
  const sentTodayCount = logs.filter((l) => (l.date || String(l.sentAt || "").slice(0, 10)) === today).length;

  const buildMessage = (m: Member) =>
    template
      .replace(/\{name\}/g, m.name)
      .replace(/\{plan\}/g, m.plan || "Gym")
      .replace(/\{gym\}/g, state.settings.name || "Black Demon Fitness")
      .replace(/\{endDate\}/g, formatDate(m.endDate, state.settings.dateFormat))
      .replace(/\{pending\}/g, money(m.pending || 0));

  const markSent = (m: Member, channel: string) => {
    const log: ReminderLogEntry = {
      id: uid("rem"),
      memberId: m.id,
      memberName: m.name,
      type: memberStatus(m, today),
      channel,
      date: today,
      sentAt: new Date().toISOString(),
    };
    const nextLogs = [log, ...logs].slice(0, 2000);
    onSaveState(
      {
        ...state,
        records: { ...state.records, reminderLogs: nextLogs },
      },
      `Logged ${channel} reminder for ${m.name}`,
    );
    onToast(`Marked reminder sent for ${m.name}.`, "ok");
  };

  const handleSaveRules = () => {
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          expiryReminderDays: Math.max(1, Math.min(60, Number(expiryDays || 7))),
          reminderTemplate: template.trim(),
        },
      },
      "Updated renewal reminder days & message template",
    );
    setSettingsOpen(false);
    onToast("Reminder rules saved.", "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[var(--text-secondary)]">
            Send expiry &amp; dues follow-ups before members drop off. Window: next{" "}
            <strong className="text-[var(--text-primary)]">{state.settings.expiryReminderDays ?? 7} days</strong>.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(true)}>
          <Settings2 className="h-4 w-4" />
          Days &amp; message
        </Button>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Due / Expiring</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">
            {candidates.length}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            {candidates.filter((c) => c.kind === "expired").length} expired ·{" "}
            {candidates.filter((c) => c.hasDues).length} with dues
          </div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Sent Today</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#16A34A]">{sentTodayCount}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">{logs.length} total logged</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">WhatsApp Opt-In</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{optInCount}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">of {candidates.length} due members</div>
        </Card>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: `All (${candidates.length})` },
            { key: "expiring", label: `Expiring (${candidates.filter((c) => c.kind === "expiring").length})` },
            { key: "expired", label: `Expired (${candidates.filter((c) => c.kind === "expired").length})` },
            { key: "dues", label: `Dues (${candidates.filter((c) => c.hasDues).length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              filter === tab.key
                ? "bg-[#E32636] text-white border-[#E32636]"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Card padding="p-0" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="All caught up"
            description="No members match this reminder filter right now."
          />
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {filtered.map(({ member, reason, kind, hasDues }) => {
              const wasSent = sentTodayIds.has(member.id);
              const msg = buildMessage(member);
              const phoneDigits = (member.phone || "").replace(/\D/g, "");
              const waHref = phoneDigits
                ? `https://wa.me/${phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits}?text=${encodeURIComponent(msg)}`
                : "";
              return (
                <div key={member.id} className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--text-primary)]">{member.name}</span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                          kind === "expired"
                            ? "bg-red-500/15 text-[#DC2626]"
                            : kind === "expiring"
                              ? "bg-amber-500/15 text-[#D97706]"
                              : "bg-sky-500/15 text-[#0284C7]"
                        }`}
                      >
                        {reason}
                      </span>
                      {hasDues ? (
                        <span className="text-[11px] font-mono-num text-[#D97706] font-semibold">
                          Due {money(member.pending)}
                        </span>
                      ) : null}
                      {wasSent ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#16A34A] font-medium">
                          <CheckCircle2 className="h-3 w-3" /> Sent today
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs text-[var(--text-muted)]">
                      {member.phone} · {member.plan} · Ends {formatDate(member.endDate, state.settings.dateFormat)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <FoldSend
                      type="button"
                      icon={<MessageSquare className="h-3.5 w-3.5" />}
                      label="Send"
                      pendingLabel="Sending"
                      successLabel="Sent"
                      retryLabel="Try again"
                      background="#242426"
                      color="#fafafa"
                      borderColor="rgba(255,255,255,0.12)"
                      successColor="#8cd8b6"
                      errorColor="#f29b91"
                      width={100}
                      height={32}
                      radius={9}
                      foldDuration={480}
                      flightDuration={570}
                      resetDelay={1700}
                      onSend={() => {
                        markSent(member, "WhatsApp Center");
                      }}
                      onSuccess={() => {
                        window.setTimeout(() => onDraftWhatsApp(member, msg), 380);
                      }}
                    />
                    {waHref ? (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markSent(member, "WhatsApp Direct")}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-subtle)] text-[#16A34A] hover:bg-green-500/10"
                      >
                        <Send className="h-3.5 w-3.5" />
                        wa.me
                      </a>
                    ) : null}
                    {!wasSent ? (
                      <Button variant="ghost" size="sm" onClick={() => markSent(member, "Phone/Manual")}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Sent
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={settingsOpen}
        title="Reminder days & message"
        subtitle="Configure when members appear here and customize the default message."
        onClose={() => setSettingsOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="rem-days">Remind before expiry (days)</FieldLabel>
            <Input
              id="rem-days"
              type="number"
              min={1}
              max={60}
              value={expiryDays}
              onChange={(e) => setExpiryDays(Number(e.target.value))}
            />
          </div>
          <div>
            <FieldLabel
              htmlFor="rem-tpl"
              hint="Placeholders: {name}, {plan}, {gym}, {endDate}, {pending}"
            >
              Message template
            </FieldLabel>
            <Textarea
              id="rem-tpl"
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              className="min-h-[110px]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setSettingsOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveRules}>Save Rules</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
