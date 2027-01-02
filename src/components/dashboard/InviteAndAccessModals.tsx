import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  RotateCcw,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import { Button, FieldLabel, Input, Modal, Select } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import {
  ALL_TAB_DEFS,
  buildEmailInviteUrl,
  buildInviteShareMessage,
  buildWhatsAppInviteUrl,
  ROLE_DEFAULT_TABS,
  ROLE_LABELS,
  STAFF_ROLE_OPTIONS,
  TAB_GROUPS,
} from "@/src/lib/permissions";
import type { AppSection, Member, UserRole } from "@/src/types";

export interface ManagedUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean | number;
  member_id?: string | null;
  allowed_tabs?: string | null;
  allowedTabs?: string[] | null;
  google_linked?: boolean | number;
  created_at: string;
  last_login?: string | null;
}

export interface PendingInviteRow {
  email: string;
  role: UserRole;
  member_id?: string | null;
  allowed_tabs?: string | null;
  allowedTabs?: string[] | null;
  expires_at: number | string;
  created_at: string;
}

export function InviteUserModal({
  open,
  gymName,
  members,
  initialEmail = "",
  initialName = "",
  initialPhone = "",
  initialRole = "frontdesk",
  initialMemberId = "",
  lockRole = false,
  lockMember = false,
  onClose,
  onCreated,
  onToast,
  onOpenWhatsAppDraft,
}: {
  open: boolean;
  gymName: string;
  members: Member[];
  initialEmail?: string;
  initialName?: string;
  initialPhone?: string;
  initialRole?: Exclude<UserRole, "admin">;
  initialMemberId?: string;
  lockRole?: boolean;
  lockMember?: boolean;
  onClose: () => void;
  onCreated?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenWhatsAppDraft?: (phone: string, name: string, body: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [recipientName, setRecipientName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [role, setRole] = useState<Exclude<UserRole, "admin">>(initialRole);
  const [memberId, setMemberId] = useState(initialMemberId);
  const [useCustomTabs, setUseCustomTabs] = useState(false);
  const [customTabs, setCustomTabs] = useState<AppSection[]>(ROLE_DEFAULT_TABS[initialRole] || []);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [sendEmailNow, setSendEmailNow] = useState(false);
  const [emailStatusNote, setEmailStatusNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdUrl, setCreatedUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const pendingInviteUrlRef = React.useRef("");
  const pendingEmailNoteRef = React.useRef<{ tone: "ok" | "warn"; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setEmail(initialEmail);
    setRecipientName(initialName);
    setPhone(initialPhone);
    setRole(initialRole);
    setMemberId(initialMemberId);
    setUseCustomTabs(false);
    setCustomTabs(ROLE_DEFAULT_TABS[initialRole] || []);
    setCreatedUrl("");
    setEmailStatusNote(null);
    setCopied(false);
    apiRequest<{ configured?: boolean }>("/api/email/status")
      .then((res) => {
        const ready = Boolean(res.configured);
        setSmtpConfigured(ready);
        setSendEmailNow(ready);
      })
      .catch(() => {
        setSmtpConfigured(false);
        setSendEmailNow(false);
      });
  }, [open, initialEmail, initialName, initialPhone, initialRole, initialMemberId]);

  const handleRoleChange = (next: Exclude<UserRole, "admin">) => {
    setRole(next);
    setCustomTabs(ROLE_DEFAULT_TABS[next] || []);
    if (next !== "member") {
      setMemberId("");
    }
  };

  const toggleTab = (id: AppSection) => {
    if (id === "settings") return;
    setCustomTabs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const createInvite = async (deferReveal = false) => {
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        email: email.trim(),
        role,
        memberId: role === "member" ? memberId || undefined : undefined,
        recipientName: recipientName.trim() || resolvedMember?.name || undefined,
        sendEmail: smtpConfigured && sendEmailNow,
      };
      if (role !== "member" && useCustomTabs) {
        payload.allowedTabs = customTabs;
      }
      const res = await apiRequest<{
        inviteUrl?: string;
        token?: string;
        emailSent?: boolean;
        emailStatus?: string;
        emailError?: string | null;
      }>("/api/invites", {
        method: "POST",
        body: payload,
      });
      const url =
        res.inviteUrl ||
        `${window.location.origin}/login?invite=${encodeURIComponent(res.token || "")}`;
      const note = res.emailSent
        ? ({ tone: "ok", text: `Invite email sent to ${email.trim()}.` } as const)
        : res.emailStatus === "failed"
          ? ({
              tone: "warn",
              text: `Invite created, but automatic email failed${res.emailError ? `: ${res.emailError}` : "."} Use Share via Email or WhatsApp below.`,
            } as const)
          : null;
      if (deferReveal) {
        pendingInviteUrlRef.current = url;
        pendingEmailNoteRef.current = note;
      } else {
        setCreatedUrl(url);
        setEmailStatusNote(note);
      }
      onCreated?.();
      onToast(
        res.emailSent ? "Invite link created and emailed." : "48-hour invitation link created.",
        "ok",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not create invite link.", "err");
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createInvite(false);
    } catch {
      // Handled via toast above.
    }
  };

  const resolvedMember = role === "member" ? members.find((m) => m.id === memberId) : undefined;
  const shareName = recipientName.trim() || resolvedMember?.name || "";
  const sharePhone = phone.trim() || resolvedMember?.phone || "";
  const waUrl = createdUrl
    ? buildWhatsAppInviteUrl({
        inviteUrl: createdUrl,
        recipientName: shareName,
        gymName,
        roleLabel: ROLE_LABELS[role],
        phone: sharePhone,
      })
    : "";
  const mailUrl = createdUrl
    ? buildEmailInviteUrl({
        toEmail: email,
        inviteUrl: createdUrl,
        recipientName: shareName,
        gymName,
        roleLabel: ROLE_LABELS[role],
      })
    : "";

  const handleCopy = () => {
    navigator.clipboard?.writeText(createdUrl);
    setCopied(true);
    onToast("Invite link copied.", "ok");
    setTimeout(() => setCopied(false), 2000);
  };

  const assignableGroups = TAB_GROUPS.filter((g) => g !== "PORTAL" || role === "manager" || role === "frontdesk");

  return (
    <Modal
      open={open}
      title={role === "member" ? "Send Member Portal Login" : "Invite Staff / Login"}
      subtitle="Creates a single-use link that expires automatically in 48 hours."
      onClose={onClose}
      maxWidth={useCustomTabs && !createdUrl ? "max-w-2xl" : "max-w-md"}
    >
      {createdUrl ? (
        <div className="space-y-4">
          <div className="neu-inset p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#22C55E]">
                One-time link ready · {ROLE_LABELS[role]}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Valid 48h</span>
            </div>
            <code className="block text-xs font-mono-num text-[var(--text-primary)] break-all select-all">
              {createdUrl}
            </code>
          </div>

          {emailStatusNote ? (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                emailStatusNote.tone === "ok"
                  ? "border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]"
                  : "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]"
              }`}
            >
              {emailStatusNote.text}
            </div>
          ) : null}

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            This link is shown only once for security. Share it directly with{" "}
            <strong className="text-[var(--text-primary)]">{shareName || email}</strong> so they can set a
            password or sign in with Google.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white keep-white transition-colors"
            >
              <MessageSquare className="h-4 w-4" />
              Share on WhatsApp
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
            <a
              href={mailUrl}
              className="h-10 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white keep-white transition-colors"
            >
              <Mail className="h-4 w-4" />
              Share via Email
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
          </div>

          <Button variant="secondary" onClick={handleCopy} className="w-full">
            {copied ? <Check className="h-4 w-4 text-[#22C55E]" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied Link" : "Copy Link"}
          </Button>

          {onOpenWhatsAppDraft && sharePhone ? (
            <button
              type="button"
              onClick={() => {
                onOpenWhatsAppDraft(
                  sharePhone,
                  shareName || email,
                  buildInviteShareMessage({
                    inviteUrl: createdUrl,
                    recipientName: shareName,
                    gymName,
                    roleLabel: ROLE_LABELS[role],
                  }),
                );
                onClose();
              }}
              className="w-full text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
            >
              Or open draft inside WhatsApp Center
            </button>
          ) : null}

          <div className="flex justify-end pt-1">
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={role === "member" && lockMember ? "sm:col-span-2" : ""}>
              <FieldLabel htmlFor="inv-modal-email">Login Email</FieldLabel>
              <Input
                id="inv-modal-email"
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {!(role === "member" && lockMember) ? (
              <div>
                <FieldLabel htmlFor="inv-modal-phone" hint="For WhatsApp">
                  Phone Number
                </FieldLabel>
                <Input
                  id="inv-modal-phone"
                  type="tel"
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            ) : null}
          </div>

          {!lockRole ? (
            <div>
              <FieldLabel htmlFor="inv-modal-role">Role Preset</FieldLabel>
              <Select
                id="inv-modal-role"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as Exclude<UserRole, "admin">)}
              >
                <option value="manager">Manager (Full gym operations)</option>
                <option value="frontdesk">Front Desk (Members, billing & WhatsApp)</option>
                <option value="trainer">Trainer (Clients, workouts & classes)</option>
                <option value="accountant">Accountant (Billing, expenses & reports)</option>
                <option value="member">Member Portal (Read-only personal portal)</option>
              </Select>
            </div>
          ) : null}

          {role === "member" ? (
            <div>
              <FieldLabel htmlFor="inv-modal-member">Linked Member Profile</FieldLabel>
              {lockMember && resolvedMember ? (
                <div className="neu-inset px-3.5 py-2.5 text-sm text-[var(--text-primary)]">
                  {resolvedMember.name}{" "}
                  <span className="text-xs text-[var(--text-muted)]">· {resolvedMember.phone}</span>
                </div>
              ) : (
                <Select
                  id="inv-modal-member"
                  required
                  value={memberId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setMemberId(id);
                    const found = members.find((m) => m.id === id);
                    if (found) {
                      if (!email && found.email) setEmail(found.email);
                      if (!phone && found.phone) setPhone(found.phone);
                      if (!recipientName) setRecipientName(found.name);
                    }
                  }}
                >
                  <option value="">Select member...</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.phone})
                    </option>
                  ))}
                </Select>
              )}
              <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                Member Portal accounts only see their own plan, attendance, dues, and receipts.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-3 neu-inset p-3 cursor-pointer">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#E32636]" />
                  Customize allowed sidebar tabs for this person
                </div>
                <input
                  type="checkbox"
                  checked={useCustomTabs}
                  onChange={(e) => setUseCustomTabs(e.target.checked)}
                  className="h-4 w-4 accent-[#E32636]"
                />
              </label>

              {useCustomTabs ? (
                <div className="max-h-[270px] overflow-y-auto neu-inset p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {customTabs.length} tabs enabled (Settings stays on for passkeys)
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomTabs(ROLE_DEFAULT_TABS[role] || ["settings"])}
                      className="text-[11px] font-medium text-[#E32636] hover:underline cursor-pointer"
                    >
                      Reset to {ROLE_LABELS[role]} default
                    </button>
                  </div>
                  {assignableGroups.map((group) => {
                    const defs = ALL_TAB_DEFS.filter((t) => t.group === group);
                    return (
                      <div key={group} className="space-y-1.5">
                        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                          {group}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {defs.map((def) => {
                            const checked = customTabs.includes(def.id) || def.id === "settings";
                            return (
                              <label
                                key={def.id}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? "border-[#E32636]/50 bg-[#E32636]/10 text-[var(--text-primary)]"
                                    : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                                } ${def.id === "settings" ? "opacity-75 cursor-not-allowed" : ""}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={def.id === "settings"}
                                  onChange={() => toggleTab(def.id)}
                                  className="h-3.5 w-3.5 accent-[#E32636]"
                                />
                                <span className="truncate">{def.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}

          <label
            className={`flex items-start gap-2.5 neu-inset p-3 text-xs ${
              smtpConfigured ? "text-[var(--text-primary)] cursor-pointer" : "text-[var(--text-muted)] opacity-80 cursor-not-allowed"
            }`}
          >
            <input
              type="checkbox"
              checked={smtpConfigured && sendEmailNow}
              disabled={!smtpConfigured}
              onChange={(e) => setSendEmailNow(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#E32636]"
            />
            <span>
              {smtpConfigured ? (
                <>Send invite automatically by email to <strong>{email || "this address"}</strong></>
              ) : (
                <>Automatic email sending requires server SMTP settings — after generating, use <strong>Share via Email</strong> or <strong>Share on WhatsApp</strong>.</>
              )}
            </span>
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <FoldSend
              type="submit"
              disabled={submitting}
              onSend={() => createInvite(true)}
              onSuccess={() => {
                window.setTimeout(() => {
                  if (pendingInviteUrlRef.current) {
                    setCreatedUrl(pendingInviteUrlRef.current);
                    setEmailStatusNote(pendingEmailNoteRef.current);
                    pendingInviteUrlRef.current = "";
                    pendingEmailNoteRef.current = null;
                  }
                }, 600);
              }}
              label={smtpConfigured && sendEmailNow ? "Send Invite Link" : "Generate Invite Link"}
              pendingLabel="Sending"
              successLabel="Sent"
              retryLabel="Try again"
              background="#E32636"
              color="#fafafa"
              successColor="#8cd8b6"
              errorColor="#fde047"
              width={210}
              height={40}
              radius={12}
              foldDuration={480}
              flightDuration={570}
              resetDelay={1700}
            />
          </div>
        </form>
      )}
    </Modal>
  );
}

export function AccessTogglesModal({
  open,
  targetUser,
  onClose,
  onSaved,
  onToast,
}: {
  open: boolean;
  targetUser: ManagedUserRow | null;
  onClose: () => void;
  onSaved: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const [role, setRole] = useState<Exclude<UserRole, "admin">>("frontdesk");
  const [selectedTabs, setSelectedTabs] = useState<AppSection[]>([]);
  const [useRoleDefault, setUseRoleDefault] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !targetUser || targetUser.role === "admin") return;
    const safeRole = targetUser.role as Exclude<UserRole, "admin">;
    setRole(safeRole);
    const parsed = Array.isArray(targetUser.allowedTabs) && targetUser.allowedTabs.length > 0
      ? (targetUser.allowedTabs as AppSection[])
      : null;
    if (parsed) {
      setUseRoleDefault(false);
      setSelectedTabs(parsed.includes("settings") ? parsed : [...parsed, "settings"]);
    } else {
      setUseRoleDefault(true);
      setSelectedTabs(ROLE_DEFAULT_TABS[safeRole] || ["settings"]);
    }
  }, [open, targetUser]);

  if (!targetUser) return null;

  const isMember = role === "member";

  const handleRoleChange = (next: Exclude<UserRole, "admin">) => {
    setRole(next);
    setSelectedTabs(ROLE_DEFAULT_TABS[next] || ["settings"]);
    setUseRoleDefault(true);
  };

  const handleToggleTab = (tabId: AppSection) => {
    if (tabId === "settings") return;
    setUseRoleDefault(false);
    setSelectedTabs((prev) =>
      prev.includes(tabId) ? prev.filter((t) => t !== tabId) : [...prev, tabId],
    );
  };

  const handleReset = () => {
    setUseRoleDefault(true);
    setSelectedTabs(ROLE_DEFAULT_TABS[role] || ["settings"]);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiRequest(`/api/users/${targetUser.id}`, {
        method: "PATCH",
        body: {
          role,
          allowedTabs: isMember || useRoleDefault ? null : selectedTabs,
        },
      });
      onToast(`Updated access for ${targetUser.name}.`, "ok");
      onSaved();
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update access.", "err");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`Access · ${targetUser.name}`}
      subtitle={targetUser.email}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex-1 min-w-[200px]">
            <FieldLabel htmlFor="acc-role">Role Preset</FieldLabel>
            <Select
              id="acc-role"
              value={role}
              disabled={targetUser.role === "member"}
              onChange={(e) => handleRoleChange(e.target.value as Exclude<UserRole, "admin">)}
            >
              {STAFF_ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {targetUser.member_id ? <option value="member">Member Portal</option> : null}
            </Select>
          </div>
          {!isMember ? (
            <Button variant="secondary" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to {ROLE_LABELS[role]} default
            </Button>
          ) : null}
        </div>

        {isMember ? (
          <div className="neu-inset p-4 flex items-start gap-3 text-sm text-[var(--text-secondary)]">
            <Shield className="h-5 w-5 text-[#E32636] shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-[var(--text-primary)]">Member Portal (Read-only)</div>
              <p className="text-xs mt-1 leading-relaxed">
                Member portal accounts are strictly limited to their own membership card, dues, receipts,
                attendance history, and account security settings.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                {useRoleDefault
                  ? `Using default ${ROLE_LABELS[role]} tabs (${selectedTabs.length})`
                  : `Custom override active (${selectedTabs.length} tabs enabled)`}
              </span>
              <span className="text-[var(--text-muted)]">Enforced on sidebar & server API</span>
            </div>
            <div className="max-h-[360px] overflow-y-auto neu-inset p-4 space-y-4">
              {TAB_GROUPS.map((group) => {
                const defs = ALL_TAB_DEFS.filter((t) => t.group === group);
                return (
                  <div key={group} className="space-y-2">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      {group}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {defs.map((def) => {
                        const checked = selectedTabs.includes(def.id) || def.id === "settings";
                        return (
                          <label
                            key={def.id}
                            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                              checked
                                ? "border-[#E32636]/50 bg-[#E32636]/10 text-[var(--text-primary)]"
                                : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            } ${def.id === "settings" ? "opacity-75 cursor-not-allowed" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={def.id === "settings"}
                              onChange={() => handleToggleTab(def.id)}
                              className="h-3.5 w-3.5 accent-[#E32636]"
                            />
                            <span className="truncate">{def.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save Access"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
