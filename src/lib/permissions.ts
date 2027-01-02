import type { AppSection, UserProfile, UserRole } from "@/src/types";

export interface TabDef {
  id: AppSection;
  label: string;
  group: "OVERVIEW" | "MONEY" | "TRAINING" | "TEAM" | "AUTOMATION" | "ACCOUNT" | "PORTAL";
  defaultRoles: UserRole[];
}

export const TAB_GROUPS: TabDef["group"][] = [
  "OVERVIEW",
  "MONEY",
  "TRAINING",
  "TEAM",
  "AUTOMATION",
  "ACCOUNT",
  "PORTAL",
];

export const ALL_TAB_DEFS: TabDef[] = [
  // OVERVIEW
  { id: "dashboard", label: "Dashboard", group: "OVERVIEW", defaultRoles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "members", label: "Members", group: "OVERVIEW", defaultRoles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "archive", label: "Archived Members", group: "OVERVIEW", defaultRoles: ["admin", "manager"] },
  { id: "clients", label: "My clients", group: "OVERVIEW", defaultRoles: ["admin", "manager", "trainer"] },
  { id: "reminders", label: "Reminders", group: "OVERVIEW", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "attendance", label: "Attendance", group: "OVERVIEW", defaultRoles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "enquiries", label: "Inquiries", group: "OVERVIEW", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "referrals", label: "Referrals", group: "OVERVIEW", defaultRoles: ["admin", "manager", "frontdesk"] },

  // MONEY
  { id: "payments", label: "Billing & Dues", group: "MONEY", defaultRoles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "invoices", label: "Invoices", group: "MONEY", defaultRoles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "plans", label: "Plans", group: "MONEY", defaultRoles: ["admin", "manager", "trainer"] },
  { id: "shop", label: "Shop", group: "MONEY", defaultRoles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "expenses", label: "Expenses", group: "MONEY", defaultRoles: ["admin", "manager", "accountant"] },
  { id: "reports", label: "Reports", group: "MONEY", defaultRoles: ["admin", "manager", "accountant"] },

  // TRAINING
  { id: "training", label: "Workout & Diet", group: "TRAINING", defaultRoles: ["admin", "manager", "trainer"] },
  { id: "classes", label: "Classes", group: "TRAINING", defaultRoles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "showcase", label: "Results & Coaches", group: "TRAINING", defaultRoles: ["admin", "manager", "trainer"] },
  { id: "engage", label: "Leaderboard & Reviews", group: "TRAINING", defaultRoles: ["admin", "manager", "trainer", "frontdesk"] },

  // TEAM
  { id: "staff", label: "Staff", group: "TEAM", defaultRoles: ["admin", "manager"] },
  { id: "trainers", label: "Trainers & PT", group: "TEAM", defaultRoles: ["admin", "manager"] },
  { id: "hr", label: "Attendance & Salary", group: "TEAM", defaultRoles: ["admin", "manager", "accountant"] },

  // AUTOMATION
  { id: "whatsapp", label: "WhatsApp Center", group: "AUTOMATION", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "templates", label: "Templates", group: "AUTOMATION", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "bulk-messages", label: "Bulk Messages", group: "AUTOMATION", defaultRoles: ["admin", "manager"] },
  { id: "message-history", label: "Message History", group: "AUTOMATION", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "devices", label: "Biometric Devices", group: "AUTOMATION", defaultRoles: ["admin", "manager"] },

  // ACCOUNT
  { id: "qr-checkin", label: "Counter QR", group: "ACCOUNT", defaultRoles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "import", label: "Import data", group: "ACCOUNT", defaultRoles: ["admin", "manager"] },
  { id: "payment-settings", label: "Payments", group: "ACCOUNT", defaultRoles: ["admin", "manager", "accountant"] },
  { id: "branches", label: "Branches", group: "ACCOUNT", defaultRoles: ["admin", "manager"] },
  { id: "feedback", label: "Feedback", group: "ACCOUNT", defaultRoles: ["admin", "manager", "frontdesk"] },
  { id: "support", label: "Support", group: "ACCOUNT", defaultRoles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "audit", label: "Audit Log", group: "ACCOUNT", defaultRoles: ["admin", "manager"] },
  { id: "settings", label: "Settings", group: "ACCOUNT", defaultRoles: ["admin", "manager", "trainer", "frontdesk", "accountant", "member"] },

  // PORTAL
  { id: "portal", label: "Member Portal", group: "PORTAL", defaultRoles: ["admin", "manager", "frontdesk", "member"] },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Owner",
  manager: "Manager",
  trainer: "Trainer",
  frontdesk: "Front Desk",
  accountant: "Accountant",
  member: "Member Portal",
};

export const STAFF_ROLE_OPTIONS: { value: Exclude<UserRole, "admin" | "member">; label: string }[] = [
  { value: "manager", label: "Manager" },
  { value: "trainer", label: "Trainer" },
  { value: "frontdesk", label: "Front Desk" },
  { value: "accountant", label: "Accountant" },
];

export const ROLE_DEFAULT_TABS: Record<UserRole, AppSection[]> = {
  admin: ALL_TAB_DEFS.map((t) => t.id),
  manager: ALL_TAB_DEFS.filter((t) => t.defaultRoles.includes("manager")).map((t) => t.id),
  trainer: ALL_TAB_DEFS.filter((t) => t.defaultRoles.includes("trainer")).map((t) => t.id),
  frontdesk: ALL_TAB_DEFS.filter((t) => t.defaultRoles.includes("frontdesk")).map((t) => t.id),
  accountant: ALL_TAB_DEFS.filter((t) => t.defaultRoles.includes("accountant")).map((t) => t.id),
  member: ["portal", "settings"],
};

export function getEffectiveTabs(user: Pick<UserProfile, "role" | "allowedTabs">): AppSection[] {
  if (user.role === "admin") return ROLE_DEFAULT_TABS.admin;
  if (user.role === "member") return ROLE_DEFAULT_TABS.member;
  if (Array.isArray(user.allowedTabs) && user.allowedTabs.length > 0) {
    const valid = new Set(ALL_TAB_DEFS.map((t) => t.id));
    const filtered = user.allowedTabs.filter((t): t is AppSection => valid.has(t as AppSection));
    if (filtered.length > 0) {
      if (!filtered.includes("settings")) filtered.push("settings");
      return filtered;
    }
  }
  return ROLE_DEFAULT_TABS[user.role] || ["settings"];
}

export function canAccessTab(user: Pick<UserProfile, "role" | "allowedTabs">, tabId: AppSection): boolean {
  if (user.role === "admin") return true;
  return getEffectiveTabs(user).includes(tabId);
}

export function firstAllowedTab(user: Pick<UserProfile, "role" | "allowedTabs">): AppSection {
  if (user.role === "member") return "portal";
  const tabs = getEffectiveTabs(user);
  if (tabs.includes("dashboard")) return "dashboard";
  return tabs[0] || "settings";
}

export function buildInviteShareMessage({
  inviteUrl,
  recipientName,
  gymName,
  roleLabel,
}: {
  inviteUrl: string;
  recipientName?: string;
  gymName: string;
  roleLabel: string;
}): string {
  const greeting = recipientName?.trim() ? `Hi ${recipientName.trim()},` : "Hello,";
  return `${greeting}\n\nYou have been invited to join ${gymName} as ${roleLabel}.\n\nOpen this one-time link within 48 hours to set your password or sign in with Google:\n${inviteUrl}\n\nKeep this link private.`;
}

export function buildWhatsAppInviteUrl({
  inviteUrl,
  recipientName,
  gymName,
  roleLabel,
  phone,
  defaultCountryCode = "91",
}: {
  inviteUrl: string;
  recipientName?: string;
  gymName: string;
  roleLabel: string;
  phone?: string;
  defaultCountryCode?: string;
}): string {
  const text = buildInviteShareMessage({ inviteUrl, recipientName, gymName, roleLabel });
  const digits = (phone || "").replace(/\D/g, "");
  const normalizedPhone = digits
    ? digits.length === 10
      ? `${defaultCountryCode}${digits}`
      : digits
    : "";
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function buildEmailInviteUrl({
  toEmail,
  inviteUrl,
  recipientName,
  gymName,
  roleLabel,
}: {
  toEmail: string;
  inviteUrl: string;
  recipientName?: string;
  gymName: string;
  roleLabel: string;
}): string {
  const subject = `You're invited to ${gymName} (${roleLabel})`;
  const body = buildInviteShareMessage({ inviteUrl, recipientName, gymName, roleLabel });
  const recipient = encodeURIComponent(toEmail.trim());
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
