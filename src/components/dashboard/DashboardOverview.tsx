import { useMemo, useState } from "react";
import {
  ArrowRight,
  Cake,
  Calendar,
  CalendarCheck,
  Check,
  ClipboardList,
  CreditCard,
  FileSpreadsheet,
  Flame,
  HeartCrack,
  Hourglass,
  MessageSquare,
  PauseCircle,
  PhoneCall,
  QrCode,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Card } from "@/src/components/ui/Primitives";
import { FloorCrowdMeter } from "@/src/components/shared/FloorCrowdMeter";
import { apiRequest } from "@/src/lib/api";
import {
  daysBetween,
  formatDate,
  localizedDraftMessage,
  memberAttendanceStats,
  memberStatus,
  money,
  todayISO,
} from "@/src/lib/format";
import type { AppSection, FreezeRequestEntry, GymState, Member, UserRole } from "@/src/types";

export function DashboardOverview({
  state,
  role,
  onNavigate,
  onOpenAddMember,
  onOpenCheckin,
  onDraftWhatsApp,
  onRefreshState,
  onToast,
}: {
  state: GymState;
  role: UserRole;
  whatsappCount: number;
  onNavigate: (section: AppSection) => void;
  onOpenAddMember: () => void;
  onOpenCheckin: () => void;
  onOpenRecordPayment: () => void;
  onDraftWhatsApp: (member: Member, body: string) => void;
  onRefreshState?: () => void;
  onToast?: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const [reviewingId, setReviewingId] = useState("");
  const today = todayISO();
  const monthPrefix = today.slice(0, 7);
  const atRiskThreshold = Number(state.settings.atRiskDays || 7);

  const metrics = useMemo(() => {
    const active = state.members.filter((m) => memberStatus(m, today) === "Active").length;
    const frozen = state.members.filter((m) => m.frozen).length;
    const todayCheckins = state.attendance.filter((a) => a.date === today).length;
    const newToday = state.members.filter((m) => m.joinDate === today).length;
    const todayPayments = state.payments.filter((p) => p.status === "Paid" && p.date === today);
    const todayCollection = todayPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
    const monthCollection = state.payments
      .filter((p) => p.status === "Paid" && (p.date || "").startsWith(monthPrefix))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const pendingMembers = state.members.filter((m) => Number(m.pending || 0) > 0);
    const pendingDues = pendingMembers.reduce((s, m) => s + Number(m.pending || 0), 0);
    return {
      total: state.members.length,
      active,
      frozen,
      todayCheckins,
      newToday,
      todayPaymentCount: todayPayments.length,
      todayCollection,
      monthCollection,
      pendingDues,
      pendingMembers,
    };
  }, [state, today, monthPrefix]);

  const sections = useMemo(() => {
    const upcomingRenewals = state.members
      .filter((m) => !m.frozen && m.endDate)
      .map((m) => ({ m, rem: daysBetween(today, m.endDate) }))
      .filter((x) => x.rem >= 0 && x.rem <= 7)
      .sort((a, b) => a.rem - b.rem);

    const followUpsToday = (state.records.enquiries || []).filter(
      (e) => !["Converted", "Joined", "Closed", "Not interested"].includes(String(e.status || "New")),
    );

    const atRisk = state.members
      .filter((m) => memberStatus(m, today) === "Active")
      .map((m) => {
        const stats = memberAttendanceStats(m.id, state.attendance, today);
        const daysSinceJoin = m.joinDate ? daysBetween(m.joinDate, today) : 0;
        const absentDays =
          stats.daysSinceLastVisit !== null
            ? stats.daysSinceLastVisit
            : daysSinceJoin >= atRiskThreshold
              ? daysSinceJoin
              : null;
        return { m, stats, absentDays, neverVisited: stats.daysSinceLastVisit === null };
      })
      .filter((x) => x.absentDays !== null && x.absentDays >= atRiskThreshold)
      .sort((a, b) => (b.absentDays || 0) - (a.absentDays || 0));

    const expiredRecent = state.members
      .filter((m) => !m.frozen && m.endDate)
      .map((m) => ({ m, daysAgo: daysBetween(m.endDate, today) }))
      .filter((x) => x.daysAgo > 0 && x.daysAgo <= 30)
      .sort((a, b) => a.daysAgo - b.daysAgo);

    const todayMd = today.slice(5, 10);
    const milestones = state.members.filter(
      (m) => (m.dob && m.dob.slice(5, 10) === todayMd) || (m.anniversary && m.anniversary.slice(5, 10) === todayMd),
    );

    const pendingFreezes = ((state.records.freezeRequests || []) as unknown as FreezeRequestEntry[]).filter(
      (fr) => fr.status === "Pending",
    );

    return { upcomingRenewals, followUpsToday, atRisk, expiredRecent, milestones, pendingFreezes };
  }, [state, today, atRiskThreshold]);

  const canManage = ["admin", "manager", "frontdesk"].includes(role);
  const canReviewFreezes = ["admin", "manager"].includes(role);
  const showSetup = state.members.length === 0;

  const handleReviewFreeze = async (fr: FreezeRequestEntry, decision: "approve" | "decline") => {
    setReviewingId(fr.id);
    try {
      await apiRequest(`/api/freeze-requests/${encodeURIComponent(fr.id)}/review`, {
        method: "POST",
        body: { decision },
      });
      onToast?.(
        decision === "approve"
          ? `Approved ${fr.days}-day freeze for ${fr.memberName}. Expiry extended automatically.`
          : `Declined freeze request for ${fr.memberName}.`,
        decision === "approve" ? "ok" : "info",
      );
      onRefreshState?.();
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : "Could not review freeze request.", "err");
    } finally {
      setReviewingId("");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Dashboard</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Welcome back to {state.settings.name || "Black Demon Fitness"}
        </p>
      </div>

      {/* Setup Checklist Strip (exact match to screenshot) */}
      {showSetup ? (
        <div className="rounded-2xl border border-[#F59E0B]/40 bg-[#FEF9E7] dark:bg-[#1e1a10] p-4 sm:p-5">
          <div className="text-sm font-semibold text-[#92400E] dark:text-[#FBBF24] mb-3">
            Let&apos;s set up your gym
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("plans")}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#171717] border border-[var(--border-subtle)] text-xs font-semibold hover:border-[#E32636] cursor-pointer shadow-xs"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#D97706]" />
              1. Add plans
            </button>
            <button
              type="button"
              onClick={() => onNavigate("import")}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#171717] border border-[var(--border-subtle)] text-xs font-semibold hover:border-[#E32636] cursor-pointer shadow-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0D9488]" />
              2. Import old members (Excel / CSV)
            </button>
            <button
              type="button"
              onClick={() => onNavigate("qr-checkin")}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#171717] border border-[var(--border-subtle)] text-xs font-semibold hover:border-[#E32636] cursor-pointer shadow-xs"
            >
              <QrCode className="h-3.5 w-3.5 text-[#3B82F6]" />
              3. Print counter QR
            </button>
          </div>
        </div>
      ) : null}

      {/* 4 Primary KPI Cards (2x2 on desktop matches screenshot!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="p-5">
          <div className="h-9 w-9 rounded-xl bg-[#EEF2FF] dark:bg-[#1e2438] text-[#3B82F6] flex items-center justify-center mb-3">
            <Users className="h-4 w-4" />
          </div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">Active members</div>
          <div className="mt-1 font-mono-num text-3xl font-bold">{metrics.active}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {metrics.total} total · {metrics.frozen} frozen
          </div>
        </Card>

        <Card padding="p-5">
          <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] dark:bg-[#10261c] text-[#10B981] flex items-center justify-center mb-3">
            <CalendarCheck className="h-4 w-4" />
          </div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">Came today</div>
          <div className="mt-1 font-mono-num text-3xl font-bold">{metrics.todayCheckins}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {metrics.newToday} new joining today
          </div>
        </Card>

        <Card padding="p-5">
          <div className="h-9 w-9 rounded-xl bg-[#F3E8FF] dark:bg-[#231830] text-[#7C3AED] flex items-center justify-center mb-3">
            <CreditCard className="h-4 w-4" />
          </div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">Today&apos;s collection</div>
          <div className="mt-1 font-mono-num text-3xl font-bold">{money(metrics.todayCollection)}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {metrics.todayPaymentCount} payments · month {money(metrics.monthCollection)}
          </div>
        </Card>

        <Card padding="p-5">
          <div className="h-9 w-9 rounded-xl bg-[#FEE2E2] dark:bg-[#2a1315] text-[#DC2626] flex items-center justify-center mb-3">
            <Wallet className="h-4 w-4" />
          </div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">Pending dues</div>
          <div className="mt-1 font-mono-num text-3xl font-bold">{money(metrics.pendingDues)}</div>
          <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
            {metrics.pendingMembers.length} members
          </div>
        </Card>
      </div>

      {/* Quick Action Row */}
      <div className="flex flex-wrap items-center gap-2.5">
        {canManage ? (
          <>
            <button
              type="button"
              onClick={onOpenAddMember}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white keep-white text-sm font-semibold cursor-pointer shadow-xs transition-colors"
            >
              <UserPlus className="h-4 w-4" />
              New member
            </button>
            <button
              type="button"
              onClick={onOpenCheckin}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#ECFDF5] dark:bg-[#10261c] text-[#047857] dark:text-[#4ADE80] border border-[#A7F3D0] dark:border-[#1E5631] text-sm font-semibold cursor-pointer hover:brightness-95 transition"
            >
              <CalendarCheck className="h-4 w-4" />
              Check-in
            </button>
            <button
              type="button"
              onClick={() => onNavigate("enquiries")}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#FFF7ED] dark:bg-[#281a10] text-[#C2410C] dark:text-[#FB923C] border border-[#FED7AA] dark:border-[#5c3317] text-sm font-semibold cursor-pointer hover:brightness-95 transition"
            >
              <PhoneCall className="h-4 w-4" />
              Inquiries
            </button>
          </>
        ) : null}
        <button
          type="button"
          onClick={() => onNavigate("reports")}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl neu-btn text-sm font-semibold cursor-pointer"
        >
          Reports <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Live Floor Crowd Meter + Pending Freeze Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={canReviewFreezes && sections.pendingFreezes.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}>
          <FloorCrowdMeter variant="card" authenticated />
        </div>

        {canReviewFreezes && sections.pendingFreezes.length > 0 ? (
          <Card padding="p-5" className="lg:col-span-7">
            <div className="flex items-center gap-2 mb-3">
              <PauseCircle className="h-4 w-4 text-[#2563EB]" />
              <h3 className="text-sm font-bold">Membership freeze requests</h3>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                {sections.pendingFreezes.length} pending
              </span>
            </div>
            <div className="divide-y divide-[var(--border-divider)]">
              {sections.pendingFreezes.slice(0, 5).map((fr) => (
                <div key={fr.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)]">{fr.memberName}</div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      {formatDate(fr.startDate, state.settings.dateFormat)} – {formatDate(fr.endDate, state.settings.dateFormat)} · {fr.days}d
                      {fr.reason ? ` · ${fr.reason}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={reviewingId === fr.id}
                      onClick={() => handleReviewFreeze(fr, "approve")}
                      className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg bg-[#10B981] hover:brightness-95 text-white keep-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={reviewingId === fr.id}
                      onClick={() => handleReviewFreeze(fr, "decline")}
                      className="min-h-[34px] inline-flex items-center gap-1 px-3 rounded-lg neu-btn text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : null}
      </div>

      {/* Stacked Operational Sections (exact match to screenshot!) */}
      <div className="space-y-4">
        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Hourglass className="h-4 w-4 text-[#D97706]" />
            <h3 className="text-sm font-bold">Upcoming renewals</h3>
            <span className="text-xs text-[var(--text-muted)]">next 7 days</span>
          </div>
          {sections.upcomingRenewals.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No plan ending soon</p>
          ) : (
            <div className="divide-y divide-[var(--border-divider)]">
              {sections.upcomingRenewals.slice(0, 8).map(({ m, rem }) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2">{m.plan}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-medium text-[#D97706] tabular-nums">
                      {rem === 0 ? "Today" : `${rem}d left`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDraftWhatsApp(m, localizedDraftMessage("expiry", m, state.settings))}
                      className="text-xs text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Remind
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Wallet className="h-4 w-4 text-[#DC2626]" />
            <h3 className="text-sm font-bold">Pending payments</h3>
          </div>
          {metrics.pendingMembers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No pending dues right now.</p>
          ) : (
            <div className="divide-y divide-[var(--border-divider)]">
              {metrics.pendingMembers.slice(0, 8).map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2">{m.phone}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num font-semibold text-[#DC2626]">{money(m.pending)}</span>
                    <button
                      type="button"
                      onClick={() => onDraftWhatsApp(m, localizedDraftMessage("due", m, state.settings))}
                      className="text-xs text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" /> Remind
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Calendar className="h-4 w-4 text-[#2563EB]" />
            <h3 className="text-sm font-bold">Follow-ups today</h3>
          </div>
          {sections.followUpsToday.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No follow-up due today</p>
          ) : (
            <div className="divide-y divide-[var(--border-divider)]">
              {sections.followUpsToday.slice(0, 6).map((eq) => (
                <div key={String(eq.id)} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium">{String(eq.name || "")}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2">{String(eq.phone || "")}</span>
                  </div>
                  <span className="text-xs text-[#F97316] font-medium">{String(eq.status || "New")}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <HeartCrack className="h-4 w-4 text-[#EC4899]" />
            <h3 className="text-sm font-bold">At risk — may leave</h3>
            <span className="text-xs text-[var(--text-muted)]">not seen {atRiskThreshold}+ days</span>
          </div>
          {sections.atRisk.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Everyone regular is coming consistently.</p>
          ) : (
            <div className="divide-y divide-[var(--border-divider)]">
              {sections.atRisk.slice(0, 8).map(({ m, stats, absentDays, neverVisited }) => (
                <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2 tabular-nums">
                      {neverVisited
                        ? `Joined ${formatDate(m.joinDate, state.settings.dateFormat)} · no visits yet`
                        : `Last visit ${stats.lastVisit ? formatDate(stats.lastVisit, state.settings.dateFormat) : "—"}`}
                    </span>
                    {stats.bestStreak > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-[#F59E0B] ml-2 tabular-nums">
                        <Flame className="h-3 w-3" /> best {stats.bestStreak}d
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-[#EC4899] font-medium tabular-nums">
                      {neverVisited ? `${absentDays}d no visit` : `${absentDays}d absent`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDraftWhatsApp(m, localizedDraftMessage("inactive", m, state.settings))}
                      className="text-xs text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Check in
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Hourglass className="h-4 w-4 text-[#EF4444]" />
            <h3 className="text-sm font-bold">Expired — not renewed</h3>
            <span className="text-xs text-[var(--text-muted)]">last 30 days</span>
          </div>
          {sections.expiredRecent.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Nobody expired recently</p>
          ) : (
            <div className="divide-y divide-[var(--border-divider)]">
              {sections.expiredRecent.slice(0, 8).map(({ m, daysAgo }) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-[var(--text-muted)] ml-2">{m.plan}</span>
                  </div>
                  <span className="text-xs text-[#EF4444] tabular-nums">{daysAgo}d ago</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Cake className="h-4 w-4 text-[#F59E0B]" />
            <h3 className="text-sm font-bold">Birthdays & anniversaries today</h3>
          </div>
          {sections.milestones.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">None today</p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {sections.milestones.map((m) => (
                <div key={m.id} className="neu-inset px-3.5 py-2 text-xs font-medium">
                  {m.name} · {m.phone}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
