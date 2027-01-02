import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { Button, Card, FieldLabel, Input, Select, Textarea } from "@/src/components/ui/Primitives";
import FoldSend from "@/src/components/ui/FoldSend";
import { apiRequest } from "@/src/lib/api";
import { formatCountdownDays, isPromoActive, money, todayISO } from "@/src/lib/format";
import type { PlanAddOn, PublicRoute } from "@/src/types";

interface PublicPlan {
  name: string;
  durationMonths: number;
  fee: number;
  originalFee?: number;
  promoLabel?: string;
  promoEndsAt?: string;
  description?: string;
}

interface JoinInfo {
  gymName: string;
  logo?: string;
  description?: string;
  address?: string;
  phone?: string;
  whatsappNumber?: string;
  gymTimings?: string;
  renewalOffer?: string;
  referralBonus?: string;
  instagram?: string;
  facebook?: string;
  youtube?: string;
  googleReviewUrl?: string;
  plans: PublicPlan[];
  addOns?: PlanAddOn[];
  branches: string[];
  guardianOtpAvailable?: boolean;
}

export function JoinOnlinePage({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [requestType, setRequestType] = useState<"trial" | "join">("trial");
  const [selectedPlan, setSelectedPlan] = useState("");
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([]);
  const [branch, setBranch] = useState("Main Branch");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [preferredDate, setPreferredDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isMinor, setIsMinor] = useState(false);
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianConsentConfirmed, setGuardianConsentConfirmed] = useState(false);
  const [guardianVerifId, setGuardianVerifId] = useState("");
  const [guardianOtpCode, setGuardianOtpCode] = useState("");
  const [guardianVerifToken, setGuardianVerifToken] = useState("");
  const [guardianOtpBusy, setGuardianOtpBusy] = useState(false);
  const [guardianOtpMsg, setGuardianOtpMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [doneMessage, setDoneMessage] = useState("");

  useEffect(() => {
    apiRequest<JoinInfo>("/api/public/join-info")
      .then((res) => {
        setInfo(res);
        if (res.plans?.length) {
          let preferred = "";
          try {
            preferred = new URLSearchParams(window.location.search).get("plan") || "";
            if (!preferred) preferred = window.sessionStorage.getItem("bdf_selected_plan") || "";
            if (preferred) window.sessionStorage.removeItem("bdf_selected_plan");
          } catch {
            preferred = "";
          }
          const matched = preferred
            ? res.plans.find((p) => p.name.toLowerCase() === preferred.trim().toLowerCase())
            : undefined;
          setSelectedPlan(matched ? matched.name : res.plans[0].name);
        }
        if (res.branches?.length) setBranch(res.branches[0]);
      })
      .catch(() => {
        setInfo({
          gymName: "Black Demon Fitness",
          gymTimings: "6 AM – 10 PM",
          plans: [
            { name: "Monthly", durationMonths: 1, fee: 1500, description: "Full gym access" },
            { name: "Quarterly", durationMonths: 3, fee: 4000, description: "Save on 3 months" },
            { name: "Annual", durationMonths: 12, fee: 13500, description: "Best value" },
          ],
          branches: ["Main Branch"],
        });
        setSelectedPlan("Monthly");
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!consentAccepted) {
      setError("Please accept the privacy notice before submitting.");
      return;
    }
    if (isMinor && (!guardianName.trim() || !guardianConsentConfirmed)) {
      setError("For members under 18, parent/guardian name and consent confirmation are required.");
      return;
    }
    setSubmitting(true);
    try {
      const pickedAddOns = (info?.addOns || []).filter((a) => selectedAddOnIds.includes(a.id));
      const addOnNote = pickedAddOns.length
        ? `Selected add-ons: ${pickedAddOns.map((a) => `${a.name} (${money(a.price)})`).join(", ")}`
        : "";
      const combinedNotes = [notes.trim(), addOnNote].filter(Boolean).join(" | ");
      const res = await apiRequest<{ message?: string }>("/api/public/join", {
        method: "POST",
        body: {
          type: requestType,
          name,
          phone,
          email,
          plan: selectedPlan,
          branch,
          preferredDate,
          notes: combinedNotes,
          consentAccepted: true,
          isMinor,
          guardianName: isMinor ? guardianName.trim() : "",
          guardianPhone: isMinor ? guardianPhone.trim() : "",
          guardianEmail: isMinor ? guardianEmail.trim() : "",
          guardianVerificationToken: isMinor ? guardianVerifToken : "",
          guardianConsentConfirmed: isMinor ? guardianConsentConfirmed : false,
        },
      });
      setDoneMessage(
        res.message ||
          (requestType === "join"
            ? "Membership request submitted! Our desk team will contact you shortly."
            : "Free trial booked! Our team will reach out to confirm your slot."),
      );
      setName("");
      setPhone("");
      setEmail("");
      setNotes("");
      setSelectedAddOnIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your request.");
    } finally {
      setSubmitting(false);
    }
  };

  const gymName = info?.gymName || "Black Demon Fitness";

  const waDigits = (info?.whatsappNumber || info?.phone || "").replace(/\D/g, "");
  const waNumber = waDigits.length === 10 ? `91${waDigits}` : waDigits;
  const waChatUrl = waNumber
    ? `https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${gymName}, I would like to know more about membership plans and a free trial.`)}`
    : "";

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 lg:py-16 space-y-10">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <img
            src={
              info?.logo &&
              (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(info.logo.trim()) ||
                info.logo.trim().startsWith("/"))
                ? info.logo.trim()
                : DEFAULT_LOGO_URL
            }
            alt={gymName}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = "none";
            }}
            className="h-16 w-16 rounded-2xl object-contain bg-black border border-[var(--border-subtle)] shrink-0 shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          />
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-wide text-[var(--text-primary)] leading-none">
              Join <span className="text-[#E32636]">{gymName}</span>
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
              {info?.description || "Explore our membership plans, book a free trial session, or send an online join request straight to our front desk."}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--text-muted)]">
              {info?.gymTimings ? (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#E32636]" />
                  {info.gymTimings}
                </span>
              ) : null}
              {info?.address ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#E32636]" />
                  {info.address}
                </span>
              ) : null}
              {info?.phone ? (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#E32636]" />
                  {info.phone}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {waChatUrl ? (
          <a
            href={waChatUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-11 px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white keep-white shrink-0 transition-colors"
          >
            <MessageSquare className="h-4 w-4" />
            Chat on WhatsApp
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>
        ) : null}
      </div>

      {info?.renewalOffer || info?.referralBonus ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {info.renewalOffer ? (
            <div className="neu-card px-5 py-3.5 flex items-center gap-3 border border-[#E32636]/30">
              <Sparkles className="h-4 w-4 text-[#E32636] shrink-0" />
              <span className="text-sm text-[var(--text-primary)]">{info.renewalOffer}</span>
            </div>
          ) : null}
          {info.referralBonus ? (
            <div className="neu-card px-5 py-3.5 flex items-center gap-3 border border-[#22C55E]/30">
              <UserPlus className="h-4 w-4 text-[#22C55E] shrink-0" />
              <span className="text-sm text-[var(--text-primary)]">{info.referralBonus}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Plans Column */}
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
            Membership Plans
          </h2>
          <div className="space-y-3">
            {(info?.plans || []).map((plan) => {
              const active = selectedPlan === plan.name;
              const promoLive = isPromoActive(plan.promoEndsAt);
              const showStrike = promoLive && (plan.originalFee || 0) > plan.fee;
              const countdown = promoLive ? formatCountdownDays(plan.promoEndsAt) : "";
              return (
                <button
                  key={plan.name}
                  type="button"
                  onClick={() => setSelectedPlan(plan.name)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                    active
                      ? "border-[#E32636] bg-[#E32636]/10"
                      : "neu-card hover:border-[var(--text-muted)]"
                  }`}
                >
                  {promoLive && (plan.promoLabel || showStrike) ? (
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#E32636]">
                        {plan.promoLabel || `Save ${money((plan.originalFee || 0) - plan.fee)}`}
                      </span>
                      {countdown ? <span className="text-[var(--text-secondary)] font-mono-num">{countdown}</span> : null}
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-semibold text-[var(--text-primary)]">
                        {plan.name}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {plan.durationMonths} {plan.durationMonths === 1 ? "month" : "months"}
                        {plan.description ? ` · ${plan.description}` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {showStrike ? (
                        <div className="text-xs text-[var(--text-muted)] line-through tabular-nums">
                          {money(plan.originalFee || 0)}
                        </div>
                      ) : null}
                      <div className="font-mono-num text-xl font-bold text-[#E32636]">
                        {money(plan.fee)}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {info?.addOns && info.addOns.length > 0 ? (
            <div className="pt-2 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                Optional Add-Ons
              </h3>
              {info.addOns.map((addon) => {
                const checked = selectedAddOnIds.includes(addon.id);
                return (
                  <label
                    key={addon.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                      checked
                        ? "border-[#E32636]/70 bg-[#E32636]/10"
                        : "border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedAddOnIds((prev) =>
                            prev.includes(addon.id) ? prev.filter((id) => id !== addon.id) : [...prev, addon.id],
                          )
                        }
                        className="mt-0.5 h-4 w-4 rounded accent-[#E32636]"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--text-primary)]">{addon.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {addon.billing === "one-time" ? "One-time" : "Per month"}
                          {addon.description ? ` · ${addon.description}` : ""}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-semibold text-[#E32636] shrink-0">
                      +{money(addon.price)}
                    </span>
                  </label>
                );
              })}

              {(() => {
                const planObj = (info?.plans || []).find((p) => p.name === selectedPlan);
                const addOnSum = (info?.addOns || [])
                  .filter((a) => selectedAddOnIds.includes(a.id))
                  .reduce((sum, a) => sum + Number(a.price || 0), 0);
                if (!planObj || addOnSum <= 0) return null;
                return (
                  <div className="rounded-xl neu-inset px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--text-secondary)]">Estimated Package Total</span>
                    <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                      {money(planObj.fee + addOnSum)}
                    </span>
                  </div>
                );
              })()}
            </div>
          ) : null}

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Select a plan to pre-fill your request. No online payment is charged on this form—our desk confirms your batch and payment at the gym.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("/contact")}
            className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
          >
            Have a different question? Open the general contact form
          </button>
        </div>

        {/* Request Form Column */}
        <Card elevated className="lg:col-span-7">
          {doneMessage ? (
            <div className="py-10 text-center flex flex-col items-center gap-3">
              <CheckCircle2 className="h-12 w-12 text-[#22C55E]" />
              <h2 className="font-display text-3xl font-bold uppercase text-[var(--text-primary)]">
                {requestType === "join" ? "Request Received" : "Trial Booked"}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-md">{doneMessage}</p>
              <div className="flex flex-wrap justify-center gap-3 mt-4">
                {waChatUrl ? (
                  <a
                    href={waChatUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white keep-white"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Message Us on WhatsApp
                  </a>
                ) : null}
                <Button variant="secondary" onClick={() => setDoneMessage("")}>
                  Submit Another Request
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Toggle: Free Trial vs Apply to Join */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl neu-inset">
                <button
                  type="button"
                  onClick={() => setRequestType("trial")}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                    requestType === "trial"
                      ? "bg-[#E32636] text-white keep-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Book a Free Trial
                </button>
                <button
                  type="button"
                  onClick={() => setRequestType("join")}
                  className={`h-10 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                    requestType === "join"
                      ? "bg-[#E32636] text-white keep-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  Apply to Join
                </button>
              </div>

              {error ? (
                <div className="rounded-xl bg-[#2A1113] border border-[#6E1B24] px-4 py-3 text-xs text-[#FCA5A5]">
                  {error}
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="join-name">Full Name</FieldLabel>
                  <Input
                    id="join-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="join-phone">Phone / WhatsApp</FieldLabel>
                  <Input
                    id="join-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="join-email" hint="Optional">
                    Email Address
                  </FieldLabel>
                  <Input
                    id="join-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="join-date">
                    {requestType === "join" ? "Preferred Start Date" : "Preferred Trial Date"}
                  </FieldLabel>
                  <Input
                    id="join-date"
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="join-plan">Interested Plan</FieldLabel>
                  <Select
                    id="join-plan"
                    value={selectedPlan}
                    onChange={(e) => setSelectedPlan(e.target.value)}
                  >
                    {(info?.plans || []).map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name} ({money(p.fee)})
                      </option>
                    ))}
                  </Select>
                </div>
                {(info?.branches || []).length > 1 ? (
                  <div>
                    <FieldLabel htmlFor="join-branch">Preferred Branch</FieldLabel>
                    <Select
                      id="join-branch"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                    >
                      {info!.branches.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>

              <div>
                <FieldLabel htmlFor="join-notes" hint="Optional">
                  Fitness Goal or Preferred Time
                </FieldLabel>
                <Textarea
                  id="join-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Evening batch after 7 PM, weight loss & strength training..."
                  className="min-h-[84px]"
                />
              </div>

              {/* Minor (Under-18) DPDP guardian consent block */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-3">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMinor}
                    onChange={(e) => setIsMinor(e.target.checked)}
                    className="h-4 w-4 accent-[#E32636]"
                  />
                  Member is under 18 years old (parent/guardian consent required)
                </label>
                {isMinor ? (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <FieldLabel htmlFor="join-gname">Parent / Guardian Name</FieldLabel>
                        <Input
                          id="join-gname"
                          required={isMinor}
                          value={guardianName}
                          onChange={(e) => setGuardianName(e.target.value)}
                          placeholder="Full legal name"
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="join-gphone" hint="Optional">Guardian Phone</FieldLabel>
                        <Input
                          id="join-gphone"
                          type="tel"
                          value={guardianPhone}
                          onChange={(e) => setGuardianPhone(e.target.value)}
                          placeholder="+91 98765 43210"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                        <div className="flex-1">
                          <FieldLabel htmlFor="join-gemail" hint={info?.guardianOtpAvailable ? "For OTP verification" : "Optional"}>
                            Guardian Email
                          </FieldLabel>
                          <Input
                            id="join-gemail"
                            type="email"
                            value={guardianEmail}
                            onChange={(e) => setGuardianEmail(e.target.value)}
                            placeholder="parent@example.com"
                          />
                        </div>
                        {info?.guardianOtpAvailable ? (
                          <FoldSend
                            type="button"
                            disabled={guardianOtpBusy || Boolean(guardianVerifToken)}
                            label={guardianVerifToken ? "OTP Verified" : "Send OTP"}
                            pendingLabel="Sending"
                            successLabel="OTP Sent"
                            retryLabel="Try again"
                            background="#242426"
                            color="#fafafa"
                            borderColor="rgba(255,255,255,0.12)"
                            successColor="#8cd8b6"
                            errorColor="#f29b91"
                            width={142}
                            height={38}
                            radius={11}
                            foldDuration={480}
                            flightDuration={570}
                            resetDelay={1700}
                            onSend={async () => {
                              setGuardianOtpMsg("");
                              setGuardianOtpBusy(true);
                              try {
                                const r = await apiRequest<{ sent?: boolean; verificationId?: string; message?: string }>(
                                  "/api/public/guardian/send-otp",
                                  {
                                    method: "POST",
                                    body: { minorName: name.trim(), guardianEmail: guardianEmail.trim(), guardianPhone: guardianPhone.trim() },
                                  },
                                );
                                if (r.sent && r.verificationId) {
                                  setGuardianVerifId(r.verificationId);
                                  setGuardianOtpMsg("6-digit verification code emailed to parent/guardian.");
                                } else {
                                  setGuardianOtpMsg(r.message || "In-person ID verification required at reception.");
                                }
                              } catch (err) {
                                setGuardianOtpMsg(err instanceof Error ? err.message : "Could not send OTP.");
                                throw err;
                              } finally {
                                setGuardianOtpBusy(false);
                              }
                            }}
                          />
                        ) : null}
                      </div>

                      {guardianVerifId && !guardianVerifToken ? (
                        <div className="flex items-center gap-2">
                          <Input
                            aria-label="Guardian 6-digit OTP"
                            value={guardianOtpCode}
                            onChange={(e) => setGuardianOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                            placeholder="Enter 6-digit OTP"
                            className="max-w-[180px] font-mono-num"
                          />
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            disabled={guardianOtpBusy || guardianOtpCode.length !== 6}
                            onClick={async () => {
                              setGuardianOtpBusy(true);
                              try {
                                const r = await apiRequest<{ verified?: boolean; verificationToken?: string }>(
                                  "/api/public/guardian/verify-otp",
                                  {
                                    method: "POST",
                                    body: { verificationId: guardianVerifId, otp: guardianOtpCode },
                                  },
                                );
                                if (r.verified && r.verificationToken) {
                                  setGuardianVerifToken(r.verificationToken);
                                  setGuardianOtpMsg("Guardian email verified successfully.");
                                }
                              } catch (err) {
                                setGuardianOtpMsg(err instanceof Error ? err.message : "Invalid OTP.");
                              } finally {
                                setGuardianOtpBusy(false);
                              }
                            }}
                          >
                            Verify OTP
                          </Button>
                        </div>
                      ) : null}

                      {guardianOtpMsg ? (
                        <p className={`text-[11px] ${guardianVerifToken ? "text-[#4ADE80]" : "text-[var(--text-muted)]"}`}>
                          {guardianOtpMsg}
                        </p>
                      ) : !info?.guardianOtpAvailable ? (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Email OTP is not enabled yet — front desk will confirm parent/guardian ID in person during onboarding.
                        </p>
                      ) : null}
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer leading-relaxed">
                      <input
                        type="checkbox"
                        checked={guardianConsentConfirmed}
                        onChange={(e) => setGuardianConsentConfirmed(e.target.checked)}
                        required={isMinor}
                        className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
                      />
                      <span>
                        I confirm I am the parent or lawful guardian and consent to the gym processing the minor&apos;s
                        membership details solely for gym services and safety.
                      </span>
                    </label>
                  </div>
                ) : null}
              </div>

              {/* Required DPDP privacy notice consent */}
              <label className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 text-xs text-[var(--text-secondary)] cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  required
                  className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
                />
                <span>
                  I agree to share my name, phone, optional email, and plan preference solely so the gym can follow up
                  and manage my trial/membership, as detailed in the{" "}
                  <button
                    type="button"
                    onClick={() => onNavigate("/privacy")}
                    className="underline text-[var(--text-primary)] hover:text-[#E32636] cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>

              <Button variant="primary" size="lg" type="submit" disabled={submitting} className="w-full">
                {submitting
                  ? "Submitting..."
                  : requestType === "join"
                    ? "Submit Join Request"
                    : "Book Free Trial Session"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
