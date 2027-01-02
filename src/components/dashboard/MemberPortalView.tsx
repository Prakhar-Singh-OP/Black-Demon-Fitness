import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarCheck,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  Dumbbell,
  Download,
  FileText,
  Flame,
  IdCard,
  Megaphone,
  PauseCircle,
  QrCode,
  ShieldCheck,
  Ticket,
  Trophy,
  Upload,
  UserCheck,
  XCircle,
} from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusText,
  Textarea,
} from "@/src/components/ui/Primitives";
import { FloorCrowdMeter } from "@/src/components/shared/FloorCrowdMeter";
import { MemberProgressPanel } from "@/src/components/shared/MemberProgressPanel";
import { MemberDigitalCard } from "@/src/components/shared/MemberDigitalCard";
import { MemberLanyardModal } from "@/src/components/shared/MemberLanyardModal";
import { MemberClassesPanel } from "@/src/components/shared/MemberClassesPanel";
import { UpiQrDualPanel, readLocalUpiQr } from "@/src/components/shared/UpiQrDualPanel";
import {
  PostPaymentReviewCard,
  type ReviewPromptTrigger,
} from "@/src/components/shared/PostPaymentReviewCard";
import { downloadStandardMembershipCard } from "@/src/lib/membershipCard";
import {
  addDays,
  compressMemberPhoto,
  currentTimeShort,
  daysBetween,
  formatDate,
  isPromoActive,
  memberAttendanceStats,
  memberStatus,
  money,
  todayISO,
  uid,
} from "@/src/lib/format";
import { apiRequest } from "@/src/lib/api";
import type {
  ConsentManagerRecord,
  FreezeRequestEntry,
  GuestPassEntry,
  GymState,
  MembershipPlan,
  PaymentEntry,
  PaymentProofEntry,
  PrivacyRequest,
  UserProfile,
} from "@/src/types";

type PortalTab = "overview" | "id-card" | "classes" | "progress" | "guest-pass" | "freeze" | "privacy";

export function MemberPortalView({
  state,
  user,
  phonePeEnabled,
  pendingPaymentReview,
  onDismissPaymentReview,
  onSaveState,
  onRefreshState,
  onToast,
}: {
  state: GymState;
  user: UserProfile;
  phonePeEnabled: boolean;
  pendingPaymentReview?: { orderId: string; amount?: number } | null;
  onDismissPaymentReview?: (orderId: string) => void;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const isStaff = user.role !== "member";
  const [previewMemberId, setPreviewMemberId] = useState(
    user.memberId || state.members[0]?.id || "",
  );
  const [tab, setTab] = useState<PortalTab>("overview");
  const [paying, setPaying] = useState(false);

  // Guest pass state
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [creatingPass, setCreatingPass] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");

  // Freeze request state
  const today = todayISO();
  const [freezeStart, setFreezeStart] = useState(today);
  const [freezeEnd, setFreezeEnd] = useState(addDays(today, 6));
  const [freezeReason, setFreezeReason] = useState("");
  const [submittingFreeze, setSubmittingFreeze] = useState(false);
  const [renewingPlan, setRenewingPlan] = useState("");
  const [reviewPrompt, setReviewPrompt] = useState<{
    trigger: ReviewPromptTrigger;
    contextLabel?: string;
    phonePeOrderId?: string;
  } | null>(null);
  const renewalPromptTimerRef = useRef<number | null>(null);
  const [togglingConsent, setTogglingConsent] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [privType, setPrivType] = useState<PrivacyRequest["type"]>("correction");
  const [privDetails, setPrivDetails] = useState("");
  const [submittingPriv, setSubmittingPriv] = useState(false);
  const [nomineeName, setNomineeName] = useState("");
  const [nomineeRelation, setNomineeRelation] = useState("");
  const [nomineePhone, setNomineePhone] = useState("");
  const [nomineeEmail, setNomineeEmail] = useState("");
  const [savingNominee, setSavingNominee] = useState(false);
  const [cmProvider, setCmProvider] = useState("");
  const [cmRef, setCmRef] = useState("");
  const [savingCm, setSavingCm] = useState(false);

  // Payment screenshot proof state
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofAmount, setProofAmount] = useState("");
  const [proofPlan, setProofPlan] = useState("");
  const [proofUtr, setProofUtr] = useState("");
  const [proofNote, setProofNote] = useState("");
  const [proofImage, setProofImage] = useState("");
  const [submittingProof, setSubmittingProof] = useState(false);
  const [lanyardModalOpen, setLanyardModalOpen] = useState(false);

  const activeMemberId = isStaff ? previewMemberId : user.memberId || "";
  const member = state.members.find((m) => m.id === activeMemberId) || null;

  useEffect(() => {
    setNomineeName(member?.nomineeName || "");
    setNomineeRelation(member?.nomineeRelation || "");
    setNomineePhone(member?.nomineePhone || "");
    setNomineeEmail(member?.nomineeEmail || "");
  }, [member?.id, member?.nomineeName, member?.nomineeRelation, member?.nomineePhone, member?.nomineeEmail]);

  useEffect(() => {
    if (!pendingPaymentReview || !member) return;
    setReviewPrompt({
      trigger: "payment",
      contextLabel:
        typeof pendingPaymentReview.amount === "number" && pendingPaymentReview.amount > 0
          ? money(pendingPaymentReview.amount)
          : "Fee payment",
      phonePeOrderId: pendingPaymentReview.orderId,
    });
  }, [pendingPaymentReview, member]);

  useEffect(() => {
    return () => {
      if (renewalPromptTimerRef.current !== null) {
        window.clearTimeout(renewalPromptTimerRef.current);
      }
    };
  }, []);

  const stats = useMemo(
    () => (member ? memberAttendanceStats(member.id, state.attendance, today) : null),
    [member, state.attendance, today],
  );

  const myPasses = useMemo(
    () =>
      member
        ? ((state.records.guestPasses || []) as unknown as GuestPassEntry[])
            .filter((g) => g.referrerMemberId === member.id)
            .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
        : [],
    [member, state.records.guestPasses],
  );

  const myFreezes = useMemo(
    () =>
      member
        ? ((state.records.freezeRequests || []) as unknown as FreezeRequestEntry[])
            .filter((f) => f.memberId === member.id)
            .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
        : [],
    [member, state.records.freezeRequests],
  );

  const activePassCount = myPasses.filter(
    (p) => p.status === "Active" && (!p.expiresAt || p.expiresAt.slice(0, 10) >= today),
  ).length;
  const maxFreezeDays = Number(state.settings.maxFreezeDays || 30);
  const guestExpiryDays = Number(state.settings.guestPassExpiryDays || 7);
  const requestedFreezeDays = Math.max(0, daysBetween(freezeStart, freezeEnd) + 1);
  const previewNewEndDate =
    member?.endDate && requestedFreezeDays > 0
      ? addDays(member.endDate, requestedFreezeDays)
      : null;

  const handleSelfCheckin = async () => {
    if (!member) return;
    if (state.attendance.some((a) => a.memberId === member.id && a.date === today)) {
      onToast("You are already checked in today.", "warn");
      return;
    }
    try {
      if (user.role === "member") {
        await apiRequest("/api/member-check-in", { method: "POST" });
        onToast("Check-in recorded! Keep your streak going.", "ok");
        onRefreshState?.();
      } else {
        onSaveState(
          {
            ...state,
            attendance: [
              {
                id: uid("att"),
                memberId: member.id,
                memberName: member.name,
                date: today,
                time: currentTimeShort(),
                source: "Portal",
                createdAt: new Date().toISOString(),
              },
              ...state.attendance,
            ],
          },
          `Portal check-in for ${member.name}`,
        );
        onToast("Check-in recorded!", "ok");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not check in.", "err");
    }
  };

  const handlePayDue = async () => {
    if (!member || Number(member.pending || 0) <= 0) return;
    setPaying(true);
    try {
      const res = await apiRequest<{ redirectUrl?: string }>("/api/payments/phonepe/orders", {
        method: "POST",
        body: { memberId: member.id, amount: Number(member.pending) },
      });
      if (res.redirectUrl) window.location.href = res.redirectUrl;
      else onToast("Order created; awaiting payment redirect.", "info");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Payment initiation failed.", "err");
    } finally {
      setPaying(false);
    }
  };

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    setCreatingPass(true);
    try {
      const res = await apiRequest<{ pass: GuestPassEntry }>("/api/guest-passes", {
        method: "POST",
        body: {
          memberId: member.id,
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim(),
        },
      });
      setGuestName("");
      setGuestPhone("");
      onToast(`Guest pass ${res.pass.code} ready to share!`, "ok");
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not create guest pass.", "err");
    } finally {
      setCreatingPass(false);
    }
  };

  const handleRevokePass = async (pass: GuestPassEntry) => {
    try {
      await apiRequest(`/api/guest-passes/${pass.id}/revoke`, { method: "POST" });
      onToast(`Guest pass ${pass.code} revoked.`, "info");
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not revoke pass.", "err");
    }
  };

  const copyPassCode = (code: string) => {
    const shareUrl = `${window.location.origin}/join?pass=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedCode(code);
    onToast(`Invite link copied for ${code}.`, "ok");
    window.setTimeout(() => setCopiedCode(""), 2000);
  };

  const handleFreezeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;
    if (requestedFreezeDays < 1 || requestedFreezeDays > maxFreezeDays) {
      onToast(`Freeze duration must be between 1 and ${maxFreezeDays} days.`, "warn");
      return;
    }
    setSubmittingFreeze(true);
    try {
      await apiRequest("/api/freeze-requests", {
        method: "POST",
        body: {
          memberId: member.id,
          startDate: freezeStart,
          endDate: freezeEnd,
          reason: freezeReason.trim(),
        },
      });
      setFreezeReason("");
      onToast("Freeze request sent to gym management for approval.", "ok");
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not submit freeze request.", "err");
    } finally {
      setSubmittingFreeze(false);
    }
  };

  const announcements = (state.records.announcements || []) as Array<{
    id: string;
    title?: string;
    date?: string;
    body?: string;
  }>;

  if (!member) {
    return (
      <Card>
        <EmptyState
          icon={<UserCheck className="h-5 w-5" />}
          title="No linked member profile"
          description={
            isStaff
              ? "Add members to preview the self-service Member Portal."
              : "Ask the gym front desk to link your account to your membership profile."
          }
        />
      </Card>
    );
  }

  const st = memberStatus(member, today);
  const myAttendance = state.attendance.filter((a) => a.memberId === member.id).slice(0, 10);
  const myPayments = state.payments.filter((p) => p.memberId === member.id).slice(0, 10);
  const hasPendingFreeze = myFreezes.some((f) => f.status === "Pending");

  return (
    <div className="space-y-5">
      {isStaff ? (
        <div className="flex flex-wrap items-center justify-between gap-3 neu-inset p-4">
          <div className="text-xs text-[var(--text-secondary)]">
            Staff preview mode — viewing the self-service experience as:
          </div>
          <Select
            value={previewMemberId}
            onChange={(e) => setPreviewMemberId(e.target.value)}
            className="w-auto min-w-[220px]"
          >
            {state.members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.plan})
              </option>
            ))}
          </Select>
        </div>
      ) : null}

      {/* Member Identity Card */}
      <Card elevated className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {member.photo ? (
            <img
              src={member.photo}
              alt={member.name}
              className="h-16 w-16 rounded-2xl object-cover border border-[#E32636]"
            />
          ) : (
            <div className="h-16 w-16 rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center font-display text-2xl font-bold text-[#E32636]">
              {member.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="font-display text-3xl font-bold uppercase text-[var(--text-primary)] leading-none">
              {member.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>{member.plan}</span>
              <span>·</span>
              <span className="tabular-nums">
                Valid until {formatDate(member.endDate, state.settings.dateFormat)}
              </span>
              <span>·</span>
              <StatusText tone={st === "Active" ? "ok" : st === "Expiring" ? "warn" : st === "Frozen" ? "info" : "err"}>
                {st}
              </StatusText>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="primary" onClick={handleSelfCheckin} className="min-h-[44px]">
            <CalendarCheck className="h-4 w-4" />
            Check In Today
          </Button>
          {Number(member.pending || 0) > 0 && phonePeEnabled ? (
            <Button variant="secondary" onClick={handlePayDue} disabled={paying} className="min-h-[44px]">
              <CreditCard className="h-4 w-4" />
              {paying ? "Starting..." : `Pay ${money(member.pending)}`}
            </Button>
          ) : null}
        </div>
      </Card>

      {/* Segmented Self-Service Tabs */}
      <div
        className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1.5 p-1 rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]"
        role="tablist"
        aria-label="Member portal sections"
      >
        {(
          [
            { id: "overview", label: "Overview", icon: Flame },
            { id: "id-card", label: "ID Card & Renew", icon: IdCard },
            { id: "classes", label: "Classes", icon: CalendarDays },
            { id: "progress", label: "Progress & PRs", icon: Dumbbell },
            { id: "guest-pass", label: "Guest Pass", icon: Ticket },
            { id: "freeze", label: "Freeze Plan", icon: PauseCircle },
            { id: "privacy", label: "Privacy & Data", icon: ShieldCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? "bg-[#E32636] text-white keep-white shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview (Streaks + Crowd Meter + Visits + Dues) */}
      {tab === "overview" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Workout Streak Cards */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="neu-card p-4">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Current streak</span>
                  <Flame className="h-4 w-4 text-[#E32636]" />
                </div>
                <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
                  {stats?.currentStreak ?? 0}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">consecutive days</div>
              </div>
              <div className="neu-card p-4">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Best streak</span>
                  <Trophy className="h-4 w-4 text-[#F59E0B]" />
                </div>
                <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
                  {stats?.bestStreak ?? 0}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">all-time record</div>
              </div>
              <div className="neu-card p-4">
                <div className="text-xs text-[var(--text-secondary)]">Last 7 days</div>
                <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
                  {stats?.last7Days ?? 0}<span className="text-sm font-normal text-[var(--text-muted)]">/7</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--bg-inset)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#10B981]"
                    style={{ width: `${Math.min(100, Math.round(((stats?.last7Days ?? 0) / 5) * 100))}%` }}
                  />
                </div>
              </div>
              <div className="neu-card p-4">
                <div className="text-xs text-[var(--text-secondary)]">This month</div>
                <div className="mt-1.5 font-mono-num text-3xl font-bold text-[var(--text-primary)]">
                  {stats?.thisMonth ?? 0}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {stats?.totalVisits ?? 0} total visits
                </div>
              </div>
            </div>

            {/* Live Floor Crowd Meter */}
            <div className="lg:col-span-5">
              <FloorCrowdMeter variant="card" authenticated />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] mb-4">
                My Check-Ins
              </h3>
              {myAttendance.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  No visits logged yet. Tap &ldquo;Check In Today&rdquo; at the gym to start your streak.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-divider)]">
                  {myAttendance.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="text-[var(--text-primary)] tabular-nums">
                        {formatDate(a.date, state.settings.dateFormat)}
                      </span>
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        {a.time || "—"} · {a.source || "Desk"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] mb-4">
                My Payments &amp; Dues
              </h3>
              <div className="mb-3 text-xs text-[var(--text-secondary)]">
                Pending Balance:{" "}
                <span
                  className={`font-mono-num font-semibold ${
                    Number(member.pending || 0) > 0 ? "text-[#D97706] dark:text-[#FBBF24]" : "text-[#059669] dark:text-[#4ADE80]"
                  }`}
                >
                  {money(member.pending)}
                </span>
              </div>
              {myPayments.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No payment receipts yet.</p>
              ) : (
                <div className="divide-y divide-[var(--border-divider)]">
                  {myPayments.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div>
                        <div className="text-[var(--text-primary)] font-mono-num text-xs">
                          {p.invoiceNumber || p.id}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] tabular-nums">
                          {formatDate(p.date, state.settings.dateFormat)} · {p.method}
                        </div>
                      </div>
                      <div className="font-mono-num font-semibold text-[#059669] dark:text-[#4ADE80]">
                        {money(p.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {announcements.length > 0 ? (
            <Card>
              <div className="flex items-center gap-2 mb-4">
                <Megaphone className="h-5 w-5 text-[#E32636]" />
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Gym Announcements
                </h3>
              </div>
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="neu-inset p-4">
                    <div className="flex items-center justify-between text-sm font-medium text-[var(--text-primary)]">
                      <span>{a.title}</span>
                      <span className="text-xs text-[var(--text-muted)]">{a.date}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">{a.body}</p>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: Progress & Personal Records */}
      {tab === "progress" ? (
        <MemberProgressPanel
          memberId={member.id}
          state={state}
          onRefreshState={onRefreshState}
          onToast={onToast}
        />
      ) : null}

      {/* TAB 3: Guest Pass & Referral QR */}
      {tab === "guest-pass" ? (
        <div className="space-y-5">
          <Card>
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Share a Single-Use Guest Pass
                </h3>
                <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">
                  Bring a friend for a free trial session. Each pass expires after {guestExpiryDays} days and is redeemed once at the front desk.
                  {state.settings.referralBonus ? ` Bonus: ${state.settings.referralBonus}` : ""}
                </p>
              </div>
              <span className="text-xs font-mono-num text-[var(--text-muted)] whitespace-nowrap shrink-0">
                {activePassCount}/2 active
              </span>
            </div>

            <form onSubmit={handleCreatePass} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <FieldLabel htmlFor="gp-name" hint="Optional">Friend&apos;s Name</FieldLabel>
                <Input
                  id="gp-name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="e.g. Rohan Sharma"
                />
              </div>
              <div>
                <FieldLabel htmlFor="gp-phone" hint="Optional">Friend&apos;s Mobile</FieldLabel>
                <Input
                  id="gp-phone"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="98765 43210"
                />
              </div>
              <Button
                variant="primary"
                type="submit"
                disabled={creatingPass || activePassCount >= 2 || Boolean(member.frozen)}
                className="min-h-[42px]"
              >
                <QrCode className="h-4 w-4" />
                {creatingPass ? "Generating..." : "Generate Guest Pass"}
              </Button>
            </form>
            {member.frozen ? (
              <p className="mt-2.5 text-xs text-[#D97706] dark:text-[#FBBF24]">
                Guest passes are paused while your membership is frozen.
              </p>
            ) : null}
          </Card>

          {myPasses.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Ticket className="h-5 w-5" />}
                title="No guest passes created yet"
                description="Generate a single-use QR pass above to invite a training partner."
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPasses.map((pass) => {
                const isExpired =
                  pass.status === "Active" && pass.expiresAt && pass.expiresAt.slice(0, 10) < today;
                const displayStatus = isExpired ? "Expired" : pass.status;
                const isUsable = displayStatus === "Active";
                return (
                  <Card key={pass.id} padding="p-5" className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                          {pass.code}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {pass.guestName || "Open Guest Pass"} · Valid until {formatDate(pass.expiresAt, state.settings.dateFormat)}
                        </div>
                      </div>
                      <StatusText
                        tone={
                          displayStatus === "Active"
                            ? "ok"
                            : displayStatus === "Redeemed"
                              ? "info"
                              : displayStatus === "Revoked"
                                ? "err"
                                : "warn"
                        }
                      >
                        {displayStatus}
                      </StatusText>
                    </div>

                    {isUsable ? (
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="h-32 w-32 rounded-2xl bg-white p-2 border border-[#E2E8F0] shrink-0 flex items-center justify-center">
                          <img
                            src={`/api/guest-passes/${encodeURIComponent(pass.id)}/qr.svg`}
                            alt={`Guest pass QR ${pass.code}`}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="space-y-2.5 flex-1 text-center sm:text-left">
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Show this QR code or share the invite link at reception. Single-use only.
                          </p>
                          <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                            <Button variant="secondary" size="sm" onClick={() => copyPassCode(pass.code)}>
                              {copiedCode === pass.code ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              {copiedCode === pass.code ? "Copied" : "Copy Invite"}
                            </Button>
                            <Button variant="danger" size="sm" onClick={() => handleRevokePass(pass)}>
                              <XCircle className="h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--text-muted)]">
                        {displayStatus === "Redeemed"
                          ? `Redeemed on ${formatDate(pass.redeemedAt, state.settings.dateFormat)}${pass.guestPhone ? ` · ${pass.guestPhone}` : ""}`
                          : "This pass is no longer valid for entry."}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB 4: Membership Freeze Request */}
      {tab === "freeze" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-6 space-y-4">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                Request Membership Freeze
              </h3>
              <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                Pause your plan for travel or recovery (up to {maxFreezeDays} days). Once approved by management, your expiry date is automatically extended.
              </p>
            </div>

            {member.frozen ? (
              <div className="neu-inset p-4 text-xs text-[var(--text-secondary)] space-y-1">
                <div className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">Your membership is currently frozen</div>
                <div>Reason: {member.frozenReason || "Approved pause"}</div>
                <div>Updated expiry: {formatDate(member.endDate, state.settings.dateFormat)}</div>
              </div>
            ) : (
              <form onSubmit={handleFreezeSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="frz-start">Pause Start Date</FieldLabel>
                    <Input
                      id="frz-start"
                      type="date"
                      min={today}
                      value={freezeStart}
                      onChange={(e) => {
                        setFreezeStart(e.target.value);
                        if (e.target.value > freezeEnd) setFreezeEnd(e.target.value);
                      }}
                      required
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="frz-end">Pause End Date</FieldLabel>
                    <Input
                      id="frz-end"
                      type="date"
                      min={freezeStart}
                      value={freezeEnd}
                      onChange={(e) => setFreezeEnd(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel htmlFor="frz-reason" hint="Optional">Reason</FieldLabel>
                  <Input
                    id="frz-reason"
                    value={freezeReason}
                    onChange={(e) => setFreezeReason(e.target.value)}
                    placeholder="Travel, exam week, medical recovery..."
                    maxLength={240}
                  />
                </div>

                <div className="neu-inset p-3.5 text-xs space-y-1 tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-secondary)]">Freeze duration</span>
                    <span className={`font-mono-num font-semibold ${requestedFreezeDays > maxFreezeDays ? "text-[#DC2626]" : "text-[var(--text-primary)]"}`}>
                      {requestedFreezeDays} {requestedFreezeDays === 1 ? "day" : "days"} (max {maxFreezeDays})
                    </span>
                  </div>
                  {previewNewEndDate ? (
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--text-secondary)]">New expiry if approved</span>
                      <span className="font-semibold text-[#059669] dark:text-[#4ADE80]">
                        {formatDate(previewNewEndDate, state.settings.dateFormat)}
                      </span>
                    </div>
                  ) : null}
                </div>

                <Button
                  variant="primary"
                  type="submit"
                  disabled={submittingFreeze || hasPendingFreeze || requestedFreezeDays < 1 || requestedFreezeDays > maxFreezeDays}
                  className="min-h-[44px]"
                >
                  <PauseCircle className="h-4 w-4" />
                  {submittingFreeze ? "Submitting..." : hasPendingFreeze ? "Request Pending Review" : "Submit Freeze Request"}
                </Button>
              </form>
            )}
          </Card>

          <Card className="lg:col-span-6 space-y-3">
            <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
              Request History
            </h3>
            {myFreezes.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                No freeze requests submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-divider)]">
                {myFreezes.map((fr) => (
                  <div key={fr.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-[var(--text-primary)] tabular-nums">
                        {formatDate(fr.startDate, state.settings.dateFormat)} – {formatDate(fr.endDate, state.settings.dateFormat)} ({fr.days}d)
                      </span>
                      <StatusText
                        tone={fr.status === "Approved" ? "ok" : fr.status === "Pending" ? "warn" : "err"}
                      >
                        {fr.status}
                      </StatusText>
                    </div>
                    {fr.reason ? <div className="text-xs text-[var(--text-secondary)]">{fr.reason}</div> : null}
                    {fr.decisionNote ? (
                      <div className="text-xs text-[var(--text-muted)]">Staff note: {fr.decisionNote}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* TAB: Digital ID Card, Instant Renewal & Receipts */}
      {tab === "id-card" ? (
        <div className="space-y-6">
          <MemberDigitalCard
            member={member}
            settings={state.settings}
            currentStreak={stats?.currentStreak ?? 0}
            onToast={onToast}
          />

          {state.settings.upi || state.settings.customUpiQr || readLocalUpiQr() ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] flex items-center gap-2">
                    <QrCode className="h-5 w-5 text-[#E32636]" />
                    Scan &amp; Pay Fee
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Scan either QR using PhonePe, Paytm, GPay, or any UPI app to clear dues or pay your renewal fee.
                  </p>
                </div>
                {Number(member.pending || 0) > 0 ? (
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Pending Due</div>
                    <div className="font-mono-num text-lg font-bold text-[#E32636]">
                      {money(Number(member.pending))}
                    </div>
                  </div>
                ) : null}
              </div>
              <UpiQrDualPanel
                compact
                upi={state.settings.upi}
                upiName={state.settings.upiName || state.settings.name}
                customQr={state.settings.customUpiQr}
                amount={Number(member.pending || 0) > 0 ? Number(member.pending) : undefined}
                note={`${member.name} fee`}
                showPrintButton={false}
              />
              <div className="pt-3 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setProofAmount(Number(member.pending || 0) > 0 ? String(member.pending) : String(member.fee || ""));
                    setProofPlan(member.plan || "");
                    setProofUtr("");
                    setProofNote("");
                    setProofImage("");
                    setProofModalOpen(true);
                  }}
                >
                  <Upload className="h-4 w-4" />
                  Upload Payment Screenshot
                </Button>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">Already verified?</span>
                  <button
                    type="button"
                    onClick={() =>
                      setReviewPrompt({
                        trigger: "payment",
                        contextLabel:
                          Number(member.pending || 0) > 0
                            ? money(Number(member.pending))
                            : "UPI payment",
                      })
                    }
                    className="font-semibold text-[#E32636] hover:underline cursor-pointer min-h-[36px] inline-flex items-center"
                  >
                    Share your rating
                  </button>
                </div>
              </div>
              {(() => {
                const myProofs = ((state.records.paymentProofs || []) as unknown as PaymentProofEntry[])
                  .filter((p) => p.memberId === member.id)
                  .slice(0, 5);
                if (myProofs.length === 0) return null;
                return (
                  <div className="pt-3 border-t border-[var(--border-divider)] space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Submitted Payment Screenshots
                    </div>
                    <div className="divide-y divide-[var(--border-divider)]">
                      {myProofs.map((pf) => (
                        <div key={pf.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--text-primary)] truncate">
                              {money(pf.amount)} · UTR {pf.utr}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {pf.plan || "Membership Fee"}
                              {pf.invoiceNumber ? ` · Receipt ${pf.invoiceNumber}` : ""}
                              {pf.decisionNote ? ` · ${pf.decisionNote}` : ""}
                            </div>
                          </div>
                          <StatusText
                            tone={pf.status === "Approved" ? "ok" : pf.status === "Pending" ? "warn" : "err"}
                          >
                            {pf.status === "Pending" ? "Pending Check" : pf.status}
                          </StatusText>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </Card>
          ) : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Quick Renewal */}
            <Card className="lg:col-span-7 space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Renew Membership
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Pick a live plan below to send a one-tap renewal request directly to the front desk.
                  {state.settings.upi ? ` UPI ID: ${state.settings.upi}` : ""}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {((state.records.plans || []) as unknown as MembershipPlan[]).map((p) => {
                  const promoLive = isPromoActive(p.promoEndsAt);
                  const showStrike = promoLive && (p.originalFee || 0) > p.fee;
                  return (
                    <div
                      key={p.id || p.name}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-sm text-[var(--text-primary)]">{p.name}</div>
                          <div className="text-right">
                            {showStrike ? (
                              <div className="text-[11px] text-[var(--text-muted)] line-through tabular-nums">
                                {money(p.originalFee || 0)}
                              </div>
                            ) : null}
                            <div className="font-mono-num text-base font-bold text-[#E32636]">
                              {money(p.fee)}
                            </div>
                          </div>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {p.durationMonths} {p.durationMonths === 1 ? "month" : "months"}
                          {promoLive && p.promoLabel ? ` · ${p.promoLabel}` : ""}
                        </div>
                      </div>
                      <FoldSend
                        type="button"
                        disabled={renewingPlan === p.name}
                        label={`Request ${p.name}`}
                        pendingLabel="Sending"
                        successLabel="Requested"
                        retryLabel="Try again"
                        background="#E32636"
                        color="#fafafa"
                        successColor="#8cd8b6"
                        errorColor="#fde047"
                        width={200}
                        height={36}
                        radius={10}
                        foldDuration={480}
                        flightDuration={570}
                        resetDelay={1700}
                        onSend={async () => {
                          setRenewingPlan(p.name);
                          try {
                            await apiRequest("/api/member-renewal-request", {
                              method: "POST",
                              body: { memberId: member.id, planName: p.name },
                            });
                            onToast(`Renewal request sent for ${p.name}! Front desk will confirm shortly.`, "ok");
                            onRefreshState?.();
                            if (renewalPromptTimerRef.current !== null) {
                              window.clearTimeout(renewalPromptTimerRef.current);
                            }
                            renewalPromptTimerRef.current = window.setTimeout(() => {
                              setReviewPrompt({
                                trigger: "renewal",
                                contextLabel: p.name,
                              });
                            }, 650);
                          } catch (err) {
                            onToast(err instanceof Error ? err.message : "Could not send request.", "err");
                            throw err;
                          } finally {
                            setRenewingPlan("");
                          }
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Recent Receipts */}
            <Card className="lg:col-span-5 space-y-3">
              <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)] flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#E32636]" />
                Payment Receipts
              </h3>
              {(() => {
                const myPayments = state.payments
                  .filter((p) => p.memberId === member.id)
                  .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
                  .slice(0, 6);
                if (myPayments.length === 0) {
                  return <p className="text-xs text-[var(--text-muted)] py-4">No payments recorded yet.</p>;
                }
                const downloadReceipt = (p: PaymentEntry) => {
                  const lines = [
                    `${state.settings.name || "Black Demon Fitness"} — Payment Receipt`,
                    "----------------------------------------",
                    `Receipt #: ${p.invoiceNumber || p.id.slice(0, 8).toUpperCase()}`,
                    `Date: ${formatDate(p.date, state.settings.dateFormat)}`,
                    `Member: ${member.name}`,
                    `Plan: ${p.plan || member.plan}`,
                    `Method: ${p.method}`,
                    `Status: ${p.status}`,
                    `Amount Paid: ${money(p.amount)}`,
                    "----------------------------------------",
                    "Thank you for training with us.",
                  ];
                  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `receipt-${p.invoiceNumber || p.date || p.id.slice(0, 8)}.txt`;
                  a.click();
                  URL.revokeObjectURL(url);
                };
                return (
                  <div className="divide-y divide-[var(--border-divider)]">
                    {myPayments.map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-mono-num font-semibold text-[var(--text-primary)]">
                            {money(p.amount)}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {formatDate(p.date, state.settings.dateFormat)} · {p.method}
                          </div>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => downloadReceipt(p)}>
                          Receipt
                        </Button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </Card>
          </div>
        </div>
      ) : null}

      {/* TAB: One-Tap Class Seat Booking */}
      {tab === "classes" ? (
        <MemberClassesPanel
          member={member}
          myBookings={state.records.classBookings || []}
          onRefreshState={onRefreshState}
          onToast={onToast}
        />
      ) : null}

      {/* TAB: DPDP Privacy & Data Rights */}
      {tab === "privacy" ? (
        <div className="space-y-5">
          {/* Grievance Officer & Policy Summary (live from Settings -> DPDP Privacy) */}
          <Card className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Grievance Officer &amp; Policy Details
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Reach out anytime for privacy questions, complaints, or escalation before contacting the Data Protection Board of India (DPBI).
                </p>
              </div>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold underline text-[#E32636] hover:text-[var(--text-primary)] shrink-0"
              >
                Open Full Privacy Notice (10 languages)
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Officer / Contact</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {state.settings.privacyContactName || state.settings.owner || `${state.settings.name || "Gym"} Administration`}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Email</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)] break-all">
                  {state.settings.privacyContactEmail || state.settings.email || "Available at reception"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Phone</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {state.settings.privacyContactPhone || state.settings.phone || "Available at reception"}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">Retention &amp; Notice</div>
                <div className="mt-1 font-semibold text-[var(--text-primary)]">
                  {state.settings.dataRetentionMonths || 24}m · {state.settings.preErasureNoticeHours || 48}h warning
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Policy v{state.settings.privacyNoticeVersion || "2027-01"}</div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-[#E32636]/15 text-[#E32636] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                    Consent Controls
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Manage your messaging consent anytime under the DPDP Act.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">WhatsApp Updates &amp; Reminders</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    Status:{" "}
                    <span className={member.whatsappOptIn ? "text-[#16A34A] font-semibold" : "text-[#D97706] font-semibold"}>
                      {member.whatsappOptIn ? "Opted in" : "Withdrawn / Off"}
                    </span>
                    {member.consentAt ? ` · Updated ${member.consentAt.slice(0, 10)}` : ""}
                  </div>
                </div>
                <Button
                  variant={member.whatsappOptIn ? "secondary" : "primary"}
                  size="sm"
                  disabled={togglingConsent}
                  onClick={async () => {
                    const nextVal = !member.whatsappOptIn;
                    setTogglingConsent(true);
                    try {
                      if (user.role === "member") {
                        await apiRequest("/api/member/consent", {
                          method: "POST",
                          body: { whatsappOptIn: nextVal },
                        });
                        onRefreshState?.();
                      } else {
                        const stamp = new Date().toISOString();
                        onSaveState(
                          {
                            ...state,
                            members: state.members.map((m) =>
                              m.id === member.id
                                ? {
                                    ...m,
                                    whatsappOptIn: nextVal,
                                    ...(nextVal
                                      ? { consentAccepted: true, consentAt: stamp, consentSource: "Member Portal" }
                                      : { whatsappOptOutAt: stamp }),
                                  }
                                : m,
                            ),
                          },
                          `${member.name} ${nextVal ? "granted" : "withdrew"} WhatsApp consent`,
                        );
                      }
                      onToast(
                        nextVal ? "WhatsApp consent enabled." : "WhatsApp consent withdrawn.",
                        nextVal ? "ok" : "info",
                      );
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Could not update consent.", "err");
                    } finally {
                      setTogglingConsent(false);
                    }
                  }}
                >
                  {togglingConsent ? "Saving…" : member.whatsappOptIn ? "Withdraw" : "Opt In"}
                </Button>
              </div>
              {member.isMinor ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  Minor account — Guardian on record: <strong>{member.guardianName || "Recorded"}</strong>.
                </p>
              ) : null}
            </Card>

            <Card className="space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Download My Data
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Export a copy of your profile, attendance history, payment receipts, progress logs, bookings, and
                  privacy requests in JSON format.
                </p>
              </div>
              <Button
                variant="primary"
                disabled={exportingData}
                onClick={async () => {
                  setExportingData(true);
                  try {
                    const data =
                      user.role === "member"
                        ? await apiRequest<object>("/api/member/export")
                        : {
                            exportedAt: new Date().toISOString(),
                            profile: member,
                            attendance: state.attendance.filter((a) => a.memberId === member.id),
                            payments: state.payments.filter((p) => p.memberId === member.id),
                          };
                    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `my-gym-data-${today}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    onToast("Personal data downloaded.", "ok");
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : "Could not export data.", "err");
                  } finally {
                    setExportingData(false);
                  }
                }}
              >
                <Download className="h-4 w-4" />
                {exportingData ? "Preparing…" : "Download My Data (JSON)"}
              </Button>
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-xs underline text-[var(--text-secondary)] hover:text-[#E32636]"
              >
                Read full DPDP Privacy Policy
              </a>
            </Card>
          </div>

          <Card className="space-y-4">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                Correction, Deletion &amp; Grievance Request
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Ask the gym owner to correct inaccurate details, permanently anonymize/erase your personal data, or
                resolve a privacy concern. Responses are tracked within 90 days.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (privDetails.trim().length < 5) {
                  onToast("Please briefly describe your request.", "warn");
                  return;
                }
                setSubmittingPriv(true);
                try {
                  if (user.role === "member") {
                    await apiRequest("/api/member/privacy-request", {
                      method: "POST",
                      body: { type: privType, details: privDetails.trim() },
                    });
                    onRefreshState?.();
                  } else {
                    const existing = (state.records.privacyRequests || []) as unknown as PrivacyRequest[];
                    const created: PrivacyRequest = {
                      id: uid("pr"),
                      memberId: member.id,
                      memberName: member.name,
                      memberPhone: member.phone,
                      type: privType,
                      details: privDetails.trim(),
                      status: "pending",
                      createdAt: new Date().toISOString(),
                    };
                    onSaveState(
                      {
                        ...state,
                        records: {
                          ...state.records,
                          privacyRequests: [created, ...existing] as unknown as NonNullable<typeof state.records.privacyRequests>,
                        },
                      },
                      `Logged DPDP ${privType} request for ${member.name}`,
                    );
                  }
                  setPrivDetails("");
                  onToast("Privacy request submitted to the gym owner.", "ok");
                } catch (err) {
                  onToast(err instanceof Error ? err.message : "Could not submit request.", "err");
                } finally {
                  setSubmittingPriv(false);
                }
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabel htmlFor="pr-type">Request Type</FieldLabel>
                  <Select
                    id="pr-type"
                    value={privType}
                    onChange={(e) => setPrivType(e.target.value as PrivacyRequest["type"])}
                  >
                    <option value="correction">Correct My Data</option>
                    <option value="erasure">Delete / Anonymize My Data</option>
                    <option value="grievance">Privacy Grievance</option>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <FieldLabel htmlFor="pr-details">Details</FieldLabel>
                  <Textarea
                    id="pr-details"
                    required
                    minLength={5}
                    maxLength={1000}
                    rows={2}
                    value={privDetails}
                    onChange={(e) => setPrivDetails(e.target.value)}
                    placeholder="Describe what should be updated, deleted, or reviewed…"
                    className="min-h-[44px]"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <FoldSend
                  type="submit"
                  disabled={submittingPriv}
                  label="Submit Privacy Request"
                  pendingLabel="Sending"
                  successLabel="Submitted"
                  retryLabel="Try again"
                  background="#E32636"
                  color="#fafafa"
                  successColor="#8cd8b6"
                  errorColor="#fde047"
                  width={230}
                  height={42}
                  radius={12}
                  foldDuration={480}
                  flightDuration={570}
                  resetDelay={1700}
                  onSend={async () => {
                    if (privDetails.trim().length < 5) {
                      const msg = "Please briefly describe your request.";
                      onToast(msg, "warn");
                      throw new Error(msg);
                    }
                    setSubmittingPriv(true);
                    try {
                      if (user.role === "member") {
                        await apiRequest("/api/member/privacy-request", {
                          method: "POST",
                          body: { type: privType, details: privDetails.trim() },
                        });
                        onRefreshState?.();
                      } else {
                        const existing = (state.records.privacyRequests || []) as unknown as PrivacyRequest[];
                        const created: PrivacyRequest = {
                          id: uid("pr"),
                          memberId: member.id,
                          memberName: member.name,
                          memberPhone: member.phone,
                          type: privType,
                          details: privDetails.trim(),
                          status: "pending",
                          createdAt: new Date().toISOString(),
                        };
                        onSaveState(
                          {
                            ...state,
                            records: {
                              ...state.records,
                              privacyRequests: [created, ...existing] as unknown as NonNullable<typeof state.records.privacyRequests>,
                            },
                          },
                          `Logged DPDP ${privType} request for ${member.name}`,
                        );
                      }
                      setPrivDetails("");
                      onToast("Privacy request submitted to the gym owner.", "ok");
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Could not submit request.", "err");
                      throw err;
                    } finally {
                      setSubmittingPriv(false);
                    }
                  }}
                />
              </div>
            </form>

            {(() => {
              const myReqs = ((state.records.privacyRequests || []) as unknown as PrivacyRequest[])
                .filter((r) => r.memberId === member.id)
                .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
              if (myReqs.length === 0) return null;
              return (
                <div className="pt-3 border-t border-[var(--border-divider)] space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Your Past Requests
                  </div>
                  {myReqs.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[var(--text-primary)] capitalize">
                          {r.type} request · <span className="font-normal text-[var(--text-muted)]">{r.createdAt.slice(0, 10)}</span>
                        </div>
                        <p className="text-[var(--text-secondary)]">{r.details}</p>
                        {r.adminNote ? <p className="text-[11px] text-[var(--text-muted)]">Response: {r.adminNote}</p> : null}
                      </div>
                      <StatusText tone={r.status === "completed" ? "ok" : r.status === "rejected" ? "err" : "warn"}>
                        {r.status}
                      </StatusText>
                    </div>
                  ))}
                </div>
              );
            })()}
          </Card>

          {/* Right to Nominate (DPDP Section 14) & Consent Manager Links */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Right to Nominate (Section 14)
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Nominate someone you trust to exercise your data rights in the event of death or incapacity.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingNominee(true);
                  try {
                    if (user.role === "member") {
                      await apiRequest("/api/member/nominee", {
                        method: "POST",
                        body: {
                          nomineeName: nomineeName.trim(),
                          nomineeRelation: nomineeRelation.trim(),
                          nomineePhone: nomineePhone.trim(),
                          nomineeEmail: nomineeEmail.trim(),
                        },
                      });
                      onRefreshState?.();
                    } else {
                      const stamp = new Date().toISOString();
                      onSaveState(
                        {
                          ...state,
                          members: state.members.map((m) =>
                            m.id === member.id
                              ? {
                                  ...m,
                                  nomineeName: nomineeName.trim(),
                                  nomineeRelation: nomineeRelation.trim(),
                                  nomineePhone: nomineePhone.trim(),
                                  nomineeEmail: nomineeEmail.trim(),
                                  nomineeUpdatedAt: stamp,
                                }
                              : m,
                          ),
                        },
                        `Updated DPDP nominee for ${member.name}`,
                      );
                    }
                    onToast(nomineeName.trim() ? "Nominee saved." : "Nominee cleared.", "ok");
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : "Could not save nominee.", "err");
                  } finally {
                    setSavingNominee(false);
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div>
                  <FieldLabel htmlFor="nom-name">Nominee Name</FieldLabel>
                  <Input
                    id="nom-name"
                    value={nomineeName}
                    onChange={(e) => setNomineeName(e.target.value)}
                    placeholder="Full name"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="nom-rel">Relationship</FieldLabel>
                  <Input
                    id="nom-rel"
                    value={nomineeRelation}
                    onChange={(e) => setNomineeRelation(e.target.value)}
                    placeholder="e.g. Spouse, Parent"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="nom-phone" hint="Optional">Phone</FieldLabel>
                  <Input
                    id="nom-phone"
                    value={nomineePhone}
                    onChange={(e) => setNomineePhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="nom-email" hint="Optional">Email</FieldLabel>
                  <Input
                    id="nom-email"
                    type="email"
                    value={nomineeEmail}
                    onChange={(e) => setNomineeEmail(e.target.value)}
                    placeholder="nominee@example.com"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button variant="primary" size="sm" type="submit" disabled={savingNominee}>
                    {savingNominee ? "Saving…" : "Save Nominee"}
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Consent Manager Links
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Record or revoke an external DPDP-registered Consent Manager reference ID linked to your membership.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (cmProvider.trim().length < 2 || cmRef.trim().length < 3) {
                    onToast("Enter both provider name and reference ID.", "warn");
                    return;
                  }
                  setSavingCm(true);
                  try {
                    if (user.role === "member") {
                      await apiRequest("/api/member/consent-managers", {
                        method: "POST",
                        body: { providerName: cmProvider.trim(), referenceId: cmRef.trim() },
                      });
                      onRefreshState?.();
                    } else {
                      const existing = (state.records.consentManagerLinks || []) as unknown as ConsentManagerRecord[];
                      const created: ConsentManagerRecord = {
                        id: uid("cm"),
                        memberId: member.id,
                        providerName: cmProvider.trim(),
                        referenceId: cmRef.trim(),
                        scope: "Gym membership consent management",
                        status: "active",
                        recordedAt: new Date().toISOString(),
                      };
                      onSaveState(
                        {
                          ...state,
                          records: {
                            ...state.records,
                            consentManagerLinks: [created, ...existing] as unknown as NonNullable<typeof state.records.consentManagerLinks>,
                          },
                        },
                        `Recorded Consent Manager link for ${member.name}`,
                      );
                    }
                    setCmProvider("");
                    setCmRef("");
                    onToast("Consent Manager reference recorded.", "ok");
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : "Could not save reference.", "err");
                  } finally {
                    setSavingCm(false);
                  }
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div>
                  <FieldLabel htmlFor="cm-prov">Provider Name</FieldLabel>
                  <Input
                    id="cm-prov"
                    value={cmProvider}
                    onChange={(e) => setCmProvider(e.target.value)}
                    placeholder="e.g. Registered CM Name"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="cm-ref">Reference / Token ID</FieldLabel>
                  <Input
                    id="cm-ref"
                    value={cmRef}
                    onChange={(e) => setCmRef(e.target.value)}
                    placeholder="CM reference ID"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button variant="secondary" size="sm" type="submit" disabled={savingCm}>
                    {savingCm ? "Saving…" : "Link Reference"}
                  </Button>
                </div>
              </form>

              {(() => {
                const links = ((state.records.consentManagerLinks || []) as unknown as ConsentManagerRecord[])
                  .filter((c) => c.memberId === member.id);
                if (links.length === 0) return null;
                return (
                  <div className="space-y-2 pt-2 border-t border-[var(--border-divider)]">
                    {links.map((l) => (
                      <div
                        key={l.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">{l.providerName}</div>
                          <div className="text-[var(--text-muted)] font-mono-num">{l.referenceId}</div>
                        </div>
                        {l.status === "active" && user.role === "member" ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/member/consent-managers/${encodeURIComponent(l.id)}/withdraw`, { method: "POST" });
                                onRefreshState?.();
                                onToast("Consent Manager link withdrawn.", "info");
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : "Could not withdraw.", "err");
                              }
                            }}
                          >
                            Withdraw
                          </Button>
                        ) : (
                          <StatusText tone={l.status === "active" ? "ok" : "warn"}>{l.status}</StatusText>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </Card>
          </div>
        </div>
      ) : null}

      <Modal
        open={proofModalOpen}
        title="Upload Payment Screenshot"
        subtitle="Attach your UPI success screenshot and UTR number so the front desk can verify and issue your receipt."
        onClose={() => {
          if (!submittingProof) setProofModalOpen(false);
        }}
        maxWidth="max-w-lg"
      >
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!proofImage) {
              onToast("Please select your payment screenshot image.", "warn");
              return;
            }
            const numericAmount = Number(proofAmount);
            if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
              onToast("Enter the exact amount you paid.", "warn");
              return;
            }
            setSubmittingProof(true);
            try {
              await apiRequest("/api/member-payment-proof", {
                method: "POST",
                body: {
                  memberId: member.id,
                  amount: numericAmount,
                  plan: proofPlan.trim() || member.plan,
                  utr: proofUtr.trim(),
                  note: proofNote.trim(),
                  screenshotDataUrl: proofImage,
                },
              });
              setProofModalOpen(false);
              onToast("Payment screenshot uploaded! Front desk will verify and approve it shortly.", "ok");
              onRefreshState?.();
              setReviewPrompt({
                trigger: "payment",
                contextLabel: money(numericAmount),
              });
            } catch (err) {
              onToast(err instanceof Error ? err.message : "Could not upload payment screenshot.", "err");
            } finally {
              setSubmittingProof(false);
            }
          }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="proof-amount">Amount Paid (INR)</FieldLabel>
              <Input
                id="proof-amount"
                type="number"
                min={1}
                step="0.01"
                required
                value={proofAmount}
                onChange={(e) => setProofAmount(e.target.value)}
                placeholder="e.g. 1500"
              />
            </div>
            <div>
              <FieldLabel htmlFor="proof-plan">Plan / Purpose</FieldLabel>
              <Input
                id="proof-plan"
                maxLength={60}
                value={proofPlan}
                onChange={(e) => setProofPlan(e.target.value)}
                placeholder={member.plan || "Membership Fee"}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="proof-utr" hint="12-digit UPI Ref / UTR from app">
              UTR / Transaction ID
            </FieldLabel>
            <Input
              id="proof-utr"
              required
              minLength={6}
              maxLength={40}
              value={proofUtr}
              onChange={(e) => setProofUtr(e.target.value.toUpperCase())}
              placeholder="e.g. 501234567890"
              className="font-mono-num uppercase"
            />
          </div>

          <div>
            <FieldLabel htmlFor="proof-file" hint="JPEG, PNG, or WebP screenshot">
              Payment Screenshot
            </FieldLabel>
            <label
              htmlFor="proof-file"
              className="mt-1 flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 text-center cursor-pointer hover:border-[#E32636]/60 transition-colors"
            >
              {proofImage ? (
                <img
                  src={proofImage}
                  alt="Selected payment screenshot preview"
                  className="max-h-48 rounded-lg border border-[var(--border-subtle)] object-contain"
                />
              ) : (
                <>
                  <Upload className="h-5 w-5 text-[#E32636]" />
                  <span className="text-xs font-medium text-[var(--text-primary)]">
                    Tap to choose payment screenshot
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Auto-compressed safely before upload
                  </span>
                </>
              )}
              <input
                id="proof-file"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.type)) {
                    onToast("Only JPEG, PNG, or WebP screenshots are allowed.", "warn");
                    return;
                  }
                  try {
                    const compressed = await compressMemberPhoto(file, 960, 0.72);
                    if (compressed.length > 440000) {
                      const tighter = await compressMemberPhoto(file, 720, 0.56);
                      setProofImage(tighter);
                    } else {
                      setProofImage(compressed);
                    }
                  } catch {
                    onToast("Could not read screenshot image. Try another file.", "err");
                  }
                }}
              />
            </label>
          </div>

          <div>
            <FieldLabel htmlFor="proof-note" hint="Optional">
              Note for Front Desk
            </FieldLabel>
            <Input
              id="proof-note"
              maxLength={200}
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="e.g. Paid from father's UPI"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" disabled={submittingProof} onClick={() => setProofModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={submittingProof || !proofImage}>
              {submittingProof ? "Uploading..." : "Submit for Verification"}
            </Button>
          </div>
        </form>
      </Modal>

      <PostPaymentReviewCard
        open={Boolean(reviewPrompt)}
        trigger={reviewPrompt?.trigger || "payment"}
        contextLabel={reviewPrompt?.contextLabel}
        gymName={state.settings.name || "Black Demon Fitness"}
        googleReviewUrl={state.settings.googleReviewUrl}
        defaultMemberName={member.name || ""}
        defaultPhone={member.phone || ""}
        onSubmitted={() => {
          onRefreshState?.();
        }}
        onViewMembershipCard={() => {
          const orderId = reviewPrompt?.phonePeOrderId;
          setReviewPrompt(null);
          if (orderId) onDismissPaymentReview?.(orderId);
          setLanyardModalOpen(true);
        }}
        onDownloadMembershipCard={() => {
          void downloadStandardMembershipCard({
            member,
            settings: state.settings,
            currentStreak: stats?.currentStreak ?? 0,
          })
            .then(() => onToast("Standard membership card downloaded.", "ok"))
            .catch(() => onToast("Could not generate card image.", "err"));
        }}
        onClose={() => {
          const orderId = reviewPrompt?.phonePeOrderId;
          setReviewPrompt(null);
          if (orderId) {
            onDismissPaymentReview?.(orderId);
          }
        }}
      />

      <MemberLanyardModal
        open={lanyardModalOpen}
        member={member}
        settings={state.settings}
        currentStreak={stats?.currentStreak ?? 0}
        onClose={() => setLanyardModalOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
