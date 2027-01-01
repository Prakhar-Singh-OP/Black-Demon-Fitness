import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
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
} from "@/src/components/ui/Primitives";
import {
  AccessTogglesModal,
  InviteUserModal,
  type ManagedUserRow,
  type PendingInviteRow,
} from "@/src/components/dashboard/InviteAndAccessModals";
import { apiRequest } from "@/src/lib/api";
import { formatTimestamp, uid } from "@/src/lib/format";
import { ROLE_LABELS, STAFF_ROLE_OPTIONS } from "@/src/lib/permissions";
import type { GenericRecord, GymState, UserProfile, UserRole } from "@/src/types";

export function StaffView({
  state,
  user,
  onSaveState,
  onToast,
  onOpenWhatsAppPhone,
}: {
  state: GymState;
  user: UserProfile;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenWhatsAppPhone?: (phone: string, name: string, body: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const gymName = state.settings.name || "Black Demon Fitness";
  const roster = useMemo(() => (state.records.staff || []) as GenericRecord[], [state.records.staff]);

  // Backend login accounts & invites (admin only)
  const [accounts, setAccounts] = useState<ManagedUserRow[]>([]);
  const [invites, setInvites] = useState<PendingInviteRow[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  // Modals
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitePrefill, setInvitePrefill] = useState<{
    email: string;
    name: string;
    phone: string;
    role: Exclude<UserRole, "admin">;
  }>({ email: "", name: "", phone: "", role: "trainer" });
  const [accessTarget, setAccessTarget] = useState<ManagedUserRow | null>(null);

  // Staff directory editor
  const [rosterModal, setRosterModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<GenericRecord | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState("Trainer");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffShift, setStaffShift] = useState("Morning (6 AM - 2 PM)");
  const [staffSalary, setStaffSalary] = useState("");
  const [inviteAfterSave, setInviteAfterSave] = useState(true);
  const [confirmDeleteStaff, setConfirmDeleteStaff] = useState<GenericRecord | null>(null);

  const loadAccounts = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingAccounts(true);
    try {
      const res = await apiRequest<{ users: ManagedUserRow[]; invites: PendingInviteRow[] }>("/api/users");
      setAccounts(res.users || []);
      setInvites(res.invites || []);
    } catch {
      // Keep UI usable even if request fails momentarily
    } finally {
      setLoadingAccounts(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const staffAccounts = useMemo(
    () => accounts.filter((a) => a.role !== "member"),
    [accounts],
  );
  const memberAccounts = useMemo(
    () => accounts.filter((a) => a.role === "member"),
    [accounts],
  );

  const emailToAccount = useMemo(() => {
    const map = new Map<string, ManagedUserRow>();
    for (const a of accounts) map.set(a.email.toLowerCase(), a);
    return map;
  }, [accounts]);

  const emailToInvite = useMemo(() => {
    const map = new Map<string, PendingInviteRow>();
    for (const inv of invites) map.set(inv.email.toLowerCase(), inv);
    return map;
  }, [invites]);

  const openInviteModal = (prefill?: Partial<typeof invitePrefill>) => {
    setInvitePrefill({
      email: prefill?.email || "",
      name: prefill?.name || "",
      phone: prefill?.phone || "",
      role: prefill?.role || "frontdesk",
    });
    setInviteOpen(true);
  };

  const handleRoleChange = async (account: ManagedUserRow, nextRole: Exclude<UserRole, "admin" | "member">) => {
    try {
      await apiRequest(`/api/users/${account.id}`, {
        method: "PATCH",
        body: { role: nextRole },
      });
      await loadAccounts();
      onToast(`${account.name} changed to ${ROLE_LABELS[nextRole]}.`, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not change role.", "err");
    }
  };

  const handleToggleActive = async (account: ManagedUserRow) => {
    const nextActive = !Boolean(account.active);
    try {
      await apiRequest(`/api/users/${account.id}`, {
        method: "PATCH",
        body: { active: nextActive },
      });
      await loadAccounts();
      onToast(
        nextActive ? `${account.name} reactivated.` : `${account.name} deactivated and signed out.`,
        nextActive ? "ok" : "warn",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update account status.", "err");
    }
  };

  const openAddStaff = () => {
    setEditingStaff(null);
    setStaffName("");
    setStaffRole("Trainer");
    setStaffEmail("");
    setStaffPhone("");
    setStaffShift("Morning (6 AM - 2 PM)");
    setStaffSalary("");
    setInviteAfterSave(isAdmin);
    setRosterModal(true);
  };

  const openEditStaff = (row: GenericRecord) => {
    setEditingStaff(row);
    setStaffName(String(row.name || ""));
    setStaffRole(String(row.role || "Trainer"));
    setStaffEmail(String(row.email || ""));
    setStaffPhone(String(row.phone || ""));
    setStaffShift(String(row.shift || "Morning (6 AM - 2 PM)"));
    setStaffSalary(String(row.salary || ""));
    setInviteAfterSave(false);
    setRosterModal(true);
  };

  const mapStaffTitleToRole = (title: string): Exclude<UserRole, "admin" | "member"> => {
    const t = title.toLowerCase();
    if (t.includes("manager")) return "manager";
    if (t.includes("account")) return "accountant";
    if (t.includes("front") || t.includes("desk") || t.includes("recept")) return "frontdesk";
    return "trainer";
  };

  const handleSaveRoster = (e: React.FormEvent) => {
    e.preventDefault();
    const record: GenericRecord = {
      id: editingStaff?.id || uid("stf"),
      name: staffName.trim(),
      role: staffRole.trim() || "Staff",
      email: staffEmail.trim().toLowerCase(),
      phone: staffPhone.trim(),
      shift: staffShift.trim(),
      salary: staffSalary ? Number(staffSalary) : 0,
    };
    const nextList = editingStaff
      ? roster.map((r) => (r.id === record.id ? record : r))
      : [record, ...roster];

    onSaveState(
      {
        ...state,
        records: { ...state.records, staff: nextList },
      },
      editingStaff ? `Updated staff profile ${record.name}` : `Added staff member ${record.name}`,
    );
    setRosterModal(false);
    onToast(editingStaff ? "Staff profile updated." : "Staff member added.", "ok");

    if (!editingStaff && isAdmin && inviteAfterSave && record.email) {
      openInviteModal({
        email: String(record.email),
        name: String(record.name),
        phone: String(record.phone),
        role: mapStaffTitleToRole(String(record.role)),
      });
    }
  };

  const handleDeleteRoster = (row: GenericRecord) => {
    onSaveState(
      {
        ...state,
        records: {
          ...state.records,
          staff: roster.filter((r) => r.id !== row.id),
        },
      },
      `Removed staff profile ${String(row.name || "")}`,
    );
    onToast("Staff directory entry removed.", "info");
  };

  return (
    <div className="space-y-6">
      {/* Header matching Staff screenshot */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
            Staff &amp; Access
          </h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Invite staff to log in with role presets and custom per-tab access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button variant="secondary" onClick={() => openInviteModal({ role: "frontdesk" })}>
              <UserPlus className="h-4 w-4" />
              Invite Login
            </Button>
          ) : null}
          <Button variant="primary" onClick={openAddStaff}>
            <Plus className="h-4 w-4" />
            Add Staff
          </Button>
        </div>
      </div>

      {/* Login Accounts Table (Owner/Admin) */}
      {isAdmin ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#E32636]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Staff Login Accounts ({staffAccounts.length})
              </span>
            </div>
            <button
              type="button"
              onClick={loadAccounts}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingAccounts ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-5">User / Email</th>
                  <th className="py-3 px-5">Role</th>
                  <th className="py-3 px-5">Access</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {staffAccounts.map((acc) => {
                  const isOwner = acc.role === "admin";
                  const isActive = Boolean(acc.active);
                  const customCount = Array.isArray(acc.allowedTabs) ? acc.allowedTabs.length : 0;
                  return (
                    <tr key={acc.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-[var(--text-primary)]">{acc.name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{acc.email}</div>
                      </td>
                      <td className="py-3.5 px-5">
                        {isOwner ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#0F2744] text-white keep-white">
                            Owner
                          </span>
                        ) : (
                          <select
                            value={acc.role}
                            onChange={(e) =>
                              handleRoleChange(acc, e.target.value as Exclude<UserRole, "admin" | "member">)
                            }
                            aria-label={`Change role for ${acc.name}`}
                            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)] cursor-pointer focus:outline-none focus:border-[#E32636]"
                          >
                            {STAFF_ROLE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusText tone={isActive ? "ok" : "err"}>
                            {isActive ? "Active" : "Disabled"}
                          </StatusText>
                          {!isOwner && customCount > 0 ? (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              · {customCount} custom tabs
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-2">
                          {isOwner ? (
                            <span className="text-xs text-[var(--text-muted)]">Full access</span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setAccessTarget(acc)}
                                className="h-8 px-3 rounded-lg text-xs font-medium text-[#6366F1] hover:bg-[#6366F1]/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Shield className="h-3.5 w-3.5" />
                                Access
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(acc)}
                                className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                  isActive
                                    ? "text-[#EF4444] hover:bg-[#EF4444]/10"
                                    : "text-[#22C55E] hover:bg-[#22C55E]/10"
                                }`}
                              >
                                {isActive ? "Disable" : "Enable"}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {staffAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-[var(--text-muted)]">
                      No login accounts found.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* Pending Invitations */}
      {isAdmin && invites.length > 0 ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-divider)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#F59E0B]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Pending Invites ({invites.length})
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              Original link is hidden for security — regenerate if needed
            </span>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {invites.map((inv, idx) => (
              <div
                key={`${inv.email}-${idx}`}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {inv.email}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {ROLE_LABELS[inv.role]}
                    {Array.isArray(inv.allowedTabs) && inv.allowedTabs.length > 0
                      ? ` · ${inv.allowedTabs.length} custom tabs`
                      : ""}
                    {" · Expires "}
                    {formatTimestamp(new Date(Number(inv.expires_at)).toISOString())}
                  </div>
                </div>
                {inv.role !== "member" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      openInviteModal({
                        email: inv.email,
                        role: inv.role as Exclude<UserRole, "admin">,
                      })
                    }
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    New Link
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Active Member Portal Logins summary */}
      {isAdmin && memberAccounts.length > 0 ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-divider)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#22C55E]" />
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Member Portal Accounts ({memberAccounts.length})
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              Manage invites directly from Members → Portal Login
            </span>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {memberAccounts.slice(0, 8).map((acc) => {
              const isActive = Boolean(acc.active);
              return (
                <div
                  key={acc.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{acc.name}</div>
                    <div className="text-xs text-[var(--text-muted)]">{acc.email}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusText tone={isActive ? "ok" : "err"}>
                      {isActive ? "Active" : "Disabled"}
                    </StatusText>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(acc)}
                      className={`text-xs font-medium cursor-pointer ${
                        isActive ? "text-[#EF4444]" : "text-[#22C55E]"
                      }`}
                    >
                      {isActive ? "Disable" : "Enable"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* Staff Directory Table (preserves existing staff roster CRUD) */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border-divider)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#8B5CF6]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Staff Directory ({roster.length})
            </span>
          </div>
          <Button variant="ghost" size="sm" onClick={openAddStaff}>
            <Plus className="h-3.5 w-3.5" />
            Add Profile
          </Button>
        </div>

        {roster.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No staff directory entries yet"
            description="Add trainers, receptionists, or managers to track shifts, salary, and send login invites."
            action={
              <Button variant="primary" size="sm" onClick={openAddStaff}>
                <Plus className="h-4 w-4" />
                Add Staff
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 px-5">Staff Member</th>
                  <th className="py-3 px-5">Position &amp; Shift</th>
                  <th className="py-3 px-5">Login Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {roster.map((row) => {
                  const rowEmail = String(row.email || "").toLowerCase();
                  const linkedAcc = rowEmail ? emailToAccount.get(rowEmail) : undefined;
                  const pendingInv = !linkedAcc && rowEmail ? emailToInvite.get(rowEmail) : undefined;
                  return (
                    <tr key={row.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-[var(--text-primary)]">
                          {String(row.name || "Unnamed")}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {String(row.phone || "No phone")}
                          {rowEmail ? ` · ${rowEmail}` : ""}
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="text-[var(--text-primary)]">{String(row.role || "Staff")}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {String(row.shift || "Flexible shift")}
                        </div>
                      </td>
                      <td className="py-3.5 px-5">
                        {linkedAcc ? (
                          <StatusText tone={Boolean(linkedAcc.active) ? "ok" : "err"}>
                            {Boolean(linkedAcc.active)
                              ? `Login active (${ROLE_LABELS[linkedAcc.role]})`
                              : "Login disabled"}
                          </StatusText>
                        ) : pendingInv ? (
                          <StatusText tone="warn">Invite pending</StatusText>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">No login yet</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          {isAdmin && !linkedAcc ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                openInviteModal({
                                  email: rowEmail,
                                  name: String(row.name || ""),
                                  phone: String(row.phone || ""),
                                  role: mapStaffTitleToRole(String(row.role || "")),
                                })
                              }
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Invite
                            </Button>
                          ) : null}
                          <button
                            type="button"
                            title="Edit Staff"
                            onClick={() => openEditStaff(row)}
                            className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Delete Staff"
                            onClick={() => setConfirmDeleteStaff(row)}
                            className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-secondary)] hover:text-[#EF4444] cursor-pointer"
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

      {/* Add / Edit Staff Directory Modal */}
      <Modal
        open={rosterModal}
        title={editingStaff ? "Edit Staff Member" : "Add Staff Member"}
        subtitle="Creates a staff profile for shifts and payroll, with an optional login invite."
        onClose={() => setRosterModal(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveRoster} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="stf-name">Full Name</FieldLabel>
              <Input
                id="stf-name"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g. Rahul Verma"
              />
            </div>
            <div>
              <FieldLabel htmlFor="stf-role">Position</FieldLabel>
              <Select
                id="stf-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
              >
                <option value="Manager">Manager</option>
                <option value="Trainer">Trainer</option>
                <option value="Front Desk">Front Desk</option>
                <option value="Accountant">Accountant</option>
                <option value="Cleaner / Support">Cleaner / Support</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="stf-phone">Phone Number</FieldLabel>
              <Input
                id="stf-phone"
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="10-digit mobile"
              />
            </div>
            <div>
              <FieldLabel htmlFor="stf-email" hint="For login invite">
                Email Address
              </FieldLabel>
              <Input
                id="stf-email"
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="staff@example.com"
              />
            </div>
            <div>
              <FieldLabel htmlFor="stf-shift">Shift</FieldLabel>
              <Input
                id="stf-shift"
                value={staffShift}
                onChange={(e) => setStaffShift(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="stf-salary" hint="Optional">
                Monthly Salary (INR)
              </FieldLabel>
              <Input
                id="stf-salary"
                type="number"
                min={0}
                value={staffSalary}
                onChange={(e) => setStaffSalary(e.target.value)}
              />
            </div>
          </div>

          {!editingStaff && isAdmin ? (
            <label className="flex items-start gap-2.5 neu-inset p-3 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={inviteAfterSave}
                onChange={(e) => setInviteAfterSave(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#E32636]"
              />
              <span>
                Open a 48-hour login invite link right after saving (requires email address).
              </span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="ghost" onClick={() => setRosterModal(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingStaff ? "Save Changes" : "Add Staff"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Invite Modal */}
      <InviteUserModal
        open={inviteOpen}
        gymName={gymName}
        members={state.members}
        initialEmail={invitePrefill.email}
        initialName={invitePrefill.name}
        initialPhone={invitePrefill.phone}
        initialRole={invitePrefill.role}
        onClose={() => setInviteOpen(false)}
        onCreated={loadAccounts}
        onToast={onToast}
        onOpenWhatsAppDraft={onOpenWhatsAppPhone}
      />

      {/* Custom Tab Access Modal */}
      <AccessTogglesModal
        open={Boolean(accessTarget)}
        targetUser={accessTarget}
        onClose={() => setAccessTarget(null)}
        onSaved={loadAccounts}
        onToast={onToast}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteStaff)}
        title="Remove Staff Entry"
        message={`Remove ${String(confirmDeleteStaff?.name || "this staff member")} from the staff directory? Any existing login account can be disabled separately above.`}
        confirmLabel="Remove"
        danger
        onConfirm={() => confirmDeleteStaff && handleDeleteRoster(confirmDeleteStaff)}
        onClose={() => setConfirmDeleteStaff(null)}
      />
    </div>
  );
}
