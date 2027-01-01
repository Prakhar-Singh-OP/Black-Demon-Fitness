import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Flame, Printer, ShieldCheck } from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { formatDate, memberStatus } from "@/src/lib/format";
import type { GymSettings, Member } from "@/src/types";

export function MemberDigitalCard({
  member,
  settings,
  currentStreak,
  onToast,
}: {
  member: Member;
  settings: GymSettings;
  currentStreak: number;
  onToast: (msg: string, tone?: "ok" | "err" | "info") => void;
}) {
  const [qrUrl, setQrUrl] = useState("");
  const [downloading, setDownloading] = useState(false);

  const gymName = settings.name || "Black Demon Fitness";
  const memberCode = member.memberCode || member.id.slice(0, 8).toUpperCase();
  const status = memberStatus(member);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(`BDF-ID:${memberCode}`, {
      margin: 1,
      width: 280,
      color: { dark: "#090909", light: "#FFFFFF" },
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
  }, [memberCode]);

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 960;
      canvas.height = 560;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      // Background obsidian gradient
      const bg = ctx.createLinearGradient(0, 0, 960, 560);
      bg.addColorStop(0, "#1d070a");
      bg.addColorStop(0.48, "#0b0b0d");
      bg.addColorStop(1, "#090909");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(0, 0, 960, 560, 36);
      ctx.fill();

      // Crimson glow
      const glow = ctx.createRadialGradient(820, 90, 20, 820, 90, 380);
      glow.addColorStop(0, "rgba(227, 38, 54, 0.34)");
      glow.addColorStop(1, "rgba(227, 38, 54, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 960, 560);

      // Border
      ctx.strokeStyle = "rgba(227, 38, 54, 0.65)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(12, 12, 936, 536, 28);
      ctx.stroke();

      // Top Brand
      ctx.fillStyle = "#E32636";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText("OFFICIAL DIGITAL PASS", 56, 76);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 40px sans-serif";
      ctx.fillText(gymName.toUpperCase(), 56, 124);

      // Member name & metadata
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 54px sans-serif";
      ctx.fillText(member.name.slice(0, 24), 56, 260);

      ctx.fillStyle = "#FCA5A5";
      ctx.font = "600 24px sans-serif";
      ctx.fillText(`${member.plan.toUpperCase()} MEMBERSHIP`, 56, 304);

      ctx.fillStyle = "#A1A1AA";
      ctx.font = "500 20px sans-serif";
      ctx.fillText("MEMBER ID", 56, 382);
      ctx.fillText("VALID UNTIL", 300, 382);
      ctx.fillText("STREAK", 520, 382);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 28px monospace";
      ctx.fillText(memberCode, 56, 422);
      ctx.fillText(formatDate(member.endDate, settings.dateFormat), 300, 422);
      ctx.fillText(`${currentStreak} days`, 520, 422);

      ctx.fillStyle = status === "Active" ? "#4ADE80" : status === "Expiring" ? "#FBBF24" : "#F87171";
      ctx.font = "bold 22px sans-serif";
      ctx.fillText(`STATUS: ${status.toUpperCase()}`, 56, 492);

      // QR Code panel
      if (qrUrl) {
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("QR load failed"));
          img.src = qrUrl;
        });
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.roundRect(692, 168, 212, 212, 20);
        ctx.fill();
        ctx.drawImage(img, 706, 182, 184, 184);
        ctx.fillStyle = "#A1A1AA";
        ctx.font = "500 16px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SCAN AT COUNTER", 798, 412);
      }

      const link = document.createElement("a");
      link.download = `black-demon-card-${member.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      onToast("Digital member card downloaded.", "ok");
    } catch {
      onToast("Could not generate card image.", "err");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sleek Black & Red Member Card */}
      <div className="relative rounded-3xl border border-[#E32636]/55 bg-[linear-gradient(145deg,#24080c_0%,#0c0c0f_52%,#090909_100%)] p-6 sm:p-8 text-white shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full bg-[#E32636]/25 blur-[90px]"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-4 flex-1 min-w-0">
            <div className="flex items-center gap-3">
              <img
                src={settings.logo || DEFAULT_LOGO_URL}
                alt={gymName}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-10 w-10 rounded-xl object-contain bg-black border border-white/15 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#FCA5A5]">
                  Official Digital Pass
                </div>
                <div className="font-display text-2xl font-bold uppercase tracking-wide text-white truncate">
                  {gymName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              {member.photo ? (
                <img
                  src={member.photo}
                  alt={member.name}
                  className="h-14 w-14 rounded-2xl object-cover border border-[#E32636] shrink-0"
                />
              ) : (
                <div className="h-14 w-14 rounded-2xl bg-black/60 border border-[#E32636]/60 flex items-center justify-center font-display text-2xl font-bold text-[#E32636] shrink-0">
                  {member.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-white truncate leading-none">
                  {member.name}
                </div>
                <div className="mt-1 text-xs font-medium text-[#FCA5A5]">
                  {member.plan} Membership
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-white/12 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Member ID</div>
                <div className="mt-0.5 font-mono-num font-semibold text-white">{memberCode}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Valid Until</div>
                <div className="mt-0.5 font-mono-num font-semibold text-white">
                  {formatDate(member.endDate, settings.dateFormat)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">Streak</div>
                <div className="mt-0.5 font-mono-num font-semibold text-white inline-flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-[#E32636]" />
                  {currentStreak}d
                </div>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <ShieldCheck
                className={`h-4 w-4 ${
                  status === "Active"
                    ? "text-[#4ADE80]"
                    : status === "Expiring"
                      ? "text-[#FBBF24]"
                      : "text-[#F87171]"
                }`}
              />
              <span
                className={
                  status === "Active"
                    ? "text-[#4ADE80]"
                    : status === "Expiring"
                      ? "text-[#FBBF24]"
                      : "text-[#F87171]"
                }
              >
                {status}
              </span>
            </div>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className="rounded-2xl bg-white p-2.5 shadow-lg">
              {qrUrl ? (
                <img src={qrUrl} alt="Member QR code" className="h-32 w-32 sm:h-36 sm:w-36" />
              ) : (
                <div className="h-32 w-32 sm:h-36 sm:w-36 bg-neutral-100 rounded-xl" />
              )}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#A1A1AA]">
              Scan at Counter
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 no-print">
        <Button variant="primary" onClick={() => void handleDownloadPng()} disabled={downloading}>
          <Download className="h-4 w-4" />
          {downloading ? "Generating…" : "Download Card PNG"}
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print Card
        </Button>
      </div>
    </div>
  );
}
