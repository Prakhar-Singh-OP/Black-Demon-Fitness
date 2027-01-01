import React, { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import {
  Check,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import {
  Button,
  Card,
  FieldLabel,
  Input,
  Select,
  StatusText,
} from "@/src/components/ui/Primitives";
import {
  AccessTogglesModal,
  InviteUserModal,
  type ManagedUserRow,
} from "@/src/components/dashboard/InviteAndAccessModals";
import { apiRequest } from "@/src/lib/api";
import { compressMemberPhoto, downloadFile, formatTimestamp, todayISO } from "@/src/lib/format";
import { ROLE_LABELS, STAFF_ROLE_OPTIONS } from "@/src/lib/permissions";
import type { AuditEvent, ContactEnquiry, DataBreachIncident, DpdpVendorDpa, GymState, PrivacyRequest, UserProfile, UserRole } from "@/src/types";

interface PasskeyRow {
  id: string;
  device_name: string;
  created_at: string;
  last_used_at?: string | null;
}

export function SettingsView({
  state,
  user,
  initialTab = "gym",
  onSaveState,
  onRefreshState,
  onToast,
  onOpenWhatsAppPhone,
}: {
  state: GymState;
  user: UserProfile;
  initialTab?: "gym" | "security" | "accounts" | "audit" | "backups" | "enquiries" | "privacy";
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenWhatsAppPhone?: (phone: string, name: string, body: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const isManager = ["admin", "manager"].includes(user.role);
  const [tab, setTab] = useState(initialTab);

  // Gym settings form
  const [gymName, setGymName] = useState(state.settings.name || "");
  const [owner, setOwner] = useState(state.settings.owner || "");
  const [phone, setPhone] = useState(state.settings.phone || "");
  const [email, setEmail] = useState(state.settings.email || "");
  const [address, setAddress] = useState(state.settings.address || "");
  const [description, setDescription] = useState(state.settings.description || "");
  const [logo, setLogo] = useState(state.settings.logo || "");
  const [upi, setUpi] = useState(state.settings.upi || "");
  const [taxId, setTaxId] = useState(state.settings.taxId || "");
  const [chargeGst, setChargeGst] = useState(Boolean(state.settings.chargeGst));
  const [gstRate, setGstRate] = useState(Number(state.settings.gstRate ?? 18));
  const [invoicePrefix, setInvoicePrefix] = useState(state.settings.invoicePrefix || "BDF");
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState(state.settings.nextInvoiceNumber || 1001);
  const [dateFormat, setDateFormat] = useState<"readable" | "numeric">(state.settings.dateFormat || "readable");
  const [messageLanguage, setMessageLanguage] = useState<"en" | "hindi" | "hinglish">(state.settings.messageLanguage || "en");

  // DPDP privacy settings & requests
  const [privacyContactName, setPrivacyContactName] = useState(state.settings.privacyContactName || "");
  const [privacyContactEmail, setPrivacyContactEmail] = useState(state.settings.privacyContactEmail || "");
  const [privacyContactPhone, setPrivacyContactPhone] = useState(state.settings.privacyContactPhone || "");
  const [dataRetentionMonths, setDataRetentionMonths] = useState(Number(state.settings.dataRetentionMonths ?? 24));
  const [privacyNoticeVersion, setPrivacyNoticeVersion] = useState(state.settings.privacyNoticeVersion || "2027-01");
  const [preErasureNoticeHours, setPreErasureNoticeHours] = useState(Number(state.settings.preErasureNoticeHours ?? 48));
  const [dpdpAuditRetentionDays, setDpdpAuditRetentionDays] = useState(Number(state.settings.dpdpAuditRetentionDays ?? 365));
  const [consentManagerContactUrl, setConsentManagerContactUrl] = useState(state.settings.consentManagerContactUrl || "");
  const [resolvingReqId, setResolvingReqId] = useState("");
  const [retentionReport, setRetentionReport] = useState<{
    retentionMonths: number;
    preErasureNoticeHours: number;
    smtpConfigured: boolean;
    overdueCount: number;
    pendingNoticeCount: number;
    warnedCount: number;
    eligibleToPurgeCount: number;
  } | null>(null);
  const [auditRetention, setAuditRetention] = useState<{
    minimumRetentionDays: number;
    immutableLock: boolean;
    totalEvents: number;
    oldestEventAt: string | null;
    olderThan365DaysCount: number;
  } | null>(null);
  const [breaches, setBreaches] = useState<DataBreachIncident[]>([]);
  const [breachTitle, setBreachTitle] = useState("");
  const [breachSeverity, setBreachSeverity] = useState<DataBreachIncident["severity"]>("medium");
  const [breachCategories, setBreachCategories] = useState("Name, phone, membership records");
  const [breachDesc, setBreachDesc] = useState("");
  const [breachMitigation, setBreachMitigation] = useState("");
  const [breachBusy, setBreachBusy] = useState(false);
  const [retentionBusy, setRetentionBusy] = useState(false);
  const [backupPassphrase, setBackupPassphrase] = useState("");
  const [restorePassphrase, setRestorePassphrase] = useState("");
  const [encryptingBackup, setEncryptingBackup] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  const DEFAULT_VENDORS = [
    "Hosting & Database (Render / PostgreSQL)",
    "Google OAuth (Sign-In)",
    "Meta WhatsApp Business Cloud API",
    "SMTP Email Provider",
    "PhonePe Payment Gateway",
    "ZKTeco Biometric Terminals",
  ];
  const [vendorDpas, setVendorDpas] = useState<DpdpVendorDpa[]>(() => {
    const existing = state.settings.dpdpVendorDpas || [];
    return DEFAULT_VENDORS.map((v) => {
      const hit = existing.find((d) => d.vendor === v);
      return hit || { vendor: v, status: "pending", signedDate: "", notes: "" };
    });
  });
  const [legalReviewer, setLegalReviewer] = useState(state.settings.dpdpLegalReview?.reviewerName || "");
  const [legalReviewedAt, setLegalReviewedAt] = useState(state.settings.dpdpLegalReview?.reviewedAt || "");
  const [legalLanguages, setLegalLanguages] = useState<string[]>(state.settings.dpdpLegalReview?.languagesReviewed || []);

  // Passkeys
  const [passkeys, setPasskeys] = useState<PasskeyRow[]>([]);
  const [deviceLabel, setDeviceLabel] = useState("");
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  // Staff accounts & invites
  const [users, setUsers] = useState<ManagedUserRow[]>([]);
  const [inviteModal, setInviteModal] = useState(false);
  const [accessTarget, setAccessTarget] = useState<ManagedUserRow | null>(null);

  // Audit & contact enquiries
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [contactEnquiries, setContactEnquiries] = useState<ContactEnquiry[]>([]);
  const [googleReady, setGoogleReady] = useState<boolean>(false);
  const [smtpReady, setSmtpReady] = useState<boolean>(false);
  const [checkingIntegrations, setCheckingIntegrations] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadPasskeys = async () => {
    try {
      const res = await apiRequest<{ credentials: PasskeyRow[] }>("/api/auth/webauthn/credentials");
      setPasskeys(res.credentials || []);
    } catch {}
  };

  const loadUsers = async () => {
    if (!isAdmin) return;
    try {
      const res = await apiRequest<{ users: ManagedUserRow[] }>("/api/users");
      setUsers(res.users || []);
    } catch {}
  };

  const loadAudit = async () => {
    if (!isManager) return;
    try {
      const res = await apiRequest<{ events: AuditEvent[] }>("/api/audit");
      setAuditEvents(res.events || []);
    } catch {}
  };

  const loadEnquiries = async () => {
    if (!isAdmin) return;
    try {
      const res = await apiRequest<{ enquiries: ContactEnquiry[] }>("/api/contact-enquiries");
      setContactEnquiries(res.enquiries || []);
    } catch {}
  };

  const loadIntegrations = async () => {
    setCheckingIntegrations(true);
    try {
      const [g, e] = await Promise.allSettled([
        apiRequest<{ configured: boolean }>("/api/auth/google/status"),
        apiRequest<{ configured: boolean }>("/api/email/status"),
      ]);
      setGoogleReady(g.status === "fulfilled" && Boolean(g.value.configured));
      setSmtpReady(e.status === "fulfilled" && Boolean(e.value.configured));
    } finally {
      setCheckingIntegrations(false);
    }
  };

  const loadDpdpOps = async () => {
    if (!isManager) return;
    try {
      const [ret, aud, br] = await Promise.allSettled([
        apiRequest<typeof retentionReport>("/api/privacy/retention-report"),
        apiRequest<typeof auditRetention>("/api/audit/retention-status"),
        apiRequest<{ breaches: DataBreachIncident[] }>("/api/privacy/breaches"),
      ]);
      if (ret.status === "fulfilled" && ret.value) setRetentionReport(ret.value);
      if (aud.status === "fulfilled" && aud.value) setAuditRetention(aud.value);
      if (br.status === "fulfilled" && br.value) setBreaches(br.value.breaches || []);
    } catch {}
  };

  useEffect(() => {
    if (tab === "security") {
      loadPasskeys();
      loadIntegrations();
    }
    if (tab === "accounts") loadUsers();
    if (tab === "audit") loadAudit();
    if (tab === "enquiries") loadEnquiries();
    if (tab === "privacy") {
      loadDpdpOps();
      loadIntegrations();
    }
  }, [tab]);

  const handleSaveGym = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          name: gymName.trim(),
          owner: owner.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          description: description.trim(),
          logo: logo || undefined,
          upi: upi.trim(),
          taxId: taxId.trim(),
          chargeGst,
          gstRate: Math.max(0, Math.min(50, Number(gstRate || 0))),
          invoicePrefix: invoicePrefix.trim() || "BDF",
          nextInvoiceNumber: Number(nextInvoiceNumber || 1001),
          dateFormat,
          messageLanguage,
        },
      },
      "Updated gym profile & regional settings",
    );
    onToast("Gym settings saved.", "ok");
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressMemberPhoto(file);
      setLogo(dataUrl);
      onToast("Logo ready — click Save Gym Profile to apply.", "info");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not process logo.", "err");
    }
  };

  const handleAddPasskey = async () => {
    setRegisteringPasskey(true);
    try {
      const options = await apiRequest<Parameters<typeof startRegistration>[0]["optionsJSON"]>(
        "/api/auth/webauthn/register/options",
        {
          method: "POST",
          body: { deviceName: deviceLabel.trim() || "Personal Device" },
        },
      );
      const attestation = await startRegistration({ optionsJSON: options });
      await apiRequest("/api/auth/webauthn/register/verify", {
        method: "POST",
        body: {
          deviceName: deviceLabel.trim() || "Personal Device",
          credential: attestation,
        },
      });
      setDeviceLabel("");
      await loadPasskeys();
      onToast("Passkey registered securely (public key stored only).", "ok");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not register passkey.";
      if (!msg.toLowerCase().includes("cancel") && !msg.toLowerCase().includes("abort")) {
        onToast(msg, "err");
      }
    } finally {
      setRegisteringPasskey(false);
    }
  };

  const handleRevokePasskey = async (id: string) => {
    try {
      await apiRequest(`/api/auth/webauthn/credentials/${id}`, { method: "DELETE" });
      await loadPasskeys();
      onToast("Passkey revoked.", "info");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not revoke passkey.", "err");
    }
  };

  const handleRoleChange = async (u: ManagedUserRow, nextRole: Exclude<UserRole, "admin" | "member">) => {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: "PATCH",
        body: { role: nextRole },
      });
      await loadUsers();
      onToast(`${u.name} changed to ${ROLE_LABELS[nextRole]}.`, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not change role.", "err");
    }
  };

  const handleToggleUser = async (u: ManagedUserRow) => {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: "PATCH",
        body: { active: !Boolean(u.active) },
      });
      await loadUsers();
      onToast(`Account ${Boolean(u.active) ? "deactivated" : "reactivated"}.`, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update account.", "err");
    }
  };

  const handleExportBackup = async () => {
    try {
      const data = await apiRequest<object>("/api/backup/export");
      downloadFile(
        `black-demon-fitness-backup-${todayISO()}.json`,
        JSON.stringify(data, null, 2),
        "application/json",
      );
      onToast("Full JSON backup exported.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not export backup.", "err");
    }
  };

  const handleExportEncryptedBackup = async () => {
    if (backupPassphrase.length < 10) {
      onToast("Enter a backup passphrase of at least 10 characters.", "warn");
      return;
    }
    setEncryptingBackup(true);
    try {
      const pkg = await apiRequest<object>("/api/backup/export-encrypted", {
        method: "POST",
        body: { passphrase: backupPassphrase },
      });
      downloadFile(
        `black-demon-fitness-backup-${todayISO()}.encrypted.json`,
        JSON.stringify(pkg, null, 2),
        "application/json",
      );
      setBackupPassphrase("");
      onRefreshState?.();
      onToast("Encrypted AES-256-GCM backup downloaded.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not encrypt backup.", "err");
    } finally {
      setEncryptingBackup(false);
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed?.format === "BDF_ENCRYPTED_BACKUP_V1") {
        if (!restorePassphrase) {
          onToast("Enter your backup passphrase first, then choose the encrypted file.", "warn");
          return;
        }
        const res = await apiRequest<{ state: GymState }>("/api/backup/decrypt", {
          method: "POST",
          body: { backup: parsed, passphrase: restorePassphrase },
        });
        if (!res.state || !Array.isArray(res.state.members)) throw new Error("Decrypted backup is invalid.");
        setRestorePassphrase("");
        onSaveState(res.state, `Restored encrypted backup from ${file.name}`);
        onToast("Encrypted backup decrypted and restored.", "ok");
        return;
      }
      const next = (parsed?.state || parsed) as GymState;
      if (!next || !Array.isArray(next.members)) throw new Error("Invalid backup JSON structure.");
      onSaveState(next, `Restored backup from ${file.name}`);
      onToast("Backup restored successfully.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Restore failed.", "err");
    } finally {
      e.target.value = "";
    }
  };

  const tabs: { id: typeof tab; label: string; show: boolean }[] = [
    { id: "gym", label: "Gym Profile", show: isAdmin },
    { id: "privacy", label: "DPDP Privacy", show: isManager },
    { id: "security", label: "Security & Passkeys", show: true },
    { id: "accounts", label: "Staff Accounts", show: isAdmin },
    { id: "enquiries", label: "Website Enquiries", show: isAdmin },
    { id: "backups", label: "Backups", show: isAdmin },
    { id: "audit", label: "Audit Log", show: isManager },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                tab === t.id
                  ? "bg-[#E32636] text-white"
                  : "neu-btn text-[#A1A1AA] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {/* Gym Profile */}
      {tab === "gym" && isAdmin ? (
        <Card>
          <form onSubmit={handleSaveGym} className="space-y-5 max-w-3xl">
            {/* Gym Logo upload */}
            <div className="neu-inset p-4 flex flex-wrap items-center gap-4">
              {logo ? (
                <img src={logo} alt="Gym logo" className="h-16 w-16 rounded-2xl object-cover border border-[var(--border-subtle)]" />
              ) : (
                <div className="h-16 w-16 rounded-2xl bg-[#FEF3C7] text-[#92400E] font-bold text-xl flex items-center justify-center">
                  {(gymName || "BD").slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl neu-btn text-xs font-medium cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Upload gym logo
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="sr-only" />
                </label>
                {logo ? (
                  <Button variant="ghost" size="sm" onClick={() => setLogo("")}>
                    Remove logo
                  </Button>
                ) : null}
                <span className="text-xs text-[var(--text-muted)]">Shown in sidebar, invoices, and Counter QR.</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="set-gym">Gym Name</FieldLabel>
                <Input id="set-gym" value={gymName} onChange={(e) => setGymName(e.target.value)} required />
              </div>
              <div>
                <FieldLabel htmlFor="set-owner">Owner Name</FieldLabel>
                <Input id="set-owner" value={owner} onChange={(e) => setOwner(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="set-phone">Gym Phone</FieldLabel>
                <Input id="set-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="set-email">Gym Email</FieldLabel>
                <Input id="set-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="set-addr">Address</FieldLabel>
                <Input id="set-addr" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="set-desc" hint="Optional">Gym Description</FieldLabel>
                <Input id="set-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short tagline shown on QR & receipts" />
              </div>
              <div>
                <FieldLabel htmlFor="set-upi">UPI ID (Displayed on receipts)</FieldLabel>
                <Input id="set-upi" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="gym@upi" />
              </div>
              <div>
                <FieldLabel htmlFor="set-tax">GST / Tax ID</FieldLabel>
                <Input id="set-tax" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
              </div>
              <div className="sm:col-span-2 neu-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-sm text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chargeGst}
                    onChange={(e) => setChargeGst(e.target.checked)}
                    className="h-4 w-4 accent-[#E32636]"
                  />
                  Charge GST to customers
                </label>
                {chargeGst ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--text-secondary)]">GST Rate (%)</span>
                    <Input
                      type="number"
                      min={0}
                      max={50}
                      value={gstRate}
                      onChange={(e) => setGstRate(Number(e.target.value))}
                      className="w-20 h-9"
                    />
                  </div>
                ) : null}
              </div>
              <div>
                <FieldLabel htmlFor="set-pref">Invoice Prefix</FieldLabel>
                <Input id="set-pref" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="set-next">Next Invoice Number</FieldLabel>
                <Input id="set-next" type="number" value={nextInvoiceNumber} onChange={(e) => setNextInvoiceNumber(Number(e.target.value))} />
              </div>
              <div>
                <FieldLabel htmlFor="set-df">Date Format</FieldLabel>
                <Select id="set-df" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as "readable" | "numeric")}>
                  <option value="readable">Readable (12 Jan 2026)</option>
                  <option value="numeric">DD/MM/YYYY</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="set-lang">Message Draft Language</FieldLabel>
                <Select id="set-lang" value={messageLanguage} onChange={(e) => setMessageLanguage(e.target.value as "en" | "hindi" | "hinglish")}>
                  <option value="en">English</option>
                  <option value="hindi">Hindi (हिन्दी)</option>
                  <option value="hinglish">Hinglish</option>
                </Select>
              </div>
            </div>
            <div className="pt-2">
              <Button variant="primary" type="submit">Save Gym Profile</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Security & Passkeys */}
      {tab === "security" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <Fingerprint className="h-6 w-6 text-[#E32636]" />
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-white">Device Passkeys</h2>
                <p className="text-xs text-[#A1A1AA]">
                  WebAuthn biometric sign-in (Face ID, Touch ID, Windows Hello). Only public keys are stored.
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <Input
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Device name (e.g. Owner iPhone)"
              />
              <Button variant="primary" onClick={handleAddPasskey} disabled={registeringPasskey}>
                <Plus className="h-4 w-4" />
                {registeringPasskey ? "Waiting..." : "Add Passkey"}
              </Button>
            </div>

            <div className="divide-y divide-[#232323] pt-2">
              {passkeys.length === 0 ? (
                <p className="text-xs text-[#71717A] py-4">No passkeys registered for your account yet.</p>
              ) : (
                passkeys.map((pk) => (
                  <div key={pk.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium text-white">{pk.device_name}</div>
                      <div className="text-xs text-[#71717A]">
                        Added {formatTimestamp(pk.created_at)}
                        {pk.last_used_at ? ` · Last used ${formatTimestamp(pk.last_used_at)}` : ""}
                      </div>
                    </div>
                    <Button variant="danger" size="sm" onClick={() => handleRevokePasskey(pk.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                      Revoke
                    </Button>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <KeyRound className="h-6 w-6 text-[#E32636]" />
              <h2 className="font-display text-2xl font-bold uppercase text-white">Account Security</h2>
            </div>
            <div className="text-sm text-[#D4D4D8] space-y-2 neu-inset p-4">
              <div><span className="text-[#71717A]">Signed in as:</span> {user.name}</div>
              <div><span className="text-[#71717A]">Email:</span> {user.email}</div>
              <div><span className="text-[#71717A]">Role:</span> <span className="capitalize">{user.role}</span></div>
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Sessions use HttpOnly cookies with CSRF protection and expire after 14 days. Always keep at least
              one password fallback alongside passkeys for account recovery.
            </p>
          </Card>

          {/* Live status for free server integrations (no secret inputs in UI) */}
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-[var(--text-primary)]">
                  Free Integrations Checklist
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Live server status for Google Sign-In, SMTP Email, and ZKTeco ADMS. Add credentials inside your host&apos;s <strong>Secrets</strong> panel and restart/redeploy.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={loadIntegrations} disabled={checkingIntegrations}>
                <RefreshCw className={`h-3.5 w-3.5 ${checkingIntegrations ? "animate-spin" : ""}`} />
                Refresh Status
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Google Sign-In */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">Google Sign-In</span>
                    <StatusText tone={googleReady ? "ok" : "warn"}>
                      {googleReady ? "Ready" : "Awaiting Secrets"}
                    </StatusText>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Free OAuth login with PKCE. Set <code className="font-mono-num">GOOGLE_CLIENT_ID</code>,{" "}
                    <code className="font-mono-num">GOOGLE_CLIENT_SECRET</code>, and{" "}
                    <code className="font-mono-num">GOOGLE_REDIRECT_URI</code> in Secrets.
                  </p>
                  <div className="pt-1">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Redirect URI</div>
                    <code className="text-[11px] font-mono-num text-[var(--text-primary)] break-all">
                      {`${window.location.origin}/auth/google/callback`}
                    </code>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/auth/google/callback`);
                    onToast("Google Redirect URI copied.", "ok");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Redirect URI
                </Button>
              </div>

              {/* SMTP Email */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">SMTP Email (Gmail)</span>
                    <StatusText tone={smtpReady ? "ok" : "warn"}>
                      {smtpReady ? "Ready" : "Awaiting Secrets"}
                    </StatusText>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Sends automatic staff &amp; member invite emails (free with Gmail App Password). Set{" "}
                    <code className="font-mono-num">SMTP_HOST</code> (<code className="font-mono-num">smtp.gmail.com</code>),{" "}
                    <code className="font-mono-num">SMTP_PORT</code> (<code className="font-mono-num">587</code>),{" "}
                    <code className="font-mono-num">SMTP_USER</code>, <code className="font-mono-num">SMTP_PASS</code>, and{" "}
                    <code className="font-mono-num">SMTP_FROM</code>.
                  </p>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {smtpReady ? "Active on Staff & Member Invites" : "Activates automatically once saved in Secrets"}
                </div>
              </div>

              {/* ZKTeco ADMS */}
              <div className="rounded-2xl border border-[#E32636]/35 bg-[var(--bg-inset)] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[var(--text-primary)]">ZKTeco ADMS</span>
                    <StatusText tone="ok">Ready</StatusText>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                    Direct biometric push check-ins—no monthly fee. Register your terminal&apos;s exact serial number under <strong>Devices</strong> and point ADMS here.
                  </p>
                  <div className="pt-1">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">ADMS Push URL</div>
                    <code className="text-[11px] font-mono-num text-[var(--text-primary)] break-all">
                      {`${window.location.origin}/iclock/cdata`}
                    </code>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/iclock/cdata`);
                    onToast("ZKTeco ADMS URL copied.", "ok");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy ADMS URL
                </Button>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Staff Accounts */}
      {tab === "accounts" && isAdmin ? (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <p className="text-sm text-[var(--text-secondary)]">
              Invite staff or members using expiring 48-hour single-use links with custom tab access.
            </p>
            <Button variant="primary" size="sm" onClick={() => setInviteModal(true)}>
              <UserPlus className="h-3.5 w-3.5" />
              Create Invite
            </Button>
          </div>
          <Card padding="p-0" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-5">Role</th>
                    <th className="py-3 px-5">Google</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
                  {users.map((u) => {
                    const isOwner = u.role === "admin";
                    const isMember = u.role === "member";
                    return (
                      <tr key={u.id}>
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-[var(--text-primary)]">{u.name}</div>
                          <div className="text-xs text-[var(--text-muted)]">{u.email}</div>
                        </td>
                        <td className="py-3.5 px-5">
                          {isOwner ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#0F2744] text-white keep-white">
                              Owner
                            </span>
                          ) : isMember ? (
                            <span className="text-xs text-[var(--text-secondary)]">Member Portal</span>
                          ) : (
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleRoleChange(u, e.target.value as Exclude<UserRole, "admin" | "member">)
                              }
                              className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs text-[var(--text-primary)] cursor-pointer"
                            >
                              {STAFF_ROLE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[var(--text-secondary)]">
                          {Boolean(u.google_linked) ? "Linked" : "—"}
                        </td>
                        <td className="py-3.5 px-5">
                          <StatusText tone={Boolean(u.active) ? "ok" : "err"}>
                            {Boolean(u.active) ? "Active" : "Deactivated"}
                          </StatusText>
                          {!isOwner && !isMember && Array.isArray(u.allowedTabs) && u.allowedTabs.length > 0 ? (
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {u.allowedTabs.length} custom tabs
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {u.id !== user.id && !isOwner ? (
                            <div className="inline-flex items-center gap-2">
                              {!isMember ? (
                                <Button variant="ghost" size="sm" onClick={() => setAccessTarget(u)}>
                                  <Shield className="h-3.5 w-3.5" />
                                  Access
                                </Button>
                              ) : null}
                              <Button variant="secondary" size="sm" onClick={() => handleToggleUser(u)}>
                                {Boolean(u.active) ? "Deactivate" : "Reactivate"}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">You</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      {/* Website Enquiries */}
      {tab === "enquiries" && isAdmin ? (
        <Card padding="p-0" className="overflow-hidden">
          {contactEnquiries.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#71717A]">
              <Mail className="h-6 w-6 mx-auto mb-2 text-[#52525B]" />
              No public website enquiries submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[#222222]">
              {contactEnquiries.map((eq) => (
                <div key={eq.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium text-white">{eq.name} {eq.gym_name ? `· ${eq.gym_name}` : ""}</div>
                    <span className="text-xs text-[#71717A] tabular-nums">{formatTimestamp(eq.created_at)}</span>
                  </div>
                  <div className="text-xs text-[#A1A1AA] mt-0.5">{eq.email} {eq.phone ? `· ${eq.phone}` : ""}</div>
                  <p className="mt-2.5 text-sm text-[#D4D4D8] leading-relaxed">{eq.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {/* Backups */}
      {tab === "backups" && isAdmin ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-4">
              <h2 className="font-display text-2xl font-bold uppercase text-white">Encrypted Backup (AES-256-GCM)</h2>
              <p className="text-xs text-[#A1A1AA]">
                Recommended for DPDP production safety. Encrypts your full snapshot with your passphrase before download (never stored on the server).
              </p>
              <Input
                type="password"
                value={backupPassphrase}
                onChange={(e) => setBackupPassphrase(e.target.value)}
                placeholder="Passphrase (min 10 characters)"
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={encryptingBackup} onClick={handleExportEncryptedBackup}>
                  <Download className="h-4 w-4" />
                  {encryptingBackup ? "Encrypting…" : "Download Encrypted Backup"}
                </Button>
                <Button variant="secondary" onClick={handleExportBackup}>
                  Plain JSON
                </Button>
              </div>
              {state.settings.dpdpEncryptedBackupVerifiedAt ? (
                <div className="text-[11px] text-[#4ADE80]">
                  Last encrypted backup: {formatTimestamp(state.settings.dpdpEncryptedBackupVerifiedAt)}
                </div>
              ) : null}
            </Card>
            <Card className="space-y-4">
              <h2 className="font-display text-2xl font-bold uppercase text-white">Restore from Backup</h2>
              <p className="text-xs text-[#A1A1AA]">
                Upload a plain JSON or encrypted <code className="text-white">.encrypted.json</code> backup. Enter the passphrase first for encrypted files.
              </p>
              <Input
                type="password"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
                placeholder="Passphrase (only for encrypted files)"
              />
              <label className="inline-flex items-center gap-2 h-10 px-4 rounded-xl neu-btn text-sm font-medium cursor-pointer">
                <Upload className="h-4 w-4" />
                Choose Backup File
                <input type="file" accept=".json,application/json" onChange={handleRestoreFile} className="sr-only" />
              </label>
            </Card>
          </div>
        </div>
      ) : null}

      {/* DPDP Privacy & Grievance Management */}
      {tab === "privacy" && isManager ? (
        <div className="space-y-5">
          {/* Live DPDP Launch Readiness Checklist */}
          <Card className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                DPDP Launch Readiness Checklist
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Live status of the operational, email, backup, vendor DPA, and legal review items required before production launch.
              </p>
            </div>
            {(() => {
              const officerOk = Boolean(
                (state.settings.privacyContactName || "").trim() &&
                (state.settings.privacyContactEmail || "").trim() &&
                (state.settings.privacyContactPhone || "").trim(),
              );
              const dpaPending = vendorDpas.filter((d) => d.status === "pending").length;
              const backupOk = Boolean(state.settings.dpdpEncryptedBackupVerifiedAt);
              const legalOk = Boolean(legalReviewer.trim() && legalReviewedAt && legalLanguages.includes("en"));
              const items = [
                {
                  label: "Grievance Officer Details",
                  ok: officerOk,
                  detail: officerOk
                    ? `${state.settings.privacyContactName} · ${state.settings.privacyContactEmail}`
                    : "Fill in Name, Email & Phone in the form below.",
                },
                {
                  label: "SMTP Automated Emails",
                  ok: smtpReady,
                  detail: smtpReady
                    ? "Configured on server — OTP, 48h warnings & breach notices enabled."
                    : "Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in server env.",
                },
                {
                  label: "Encrypted Production Backup",
                  ok: backupOk,
                  detail: backupOk
                    ? `Verified ${state.settings.dpdpEncryptedBackupVerifiedAt!.slice(0, 10)}`
                    : "Download an AES-256-GCM backup from Settings → Backups.",
                },
                {
                  label: "Vendor DPAs Signed",
                  ok: dpaPending === 0,
                  detail: dpaPending === 0 ? "All active vendors tracked." : `${dpaPending} vendor(s) still marked Pending below.`,
                },
                {
                  label: "Legal Counsel Notice Review",
                  ok: legalOk,
                  detail: legalOk
                    ? `Reviewed by ${legalReviewer} (${legalReviewedAt}) · ${legalLanguages.length}/10 languages`
                    : "Record lawyer review sign-off for English & regional notices below.",
                },
              ];
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  {items.map((it) => (
                    <div
                      key={it.label}
                      className={`rounded-xl border p-3 ${
                        it.ok ? "border-[#22C55E]/30 bg-[#22C55E]/5" : "border-[#F59E0B]/30 bg-[#F59E0B]/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{it.label}</span>
                        <StatusText tone={it.ok ? "ok" : "warn"}>{it.ok ? "Ready" : "Action Needed"}</StatusText>
                      </div>
                      <p className="mt-1 text-[11px] text-[#A1A1AA]">{it.detail}</p>
                    </div>
                  ))}
                </div>
              );
            })()}
            {isAdmin ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <FoldSend
                  type="button"
                  disabled={testingSmtp}
                  icon={<Mail className="h-3.5 w-3.5" />}
                  label="Send SMTP Test Email"
                  pendingLabel="Sending"
                  successLabel="Sent"
                  retryLabel="Try again"
                  background="#242426"
                  color="#fafafa"
                  borderColor="rgba(255,255,255,0.12)"
                  successColor="#8cd8b6"
                  errorColor="#f29b91"
                  width={215}
                  height={36}
                  radius={10}
                  foldDuration={480}
                  flightDuration={570}
                  resetDelay={1700}
                  onSend={async () => {
                    setTestingSmtp(true);
                    try {
                      const r = await apiRequest<{ sent: boolean; configured: boolean; error?: string; to?: string }>("/api/email/test", { method: "POST" });
                      if (r.sent) {
                        onToast(`Test email sent to ${r.to}.`, "ok");
                      } else {
                        const msg = r.error || "SMTP not configured on server yet.";
                        onToast(msg, "warn");
                        throw new Error(msg);
                      }
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Could not send test email.", "err");
                      throw err;
                    } finally {
                      setTestingSmtp(false);
                    }
                  }}
                />
                <Button size="sm" variant="secondary" onClick={() => setTab("backups")}>
                  <Download className="h-3.5 w-3.5" />
                  Go to Encrypted Backups
                </Button>
              </div>
            ) : null}
          </Card>

          {isAdmin ? (
            <Card className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-white flex items-center gap-2">
                  <Shield className="h-5 w-5 text-[#E32636]" />
                  DPDP Grievance Contact &amp; Retention Policy
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-1">
                  Displayed live on your public <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline text-white hover:text-[#E32636]">/privacy</a> notice (10 Indian languages) and inside <strong>Member Portal → Privacy &amp; Data</strong>. Have legal counsel review your final wording before launch.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSaveState(
                    {
                      ...state,
                      settings: {
                        ...state.settings,
                        privacyContactName: privacyContactName.trim(),
                        privacyContactEmail: privacyContactEmail.trim(),
                        privacyContactPhone: privacyContactPhone.trim(),
                        dataRetentionMonths: Math.max(6, Math.min(120, Math.round(Number(dataRetentionMonths) || 24))),
                        privacyNoticeVersion: privacyNoticeVersion.trim() || "2027-01",
                        preErasureNoticeHours: Math.max(48, Math.min(720, Math.round(Number(preErasureNoticeHours) || 48))),
                        dpdpAuditRetentionDays: Math.max(365, Math.min(3650, Math.round(Number(dpdpAuditRetentionDays) || 365))),
                        consentManagerContactUrl: consentManagerContactUrl.trim(),
                      },
                    },
                    "Updated DPDP 2027 privacy contact, notice & retention settings",
                  );
                  onToast("DPDP privacy settings saved.", "ok");
                }}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div>
                  <FieldLabel htmlFor="dpdp-name">Grievance Officer Name</FieldLabel>
                  <Input
                    id="dpdp-name"
                    value={privacyContactName}
                    onChange={(e) => setPrivacyContactName(e.target.value)}
                    placeholder={state.settings.owner || "Gym Owner"}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-email">Grievance Email</FieldLabel>
                  <Input
                    id="dpdp-email"
                    type="email"
                    value={privacyContactEmail}
                    onChange={(e) => setPrivacyContactEmail(e.target.value)}
                    placeholder="privacy@yourgym.com"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-phone">Grievance Phone</FieldLabel>
                  <Input
                    id="dpdp-phone"
                    value={privacyContactPhone}
                    onChange={(e) => setPrivacyContactPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-ret">Retention Period (Months)</FieldLabel>
                  <Input
                    id="dpdp-ret"
                    type="number"
                    min={6}
                    max={120}
                    value={dataRetentionMonths}
                    onChange={(e) => setDataRetentionMonths(Number(e.target.value))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-pre">Pre-Erasure Warning (Hours, min 48)</FieldLabel>
                  <Input
                    id="dpdp-pre"
                    type="number"
                    min={48}
                    max={720}
                    value={preErasureNoticeHours}
                    onChange={(e) => setPreErasureNoticeHours(Number(e.target.value))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-audit">Audit Log Retention (Days, min 365)</FieldLabel>
                  <Input
                    id="dpdp-audit"
                    type="number"
                    min={365}
                    max={3650}
                    value={dpdpAuditRetentionDays}
                    onChange={(e) => setDpdpAuditRetentionDays(Number(e.target.value))}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="dpdp-ver">Privacy Notice Version</FieldLabel>
                  <Input
                    id="dpdp-ver"
                    value={privacyNoticeVersion}
                    onChange={(e) => setPrivacyNoticeVersion(e.target.value)}
                    placeholder="2027-01"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-1">
                  <FieldLabel htmlFor="dpdp-cm" hint="Optional HTTPS URL">Consent Manager Portal Link</FieldLabel>
                  <Input
                    id="dpdp-cm"
                    value={consentManagerContactUrl}
                    onChange={(e) => setConsentManagerContactUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="flex items-end">
                  <Button variant="primary" type="submit" className="w-full sm:w-auto">
                    Save DPDP Settings
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {/* Vendor DPA Register & Legal Counsel Sign-Off Tracker */}
          {isAdmin ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <Card className="space-y-3">
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Vendor DPA Register
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Track signed Data Processing Agreements for every third-party processor you enable in production.
                </p>
                <div className="space-y-2">
                  {vendorDpas.map((d, idx) => (
                    <div key={d.vendor} className="rounded-xl border border-[#242424] bg-[#111] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-white min-w-[160px] flex-1">{d.vendor}</span>
                      <select
                        aria-label={`DPA status for ${d.vendor}`}
                        value={d.status}
                        onChange={(e) => {
                          const status = e.target.value as DpdpVendorDpa["status"];
                          setVendorDpas((prev) => prev.map((row, i) => (i === idx ? { ...row, status, signedDate: status === "signed" && !row.signedDate ? todayISO() : row.signedDate } : row)));
                        }}
                        className="h-8 rounded-lg bg-[#181818] border border-[#2f2f2f] px-2 text-xs text-white"
                      >
                        <option value="pending">Pending</option>
                        <option value="signed">Signed</option>
                        <option value="not_used">Not Used</option>
                      </select>
                      {d.status === "signed" ? (
                        <input
                          type="date"
                          aria-label={`Signed date for ${d.vendor}`}
                          value={d.signedDate || ""}
                          onChange={(e) => setVendorDpas((prev) => prev.map((row, i) => (i === idx ? { ...row, signedDate: e.target.value } : row)))}
                          className="h-8 rounded-lg bg-[#181818] border border-[#2f2f2f] px-2 text-xs text-white"
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    onSaveState(
                      { ...state, settings: { ...state.settings, dpdpVendorDpas: vendorDpas } },
                      "Updated DPDP vendor DPA register",
                    );
                    onToast("Vendor DPA register saved.", "ok");
                  }}
                >
                  Save DPA Register
                </Button>
              </Card>

              <Card className="space-y-3">
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Legal Counsel Notice Review
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Record lawyer review sign-off for your privacy notice and regional translations before launch (these tools are not legal advice).
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="leg-rev">Reviewer / Law Firm</FieldLabel>
                    <Input id="leg-rev" value={legalReviewer} onChange={(e) => setLegalReviewer(e.target.value)} placeholder="Advocate / Firm name" />
                  </div>
                  <div>
                    <FieldLabel htmlFor="leg-date">Review Date</FieldLabel>
                    <Input id="leg-date" type="date" value={legalReviewedAt} onChange={(e) => setLegalReviewedAt(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-[#71717A] font-semibold">Languages Reviewed</div>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ["en", "EN"], ["hi", "HI"], ["mr", "MR"], ["bn", "BN"], ["ta", "TA"],
                      ["te", "TE"], ["gu", "GU"], ["kn", "KN"], ["ml", "ML"], ["pa", "PA"],
                    ].map(([code, label]) => {
                      const active = legalLanguages.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() =>
                            setLegalLanguages((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            active ? "bg-[#22C55E]/15 border-[#22C55E]/50 text-[#4ADE80]" : "bg-[#111] border-[#292929] text-[#A1A1AA]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    onSaveState(
                      {
                        ...state,
                        settings: {
                          ...state.settings,
                          dpdpLegalReview: {
                            reviewerName: legalReviewer.trim(),
                            reviewedAt: legalReviewedAt,
                            noticeVersion: privacyNoticeVersion.trim() || "2027-01",
                            languagesReviewed: legalLanguages,
                          },
                        },
                      },
                      "Updated DPDP legal review sign-off record",
                    );
                    onToast("Legal review record saved.", "ok");
                  }}
                >
                  Save Review Record
                </Button>
              </Card>
            </div>
          ) : null}

          {/* Automated Retention, 48-Hour Pre-Erasure Notice & 1-Year Audit Log Lock */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-white">
                48-Hour Pre-Erasure &amp; Retention Sweep
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Rule 8(2): Send advance notice before anonymizing archived profiles past your {retentionReport?.retentionMonths || state.settings.dataRetentionMonths || 24}-month retention window.
              </p>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-[#111] border border-[#242424] p-2.5">
                  <div className="font-mono-num text-lg font-bold text-[#FBBF24]">{retentionReport?.pendingNoticeCount ?? 0}</div>
                  <div className="text-[10px] text-[#71717A] uppercase">Need Notice</div>
                </div>
                <div className="rounded-xl bg-[#111] border border-[#242424] p-2.5">
                  <div className="font-mono-num text-lg font-bold text-[#93C5FD]">{retentionReport?.warnedCount ?? 0}</div>
                  <div className="text-[10px] text-[#71717A] uppercase">Waiting 48h</div>
                </div>
                <div className="rounded-xl bg-[#111] border border-[#242424] p-2.5">
                  <div className="font-mono-num text-lg font-bold text-[#4ADE80]">{retentionReport?.eligibleToPurgeCount ?? 0}</div>
                  <div className="text-[10px] text-[#71717A] uppercase">Eligible</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <FoldSend
                  type="button"
                  disabled={retentionBusy || !(retentionReport?.pendingNoticeCount)}
                  label="Send 48h Warning"
                  pendingLabel="Sending"
                  successLabel="Sent"
                  retryLabel="Try again"
                  background="#242426"
                  color="#fafafa"
                  borderColor="rgba(255,255,255,0.12)"
                  successColor="#8cd8b6"
                  errorColor="#f29b91"
                  width={185}
                  height={36}
                  radius={10}
                  foldDuration={480}
                  flightDuration={570}
                  resetDelay={1700}
                  onSend={async () => {
                    setRetentionBusy(true);
                    try {
                      const r = await apiRequest<{ markedCount: number; emailsSent: number; smtpConfigured: boolean }>("/api/privacy/retention-notify", { method: "POST" });
                      onToast(
                        r.smtpConfigured
                          ? `Sent ${r.emailsSent} email warning(s); marked ${r.markedCount} profile(s).`
                          : `Marked ${r.markedCount} profile(s) for 48h pre-erasure notice (configure SMTP to auto-email).`,
                        "ok",
                      );
                      await loadDpdpOps();
                      onRefreshState?.();
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Could not send warnings.", "err");
                      throw err;
                    } finally {
                      setRetentionBusy(false);
                    }
                  }}
                />
                {isAdmin ? (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={retentionBusy || !(retentionReport?.eligibleToPurgeCount)}
                    onClick={async () => {
                      setRetentionBusy(true);
                      try {
                        const r = await apiRequest<{ purgedCount: number }>("/api/privacy/retention-purge", { method: "POST" });
                        onToast(`Anonymized ${r.purgedCount} overdue archived profile(s).`, "ok");
                        await loadDpdpOps();
                        onRefreshState?.();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : "Could not anonymize overdue profiles.", "err");
                      } finally {
                        setRetentionBusy(false);
                      }
                    }}
                  >
                    Anonymize Eligible
                  </Button>
                ) : null}
              </div>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-display text-xl font-bold uppercase text-white">
                1-Year Security Log Retention Lock
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Security and access audit logs cannot be purged before 365 days, enforcing DPDP Rule 6 minimum retention.
              </p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-[#111] border border-[#242424] p-2.5">
                  <div className="text-[10px] text-[#71717A] uppercase">Total Audit Entries</div>
                  <div className="font-mono-num text-lg font-bold text-white">{auditRetention?.totalEvents ?? 0}</div>
                </div>
                <div className="rounded-xl bg-[#111] border border-[#242424] p-2.5">
                  <div className="text-[10px] text-[#71717A] uppercase">Oldest Entry</div>
                  <div className="text-xs font-semibold text-white mt-1">
                    {auditRetention?.oldestEventAt ? auditRetention.oldestEventAt.slice(0, 10) : "None yet"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#4ADE80] font-semibold">
                  Minimum lock: 365 days enforced
                </span>
                {isAdmin ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        const data = await apiRequest<object>("/api/audit/export");
                        downloadFile(`audit-log-archive-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json");
                        onToast("Audit archive downloaded.", "ok");
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : "Could not export audit logs.", "err");
                      }
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Audit Archive
                  </Button>
                ) : null}
              </div>
            </Card>
          </div>

          {/* 72-Hour Data Breach Incident Log & DPBI Workflow */}
          <Card className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold uppercase text-white">
                72-Hour Breach Log &amp; DPBI Notification
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Rule 7: Track any personal data breach with an automatic 72-hour DPBI reporting deadline, send member notices, and export the DPBI filing packet.
              </p>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (breachTitle.trim().length < 3 || breachDesc.trim().length < 5) {
                  onToast("Enter a brief incident title and description.", "warn");
                  return;
                }
                setBreachBusy(true);
                try {
                  await apiRequest("/api/privacy/breaches", {
                    method: "POST",
                    body: {
                      title: breachTitle.trim(),
                      severity: breachSeverity,
                      dataCategories: breachCategories.trim(),
                      description: breachDesc.trim(),
                      mitigationSteps: breachMitigation.trim(),
                      affectedCount: state.members.length,
                    },
                  });
                  setBreachTitle("");
                  setBreachDesc("");
                  setBreachMitigation("");
                  await loadDpdpOps();
                  onToast("Breach incident logged with 72-hour deadline.", "warn");
                } catch (err) {
                  onToast(err instanceof Error ? err.message : "Could not log breach.", "err");
                } finally {
                  setBreachBusy(false);
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="br-title">Incident Title</FieldLabel>
                <Input id="br-title" value={breachTitle} onChange={(e) => setBreachTitle(e.target.value)} placeholder="e.g. Unauthorized export attempt" />
              </div>
              <div>
                <FieldLabel htmlFor="br-sev">Severity</FieldLabel>
                <Select id="br-sev" value={breachSeverity} onChange={(e) => setBreachSeverity(e.target.value as DataBreachIncident["severity"])}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="br-cats">Affected Data</FieldLabel>
                <Input id="br-cats" value={breachCategories} onChange={(e) => setBreachCategories(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="br-desc">Summary</FieldLabel>
                <Input id="br-desc" value={breachDesc} onChange={(e) => setBreachDesc(e.target.value)} placeholder="What happened and when discovered" />
              </div>
              <div className="sm:col-span-2 flex gap-2 items-end">
                <div className="flex-1">
                  <FieldLabel htmlFor="br-mit">Mitigation Steps</FieldLabel>
                  <Input id="br-mit" value={breachMitigation} onChange={(e) => setBreachMitigation(e.target.value)} placeholder="Keys rotated, sessions revoked..." />
                </div>
                <Button type="submit" size="sm" variant="primary" disabled={breachBusy}>
                  Log Incident
                </Button>
              </div>
            </form>

            {breaches.length > 0 ? (
              <div className="divide-y divide-[#1f1f1f] border-t border-[#242424] pt-2">
                {breaches.map((b) => {
                  const hoursLeft = Math.max(0, Math.round((Date.parse(b.deadline72hAt) - Date.now()) / 3600_000));
                  return (
                    <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{b.title}</span>
                          <span className="uppercase text-[10px] font-bold text-[#E32636]">{b.severity}</span>
                          <StatusText tone={b.status === "resolved" || b.status === "reported" ? "ok" : "warn"}>{b.status}</StatusText>
                          {b.status !== "reported" && b.status !== "resolved" ? (
                            <span className="text-[11px] font-mono-num text-[#FBBF24]">{hoursLeft}h left in 72h window</span>
                          ) : null}
                        </div>
                        <div className="text-[#A1A1AA]">{b.description}</div>
                        <div className="text-[#71717A]">
                          Discovered {b.discoveredAt.slice(0, 10)} · Deadline {b.deadline72hAt.slice(0, 16).replace("T", " ")} UTC
                          {b.dpbiReference ? ` · DPBI Ref: ${b.dpbiReference}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {isAdmin ? (
                          <FoldSend
                            type="button"
                            label="Notify & Export DPBI Packet"
                            pendingLabel="Sending"
                            successLabel="Notified"
                            retryLabel="Try again"
                            background="#242426"
                            color="#fafafa"
                            borderColor="rgba(255,255,255,0.12)"
                            successColor="#8cd8b6"
                            errorColor="#f29b91"
                            width={240}
                            height={36}
                            radius={10}
                            foldDuration={480}
                            flightDuration={570}
                            resetDelay={1700}
                            onSend={async () => {
                              try {
                                const r = await apiRequest<{ emailsSent: number; smtpConfigured: boolean; dpbiPacket: object }>(
                                  `/api/privacy/breaches/${encodeURIComponent(b.id)}/notify`,
                                  { method: "POST" },
                                );
                                downloadFile(`dpbi-breach-report-${b.id}.json`, JSON.stringify(r.dpbiPacket, null, 2), "application/json");
                                onToast(
                                  r.smtpConfigured
                                    ? `Sent ${r.emailsSent} member notice(s) & downloaded DPBI report.`
                                    : "Downloaded DPBI report packet (configure SMTP to email members automatically).",
                                  "ok",
                                );
                                await loadDpdpOps();
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : "Could not dispatch notices.", "err");
                                throw err;
                              }
                            }}
                          />
                        ) : null}
                        {b.status !== "resolved" ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={async () => {
                              try {
                                await apiRequest(`/api/privacy/breaches/${encodeURIComponent(b.id)}/update`, {
                                  method: "POST",
                                  body: { status: "resolved" },
                                });
                                await loadDpdpOps();
                                onToast("Breach incident marked resolved.", "ok");
                              } catch (err) {
                                onToast(err instanceof Error ? err.message : "Could not update status.", "err");
                              }
                            }}
                          >
                            Mark Resolved
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-[#71717A] border-t border-[#242424] pt-3">No security/data breach incidents recorded.</div>
            )}
          </Card>

          <Card padding="p-0" className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#242424] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-white">
                  Privacy, Correction &amp; Erasure Requests
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Resolve member requests within 90 days. Completing an erasure with anonymization removes PII while keeping accounting totals intact.
                </p>
              </div>
              {(() => {
                const retMs = Math.max(6, Math.min(120, Number(state.settings.dataRetentionMonths || 24))) * 30.4375 * 86400_000;
                const cutoff = Date.now() - retMs;
                const overdueArchived = (state.archivedMembers || []).filter(
                  (m) => !m.anonymizedAt && m.archivedAt && Date.parse(m.archivedAt) < cutoff,
                ).length;
                return overdueArchived > 0 ? (
                  <span className="text-xs font-semibold text-[#FBBF24]">
                    {overdueArchived} archived profile(s) past {state.settings.dataRetentionMonths || 24}m retention
                  </span>
                ) : (
                  <span className="text-xs text-[#4ADE80]">No overdue archived profiles</span>
                );
              })()}
            </div>
            <div className="divide-y divide-[#1f1f1f]">
              {(() => {
                const requests = ((state.records.privacyRequests || []) as unknown as PrivacyRequest[])
                  .slice()
                  .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
                if (requests.length === 0) {
                  return <div className="p-8 text-center text-sm text-[#71717A]">No member privacy requests submitted yet.</div>;
                }
                const resolveReq = async (reqItem: PrivacyRequest, action: "complete" | "reject", anonymize = false) => {
                  setResolvingReqId(reqItem.id);
                  try {
                    const res = await apiRequest<{ anonymized?: boolean }>(
                      `/api/privacy-requests/${encodeURIComponent(reqItem.id)}/resolve`,
                      {
                        method: "POST",
                        body: {
                          action,
                          anonymize,
                          adminNote:
                            action === "reject"
                              ? "Request reviewed and could not be completed (statutory retention or verification needed)."
                              : anonymize
                                ? "Personal identifiers anonymized and portal login disabled."
                                : "Request completed.",
                        },
                      },
                    );
                    onToast(
                      res.anonymized
                        ? "Erasure completed and member PII anonymized."
                        : `Privacy request marked ${action === "reject" ? "rejected" : "completed"}.`,
                      "ok",
                    );
                    if (onRefreshState) {
                      onRefreshState();
                    }
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : "Could not resolve request.", "err");
                  } finally {
                    setResolvingReqId("");
                  }
                };
                return requests.map((r) => (
                  <div key={r.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white text-sm">{r.memberName}</span>
                        <span className="uppercase tracking-wider text-[10px] font-bold text-[#E32636]">{r.type}</span>
                        <StatusText tone={r.status === "completed" ? "ok" : r.status === "rejected" ? "err" : "warn"}>
                          {r.status}
                        </StatusText>
                      </div>
                      <p className="text-[#D4D4D8]">{r.details}</p>
                      <div className="text-[#71717A]">
                        Submitted {formatTimestamp(r.createdAt)}
                        {r.memberPhone ? ` · ${r.memberPhone}` : ""}
                        {r.resolvedBy ? ` · Resolved by ${r.resolvedBy}` : ""}
                      </div>
                    </div>
                    {r.status === "pending" ? (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {r.type === "erasure" ? (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={resolvingReqId === r.id}
                            onClick={() => resolveReq(r, "complete", true)}
                          >
                            Anonymize &amp; Complete
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={resolvingReqId === r.id}
                            onClick={() => resolveReq(r, "complete", false)}
                          >
                            Mark Completed
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={resolvingReqId === r.id}
                          onClick={() => resolveReq(r, "reject", false)}
                        >
                          Reject
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ));
              })()}
            </div>
          </Card>
        </div>
      ) : null}

      {/* Audit Log */}
      {tab === "audit" && isManager ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#242424] flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#E32636]" />
            <h2 className="font-display text-2xl font-bold uppercase text-white">Security & Activity Audit Log</h2>
          </div>
          <div className="divide-y divide-[#1f1f1f] max-h-[540px] overflow-y-auto">
            {auditEvents.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#71717A]">No audit events recorded yet.</div>
            ) : (
              auditEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="text-white">{ev.action}</div>
                  <div className="text-[#71717A] tabular-nums">
                    {ev.actor_email || "System"} · {formatTimestamp(ev.created_at)}
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      ) : null}

      {/* Shared Invite & Access Modals */}
      <InviteUserModal
        open={inviteModal}
        gymName={state.settings.name || "Black Demon Fitness"}
        members={state.members}
        onClose={() => setInviteModal(false)}
        onCreated={loadUsers}
        onToast={onToast}
        onOpenWhatsAppDraft={onOpenWhatsAppPhone}
      />

      <AccessTogglesModal
        open={Boolean(accessTarget)}
        targetUser={accessTarget}
        onClose={() => setAccessTarget(null)}
        onSaved={loadUsers}
        onToast={onToast}
      />
    </div>
  );
}
