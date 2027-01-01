import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  Archive,
  Camera,
  CreditCard,
  Download,
  Dumbbell,
  Edit3,
  Eye,
  Flame,
  KeyRound,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusText,
  Textarea,
} from "@/src/components/ui/Primitives";
import {
  addMonths,
  compressMemberPhoto,
  daysBetween,
  formatDate,
  localizedDraftMessage,
  memberAttendanceStats,
  memberStatus,
  money,
  todayISO,
  uid,
} from "@/src/lib/format";
import { apiRequest } from "@/src/lib/api";
import {
  InviteUserModal,
  type ManagedUserRow,
  type PendingInviteRow,
} from "@/src/components/dashboard/InviteAndAccessModals";
import { MemberProgressPanel } from "@/src/components/shared/MemberProgressPanel";
import type { GenericRecord, GymState, Member, PaymentEntry, UserRole } from "@/src/types";

export function MembersView({
  state,
  mode,
  role,
  whatsappReady,
  addTrigger,
  onSaveState,
  onRefreshState,
  onToast,
  onDraftWhatsApp,
  onOpenWhatsAppPhone,
}: {
  state: GymState;
  mode: "active" | "archive";
  role: UserRole;
  whatsappReady: boolean;
  addTrigger: number;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onDraftWhatsApp: (member: Member, body: string) => void;
  onOpenWhatsAppPhone?: (phone: string, name: string, body: string) => void;
}) {
  const today = todayISO();
  const list = mode === "archive" ? state.archivedMembers : state.members;
  const isAdmin = role === "admin";
  const canEdit = ["admin", "manager", "frontdesk"].includes(role);
  const canDelete = ["admin", "manager"].includes(role);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [detailMember, setDetailMember] = useState<Member | null>(null);
  const [renewMember, setRenewMember] = useState<Member | null>(null);
  const [cardMember, setCardMember] = useState<Member | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<Member | null>(null);
  const [joinReqOpen, setJoinReqOpen] = useState(false);
  const [portalInviteMember, setPortalInviteMember] = useState<Member | null>(null);
  const [portalStatusMap, setPortalStatusMap] = useState<Record<string, "active" | "disabled" | "invited">>({});

  const loadPortalStatuses = () => {
    if (!isAdmin || mode !== "active") return;
    apiRequest<{ users: ManagedUserRow[]; invites: PendingInviteRow[] }>("/api/users")
      .then((res) => {
        const map: Record<string, "active" | "disabled" | "invited"> = {};
        for (const inv of res.invites || []) {
          if (inv.role === "member" && inv.member_id) map[inv.member_id] = "invited";
        }
        for (const u of res.users || []) {
          if (u.role === "member" && u.member_id) {
            map[u.member_id] = Boolean(u.active) ? "active" : "disabled";
          }
        }
        setPortalStatusMap(map);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadPortalStatuses();
  }, [isAdmin, mode]);

  const joinRequests = useMemo(() => (state.records.joinRequests || []) as GenericRecord[], [state.records.joinRequests]);
  const atRiskDays = Number(state.settings.atRiskDays ?? 14);
  const todayMD = today.slice(5, 10);

  const lastVisitMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of state.attendance) {
      const prev = map.get(a.memberId);
      if (!prev || a.date > prev) map.set(a.memberId, a.date);
    }
    return map;
  }, [state.attendance]);

  const matchesMemberFilter = (m: Member, key: string) => {
    const st = memberStatus(m, today).toLowerCase();
    switch (key) {
      case "all":
        return true;
      case "active":
        return st === "active";
      case "expiring":
        return st === "expiring";
      case "expired":
        return st === "expired";
      case "dues":
        return Number(m.pending || 0) > 0;
      case "at-risk": {
        if (m.frozen || st === "expired") return false;
        const lv = lastVisitMap.get(m.id);
        if (!lv) return true;
        return daysBetween(lv, today) >= atRiskDays;
      }
      case "frozen":
        return Boolean(m.frozen);
      case "birthdays":
        return Boolean(m.dob && m.dob.slice(5, 10) === todayMD);
      case "no-plan":
        return !m.plan || m.plan.trim() === "";
      default:
        return true;
    }
  };

  const pillCounts = useMemo(() => {
    const keys = ["all", "active", "expiring", "expired", "dues", "at-risk", "frozen", "birthdays", "no-plan"];
    const out: Record<string, number> = { left: state.archivedMembers.length };
    for (const k of keys) {
      out[k] = state.members.filter((m) => matchesMemberFilter(m, k)).length;
    }
    return out;
  }, [state.members, state.archivedMembers.length, today, lastVisitMap, atRiskDays, todayMD]);

  // Open add modal when triggered from topbar/dashboard
  useEffect(() => {
    if (addTrigger > 0 && mode === "active" && canEdit) {
      setEditingMember(null);
      setEditorOpen(true);
    }
  }, [addTrigger, mode, canEdit]);

  const plans = useMemo(() => {
    const raw = (state.records.plans || []) as Array<{ name?: string; durationMonths?: number; fee?: number }>;
    if (raw.length > 0) {
      return raw.map((p) => ({
        name: String(p.name || "Monthly"),
        durationMonths: Number(p.durationMonths || 1),
        fee: Number(p.fee || 1500),
      }));
    }
    return [
      { name: "Monthly", durationMonths: 1, fee: 1500 },
      { name: "Quarterly", durationMonths: 3, fee: 4000 },
      { name: "Half-Yearly", durationMonths: 6, fee: 7500 },
      { name: "Annual", durationMonths: 12, fee: 13500 },
    ];
  }, [state.records.plans]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sourceList = statusFilter === "left" && mode === "active" ? state.archivedMembers : list;
    return sourceList
      .filter((m) => {
        if (mode === "active" && statusFilter !== "all" && statusFilter !== "left") {
          if (!matchesMemberFilter(m, statusFilter)) return false;
        }
        if (!q) return true;
        return (
          m.name.toLowerCase().includes(q) ||
          (m.phone || "").toLowerCase().includes(q) ||
          (m.email || "").toLowerCase().includes(q) ||
          (m.memberCode || "").toLowerCase().includes(q) ||
          (m.plan || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [list, state.archivedMembers, query, statusFilter, mode, today, lastVisitMap, atRiskDays, todayMD]);

  const handleSaveMember = (member: Member, initialPayment?: { amount: number; method: string }) => {
    const isEdit = Boolean(editingMember);
    const members = isEdit
      ? state.members.map((m) => (m.id === member.id ? member : m))
      : [member, ...state.members];
    let payments = state.payments;
    let settings = state.settings;
    if (!isEdit && initialPayment && initialPayment.amount > 0) {
      const invNum = `${settings.invoicePrefix || "BDF"}-${settings.nextInvoiceNumber || 1001}`;
      settings = { ...settings, nextInvoiceNumber: (settings.nextInvoiceNumber || 1001) + 1 };
      const pay: PaymentEntry = {
        id: uid("pay"),
        invoiceNumber: invNum,
        memberId: member.id,
        memberName: member.name,
        amount: initialPayment.amount,
        method: initialPayment.method,
        status: "Paid",
        date: today,
        plan: member.plan,
        note: "Joining payment",
        createdAt: new Date().toISOString(),
      };
      payments = [pay, ...payments];
    }
    onSaveState(
      { ...state, settings, members, payments },
      isEdit ? `Updated member ${member.name}` : `Added member ${member.name} (${member.plan})`,
    );
    setEditorOpen(false);
    setEditingMember(null);
    onToast(isEdit ? "Member profile updated." : "Member registered.", "ok");
  };

  const handleToggleFreeze = (m: Member) => {
    const nextFrozen = !m.frozen;
    const members = state.members.map((x) =>
      x.id === m.id
        ? { ...x, frozen: nextFrozen, frozenAt: nextFrozen ? today : undefined }
        : x,
    );
    onSaveState(
      { ...state, members },
      `${nextFrozen ? "Froze" : "Resumed"} membership for ${m.name}`,
    );
    onToast(nextFrozen ? "Membership frozen." : "Membership resumed.", "ok");
  };

  const handleArchive = (m: Member) => {
    const archivedItem: Member = { ...m, archivedAt: new Date().toISOString() };
    onSaveState(
      {
        ...state,
        members: state.members.filter((x) => x.id !== m.id),
        archivedMembers: [archivedItem, ...state.archivedMembers],
      },
      `Archived member ${m.name}`,
    );
    onToast(`${m.name} moved to archive.`, "info");
  };

  const handleRestore = (m: Member) => {
    const restored: Member = { ...m, archivedAt: undefined };
    onSaveState(
      {
        ...state,
        archivedMembers: state.archivedMembers.filter((x) => x.id !== m.id),
        members: [restored, ...state.members],
      },
      `Restored member ${m.name}`,
    );
    onToast(`${m.name} restored to active roster.`, "ok");
  };

  const handlePermanentRemove = (m: Member) => {
    onSaveState(
      {
        ...state,
        members: state.members.filter((x) => x.id !== m.id),
        archivedMembers: state.archivedMembers.filter((x) => x.id !== m.id),
      },
      `Permanently deleted member ${m.name}`,
    );
    onToast(`${m.name} removed permanently.`, "warn");
  };

  const handleRenewSubmit = (
    m: Member,
    planName: string,
    durationMonths: number,
    fee: number,
    paidNow: number,
    method: string,
    startDate: string,
  ) => {
    const endDate = addMonths(startDate, durationMonths);
    const pendingDelta = Math.max(0, fee - paidNow);
    const historyEntry = {
      id: uid("hist"),
      plan: planName,
      fee,
      paid: paidNow,
      pending: pendingDelta,
      startDate,
      endDate,
      createdAt: new Date().toISOString(),
    };
    const updated: Member = {
      ...m,
      plan: planName,
      durationMonths,
      fee,
      paid: Number(m.paid || 0) + paidNow,
      pending: Number(m.pending || 0) + pendingDelta,
      startDate,
      endDate,
      frozen: false,
      membershipHistory: [historyEntry, ...(m.membershipHistory || [])],
    };
    let payments = state.payments;
    let settings = state.settings;
    if (paidNow > 0) {
      const invNum = `${settings.invoicePrefix || "BDF"}-${settings.nextInvoiceNumber || 1001}`;
      settings = { ...settings, nextInvoiceNumber: (settings.nextInvoiceNumber || 1001) + 1 };
      payments = [
        {
          id: uid("pay"),
          invoiceNumber: invNum,
          memberId: m.id,
          memberName: m.name,
          amount: paidNow,
          method,
          status: "Paid",
          date: today,
          plan: planName,
          note: "Membership renewal",
          createdAt: new Date().toISOString(),
        },
        ...payments,
      ];
    }
    onSaveState(
      {
        ...state,
        settings,
        members: state.members.map((x) => (x.id === m.id ? updated : x)),
        payments,
      },
      `Renewed ${m.name} on ${planName} until ${endDate}`,
    );
    setRenewMember(null);
    onToast("Membership renewed and balance updated.", "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="h-4 w-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={mode === "archive" ? "Search archived members..." : "Search name, phone, code, or plan..."}
              className="pl-10"
            />
          </div>
        </div>
        {mode === "active" && canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setJoinReqOpen(true)}>
              <UserCheck className="h-4 w-4" />
              Join requests{joinRequests.length > 0 ? ` (${joinRequests.length})` : ""}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setEditingMember(null);
                setEditorOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              New Member
            </Button>
          </div>
        ) : null}
      </div>

      {mode === "active" ? (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all", label: "All" },
              { key: "active", label: "Active" },
              { key: "expiring", label: "Expiring" },
              { key: "expired", label: "Expired" },
              { key: "dues", label: "Dues" },
              { key: "at-risk", label: "At risk" },
              { key: "frozen", label: "Frozen" },
              { key: "birthdays", label: "Birthdays" },
              { key: "no-plan", label: "No plan" },
              { key: "left", label: "Left" },
            ] as const
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === pill.key
                  ? "bg-[#E32636] text-white border-[#E32636]"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {pill.label} ({pillCounts[pill.key] || 0})
            </button>
          ))}
        </div>
      ) : null}

      <Card padding="p-0" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title={mode === "archive" ? "No archived members" : "No matching members"}
            description={
              mode === "archive"
                ? "Members you archive from the active roster will remain preserved here."
                : "Try clearing your search or register your first gym member."
            }
            action={
              mode === "active" && canEdit ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingMember(null);
                    setEditorOpen(true);
                  }}
                >
                  <UserPlus className="h-4 w-4" />
                  Add First Member
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#242424] bg-[#121212] text-left text-[11px] uppercase tracking-wider text-[#71717A]">
                  <th className="py-3.5 pl-5 pr-4 font-medium">Member</th>
                  <th className="py-3.5 pr-4 font-medium">Plan & Validity</th>
                  <th className="py-3.5 pr-4 font-medium">Balance</th>
                  <th className="py-3.5 pr-4 font-medium">Status</th>
                  <th className="py-3.5 pr-5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {filtered.map((m) => {
                  const st = memberStatus(m, today);
                  const tone =
                    st === "Active"
                      ? "ok"
                      : st === "Expiring"
                        ? "warn"
                        : st === "Expired"
                          ? "err"
                          : st === "Frozen"
                            ? "info"
                            : "muted";
                  return (
                    <tr key={m.id} className="hover:bg-white/[0.015] transition-colors">
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="flex items-center gap-3">
                          {m.photo ? (
                            <img
                              src={m.photo}
                              alt={m.name}
                              className="h-10 w-10 rounded-xl object-cover border border-[#2f2f2f] shrink-0"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-xl neu-inset flex items-center justify-center font-display text-base font-bold text-[#E32636] shrink-0">
                              {m.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-white truncate">{m.name}</div>
                            <div className="text-xs text-[#A1A1AA] font-mono-num truncate">
                              {m.phone} {m.memberCode ? `· ${m.memberCode}` : ""}
                              {isAdmin && mode === "active" && portalStatusMap[m.id] ? (
                                <span
                                  className={`ml-1.5 font-sans font-medium ${
                                    portalStatusMap[m.id] === "active"
                                      ? "text-[#4ADE80]"
                                      : portalStatusMap[m.id] === "invited"
                                        ? "text-[#FBBF24]"
                                        : "text-[#F87171]"
                                  }`}
                                >
                                  ·{" "}
                                  {portalStatusMap[m.id] === "active"
                                    ? "Portal active"
                                    : portalStatusMap[m.id] === "invited"
                                      ? "Invite sent"
                                      : "Portal off"}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="text-white">{m.plan}</div>
                        <div className="text-xs text-[#71717A] tabular-nums">
                          Ends {formatDate(m.endDate, state.settings.dateFormat)}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 font-mono-num">
                        {Number(m.pending || 0) > 0 ? (
                          <span className="text-[#FBBF24]">{money(m.pending)} due</span>
                        ) : (
                          <span className="text-[#4ADE80]">Clear</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4">
                        <StatusText tone={tone}>{st}</StatusText>
                      </td>
                      <td className="py-3.5 pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="View Profile & History"
                            onClick={() => setDetailMember(m)}
                            className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {mode === "active" && canEdit ? (
                            <>
                              {isAdmin && portalStatusMap[m.id] !== "active" ? (
                                <button
                                  type="button"
                                  title={portalStatusMap[m.id] === "invited" ? "Resend Portal Invite" : "Send Portal Login"}
                                  onClick={() => setPortalInviteMember(m)}
                                  className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#60A5FA] cursor-pointer"
                                >
                                  <KeyRound className="h-4 w-4" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                title="Membership Card"
                                onClick={() => setCardMember(m)}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                              >
                                <CreditCard className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="WhatsApp Message"
                                onClick={() =>
                                  onDraftWhatsApp(
                                    m,
                                    localizedDraftMessage(
                                      st === "Expired" || st === "Expiring"
                                        ? "expiry"
                                        : Number(m.pending || 0) > 0
                                          ? "due"
                                          : "general",
                                      m,
                                      state.settings,
                                    ),
                                  )
                                }
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                              >
                                <MessageSquare className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Renew Membership"
                                onClick={() => setRenewMember(m)}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#4ADE80] cursor-pointer"
                              >
                                <RefreshCw className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Edit Member"
                                onClick={() => {
                                  setEditingMember(m);
                                  setEditorOpen(true);
                                }}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title={m.frozen ? "Resume Membership" : "Freeze Membership"}
                                onClick={() => handleToggleFreeze(m)}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#38BDF8] cursor-pointer"
                              >
                                {m.frozen ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                title="Move to Archive"
                                onClick={() => handleArchive(m)}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#FBBF24] cursor-pointer"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            </>
                          ) : null}
                          {mode === "archive" && canEdit ? (
                            <button
                              type="button"
                              title="Restore Member"
                              onClick={() => handleRestore(m)}
                              className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#4ADE80] hover:bg-white/5 cursor-pointer"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              title="Delete Permanently"
                              onClick={() => setConfirmRemove(m)}
                              className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#F87171] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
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

      {/* Member Create / Edit Modal */}
      {editorOpen ? (
        <MemberEditorModal
          open={editorOpen}
          member={editingMember}
          plans={plans}
          branches={state.settings.branches || ["Main Branch"]}
          onClose={() => {
            setEditorOpen(false);
            setEditingMember(null);
          }}
          onSave={handleSaveMember}
          onToast={onToast}
        />
      ) : null}

      {/* Member Detail Drawer / Modal */}
      {detailMember ? (
        <MemberDetailModal
          member={detailMember}
          state={state}
          portalStatus={isAdmin ? portalStatusMap[detailMember.id] : undefined}
          onClose={() => setDetailMember(null)}
          onOpenCard={() => {
            setCardMember(detailMember);
            setDetailMember(null);
          }}
          onRefreshState={onRefreshState}
          onToast={onToast}
          onInvitePortal={
            isAdmin && portalStatusMap[detailMember.id] !== "active"
              ? () => {
                  const target = detailMember;
                  setDetailMember(null);
                  setPortalInviteMember(target);
                }
              : undefined
          }
        />
      ) : null}

      {/* Member Portal Login Invite Modal */}
      <InviteUserModal
        open={Boolean(portalInviteMember)}
        gymName={state.settings.name || "Black Demon Fitness"}
        members={state.members}
        initialEmail={portalInviteMember?.email || ""}
        initialName={portalInviteMember?.name || ""}
        initialPhone={portalInviteMember?.phone || ""}
        initialRole="member"
        initialMemberId={portalInviteMember?.id || ""}
        lockRole
        lockMember
        onClose={() => setPortalInviteMember(null)}
        onCreated={loadPortalStatuses}
        onToast={onToast}
        onOpenWhatsAppDraft={onOpenWhatsAppPhone}
      />

      {/* Renewal Modal */}
      {renewMember ? (
        <RenewModal
          member={renewMember}
          plans={plans}
          onClose={() => setRenewMember(null)}
          onRenew={handleRenewSubmit}
        />
      ) : null}

      {/* Membership Card Canvas Generator */}
      {cardMember ? (
        <MembershipCardModal
          member={cardMember}
          gymName={state.settings.name || "Black Demon Fitness"}
          dateFormat={state.settings.dateFormat}
          whatsappReady={whatsappReady}
          onClose={() => setCardMember(null)}
          onToast={onToast}
        />
      ) : null}

      {/* Permanent delete confirmation */}
      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Delete Member Permanently"
        message={`This will permanently remove ${confirmRemove?.name || ""} from the member roster. Consider archiving instead to preserve history.`}
        confirmLabel="Delete Permanently"
        danger
        onConfirm={() => confirmRemove && handlePermanentRemove(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
      />

      {/* Join requests modal */}
      <Modal
        open={joinReqOpen}
        title="Online join requests"
        subtitle="Approve self-registrations submitted from your Online join QR page."
        onClose={() => setJoinReqOpen(false)}
        maxWidth="max-w-lg"
      >
        {joinRequests.length === 0 ? (
          <EmptyState
            icon={<UserCheck className="h-5 w-5" />}
            title="No pending join requests"
            description="Share the Online join page link from Counter QR to accept new member applications."
          />
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {joinRequests.map((req) => (
              <div key={req.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-sm text-[var(--text-primary)]">{String(req.name || "Applicant")}</div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {String(req.phone || "")} · {String(req.plan || "Monthly")}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const plan = plans.find((p) => p.name === String(req.plan || "")) || plans[0];
                      const nextMember: Member = {
                        id: uid("mem"),
                        memberCode: `BDF${Math.floor(1000 + Math.random() * 9000)}`,
                        name: String(req.name || "Member"),
                        phone: String(req.phone || ""),
                        email: req.email ? String(req.email) : undefined,
                        plan: plan.name,
                        durationMonths: plan.durationMonths,
                        fee: plan.fee,
                        paid: 0,
                        pending: plan.fee,
                        joinDate: today,
                        startDate: today,
                        endDate: addMonths(today, plan.durationMonths),
                        createdAt: new Date().toISOString(),
                      };
                      onSaveState(
                        {
                          ...state,
                          members: [nextMember, ...state.members],
                          records: {
                            ...state.records,
                            joinRequests: joinRequests.filter((x) => x.id !== req.id),
                          },
                        },
                        `Approved join request for ${nextMember.name}`,
                      );
                      onToast(`${nextMember.name} added to members.`, "ok");
                    }}
                  >
                    Approve
                  </Button>
                  <button
                    type="button"
                    title="Reject"
                    onClick={() => {
                      onSaveState(
                        {
                          ...state,
                          records: {
                            ...state.records,
                            joinRequests: joinRequests.filter((x) => x.id !== req.id),
                          },
                        },
                        `Rejected join request for ${String(req.name || "")}`,
                      );
                    }}
                    className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

function MemberEditorModal({
  open,
  member,
  plans,
  branches,
  onClose,
  onSave,
  onToast,
}: {
  open: boolean;
  member: Member | null;
  plans: { name: string; durationMonths: number; fee: number }[];
  branches: string[];
  onClose: () => void;
  onSave: (m: Member, initialPayment?: { amount: number; method: string }) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const defaultPlan = plans[0];

  const [name, setName] = useState(member?.name || "");
  const [phone, setPhone] = useState(member?.phone || "");
  const [email, setEmail] = useState(member?.email || "");
  const [dob, setDob] = useState(member?.dob || "");
  const [gender, setGender] = useState(member?.gender || "Male");
  const [plan, setPlan] = useState(member?.plan || defaultPlan.name);
  const [durationMonths, setDurationMonths] = useState(member?.durationMonths || defaultPlan.durationMonths);
  const [fee, setFee] = useState(member?.fee ?? defaultPlan.fee);
  const [paidNow, setPaidNow] = useState(member ? Number(member.paid || 0) : defaultPlan.fee);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [startDate, setStartDate] = useState(member?.startDate || today);
  const [branch, setBranch] = useState(member?.branch || branches[0] || "Main Branch");
  const [emergencyContact, setEmergencyContact] = useState(member?.emergencyContact || "");
  const [address, setAddress] = useState(member?.address || "");
  const [notes, setNotes] = useState(member?.notes || "");
  const [whatsappOptIn, setWhatsappOptIn] = useState(Boolean(member?.whatsappOptIn));
  const [isMinor, setIsMinor] = useState(Boolean(member?.isMinor));
  const [guardianName, setGuardianName] = useState(member?.guardianName || "");
  const [guardianPhone, setGuardianPhone] = useState(member?.guardianPhone || "");
  const [guardianConsentConfirmed, setGuardianConsentConfirmed] = useState(Boolean(member?.guardianConsentConfirmed));
  const [photo, setPhoto] = useState(member?.photo || "");

  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      onToast("Camera access denied or unavailable on this device.", "warn");
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const minDim = Math.min(video.videoWidth, video.videoHeight);
    const sx = (video.videoWidth - minDim) / 2;
    const sy = (video.videoHeight - minDim) / 2;
    ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, 400, 400);
    setPhoto(canvas.toDataURL("image/jpeg", 0.8));
    stopCamera();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressMemberPhoto(file);
      setPhoto(compressed);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not process photo.", "err");
    }
  };

  const handlePlanChange = (selectedName: string) => {
    setPlan(selectedName);
    const found = plans.find((p) => p.name === selectedName);
    if (found) {
      setDurationMonths(found.durationMonths);
      setFee(found.fee);
      if (!member) setPaidNow(found.fee);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isMinor && (!guardianName.trim() || !guardianConsentConfirmed)) {
      onToast("For members under 18, enter guardian name and confirm consent.", "warn");
      return;
    }
    const stamp = new Date().toISOString();
    const numFee = Math.max(0, Number(fee || 0));
    const numPaid = Math.max(0, Number(paidNow || 0));
    const endDate = addMonths(startDate, Number(durationMonths || 1));
    const consentChanged = whatsappOptIn && !member?.whatsappOptIn;
    const next: Member = {
      id: member?.id || uid("mem"),
      memberCode: member?.memberCode || `BDF${Math.floor(1000 + Math.random() * 9000)}`,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      dob: dob || undefined,
      gender,
      plan,
      durationMonths: Number(durationMonths || 1),
      fee: numFee,
      paid: numPaid,
      pending: member ? Math.max(0, numFee - numPaid) : Math.max(0, numFee - numPaid),
      joinDate: member?.joinDate || today,
      startDate,
      endDate,
      branch,
      emergencyContact: emergencyContact.trim() || undefined,
      address: address.trim() || undefined,
      notes: notes.trim() || undefined,
      whatsappOptIn,
      whatsappOptOutAt: !whatsappOptIn && member?.whatsappOptIn ? stamp : member?.whatsappOptOutAt,
      consentAccepted: member?.consentAccepted || whatsappOptIn || undefined,
      consentAt: consentChanged ? stamp : member?.consentAt || (whatsappOptIn ? stamp : undefined),
      consentVersion: consentChanged ? "2026-12" : member?.consentVersion,
      consentSource: consentChanged ? "Desk Form" : member?.consentSource,
      isMinor: isMinor || undefined,
      guardianName: isMinor ? guardianName.trim() : undefined,
      guardianPhone: isMinor ? guardianPhone.trim() || undefined : undefined,
      guardianConsentConfirmed: isMinor ? guardianConsentConfirmed : undefined,
      guardianConsentAt: isMinor ? member?.guardianConsentAt || stamp : undefined,
      photo: photo || undefined,
      frozen: member?.frozen,
      membershipHistory: member?.membershipHistory || [
        {
          id: uid("hist"),
          plan,
          fee: numFee,
          paid: numPaid,
          pending: Math.max(0, numFee - numPaid),
          startDate,
          endDate,
          note: "Initial enrollment",
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: member?.createdAt || new Date().toISOString(),
    };
    onSave(next, member ? undefined : { amount: numPaid, method: paymentMethod });
  };

  return (
    <Modal
      open={open}
      title={member ? "Edit Member" : "Register New Member"}
      subtitle="Member profile, plan validity, photo capture, and WhatsApp consent."
      onClose={() => {
        stopCamera();
        onClose();
      }}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Photo section */}
        <div className="neu-inset p-4 flex flex-col sm:flex-row items-center gap-4">
          {cameraActive ? (
            <video ref={videoRef} className="h-24 w-24 rounded-2xl object-cover border border-[#E32636]" muted playsInline />
          ) : photo ? (
            <img src={photo} alt="Preview" className="h-24 w-24 rounded-2xl object-cover border border-[#2f2f2f]" />
          ) : (
            <div className="h-24 w-24 rounded-2xl bg-[#161616] border border-[#262626] flex items-center justify-center text-[#71717A]">
              <Camera className="h-7 w-7" />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl neu-btn text-xs font-medium cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Upload Photo
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="sr-only" />
            </label>
            {cameraActive ? (
              <>
                <Button variant="primary" size="sm" onClick={capturePhoto}>
                  Capture
                </Button>
                <Button variant="ghost" size="sm" onClick={stopCamera}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button variant="secondary" size="sm" onClick={startCamera}>
                <Camera className="h-3.5 w-3.5" />
                Live Camera
              </Button>
            )}
            {photo ? (
              <Button variant="ghost" size="sm" onClick={() => setPhoto("")}>
                Remove
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="mem-name">Full Name</FieldLabel>
            <Input id="mem-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-phone">Phone Number</FieldLabel>
            <Input id="mem-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile" />
          </div>
          <div>
            <FieldLabel htmlFor="mem-email" hint="Optional">Email</FieldLabel>
            <Input id="mem-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-dob" hint="Optional">Date of Birth</FieldLabel>
            <Input id="mem-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-plan">Membership Plan</FieldLabel>
            <Select id="mem-plan" value={plan} onChange={(e) => handlePlanChange(e.target.value)}>
              {plans.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} ({p.durationMonths}m · {money(p.fee)})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="mem-start">Start Date</FieldLabel>
            <Input id="mem-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-fee">Plan Fee (INR)</FieldLabel>
            <Input id="mem-fee" type="number" min={0} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-paid">{member ? "Total Paid (INR)" : "Paid Today (INR)"}</FieldLabel>
            <Input id="mem-paid" type="number" min={0} value={paidNow} onChange={(e) => setPaidNow(Number(e.target.value))} />
          </div>
          {!member ? (
            <div>
              <FieldLabel htmlFor="mem-method">Payment Method</FieldLabel>
              <Select id="mem-method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </Select>
            </div>
          ) : (
            <div>
              <FieldLabel htmlFor="mem-gender">Gender</FieldLabel>
              <Select id="mem-gender" value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </div>
          )}
          <div>
            <FieldLabel htmlFor="mem-branch">Branch</FieldLabel>
            <Select id="mem-branch" value={branch} onChange={(e) => setBranch(e.target.value)}>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="mem-ec" hint="Optional">Emergency Contact</FieldLabel>
            <Input id="mem-ec" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="mem-address" hint="Optional">Address</FieldLabel>
            <Input id="mem-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="mem-notes" hint="Optional">Notes</FieldLabel>
          <Textarea id="mem-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[70px]" />
        </div>

        <label className="flex items-start gap-3 neu-inset p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={whatsappOptIn}
            onChange={(e) => setWhatsappOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#E32636]"
          />
          <span className="text-xs text-[#D4D4D8] leading-relaxed">
            Member has given explicit opt-in consent to receive WhatsApp membership updates, receipts, and
            renewal reminders.
          </span>
        </label>

        <div className="neu-inset p-3.5 space-y-3">
          <label className="flex items-center gap-2.5 text-xs font-medium text-[#D4D4D8] cursor-pointer">
            <input
              type="checkbox"
              checked={isMinor}
              onChange={(e) => setIsMinor(e.target.checked)}
              className="h-4 w-4 accent-[#E32636]"
            />
            Member is under 18 years old (DPDP parent/guardian consent required)
          </label>
          {isMinor ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="mem-gname">Guardian Name</FieldLabel>
                  <Input
                    id="mem-gname"
                    required={isMinor}
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Parent / lawful guardian"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="mem-gphone" hint="Optional">Guardian Phone</FieldLabel>
                  <Input
                    id="mem-gphone"
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </div>
              <label className="flex items-start gap-2.5 text-xs text-[#A1A1AA] cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={guardianConsentConfirmed}
                  onChange={(e) => setGuardianConsentConfirmed(e.target.checked)}
                  required={isMinor}
                  className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
                />
                <span>Verifiable parent/guardian consent obtained on record.</span>
              </label>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={() => { stopCamera(); onClose(); }}>
            Cancel
          </Button>
          <Button variant="primary" type="submit">
            {member ? "Save Changes" : "Register Member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function MemberDetailModal({
  member,
  state,
  portalStatus,
  onClose,
  onOpenCard,
  onRefreshState,
  onToast,
  onInvitePortal,
}: {
  member: Member;
  state: GymState;
  portalStatus?: "active" | "disabled" | "invited";
  onClose: () => void;
  onOpenCard: () => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onInvitePortal?: () => void;
}) {
  const [detailTab, setDetailTab] = useState<"overview" | "progress">("overview");
  const stats = memberAttendanceStats(member.id, state.attendance);
  const memberPayments = state.payments.filter((p) => p.memberId === member.id);
  const memberAttendance = state.attendance.filter((a) => a.memberId === member.id).slice(0, 12);

  return (
    <Modal open title={member.name} subtitle={`${member.plan} · ${member.memberCode || member.id}`} onClose={onClose} maxWidth="max-w-3xl">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 neu-inset p-4">
          <div className="flex items-center gap-4">
            {member.photo ? (
              <img src={member.photo} alt={member.name} className="h-16 w-16 rounded-2xl object-cover border border-[#2f2f2f]" />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-[#181818] border border-[#2c2c2c] flex items-center justify-center font-display text-2xl font-bold text-[#E32636]">
                {member.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="text-xs space-y-1 text-[#A1A1AA]">
              <div className="text-sm font-medium text-white">{member.phone}</div>
              <div>{member.email || "No email recorded"}</div>
              <div>WhatsApp Opt-In: <span className={member.whatsappOptIn ? "text-[#4ADE80]" : "text-[#FBBF24]"}>{member.whatsappOptIn ? "Consented" : "Not opted in"}</span></div>
              {member.isMinor ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Minor (Under 18):{" "}
                    <span className="text-[#93C5FD]">
                      {member.guardianName || "Guardian on file"} (
                      {member.guardianVerificationMethod === "otp"
                        ? "OTP verified"
                        : member.guardianVerificationMethod === "in_person_id"
                          ? "ID verified"
                          : member.guardianConsentConfirmed
                            ? "ID verification pending"
                            : "Consent pending"}
                      )
                    </span>
                  </span>
                  {member.guardianVerificationMethod !== "otp" && member.guardianVerificationMethod !== "in_person_id" ? (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiRequest(`/api/members/${encodeURIComponent(member.id)}/verify-guardian`, {
                            method: "POST",
                          });
                          onToast("Guardian ID marked verified.", "ok");
                          onRefreshState?.();
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : "Could not verify guardian.", "err");
                        }
                      }}
                      className="text-[11px] font-semibold underline text-[#4ADE80] hover:text-white cursor-pointer"
                    >
                      Mark ID Verified
                    </button>
                  ) : null}
                </div>
              ) : null}
              {member.nomineeName ? (
                <div>Nominee (DPDP §14): <span className="text-[#D4D4D8]">{member.nomineeName}{member.nomineeRelation ? ` (${member.nomineeRelation})` : ""}</span></div>
              ) : null}
              {member.consentAt ? (
                <div>Privacy Consent Recorded: <span className="text-[#D4D4D8]">{member.consentAt.slice(0, 10)}{member.consentVersion ? ` (v${member.consentVersion})` : ""}</span></div>
              ) : null}
              {portalStatus ? (
                <div>
                  Portal Login:{" "}
                  <span
                    className={
                      portalStatus === "active"
                        ? "text-[#4ADE80]"
                        : portalStatus === "invited"
                          ? "text-[#FBBF24]"
                          : "text-[#F87171]"
                    }
                  >
                    {portalStatus === "active" ? "Active" : portalStatus === "invited" ? "Invite sent" : "Disabled"}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onInvitePortal ? (
              <Button variant="primary" size="sm" onClick={onInvitePortal}>
                <KeyRound className="h-3.5 w-3.5" />
                {portalStatus === "invited" ? "Resend Portal Invite" : "Send Portal Login"}
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={onOpenCard}>
              <CreditCard className="h-3.5 w-3.5" />
              Membership Card
            </Button>
          </div>
        </div>

        {/* Detail Modal Switcher */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => setDetailTab("overview")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              detailTab === "overview" ? "bg-[#E32636] text-white keep-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Overview &amp; Streaks
          </button>
          <button
            type="button"
            onClick={() => setDetailTab("progress")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              detailTab === "progress" ? "bg-[#E32636] text-white keep-white" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Progress &amp; PRs
          </button>
        </div>

        {detailTab === "overview" ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="neu-inset p-3">
                <div className="text-[#71717A]">Start Date</div>
                <div className="mt-1 text-white tabular-nums">{formatDate(member.startDate, state.settings.dateFormat)}</div>
              </div>
              <div className="neu-inset p-3">
                <div className="text-[#71717A]">Expiry Date</div>
                <div className="mt-1 text-white tabular-nums">{formatDate(member.endDate, state.settings.dateFormat)}</div>
              </div>
              <div className="neu-inset p-3">
                <div className="text-[#71717A]">Streak</div>
                <div className="mt-1 inline-flex items-center gap-1 font-mono-num text-white">
                  <Flame className="h-3.5 w-3.5 text-[#E32636]" />
                  {stats.currentStreak}d (best {stats.bestStreak}d)
                </div>
              </div>
              <div className="neu-inset p-3">
                <div className="text-[#71717A]">Pending Balance</div>
                <div className="mt-1 font-mono-num text-[#FBBF24]">{money(member.pending)}</div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-2">Payment History</h3>
              {memberPayments.length === 0 ? (
                <p className="text-xs text-[#71717A]">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#232323] neu-inset px-4">
                  {memberPayments.slice(0, 8).map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-white font-mono-num">{p.invoiceNumber || p.id}</span>{" "}
                        <span className="text-[#71717A]">· {p.method} · {formatDate(p.date, state.settings.dateFormat)}</span>
                      </div>
                      <div className="font-mono-num text-[#4ADE80]">{money(p.amount)} ({p.status})</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA] mb-2">Recent Attendance ({stats.totalVisits} total · {stats.last7Days}/7 last wk)</h3>
              {memberAttendance.length === 0 ? (
                <p className="text-xs text-[#71717A]">No attendance entries yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {memberAttendance.map((a) => (
                    <span key={a.id} className="neu-inset px-3 py-1.5 text-xs text-[#D4D4D8] tabular-nums">
                      {formatDate(a.date, state.settings.dateFormat)} · {a.time || "—"}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <MemberProgressPanel
            memberId={member.id}
            state={state}
            compact
            onRefreshState={onRefreshState}
            onToast={onToast}
          />
        )}
      </div>
    </Modal>
  );
}

function RenewModal({
  member,
  plans,
  onClose,
  onRenew,
}: {
  member: Member;
  plans: { name: string; durationMonths: number; fee: number }[];
  onClose: () => void;
  onRenew: (m: Member, plan: string, duration: number, fee: number, paid: number, method: string, start: string) => void;
}) {
  const today = todayISO();
  const baseStart = member.endDate && member.endDate > today ? member.endDate : today;
  const initialPlan = plans.find((p) => p.name === member.plan) || plans[0];

  const [planName, setPlanName] = useState(initialPlan.name);
  const [duration, setDuration] = useState(initialPlan.durationMonths);
  const [fee, setFee] = useState(initialPlan.fee);
  const [paid, setPaid] = useState(initialPlan.fee);
  const [method, setMethod] = useState("UPI");
  const [startDate, setStartDate] = useState(baseStart);

  return (
    <Modal open title="Renew Membership" subtitle={member.name} onClose={onClose} maxWidth="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRenew(member, planName, duration, fee, paid, method, startDate);
        }}
        className="space-y-4"
      >
        <div>
          <FieldLabel htmlFor="rn-plan">Renewal Plan</FieldLabel>
          <Select
            id="rn-plan"
            value={planName}
            onChange={(e) => {
              const found = plans.find((p) => p.name === e.target.value);
              setPlanName(e.target.value);
              if (found) {
                setDuration(found.durationMonths);
                setFee(found.fee);
                setPaid(found.fee);
              }
            }}
          >
            {plans.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} ({p.durationMonths}m · {money(p.fee)})
              </option>
            ))}
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel htmlFor="rn-start">Start Date</FieldLabel>
            <Input id="rn-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="rn-method">Method</FieldLabel>
            <Select id="rn-method" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="UPI">UPI</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="rn-fee">Fee (INR)</FieldLabel>
            <Input id="rn-fee" type="number" min={0} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
          </div>
          <div>
            <FieldLabel htmlFor="rn-paid">Collected Now</FieldLabel>
            <Input id="rn-paid" type="number" min={0} value={paid} onChange={(e) => setPaid(Number(e.target.value))} />
          </div>
        </div>
        <div className="text-xs text-[#A1A1AA] neu-inset p-3">
          New expiry date: <span className="text-white font-medium tabular-nums">{addMonths(startDate, duration)}</span>
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit">Confirm Renewal</Button>
        </div>
      </form>
    </Modal>
  );
}

function MembershipCardModal({
  member,
  gymName,
  dateFormat,
  whatsappReady,
  onClose,
  onToast,
}: {
  member: Member;
  gymName: string;
  dateFormat: "readable" | "numeric";
  whatsappReady: boolean;
  onClose: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = 960;
    const h = 560;
    canvas.width = w;
    canvas.height = h;

    // Background obsidian gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#141414");
    bg.addColorStop(1, "#090909");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle red glow
    const glow = ctx.createRadialGradient(w - 140, 80, 20, w - 140, 80, 380);
    glow.addColorStop(0, "rgba(227,38,54,0.34)");
    glow.addColorStop(1, "rgba(227,38,54,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Outer frame
    ctx.strokeStyle = "#2E2E2E";
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Top red strip
    ctx.fillStyle = "#E32636";
    ctx.fillRect(24, 24, w - 48, 8);

    // Brand
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText(gymName.toUpperCase(), 64, 108);
    ctx.fillStyle = "#E32636";
    ctx.font = "600 18px sans-serif";
    ctx.fillText("OFFICIAL MEMBERSHIP CARD", 64, 140);

    // Member info
    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("MEMBER", 64, 226);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 48px sans-serif";
    ctx.fillText(member.name, 64, 280);

    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("PLAN", 64, 360);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(member.plan, 64, 398);

    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("VALID UNTIL", 360, 360);
    ctx.fillStyle = "#4ADE80";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(formatDate(member.endDate, dateFormat), 360, 398);

    ctx.fillStyle = "#A1A1AA";
    ctx.font = "600 16px sans-serif";
    ctx.fillText("MEMBER CODE", 64, 476);
    ctx.fillStyle = "#E4E4E7";
    ctx.font = "bold 24px monospace";
    ctx.fillText(member.memberCode || member.id.slice(0, 10).toUpperCase(), 64, 508);

    if (member.photo) {
      const img = new Image();
      img.onload = () => {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(w - 260, 165, 190, 210, 20);
        ctx.clip();
        ctx.drawImage(img, w - 260, 165, 190, 210);
        ctx.restore();
        ctx.strokeStyle = "#E32636";
        ctx.lineWidth = 3;
        ctx.strokeRect(w - 260, 165, 190, 210);
      };
      img.src = member.photo;
    }
  }, [member, gymName, dateFormat]);

  const handleDownload = () => {
    const url = canvasRef.current?.toDataURL("image/png");
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `${member.name.replace(/\s+/g, "-").toLowerCase()}-membership-card.png`;
    a.click();
  };

  const handleSendWhatsApp = async () => {
    const imageDataUrl = canvasRef.current?.toDataURL("image/png");
    if (!imageDataUrl) {
      throw new Error("Membership card is still rendering.");
    }
    setSending(true);
    try {
      await apiRequest("/api/whatsapp/membership-card", {
        method: "POST",
        body: {
          memberId: member.id,
          cardImageDataUrl: imageDataUrl,
        },
      });
      onToast("Membership card dispatched via WhatsApp Cloud API.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not send card.", "warn");
      throw err;
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal open title="Membership Card" subtitle={`${member.name} · ${member.plan}`} onClose={onClose} maxWidth="max-w-3xl">
      <div className="space-y-5">
        <div className="rounded-2xl overflow-hidden border border-[#292929] bg-black">
          <canvas ref={canvasRef} className="w-full h-auto block" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <p className="text-xs text-[#A1A1AA]">
            {whatsappReady
              ? "Cloud API ready: card can be delivered directly if member opted in."
              : "WhatsApp Cloud API not enabled — download or print the card to share manually."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
            <Button variant="secondary" size="sm" onClick={handleDownload}>
              <Download className="h-3.5 w-3.5" />
              Download PNG
            </Button>
            {whatsappReady ? (
              <FoldSend
                type="button"
                onSend={handleSendWhatsApp}
                disabled={sending}
                icon={<Send className="h-3.5 w-3.5" />}
                label="Send on WhatsApp"
                pendingLabel="Sending"
                successLabel="Sent"
                retryLabel="Try again"
                background="#E32636"
                color="#fafafa"
                successColor="#8cd8b6"
                errorColor="#fde047"
                width={182}
                height={36}
                radius={10}
                foldDuration={480}
                flightDuration={570}
                resetDelay={1700}
              />
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
