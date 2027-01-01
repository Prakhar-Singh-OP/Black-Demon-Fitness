import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Users,
  QrCode,
  Wallet,
  MessageSquare,
  Fingerprint,
  Cpu,
  BarChart3,
  ShieldCheck,
  CheckCircle2,
  Building2,
  Globe,
} from "lucide-react";
import { Button, Card, FieldLabel, Input, Textarea } from "@/src/components/ui/Primitives";
import FoldSend from "@/src/components/ui/FoldSend";
import { apiRequest } from "@/src/lib/api";
import { buildPrivacyNoticeLanguages } from "@/src/lib/privacyNoticeContent";
import type { PublicRoute } from "@/src/types";

export function FeaturesPage({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const modules = [
    {
      icon: Users,
      title: "Members, Archive & Cards",
      desc: "Full lifecycle management with photo upload/live camera capture, plan freeze/resume, archive & restore, renewal history, and printable/downloadable PNG membership cards.",
    },
    {
      icon: QrCode,
      title: "Attendance & QR Standee",
      desc: "Dynamic SVG QR check-in codes ready to print for reception, authenticated self check-in for members, desk check-in modal, and duplicate-entry protection.",
    },
    {
      icon: Wallet,
      title: "Payments, PhonePe & Receipts",
      desc: "Record Cash, UPI, Card, and Bank transfers or initiate verified PhonePe online checkouts. Numbered printable receipts reconcile member balances automatically.",
    },
    {
      icon: MessageSquare,
      title: "WhatsApp Business Center",
      desc: "Unified inbox, opt-in enforcement, Meta template sync, 10 configurable automation rules, bulk campaign builder, and HMAC-verified Cloud API webhooks.",
    },
    {
      icon: Fingerprint,
      title: "Google Sign-In & Passkeys",
      desc: "Password authentication hardened with scrypt, Google OAuth 2.0 with PKCE, and WebAuthn passkeys (public-key only) with instant device revocation.",
    },
    {
      icon: Cpu,
      title: "Biometric Device Architecture",
      desc: "Modular adapter registry with API-key authenticated webhook ingestion, replay window checks, and duplicate event protection for future physical terminals.",
    },
    {
      icon: BarChart3,
      title: "Reports, Expenses & Exports",
      desc: "Six-month collections vs expenses analytics, payment method breakdown, membership status distribution, CSV exports, and full JSON backup/restore.",
    },
    {
      icon: ShieldCheck,
      title: "RBAC, Invites & Audit Trail",
      desc: "Six server-enforced roles (admin, manager, trainer, frontdesk, accountant, member), 48-hour expiring invite links, and immutable security audit logging.",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 lg:py-20">
      <div className="max-w-3xl mb-14">
        <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-wide text-white leading-none">
          Platform <span className="text-[#E32636]">Capabilities</span>
        </h1>
        <p className="mt-4 text-base text-[#A1A1AA] leading-relaxed">
          Every module is wired directly to a hardened Node.js backend supporting SQLite for simple local
          installs and PostgreSQL for production cloud deployments.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {modules.map((m) => (
          <Card key={m.title} className="flex flex-col gap-3">
            <m.icon className="h-6 w-6 text-[#E32636]" />
            <h2 className="font-display text-2xl font-bold uppercase text-white leading-tight">
              {m.title}
            </h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{m.desc}</p>
          </Card>
        ))}
      </div>

      <div className="mt-14 flex flex-wrap gap-4">
        <Button variant="primary" size="lg" onClick={() => onNavigate("/login")}>
          Sign In to Dashboard
          <ArrowRight className="h-4 w-4" />
        </Button>
        <Button variant="secondary" size="lg" onClick={() => onNavigate("/contact")}>
          Ask a Question
        </Button>
      </div>
    </div>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-14 lg:py-20 space-y-12">
      <div>
        <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-wide text-white leading-none">
          Built for Real <span className="text-[#E32636]">Gym Floors</span>
        </h1>
        <p className="mt-5 text-base sm:text-lg text-[#D4D4D8] leading-relaxed">
          Black Demon Fitness was designed around the actual daily rhythm of independent and multi-branch gyms:
          quick desk check-ins during peak evening hours, honest tracking of cash and UPI renewals, clear
          member consent for WhatsApp reminders, and strict separation of staff permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            icon: ShieldCheck,
            title: "Security First",
            body: "Passwords use scrypt, sessions use HttpOnly cookies with CSRF protection, webhooks validate signatures, and member biometrics are never stored on servers.",
          },
          {
            icon: Building2,
            title: "Own Your Data",
            body: "Run on SQLite locally or PostgreSQL in production. Export full JSON backups and sanitized CSV spreadsheets whenever you want.",
          },
          {
            icon: MessageSquare,
            title: "Consent-Led Outreach",
            body: "WhatsApp automations start disabled by default and bulk campaigns automatically skip opted-out members.",
          },
        ].map((item) => (
          <Card key={item.title}>
            <item.icon className="h-6 w-6 text-[#E32636]" />
            <h2 className="mt-4 font-display text-2xl font-bold uppercase text-white">{item.title}</h2>
            <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{item.body}</p>
          </Card>
        ))}
      </div>

      <div className="pt-4 flex gap-4">
        <Button variant="primary" onClick={() => onNavigate("/login")}>
          Open Sign-In
        </Button>
        <Button variant="secondary" onClick={() => onNavigate("/contact")}>
          Contact Team
        </Button>
      </div>
    </div>
  );
}

export function ContactPage({ onNavigate }: { onNavigate?: (route: PublicRoute) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gymName, setGymName] = useState("");
  const [message, setMessage] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const sendEnquiry = async () => {
    setError("");
    if (!consentAccepted) {
      const msg = "Please accept the privacy notice before submitting.";
      setError(msg);
      throw new Error(msg);
    }
    setSubmitting(true);
    try {
      await apiRequest("/api/public/contact", {
        method: "POST",
        body: { name, email, phone, gymName, message, consentAccepted: true },
      });
      setName("");
      setEmail("");
      setPhone("");
      setGymName("");
      setMessage("");
      setConsentAccepted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send enquiry.");
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await sendEnquiry();
      setSubmitted(true);
    } catch {
      // Inline error is already set.
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 lg:py-20">
      <div className="mb-10">
        <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-wide text-white leading-none">
          Contact <span className="text-[#E32636]">Black Demon Fitness</span>
        </h1>
        <p className="mt-4 text-base text-[#A1A1AA]">
          Questions about onboarding, multi-branch deployments, WhatsApp Cloud API, or biometric hardware
          adapters? Send a direct note to the gym administration inbox.
        </p>
      </div>

      <Card elevated>
        {submitted ? (
          <div className="py-10 text-center flex flex-col items-center">
            <CheckCircle2 className="h-12 w-12 text-[#22C55E] mb-4" />
            <h2 className="font-display text-3xl font-bold uppercase text-white">Enquiry Received</h2>
            <p className="mt-2 text-sm text-[#A1A1AA] max-w-md">
              Your message has been saved securely in the gym enquiries inbox. You can send another message
              anytime.
            </p>
            <Button variant="secondary" className="mt-6" onClick={() => setSubmitted(false)}>
              Send Another Message
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {error ? (
              <div className="rounded-xl bg-[#2A1113] border border-[#6E1B24] px-4 py-3 text-sm text-[#FCA5A5]">
                {error}
              </div>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <FieldLabel htmlFor="contact-name">Your Name</FieldLabel>
                <Input
                  id="contact-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                />
              </div>
              <div>
                <FieldLabel htmlFor="contact-email">Email Address</FieldLabel>
                <Input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <FieldLabel htmlFor="contact-phone" hint="Optional">
                  Phone / WhatsApp
                </FieldLabel>
                <Input
                  id="contact-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div>
                <FieldLabel htmlFor="contact-gym" hint="Optional">
                  Gym Name
                </FieldLabel>
                <Input
                  id="contact-gym"
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                  placeholder="Studio or branch name"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="contact-message">How can we help?</FieldLabel>
              <Textarea
                id="contact-message"
                required
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your gym, branch count, or integration questions..."
              />
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-xs text-[#A1A1AA] cursor-pointer leading-relaxed">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
              />
              <span>
                I consent to the gym collecting my name, email, optional phone, and message solely to respond to my enquiry, as described in the{" "}
                {onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate("/privacy")}
                    className="underline text-white hover:text-[#E32636] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                ) : (
                  <a href="/privacy" className="underline text-white hover:text-[#E32636]">
                    Privacy Policy
                  </a>
                )}
                .
              </span>
            </label>
            <div className="flex items-center justify-end">
              <FoldSend
                type="submit"
                onSend={sendEnquiry}
                onSuccess={() => {
                  window.setTimeout(() => setSubmitted(true), 650);
                }}
                disabled={submitting}
                label="Submit Enquiry"
                pendingLabel="Sending"
                successLabel="Sent"
                retryLabel="Try again"
                background="#E32636"
                color="#fafafa"
                successColor="#8cd8b6"
                errorColor="#fde047"
                width={186}
                height={48}
                radius={14}
                foldDuration={480}
                flightDuration={570}
                resetDelay={1700}
              />
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}

interface PrivacyPublicInfo {
  gymName?: string;
  privacyContactName?: string;
  privacyContactEmail?: string;
  privacyContactPhone?: string;
  dataRetentionMonths?: number;
  privacyNoticeVersion?: string;
  preErasureNoticeHours?: number;
  dpdpAuditRetentionDays?: number;
  consentManagerContactUrl?: string;
}

export function LegalPage({ type }: { type: "privacy" | "terms" }) {
  const [lang, setLang] = useState<string>("en");
  const [info, setInfo] = useState<PrivacyPublicInfo>({
    gymName: "Black Demon Fitness",
    dataRetentionMonths: 24,
    privacyNoticeVersion: "2027-01",
    preErasureNoticeHours: 48,
    dpdpAuditRetentionDays: 365,
  });

  useEffect(() => {
    if (type !== "privacy") return;
    apiRequest<PrivacyPublicInfo>("/api/public/join-info")
      .then((res) => setInfo(res))
      .catch(() => {});
  }, [type]);

  const retention = Number(info.dataRetentionMonths || 24);
  const noticeHours = Math.max(48, Number(info.preErasureNoticeHours || 48));
  const auditDays = Math.max(365, Number(info.dpdpAuditRetentionDays || 365));
  const gymName = info.gymName || "Black Demon Fitness";
  const noticeVer = info.privacyNoticeVersion || "2027-01";
  const languages = buildPrivacyNoticeLanguages({
    gymName,
    retentionMonths: retention,
    noticeHours,
    auditDays,
  });
  const activeNotice = languages.find((l) => l.code === lang) || languages[0];

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-14 lg:py-20 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl font-bold uppercase tracking-wide text-white">
            {type === "privacy" ? activeNotice.title : "Terms of Service"}
          </h1>
          <p className="mt-2 text-xs uppercase tracking-widest text-[#71717A]">
            {gymName} &middot;{" "}
            {type === "privacy" ? `${activeNotice.subtitleSuffix} · v${noticeVer}` : "Platform Terms"}
          </p>
        </div>
        {type === "privacy" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] p-1.5">
            <Globe className="h-3.5 w-3.5 text-[#A1A1AA] ml-1.5" />
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                lang === "en" ? "bg-[#E32636] text-white" : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("hi")}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                lang === "hi" ? "bg-[#E32636] text-white" : "text-[#A1A1AA] hover:text-white"
              }`}
            >
              हिन्दी
            </button>
            <select
              aria-label="Select privacy notice language"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="h-7 rounded-lg bg-[#141414] border border-white/10 px-2 text-xs text-white focus:outline-none focus:border-[#E32636]"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} ({l.label})
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {type === "privacy" ? (
        <div className="space-y-5 text-sm text-[#D4D4D8] leading-relaxed">
          {activeNotice.translationNote ? (
            <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#FDE68A]">
              {activeNotice.translationNote}
            </div>
          ) : null}

          {activeNotice.sections.map((sec) => (
            <Card key={sec.heading}>
              <h2 className="font-display text-xl font-bold uppercase text-white mb-2">
                {sec.heading}
              </h2>
              <p className="text-[#A1A1AA]">{sec.body}</p>
            </Card>
          ))}

          <Card>
            <h2 className="font-display text-xl font-bold uppercase text-white mb-3">
              {activeNotice.officerTitle}
            </h2>
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-4 text-xs text-white/90 space-y-1.5">
              <div>
                <strong>{activeNotice.officerTitle}:</strong>{" "}
                {info.privacyContactName || `${gymName} Administration`}
              </div>
              {info.privacyContactEmail ? (
                <div>
                  <strong>{activeNotice.officerEmailLabel}:</strong> {info.privacyContactEmail}
                </div>
              ) : (
                <div className="text-[#A1A1AA]">{activeNotice.officerFallbackEmail}</div>
              )}
              {info.privacyContactPhone ? (
                <div>
                  <strong>{activeNotice.officerPhoneLabel}:</strong> {info.privacyContactPhone}
                </div>
              ) : null}
              {info.consentManagerContactUrl ? (
                <div className="pt-1">
                  <a
                    href={info.consentManagerContactUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline text-[#E32636] hover:text-white"
                  >
                    External Consent Manager / Privacy Desk
                  </a>
                </div>
              ) : null}
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-6 text-sm text-[#D4D4D8] leading-relaxed">
          <Card>
            <h2 className="font-display text-xl font-bold uppercase text-white mb-2">
              Authorized Access Only
            </h2>
            <p className="text-[#A1A1AA]">
              Access to the private gym dashboard is restricted to invited staff, owners, and authorized
              members. Administrators are responsible for rotating credentials, revoking departed staff
              accounts, and safeguarding exported backup files.
            </p>
          </Card>
          <Card>
            <h2 className="font-display text-xl font-bold uppercase text-white mb-2">
              Third-Party Integrations
            </h2>
            <p className="text-[#A1A1AA]">
              Optional integrations such as Google OAuth, Meta WhatsApp Business Cloud API, and PhonePe are
              governed by the respective provider&apos;s terms and require valid merchant or developer
              credentials supplied via server environment variables.
            </p>
          </Card>
          <Card>
            <h2 className="font-display text-xl font-bold uppercase text-white mb-2">
              Hardware & Attendance
            </h2>
            <p className="text-[#A1A1AA]">
              Physical biometric terminal adapters require vendor-specific protocol credentials configured by
              the operator. Browser-based passkeys authenticate user logins and are distinct from physical
              turnstile or fingerprint door controllers.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
