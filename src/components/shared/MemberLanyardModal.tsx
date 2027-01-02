import React, { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import QRCode from "qrcode";
import { Download, ShieldCheck, X } from "lucide-react";
import LanyardBadge, { LanyardArrow, LanyardOrnament } from "@/src/components/ui/LanyardBadge";
import { Button } from "@/src/components/ui/Primitives";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { formatDate, memberStatus } from "@/src/lib/format";
import { downloadStandardMembershipCard } from "@/src/lib/membershipCard";
import type { GymSettings, Member } from "@/src/types";

export interface MemberLanyardModalProps {
  open: boolean;
  member: Member;
  settings: GymSettings;
  currentStreak: number;
  onClose: () => void;
  onToast: (msg: string, tone?: "ok" | "err" | "info") => void;
}

/**
 * Full-screen showcase presenting the member's interactive 3D swinging Lanyard Badge:
 * - Front side: Gym Logo + Gym Name on textured obsidian/amber-gold pass face.
 * - Back side: Member details, photo/initials, status, streak, and counter QR code.
 * - Footer action: Downloads the standard flat 960x560 PNG membership card.
 */
export function MemberLanyardModal({
  open,
  member,
  settings,
  currentStreak,
  onClose,
  onToast,
}: MemberLanyardModalProps) {
  const [qrUrl, setQrUrl] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [cardWidth, setCardWidth] = useState(268);

  const gymName = settings.name || "Black Demon Fitness";
  const memberCode = member.memberCode || member.id.slice(0, 8).toUpperCase();
  const status = memberStatus(member);
  const logoSrc = settings.logo || DEFAULT_LOGO_URL;

  useEffect(() => {
    setLogoFailed(false);
  }, [logoSrc]);

  useEffect(() => {
    if (!open) return;
    const updateWidth = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxFromH = Math.round((vh - 280) / 1.48);
      const maxFromW = vw < 480 ? Math.min(248, vw - 88) : 272;
      setCardWidth(Math.max(204, Math.min(maxFromW, maxFromH)));
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toDataURL(`BDF-ID:${memberCode}`, {
      margin: 1,
      width: 220,
      color: { dark: "#141210", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, memberCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadStandardMembershipCard({
        member,
        settings,
        currentStreak,
        existingQrUrl: qrUrl || undefined,
      });
      onToast("Standard membership card downloaded.", "ok");
    } catch {
      onToast("Could not generate membership card.", "err");
    } finally {
      setDownloading(false);
    }
  };

  const s = cardWidth / 240;
  const strapLabel = gymName.toUpperCase().slice(0, 22);
  const statusColor =
    status === "Active" ? "#15803D" : status === "Expiring" ? "#B45309" : "#B91C1C";

  const frontFace = (
    <div
      className="relative h-full w-full flex flex-col items-center justify-between overflow-hidden"
      style={{
        background: "linear-gradient(155deg, #1b0b0d 0%, #111010 56%, #0b0a0a 100%)",
        color: "#d4a86a",
        padding: `${26 * s}px ${20 * s}px ${22 * s}px`,
        border: "1px solid rgba(212, 168, 106, 0.28)",
        borderRadius: Math.round(cardWidth * 0.065),
      }}
    >
      {/* Subtle ornament artwork matching lanyard strap */}
      <LanyardOrnament
        className="pointer-events-none absolute"
        style={{ width: 250 * s, right: -108 * s, top: 82 * s, maxWidth: "none", opacity: 0.26 }}
      />
      <LanyardOrnament
        className="pointer-events-none absolute"
        style={{ width: 175 * s, left: -54 * s, bottom: -58 * s, maxWidth: "none", opacity: 0.22 }}
      />
      <LanyardArrow
        className="pointer-events-none absolute"
        style={{
          width: 12 * s,
          height: 180 * s,
          left: 18 * s,
          top: 96 * s,
          transform: "rotate(-12deg)",
          maxWidth: "none",
          opacity: 0.22,
        }}
      />

      {/* Top accent line cleared beneath punch slot */}
      <div className="relative z-10 w-full text-center" style={{ marginTop: 14 * s }}>
        <div
          style={{
            fontSize: 8.5 * s,
            fontWeight: 600,
            letterSpacing: "0.24em",
            textTransform: "uppercase",
            color: "#e32636",
          }}
        >
          Official Member Pass
        </div>
      </div>

      {/* Center Gym Logo & Name */}
      <div className="relative z-10 flex flex-col items-center text-center gap-3">
        <div
          style={{
            width: 88 * s,
            height: 88 * s,
            borderRadius: 20 * s,
            background: "rgba(0,0,0,0.68)",
            border: "1px solid rgba(212,168,106,0.42)",
            boxShadow: "0 14px 30px rgba(0,0,0,0.6), 0 0 28px rgba(227,38,54,0.22)",
            padding: 8 * s,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {!logoFailed ? (
            <img
              src={logoSrc}
              alt={gymName}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span
              className="font-display font-bold"
              style={{ fontSize: 32 * s, color: "#d4a86a" }}
            >
              {gymName
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </span>
          )}
        </div>

        <div style={{ paddingLeft: 6 * s, paddingRight: 6 * s }}>
          <div
            className="font-display font-bold uppercase"
            style={{
              fontSize: 24 * s,
              lineHeight: 0.98,
              letterSpacing: "0.03em",
              color: "#f5f1e8",
            }}
          >
            {gymName}
          </div>
          <div
            style={{
              marginTop: 7 * s,
              height: 1.5,
              width: 34 * s,
              marginLeft: "auto",
              marginRight: "auto",
              background: "linear-gradient(90deg, transparent, #e32636, transparent)",
            }}
          />
          <div
            style={{
              marginTop: 7 * s,
              fontSize: 8.5 * s,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "#c8b99e",
            }}
          >
            {member.plan} · {status}
          </div>
        </div>
      </div>

      {/* Bottom cue */}
      <div className="relative z-10 w-full text-center">
        <div
          style={{
            fontSize: 8 * s,
            letterSpacing: "0.16em",
            textTransform: "uppercase",
            color: "rgba(212,168,106,0.82)",
          }}
        >
          Tap card to view details
        </div>
      </div>
    </div>
  );

  const backFace = (
    <div
      className="relative h-full w-full flex flex-col justify-between overflow-hidden"
      style={{
        background: "#efe8da",
        color: "#161311",
        border: "1px solid rgba(200,159,101,0.45)",
        borderRadius: Math.round(cardWidth * 0.065),
      }}
    >
      <LanyardOrnament
        className="pointer-events-none absolute"
        style={{
          width: 150 * s,
          right: -46 * s,
          top: 12 * s,
          color: "#b58b4e",
          opacity: 0.22,
          maxWidth: "none",
        }}
      />

      {/* Upper Membership Details */}
      <div
        className="relative z-10"
        style={{ padding: `${28 * s}px ${16 * s}px ${10 * s}px` }}
      >
        <div className="flex items-center gap-2.5" style={{ marginTop: 4 * s }}>
          {member.photo ? (
            <img
              src={member.photo}
              alt={member.name}
              referrerPolicy="no-referrer"
              style={{
                width: 42 * s,
                height: 42 * s,
                borderRadius: 12 * s,
                objectFit: "cover",
                border: "1.5px solid #e32636",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              className="font-display font-bold flex items-center justify-center"
              style={{
                width: 42 * s,
                height: 42 * s,
                borderRadius: 12 * s,
                background: "#141210",
                color: "#e32636",
                fontSize: 18 * s,
                flexShrink: 0,
              }}
            >
              {member.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div
              className="font-display font-bold uppercase truncate"
              style={{ fontSize: 17 * s, lineHeight: 1.05, color: "#141210" }}
            >
              {member.name}
            </div>
            <div
              className="truncate"
              style={{
                fontSize: 8.5 * s,
                marginTop: 2 * s,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#5b5145",
              }}
            >
              {member.plan} Plan
            </div>
          </div>
        </div>

        {/* Hairline details grid */}
        <div
          className="grid grid-cols-2"
          style={{
            marginTop: 12 * s,
            paddingTop: 10 * s,
            borderTop: "1px solid rgba(20,18,16,0.12)",
            gap: `${8 * s}px ${10 * s}px`,
          }}
        >
          <div>
            <div style={{ fontSize: 7.5 * s, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6e6253" }}>
              Member ID
            </div>
            <div
              className="font-mono-num font-bold truncate"
              style={{ fontSize: 11 * s, color: "#141210", marginTop: 1 * s }}
            >
              {memberCode}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 7.5 * s, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6e6253" }}>
              Valid Until
            </div>
            <div
              className="font-mono-num font-bold truncate"
              style={{ fontSize: 11 * s, color: "#141210", marginTop: 1 * s }}
            >
              {formatDate(member.endDate, settings.dateFormat)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 7.5 * s, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6e6253" }}>
              Status
            </div>
            <div
              className="inline-flex items-center gap-1 font-bold"
              style={{ fontSize: 10.5 * s, color: statusColor, marginTop: 1 * s }}
            >
              <ShieldCheck style={{ width: 11 * s, height: 11 * s }} />
              {status}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 7.5 * s, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6e6253" }}>
              Streak
            </div>
            <div
              className="font-mono-num font-bold"
              style={{ fontSize: 11 * s, color: "#141210", marginTop: 1 * s }}
            >
              {currentStreak} days
            </div>
          </div>
        </div>
      </div>

      {/* Lower dark band with scannable QR */}
      <div
        className="relative overflow-hidden flex items-center justify-between"
        style={{
          background: "#141210",
          borderTopLeftRadius: 30 * s,
          padding: `${14 * s}px ${16 * s}px ${14 * s}px ${18 * s}px`,
          color: "#f2ece1",
          minHeight: "38%",
        }}
      >
        <LanyardOrnament
          className="pointer-events-none absolute"
          style={{
            width: 170 * s,
            left: -48 * s,
            bottom: -58 * s,
            color: "#d4a86a",
            opacity: 0.18,
            maxWidth: "none",
          }}
        />
        <div className="relative z-10 min-w-0 pr-2">
          <div
            style={{
              fontSize: 7.5 * s,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              color: "#e32636",
              fontWeight: 700,
            }}
          >
            Check-In Pass
          </div>
          <div
            className="font-display font-bold uppercase truncate"
            style={{ fontSize: 14 * s, color: "#f5f1e8", marginTop: 2 * s, lineHeight: 1.05 }}
          >
            {gymName}
          </div>
          <div
            style={{
              fontSize: 7.5 * s,
              color: "#c8b99e",
              marginTop: 5 * s,
            }}
          >
            Scan at front desk
          </div>
        </div>
        <div
          className="relative z-10 shrink-0"
          style={{
            background: "#FFFFFF",
            borderRadius: 10 * s,
            padding: 5 * s,
            width: 82 * s,
            height: 82 * s,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {qrUrl ? (
            <img
              src={qrUrl}
              alt="Member check-in QR code"
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="h-full w-full bg-neutral-200 rounded" />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open ? (
          <motion.div
            key="lanyard-badge-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label={`${gymName} interactive membership card`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="hero-dark-zone fixed inset-0 z-50 flex flex-col justify-between bg-[#0a0808]/95 backdrop-blur-md no-print"
          >
            {/* Subtle top-left title & close button */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-20 flex items-center justify-between gap-4 px-5 pt-4 pb-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#d4a86a] truncate">
                  {gymName} · Drag to swing, tap card to flip
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close membership card view"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-white keep-white hover:bg-black/80 transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Interactive Verlet-Physics Lanyard Stage */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative flex-1 min-h-0 w-full"
            >
              <LanyardBadge
                front={frontFace}
                back={backFace}
                strapText="built by discipline"
                strapLabel={strapLabel}
                strapColor="#171311"
                inkColor="#d4a86a"
                cardColor="#141110"
                flipButton
                flipFrontLabel="Show details"
                flipBackLabel="Show logo"
                cardWidth={cardWidth}
                height="100%"
                className="w-full h-full"
              />
            </div>

            {/* Bottom action bar: Standard card download */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-20 border-t border-white/10 bg-black/65 backdrop-blur-md px-5 py-4 pb-safe flex flex-wrap items-center justify-center gap-3"
            >
              <Button
                variant="primary"
                onClick={() => void handleDownload()}
                disabled={downloading}
                className="min-h-[44px] whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                {downloading ? "Generating…" : "Download Membership Card"}
              </Button>
              <Button
                variant="secondary"
                onClick={onClose}
                className="min-h-[44px] whitespace-nowrap shrink-0"
              >
                Done
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default MemberLanyardModal;
