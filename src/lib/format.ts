import type { AttendanceEntry, GymSettings, GymState, Member } from "@/src/types";

export function uid(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function currentTimeShort(): string {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return todayISO();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addMonths(iso: string, months: number): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return todayISO();
  date.setMonth(date.getMonth() + months);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysBetween(startIso: string, endIso: string): number {
  const a = new Date(`${startIso.slice(0, 10)}T00:00:00`).getTime();
  const b = new Date(`${endIso.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function money(value: number | string | null | undefined): string {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatDate(value?: string | null, format: "readable" | "numeric" = "readable"): string {
  if (!value) return "—";
  const normalized = value.length === 10 ? `${value}T00:00:00` : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  if (format === "numeric") {
    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  }
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatTimestamp(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatTime(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export type MemberComputedStatus = "Active" | "Expiring" | "Expired" | "Frozen" | "Archived";

export function memberStatus(member: Member, today = todayISO()): MemberComputedStatus {
  if (member.archivedAt) return "Archived";
  if (member.frozen) return "Frozen";
  if (!member.endDate) return "Active";
  const remaining = daysBetween(today, member.endDate);
  if (remaining < 0) return "Expired";
  if (remaining <= 7) return "Expiring";
  return "Active";
}

export function memberAttendanceStats(memberId: string, attendance: AttendanceEntry[], today = todayISO()) {
  const entries = attendance.filter((a) => a.memberId === memberId);
  const sorted = [...entries].sort((a, b) => `${b.date} ${b.time || ""}`.localeCompare(`${a.date} ${a.time || ""}`));
  const lastVisit = sorted[0]?.date || null;
  const monthPrefix = today.slice(0, 7);
  const thisMonth = entries.filter((a) => a.date?.startsWith(monthPrefix)).length;
  const daysSinceLastVisit = lastVisit ? daysBetween(lastVisit, today) : null;

  // Unique check-in dates sorted descending
  const uniqueDates = Array.from(new Set(entries.map((a) => a.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort((a, b) => b.localeCompare(a));

  // Current streak: consecutive days ending today or yesterday so members don't lose a streak before their workout
  let currentStreak = 0;
  if (uniqueDates.length > 0) {
    const gapFromToday = daysBetween(uniqueDates[0], today);
    if (gapFromToday >= 0 && gapFromToday <= 1) {
      currentStreak = 1;
      for (let i = 1; i < uniqueDates.length; i++) {
        if (daysBetween(uniqueDates[i], uniqueDates[i - 1]) === 1) {
          currentStreak += 1;
        } else {
          break;
        }
      }
    }
  }

  // Best all-time streak
  let bestStreak = 0;
  let running = 0;
  const asc = [...uniqueDates].reverse();
  for (let i = 0; i < asc.length; i++) {
    if (i === 0 || daysBetween(asc[i - 1], asc[i]) !== 1) {
      running = 1;
    } else {
      running += 1;
    }
    if (running > bestStreak) bestStreak = running;
  }

  // Visits in the last 7 calendar days (including today)
  const sevenDaysAgo = addDays(today, -6);
  const last7Days = uniqueDates.filter((d) => d >= sevenDaysAgo && d <= today).length;

  return { totalVisits: entries.length, thisMonth, lastVisit, daysSinceLastVisit, currentStreak, bestStreak, last7Days };
}

export interface RetentionSignal {
  member: Member;
  reason: string;
  severity: "high" | "medium";
  daysInfo: string;
  draftKey: "expiry" | "due" | "inactive" | "welcome";
}

export function memberRetentionSignals(state: GymState, today = todayISO()): RetentionSignal[] {
  const signals: RetentionSignal[] = [];
  for (const m of state.members) {
    if (m.archivedAt || m.frozen) continue;
    const status = memberStatus(m, today);
    const pending = Number(m.pending || 0);
    const stats = memberAttendanceStats(m.id, state.attendance, today);
    if (status === "Expired") {
      signals.push({
        member: m,
        reason: "Membership expired",
        severity: "high",
        daysInfo: `${Math.abs(daysBetween(today, m.endDate))}d ago`,
        draftKey: "expiry",
      });
    } else if (status === "Expiring") {
      const rem = daysBetween(today, m.endDate);
      signals.push({
        member: m,
        reason: "Expiring soon",
        severity: rem <= 2 ? "high" : "medium",
        daysInfo: rem === 0 ? "Today" : `${rem}d left`,
        draftKey: "expiry",
      });
    } else if (pending > 0) {
      signals.push({
        member: m,
        reason: `Balance due (${money(pending)})`,
        severity: "medium",
        daysInfo: "Pending",
        draftKey: "due",
      });
    } else if (stats.daysSinceLastVisit !== null && stats.daysSinceLastVisit >= 10) {
      signals.push({
        member: m,
        reason: "No recent check-in",
        severity: "medium",
        daysInfo: `${stats.daysSinceLastVisit}d absent`,
        draftKey: "inactive",
      });
    }
  }
  return signals.slice(0, 12);
}

export function normalizeWhatsAppPhone(phone: string, countryCode = "91"): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10) return `${countryCode}${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `${countryCode}${digits.slice(1)}`;
  return digits;
}

export function localizedDraftMessage(
  kind: "expiry" | "due" | "inactive" | "welcome" | "renewal" | "payment" | "general",
  member: Pick<Member, "name" | "plan" | "endDate" | "pending">,
  settings: Partial<GymSettings>,
  amountOverride?: number,
): string {
  const gym = settings.name || "Black Demon Fitness";
  const lang = settings.messageLanguage || "en";
  const fmtDate = formatDate(member.endDate, settings.dateFormat || "readable");
  const amt = money(amountOverride ?? member.pending ?? 0);

  if (lang === "hindi") {
    switch (kind) {
      case "expiry": return `नमस्ते ${member.name}, ${gym} में आपकी ${member.plan} सदस्यता ${fmtDate} को समाप्त हो रही है। नवीनीकरण के लिए संपर्क करें।`;
      case "due": return `नमस्ते ${member.name}, ${gym} में आपकी ${amt} राशि बकाया है। कृपया अपनी सुविधा अनुसार भुगतान करें।`;
      case "inactive": return `नमस्ते ${member.name}, हमने आपको ${gym} में कुछ दिनों से नहीं देखा। उम्मीद है आप जल्द वापस वर्कआउट के लिए आएंगे!`;
      case "welcome": return `${gym} में स्वागत है ${member.name}! आपकी ${member.plan} सदस्यता ${fmtDate} तक सक्रिय है।`;
      case "renewal": return `धन्यवाद ${member.name}! ${gym} में आपकी ${member.plan} सदस्यता ${fmtDate} तक नवीनीकृत हो गई है।`;
      case "payment": return `नमस्ते ${member.name}, ${gym} को आपका ${amt} का भुगतान प्राप्त हो गया है। धन्यवाद!`;
      default: return `नमस्ते ${member.name}, ${gym} की ओर से संदेश।`;
    }
  }
  if (lang === "hinglish") {
    switch (kind) {
      case "expiry": return `Hi ${member.name}, ${gym} mein aapka ${member.plan} plan ${fmtDate} ko expire ho raha hai. Renew karne ke liye reply karein.`;
      case "due": return `Hi ${member.name}, ${gym} mein aapka ${amt} balance pending hai. Please desk par ya UPI se clear kar dein.`;
      case "inactive": return `Hi ${member.name}, kaafi din se aapko ${gym} mein nahi dekha! Wapas aakar apna routine continue karein.`;
      case "welcome": return `Welcome to ${gym}, ${member.name}! Aapka ${member.plan} plan ${fmtDate} tak active hai.`;
      case "renewal": return `Thank you ${member.name}! Aapka ${member.plan} plan ${gym} mein ${fmtDate} tak renew ho gaya hai.`;
      case "payment": return `Hi ${member.name}, humein aapka ${amt} payment ${gym} ke liye mil gaya hai. Thank you!`;
      default: return `Hi ${member.name}, ${gym} ki taraf se update.`;
    }
  }
  switch (kind) {
    case "expiry": return `Hi ${member.name}, your ${member.plan} membership at ${gym} expires on ${fmtDate}. Reply if you would like to renew.`;
    case "due": return `Hi ${member.name}, a balance of ${amt} is pending on your ${gym} account. Let us know if you have already paid.`;
    case "inactive": return `Hi ${member.name}, we have missed seeing you at ${gym}! Hope to see you back on the floor soon.`;
    case "welcome": return `Welcome to ${gym}, ${member.name}! Your ${member.plan} membership is active until ${fmtDate}.`;
    case "renewal": return `Thank you ${member.name}! Your ${member.plan} membership at ${gym} is renewed until ${fmtDate}.`;
    case "payment": return `Hi ${member.name}, we have received your payment of ${amt} at ${gym}. Thank you for training with us.`;
    default: return `Hi ${member.name}, message from ${gym}.`;
  }
}

export function csvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function safeHttpUrl(value: unknown): string {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

export function downloadFile(filename: string, content: string, mimeType = "application/octet-stream") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function compressMemberPhoto(file: File, maxSize = 480, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable."));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function createDefaultState(gymName = "Black Demon Fitness"): GymState {
  return {
    version: 1,
    settings: {
      name: gymName,
      owner: "",
      phone: "",
      email: "",
      address: "",
      description: "",
      upi: "",
      upiName: "",
      invoicePrefix: "BDF",
      nextInvoiceNumber: 1001,
      taxId: "",
      chargeGst: false,
      gstRate: 18,
      dateFormat: "readable",
      messageLanguage: "en",
      currency: "INR",
      timeZone: "Asia/Kolkata",
      branches: ["Main Branch"],
      activeBranch: "Main Branch",
      allowSelfCheckin: true,
      expiryReminderDays: 7,
      atRiskDays: 7,
      staffQrOnly: false,
      showExpiredBanner: true,
      floorCapacity: 35,
      crowdWindowMinutes: 75,
      maxFreezeDays: 30,
      guestPassExpiryDays: 7,
      privacyContactName: "",
      privacyContactEmail: "",
      privacyContactPhone: "",
      dataRetentionMonths: 24,
      privacyNoticeVersion: "2027-01",
      preErasureNoticeHours: 48,
      dpdpAuditRetentionDays: 365,
      consentManagerContactUrl: "",
    },
    members: [],
    archivedMembers: [],
    attendance: [],
    payments: [],
    records: {
      plans: [
        {
          id: "plan_monthly",
          name: "Monthly",
          durationMonths: 1,
          fee: 1500,
          subtitle: "Full floor access",
          description: "Flexible 30-day access to strength, cardio, and free weights.",
          features: ["Full gym floor & free weights", "Cardio & functional zone", "Locker room & QR check-in"],
          featured: false,
        },
        {
          id: "plan_quarterly",
          name: "Quarterly",
          durationMonths: 3,
          fee: 4000,
          subtitle: "Most popular · Save 11%",
          description: "90-day commitment built for measurable strength progression.",
          features: ["Everything in Monthly", "1-on-1 onboarding assessment", "Starter workout split & tracking", "2 single-use guest passes"],
          featured: true,
        },
        {
          id: "plan_halfyear",
          name: "Half-Yearly",
          durationMonths: 6,
          fee: 7500,
          subtitle: "Serious transformation",
          description: "Six months of coached momentum and priority class slots.",
          features: ["Everything in Quarterly", "Monthly body-composition review", "Membership freeze flexibility", "Priority group class booking"],
          featured: false,
        },
        {
          id: "plan_yearly",
          name: "Annual",
          durationMonths: 12,
          fee: 13500,
          subtitle: "Best value year-round",
          description: "Lowest monthly rate with year-round accountability.",
          features: ["Everything in Half-Yearly", "Unlimited PR & progress tracking", "Up to 30 days plan freeze", "Guest pass perks all year"],
          featured: false,
        },
      ],
      expenses: [],
      enquiries: [],
      referrals: [],
      branches: [{ id: "br_main", name: "Main Branch", address: "", phone: "", manager: "" }],
      staff: [],
      templates: [],
      reminders: [],
      bulkMessages: [],
      messageHistory: [],
      feedback: [],
      announcements: [],
      support: [],
      shopProducts: [],
      trainingTemplates: [],
      classes: [],
      classBookings: [],
      challenges: [],
      reviews: [],
      staffAttendance: [],
      staffShifts: [],
      staffSalaries: [],
      ptLogs: [],
      joinRequests: [],
      reminderLogs: [],
      progressLogs: [],
      guestPasses: [],
      freezeRequests: [],
      planAddOns: [],
      transformations: [],
      coaches: [],
      privacyRequests: [],
      breachIncidents: [],
      consentManagerLinks: [],
    },
    activity: [],
  };
}

export function isPromoActive(promoEndsAt?: string): boolean {
  if (!promoEndsAt) return true;
  const trimmed = promoEndsAt.trim();
  if (!trimmed) return true;
  return trimmed >= todayISO();
}

export function formatCountdownDays(promoEndsAt?: string): string {
  if (!promoEndsAt) return "";
  const diff = daysBetween(todayISO(), promoEndsAt.slice(0, 10));
  if (diff < 0) return "";
  if (diff === 0) return "Ends today";
  if (diff === 1) return "1 day left";
  return `${diff} days left`;
}
