import React, { useState } from "react";
import { Copy, ExternalLink, Printer, RefreshCw, Save, AlertTriangle, Ticket } from "lucide-react";
import { Button, Card, FieldLabel, Input, Select } from "@/src/components/ui/Primitives";
import { QrPosterModal, type QrPosterConfig } from "@/src/components/shared/QrPosterModal";
import { apiRequest } from "@/src/lib/api";
import { uid } from "@/src/lib/format";
import type { GuestPassEntry, GymState } from "@/src/types";

function qrImageSrc(path: string) {
  return `/api/public/qr.svg?path=${encodeURIComponent(path)}`;
}

export function CounterQrView({
  state,
  onSaveState,
  onRefreshState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const s = state.settings;
  const origin = window.location.origin;

  const [instagram, setInstagram] = useState(s.instagram || "");
  const [youtube, setYoutube] = useState(s.youtube || "");
  const [facebook, setFacebook] = useState(s.facebook || "");
  const [googleReviewUrl, setGoogleReviewUrl] = useState(s.googleReviewUrl || "");
  const [whatsappNumber, setWhatsappNumber] = useState(s.whatsappNumber || s.phone || "");
  const [gymTimings, setGymTimings] = useState(s.gymTimings || "6 AM – 10 PM");
  const [renewalOffer, setRenewalOffer] = useState(s.renewalOffer || "");
  const [referralBonus, setReferralBonus] = useState(s.referralBonus || "");
  const [expiryReminderDays, setExpiryReminderDays] = useState(Number(s.expiryReminderDays ?? 7));
  const [atRiskDays, setAtRiskDays] = useState(Number(s.atRiskDays ?? 7));
  const [staffQrOnly, setStaffQrOnly] = useState(Boolean(s.staffQrOnly));
  const [showExpiredBanner, setShowExpiredBanner] = useState(s.showExpiredBanner !== false);
  const [dateFormat, setDateFormat] = useState(s.dateFormat || "readable");
  const [floorCapacity, setFloorCapacity] = useState(Number(s.floorCapacity ?? 35));
  const [crowdWindowMinutes, setCrowdWindowMinutes] = useState(Number(s.crowdWindowMinutes ?? 75));
  const [maxFreezeDays, setMaxFreezeDays] = useState(Number(s.maxFreezeDays ?? 30));
  const [guestPassExpiryDays, setGuestPassExpiryDays] = useState(Number(s.guestPassExpiryDays ?? 7));

  // Front-desk guest pass redemption state
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemName, setRedeemName] = useState("");
  const [redeemPhone, setRedeemPhone] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [activePoster, setActivePoster] = useState<QrPosterConfig | null>(null);

  const initials = (s.name || "BD")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveState(
      {
        ...state,
        settings: {
          ...s,
          instagram: instagram.trim(),
          youtube: youtube.trim(),
          facebook: facebook.trim(),
          googleReviewUrl: googleReviewUrl.trim(),
          whatsappNumber: whatsappNumber.trim(),
          gymTimings: gymTimings.trim(),
          renewalOffer: renewalOffer.trim(),
          referralBonus: referralBonus.trim(),
          expiryReminderDays,
          atRiskDays,
          staffQrOnly,
          showExpiredBanner,
          dateFormat,
          floorCapacity: Math.max(5, Math.min(500, Math.round(Number(floorCapacity) || 35))),
          crowdWindowMinutes: Math.max(15, Math.min(240, Math.round(Number(crowdWindowMinutes) || 75))),
          maxFreezeDays: Math.max(1, Math.min(120, Math.round(Number(maxFreezeDays) || 30))),
          guestPassExpiryDays: Math.max(1, Math.min(30, Math.round(Number(guestPassExpiryDays) || 7))),
        },
      },
      "Updated Counter QR and member portal display settings",
    );
    onToast("Counter QR settings saved.", "ok");
  };

  const handleRedeemGuestPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeeming(true);
    try {
      const res = await apiRequest<{ pass: GuestPassEntry }>("/api/guest-passes/redeem", {
        method: "POST",
        body: {
          code: redeemCode.trim(),
          guestName: redeemName.trim(),
          guestPhone: redeemPhone.trim(),
        },
      });
      setRedeemCode("");
      setRedeemName("");
      setRedeemPhone("");
      onToast(
        `Pass ${res.pass.code} redeemed! Added to Inquiries & Referrals (referred by ${res.pass.referrerName}).`,
        "ok",
      );
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not redeem guest pass.", "err");
    } finally {
      setRedeeming(false);
    }
  };

  const rotateStaffQr = () => {
    const newToken = uid("stfqr");
    onSaveState(
      { ...state, settings: { ...s, staffQrToken: newToken } },
      "Rotated Staff Check-In QR token",
    );
    onToast("New staff check-in QR generated.", "ok");
  };

  const copyLink = (path: string, label: string) => {
    const url = `${origin}${path}`;
    navigator.clipboard?.writeText(url);
    onToast(`${label} link copied.`, "ok");
  };

  const renderQrTile = (
    poster: QrPosterConfig,
    desc: string,
    showCopy = false,
    extra?: React.ReactNode,
  ) => (
    <Card padding="p-5" className="flex flex-col">
      <h3 className="text-base font-bold">{poster.title}</h3>
      <div className="mt-4 mx-auto relative w-44 h-44 rounded-2xl bg-white p-3 border border-[#E2E8F0] shadow-xs flex items-center justify-center">
        <img
          src={qrImageSrc(poster.path)}
          alt={poster.title}
          className="w-full h-full object-contain"
        />
        <div className="absolute h-10 w-10 rounded-lg bg-[#0F2744] text-white keep-white font-bold text-xs flex items-center justify-center border-2 border-white shadow">
          {initials}
        </div>
      </div>
      <p className="mt-3 text-xs text-[var(--text-secondary)] text-center leading-relaxed flex-1">
        {desc}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 no-print">
        {showCopy ? (
          <Button variant="secondary" size="sm" onClick={() => copyLink(poster.path, poster.title)}>
            <Copy className="h-3.5 w-3.5" />
            Copy link
          </Button>
        ) : null}
        <Button variant="primary" size="sm" onClick={() => setActivePoster(poster)}>
          <Printer className="h-3.5 w-3.5" />
          Poster
        </Button>
        <a
          href={`${origin}${poster.path}`}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${poster.title}`}
          aria-label={`Open ${poster.title}`}
          className="neu-btn inline-flex items-center justify-center px-3 py-1.5 rounded-xl text-xs font-medium text-[var(--text-primary)]"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {extra}
      </div>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Counter QR</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Print and stick it on the counter. Members scan to see days left for renewal, check in, pay by UPI,
          leave a review, and follow your gym.
        </p>
      </div>

      {!s.upi ? (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FEF9E7] dark:bg-[#1e1a10] px-4 py-3 text-xs text-[#92400E] dark:text-[#FBBF24] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          Add your UPI ID in <strong>Payments</strong> so members can pay directly from the QR.
        </div>
      ) : null}

      {/* Redeem Single-Use Guest Pass */}
      <Card padding="p-5">
        <div className="flex items-center gap-2 mb-3">
          <Ticket className="h-4 w-4 text-[#E32636]" />
          <h3 className="text-base font-bold">Redeem Guest Pass QR / Code</h3>
        </div>
        <p className="text-xs text-[var(--text-secondary)] mb-3.5">
          Verify a friend&apos;s single-use pass at reception. Redeeming automatically records a trial inquiry and links the referring member.
        </p>
        <form onSubmit={handleRedeemGuestPass} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <FieldLabel htmlFor="rdm-code">Pass Code</FieldLabel>
            <Input
              id="rdm-code"
              value={redeemCode}
              onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
              placeholder="GP-XXXXXX"
              required
            />
          </div>
          <div>
            <FieldLabel htmlFor="rdm-name" hint="Optional">Guest Name</FieldLabel>
            <Input
              id="rdm-name"
              value={redeemName}
              onChange={(e) => setRedeemName(e.target.value)}
              placeholder="Visitor full name"
            />
          </div>
          <div>
            <FieldLabel htmlFor="rdm-phone" hint="Optional">Guest Mobile</FieldLabel>
            <Input
              id="rdm-phone"
              value={redeemPhone}
              onChange={(e) => setRedeemPhone(e.target.value)}
              placeholder="98765 43210"
            />
          </div>
          <Button variant="primary" type="submit" disabled={redeeming} className="min-h-[42px]">
            <Ticket className="h-4 w-4" />
            {redeeming ? "Checking..." : "Redeem Pass"}
          </Button>
        </form>
      </Card>

      {/* Top 4 QR Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {renderQrTile(
          {
            id: "counter-qr",
            eyebrow: "Counter Desk",
            title: "Counter QR",
            subtitle: "Scan to check your plan validity, pay dues via UPI, or leave a quick review.",
            path: "/app?checkin=1",
            steps: ["Open Camera", "Scan QR Code", "View Plan & Pay"],
          },
          "Member scans to view plan validity, pay dues by UPI, and leave a review.",
          false,
        )}
        {renderQrTile(
          {
            id: "gate-checkin-qr",
            eyebrow: "Gate Entry",
            title: "Gate check-in QR",
            subtitle: "Scan at the entrance to mark today's attendance instantly on your phone.",
            path: "/app?checkin=1&gate=1",
            steps: ["Open Camera", "Scan at Gate", "Attendance Marked"],
          },
          "Member scans at entry — attendance marked instantly. No biometric machine needed.",
          false,
        )}
        {renderQrTile(
          {
            id: "online-join-qr",
            eyebrow: "New Members",
            title: "Online join page",
            subtitle: "Explore membership plans, offers, and book a free trial session in seconds.",
            path: "/join",
            steps: ["Open Camera", "Pick a Plan", "Book Free Trial"],
          },
          "Share on Instagram / WhatsApp. People see plans & book a free trial — it comes to Inquiries.",
          true,
        )}
        {renderQrTile(
          {
            id: "google-review-qr",
            eyebrow: "Google Review",
            title: "Google Review Router",
            subtitle: "Rate your workout in 5 seconds! Your feedback helps us get better every day.",
            path: "/review",
            steps: ["Open Camera", "Tap 1–5 Stars", "Share Feedback"],
            showStars: true,
          },
          "4–5 stars go straight to Google Reviews; 1–3 stars open a private form saved in Engage.",
          true,
        )}
      </div>

      {/* Fitness Corner QR */}
      <Card padding="p-6">
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="relative w-40 h-40 rounded-2xl bg-white p-3 border border-[#E2E8F0] shrink-0 flex items-center justify-center">
            <img
              src={qrImageSrc("/?corner=1")}
              alt="Fitness Corner QR"
              className="w-full h-full object-contain"
            />
            <div className="absolute h-9 w-9 rounded-lg bg-[#0F2744] text-white keep-white font-bold text-[11px] flex items-center justify-center border-2 border-white">
              {initials}
            </div>
          </div>
          <div className="space-y-3 text-center md:text-left">
            <h3 className="text-lg font-bold">Fitness Corner QR — free plans & tips for everyone</h3>
            <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
              Stick it on the gym wall or mirror. Anyone scans to browse workout plans, Indian diet guides, and
              health tips chosen in <strong>Workout &amp; Diet</strong>.
            </p>
            <div className="flex flex-wrap justify-center md:justify-start gap-2.5 no-print">
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  setActivePoster({
                    id: "fitness-corner-qr",
                    eyebrow: "Free Guide",
                    title: "Fitness Corner",
                    subtitle: "Scan to browse free workout plans, Indian diet guides, and daily gym tips.",
                    path: "/?corner=1",
                    steps: ["Open Camera", "Scan on Wall", "Get Free Plans"],
                  })
                }
              >
                <Printer className="h-3.5 w-3.5" />
                Poster
              </Button>
              <Button variant="secondary" size="sm" onClick={() => copyLink("/?corner=1", "Fitness Corner")}>
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Staff check-in QR */}
      <Card padding="p-6">
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="relative w-40 h-40 rounded-2xl bg-white p-3 border border-[#E2E8F0] shrink-0 flex items-center justify-center">
            <img
              src={qrImageSrc("/app?staffCheckin=1")}
              alt="Staff Check-in QR"
              className="w-full h-full object-contain"
            />
            <div className="absolute h-9 w-9 rounded-lg bg-[#0F2744] text-white keep-white font-bold text-[11px] flex items-center justify-center border-2 border-white">
              {initials}
            </div>
          </div>
          <div className="space-y-3 flex-1">
            <h3 className="text-lg font-bold">Staff check-in QR (trainers, reception)</h3>
            <p className="text-sm text-[var(--text-secondary)]">
              Stick it at the counter. Staff scan with their phone to Check in / Check out. Syncs with{" "}
              <strong>Attendance &amp; Salary</strong>.
            </p>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={staffQrOnly}
                onChange={(e) => setStaffQrOnly(e.target.checked)}
                className="h-4 w-4 accent-[#E32636]"
              />
              Staff can check in <strong>only</strong> by scanning this QR (not from home)
            </label>
            <div className="flex flex-wrap gap-2.5 no-print">
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  setActivePoster({
                    id: "staff-checkin-qr",
                    eyebrow: "Staff Only",
                    title: "Staff Check-In QR",
                    subtitle: "Trainers and reception staff scan here to mark Check-In and Check-Out.",
                    path: "/app?staffCheckin=1",
                    steps: ["Open Camera", "Scan at Desk", "Punch Shift"],
                  })
                }
              >
                <Printer className="h-3.5 w-3.5" />
                Poster
              </Button>
              <Button variant="secondary" size="sm" onClick={rotateStaffQr}>
                <RefreshCw className="h-3.5 w-3.5" />
                New staff QR
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* What members see on the QR */}
      <form onSubmit={handleSave} className="space-y-5">
        <Card padding="p-6">
          <h3 className="text-lg font-bold mb-4">What members see on the QR</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="qr-g" hint="Powers /review">Google Review Link</FieldLabel>
              <Input id="qr-g" value={googleReviewUrl} onChange={(e) => setGoogleReviewUrl(e.target.value)} placeholder="https://g.page/r/.../review" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-ig">Instagram</FieldLabel>
              <Input id="qr-ig" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="https://instagram.com/yourgym" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-fb">Facebook</FieldLabel>
              <Input id="qr-fb" value={facebook} onChange={(e) => setFacebook(e.target.value)} placeholder="https://facebook.com/yourgym" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-yt">YouTube</FieldLabel>
              <Input id="qr-yt" value={youtube} onChange={(e) => setYoutube(e.target.value)} placeholder="https://youtube.com/@yourgym" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-wa">Gym WhatsApp number</FieldLabel>
              <Input id="qr-wa" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} placeholder="98765 43210" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-time">Gym Timings</FieldLabel>
              <Input id="qr-time" value={gymTimings} onChange={(e) => setGymTimings(e.target.value)} placeholder="6 AM – 10 PM" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-ren">Renewal offer</FieldLabel>
              <Input id="qr-ren" value={renewalOffer} onChange={(e) => setRenewalOffer(e.target.value)} placeholder="Renew before expiry and get 10% off" />
            </div>
            <div>
              <FieldLabel htmlFor="qr-ref">Referral bonus</FieldLabel>
              <Input id="qr-ref" value={referralBonus} onChange={(e) => setReferralBonus(e.target.value)} placeholder="Bring a friend, get 15 days free" />
            </div>
          </div>
        </Card>

        <Card padding="p-6">
          <h3 className="text-lg font-bold mb-4">Reminders &amp; Check-In Rules</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <FieldLabel htmlFor="qr-exp">Reminder days before expiry</FieldLabel>
              <Input id="qr-exp" type="number" min={1} max={30} value={expiryReminderDays} onChange={(e) => setExpiryReminderDays(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="qr-risk">&apos;At risk&apos; if absent for (days)</FieldLabel>
              <Input id="qr-risk" type="number" min={3} max={60} value={atRiskDays} onChange={(e) => setAtRiskDays(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="qr-df">Date format</FieldLabel>
              <Select id="qr-df" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as "readable" | "numeric")}>
                <option value="readable">Readable (29 Dec 2026)</option>
                <option value="numeric">DD/MM/YYYY</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="qr-cap">Floor capacity (crowd meter)</FieldLabel>
              <Input id="qr-cap" type="number" min={5} max={500} value={floorCapacity} onChange={(e) => setFloorCapacity(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="qr-win">Crowd window (minutes)</FieldLabel>
              <Input id="qr-win" type="number" min={15} max={240} value={crowdWindowMinutes} onChange={(e) => setCrowdWindowMinutes(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="qr-frz">Max freeze days per request</FieldLabel>
              <Input id="qr-frz" type="number" min={1} max={120} value={maxFreezeDays} onChange={(e) => setMaxFreezeDays(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="qr-gpx">Guest pass validity (days)</FieldLabel>
              <Input id="qr-gpx" type="number" min={1} max={30} value={guestPassExpiryDays} onChange={(e) => setGuestPassExpiryDays(Number(e.target.value))} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={showExpiredBanner}
              onChange={(e) => setShowExpiredBanner(e.target.checked)}
              className="h-4 w-4 accent-[#E32636]"
            />
            Allow check-in message banner when plan has expired (shows &quot;please renew&quot;)
          </label>
          <div className="mt-5">
            <Button variant="primary" type="submit">
              <Save className="h-4 w-4" />
              Save settings
            </Button>
          </div>
        </Card>
      </form>

      <QrPosterModal
        poster={activePoster}
        gymName={s.name || "Black Demon Fitness"}
        logo={s.logo}
        timings={s.gymTimings}
        phone={s.whatsappNumber || s.phone}
        onClose={() => setActivePoster(null)}
        onToast={onToast}
      />
    </div>
  );
}
