import QRCode from "qrcode";
import { formatDate, memberStatus } from "@/src/lib/format";
import type { GymSettings, Member } from "@/src/types";

/**
 * Generates and downloads the standard flat 960x560 PNG membership card.
 * Shared across the ID Card tab, the Lanyard Badge showcase modal, and the
 * post-payment review celebration state.
 */
export async function downloadStandardMembershipCard({
  member,
  settings,
  currentStreak,
  existingQrUrl,
}: {
  member: Member;
  settings: GymSettings;
  currentStreak: number;
  existingQrUrl?: string;
}): Promise<void> {
  const gymName = settings.name || "Black Demon Fitness";
  const memberCode = member.memberCode || member.id.slice(0, 8).toUpperCase();
  const status = memberStatus(member);

  const qrUrl =
    existingQrUrl ||
    (await QRCode.toDataURL(`BDF-ID:${memberCode}`, {
      margin: 1,
      width: 280,
      color: { dark: "#090909", light: "#FFFFFF" },
    }).catch(() => ""));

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

  ctx.fillStyle =
    status === "Active" ? "#4ADE80" : status === "Expiring" ? "#FBBF24" : "#F87171";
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
}
