import React, { startTransition, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  Cpu,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  Shield,
  Sun,
  Trophy,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { BrandLogo } from "@/src/components/brand/Logo";
import { Button } from "@/src/components/ui/Primitives";
import { RubberSegment } from "@/src/components/ui/RubberSegment";
import { DIGIT_THEMES, type DigitTheme, useAppearance } from "@/src/lib/theme";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { canAccessTab } from "@/src/lib/permissions";
import type { AppSection, UserProfile, UserRole } from "@/src/types";

interface NavItem {
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  group: string;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  // OVERVIEW (matches screenshots + preserves existing tabs)
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, iconColor: "text-[#3B82F6]", group: "OVERVIEW", roles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "members", label: "Members", icon: Users, iconColor: "text-[#EC4899]", group: "OVERVIEW", roles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "archive", label: "Archived Members", icon: Users, iconColor: "text-[#64748B]", group: "OVERVIEW", roles: ["admin", "manager"] },
  { id: "clients", label: "My clients", icon: Dumbbell, iconColor: "text-[#6366F1]", group: "OVERVIEW", roles: ["admin", "manager", "trainer"] },
  { id: "reminders", label: "Reminders", icon: Bell, iconColor: "text-[#22C55E]", group: "OVERVIEW", roles: ["admin", "manager", "frontdesk"] },
  { id: "attendance", label: "Attendance", icon: CalendarCheck, iconColor: "text-[#10B981]", group: "OVERVIEW", roles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "enquiries", label: "Inquiries", icon: PhoneCall, iconColor: "text-[#F97316]", group: "OVERVIEW", roles: ["admin", "manager", "frontdesk"] },
  { id: "referrals", label: "Referrals", icon: Trophy, iconColor: "text-[#F59E0B]", group: "OVERVIEW", roles: ["admin", "manager", "frontdesk"] },

  // MONEY
  { id: "payments", label: "Billing & Dues", icon: Receipt, iconColor: "text-[#0EA5E9]", group: "MONEY", roles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "invoices", label: "Invoices", icon: Receipt, iconColor: "text-[#64748B]", group: "MONEY", roles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "plans", label: "Plans", icon: CreditCard, iconColor: "text-[#EAB308]", group: "MONEY", roles: ["admin", "manager", "trainer"] },
  { id: "shop", label: "Shop", icon: Package, iconColor: "text-[#14B8A6]", group: "MONEY", roles: ["admin", "manager", "frontdesk", "accountant"] },
  { id: "expenses", label: "Expenses", icon: Wallet, iconColor: "text-[#EF4444]", group: "MONEY", roles: ["admin", "manager", "accountant"] },
  { id: "reports", label: "Reports", icon: BarChart3, iconColor: "text-[#A855F7]", group: "MONEY", roles: ["admin", "manager", "accountant"] },

  // TRAINING
  { id: "training", label: "Workout & Diet", icon: Dumbbell, iconColor: "text-[#6366F1]", group: "TRAINING", roles: ["admin", "manager", "trainer"] },
  { id: "classes", label: "Classes", icon: CalendarDays, iconColor: "text-[#84CC16]", group: "TRAINING", roles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "showcase", label: "Results & Coaches", icon: Trophy, iconColor: "text-[#E32636]", group: "TRAINING", roles: ["admin", "manager", "trainer"] },
  { id: "engage", label: "Leaderboard & Reviews", icon: Trophy, iconColor: "text-[#F59E0B]", group: "TRAINING", roles: ["admin", "manager", "trainer", "frontdesk"] },

  // TEAM
  { id: "staff", label: "Staff", icon: Shield, iconColor: "text-[#8B5CF6]", group: "TEAM", roles: ["admin", "manager"] },
  { id: "trainers", label: "Trainers & PT", icon: Dumbbell, iconColor: "text-[#6366F1]", group: "TEAM", roles: ["admin", "manager"] },
  { id: "hr", label: "Attendance & Salary", icon: CalendarCheck, iconColor: "text-[#65A30D]", group: "TEAM", roles: ["admin", "manager", "accountant"] },

  // MESSAGING & AUTOMATION
  { id: "whatsapp", label: "WhatsApp Center", icon: MessageSquare, iconColor: "text-[#22C55E]", group: "AUTOMATION", roles: ["admin", "manager", "frontdesk"] },
  { id: "templates", label: "Templates", icon: FileSpreadsheet, iconColor: "text-[#10B981]", group: "AUTOMATION", roles: ["admin", "manager", "frontdesk"] },
  { id: "bulk-messages", label: "Bulk Messages", icon: MessageSquare, iconColor: "text-[#0EA5E9]", group: "AUTOMATION", roles: ["admin", "manager"] },
  { id: "message-history", label: "Message History", icon: Receipt, iconColor: "text-[#64748B]", group: "AUTOMATION", roles: ["admin", "manager", "frontdesk"] },
  { id: "devices", label: "Biometric Devices", icon: Cpu, iconColor: "text-[#64748B]", group: "AUTOMATION", roles: ["admin", "manager"] },

  // ACCOUNT
  { id: "qr-checkin", label: "Counter QR", icon: QrCode, iconColor: "text-[#64748B]", group: "ACCOUNT", roles: ["admin", "manager", "trainer", "frontdesk"] },
  { id: "import", label: "Import data", icon: FileSpreadsheet, iconColor: "text-[#0D9488]", group: "ACCOUNT", roles: ["admin", "manager"] },
  { id: "payment-settings", label: "Payments", icon: Wallet, iconColor: "text-[#16A34A]", group: "ACCOUNT", roles: ["admin", "manager", "accountant"] },
  { id: "branches", label: "Branches", icon: Building2, iconColor: "text-[#F59E0B]", group: "ACCOUNT", roles: ["admin", "manager"] },
  { id: "feedback", label: "Feedback", icon: Bell, iconColor: "text-[#EAB308]", group: "ACCOUNT", roles: ["admin", "manager", "frontdesk"] },
  { id: "support", label: "Support", icon: PhoneCall, iconColor: "text-[#3B82F6]", group: "ACCOUNT", roles: ["admin", "manager", "trainer", "frontdesk", "accountant"] },
  { id: "audit", label: "Audit Log", icon: Shield, iconColor: "text-[#EF4444]", group: "ACCOUNT", roles: ["admin", "manager"] },
  { id: "settings", label: "Settings", icon: Settings, iconColor: "text-[#64748B]", group: "ACCOUNT", roles: ["admin", "manager", "trainer", "frontdesk", "accountant", "member"] },
  { id: "portal", label: "Member Portal", icon: UserCheck, iconColor: "text-[#3B82F6]", group: "PORTAL", roles: ["admin", "manager", "frontdesk", "member"] },
];

export type SyncStatus = "synced" | "saving" | "conflict" | "offline";

export function AppShell({
  user,
  gymName,
  gymLogo,
  section,
  onSelectSection,
  syncStatus,
  syncMessage,
  onRetrySync,
  onReloadState,
  onQuickAddMember,
  onViewWebsite,
  onSignOut,
  unreadWhatsApp = 0,
  children,
}: {
  user: UserProfile;
  gymName: string;
  gymLogo?: string;
  section: AppSection;
  onSelectSection: (s: AppSection) => void;
  syncStatus: SyncStatus;
  syncMessage?: string;
  onRetrySync: () => void;
  onReloadState: () => void;
  onQuickAddMember?: () => void;
  onExportBackup?: () => void;
  onViewWebsite: () => void;
  onSignOut: () => void;
  unreadWhatsApp?: number;
  children: React.ReactNode;
}) {
  const { theme, setTheme, toggleTheme, uiLanguage, setUiLanguage, digitTheme, setDigitTheme } = useAppearance();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dockNavTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (dockNavTimerRef.current !== null) window.clearTimeout(dockNavTimerRef.current);
    };
  }, []);

  const visibleItems = NAV_ITEMS.filter((item) => canAccessTab(user, item.id));
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));
  const canCreateMember = user.role === "admin" || (["manager", "frontdesk"].includes(user.role) && canAccessTab(user, "members"));

  const initials = gymName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "BD";

  const userInitials = (user.name || "U")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const activeTitle =
    visibleItems.find((i) => i.id === section)?.label ||
    (section === "archive" ? "Members" : section === "invoices" ? "Billing & Dues" : section === "audit" ? "Audit Log" : "Dashboard");

  const mobilePriorityIds: AppSection[] =
    user.role === "member"
      ? ["portal", "settings"]
      : ["dashboard", "members", "attendance", "payments", "whatsapp", "clients", "reports"];
  const mobileDockItems = mobilePriorityIds
    .map((id) => visibleItems.find((item) => item.id === id))
    .filter((item): item is NavItem => Boolean(item))
    .slice(0, 4);

  const renderSidebarContent = (isMobile = false) => {
    const slim = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full surface-sidebar border-r">
        {/* Top brand row + collapse button */}
        <div className={`h-14 px-3.5 flex items-center justify-between gap-2 shrink-0 ${slim ? "justify-center px-2" : ""}`}>
          {slim ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="h-9 w-9 rounded-xl bg-[#E32636] keep-white flex items-center justify-center font-display text-lg font-bold cursor-pointer"
            >
              {initials}
            </button>
          ) : (
            <>
              <div className="min-w-0 truncate">
                <BrandLogo size="sm" />
              </div>
              {isMobile ? (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close sidebar"
                  className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Gym profile switcher card (matches screenshot!) */}
        {!slim ? (
          <div className="px-3 space-y-2.5 pb-3 border-b border-[var(--border-subtle)] shrink-0">
            <button
              type="button"
              onClick={() => {
                onSelectSection("settings");
                setMobileOpen(false);
              }}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer text-left"
            >
              <img
                src={gymLogo || DEFAULT_LOGO_URL}
                alt={gymName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-lg object-contain bg-black shrink-0 border border-[var(--border-subtle)]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold truncate">{gymName}</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  Branch &amp; details
                </div>
              </div>
              <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
            </button>

            {canCreateMember && onQuickAddMember ? (
              <button
                type="button"
                onClick={() => {
                  onQuickAddMember();
                  setMobileOpen(false);
                }}
                className="w-full h-10 px-3.5 rounded-xl neu-btn-red flex items-center justify-between text-sm font-semibold cursor-pointer"
              >
                <span>New Member</span>
                <span className="h-6 w-6 rounded-lg bg-white/18 flex items-center justify-center">
                  <Plus className="h-4 w-4" />
                </span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="px-2 pb-2 border-b border-[var(--border-subtle)] flex flex-col items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
            {canCreateMember && onQuickAddMember ? (
              <button
                type="button"
                onClick={onQuickAddMember}
                title="New Member"
                className="h-9 w-9 rounded-xl neu-btn-red flex items-center justify-center cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        )}

        {/* Navigation list */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Dashboard navigation">
          {groups.map((group) => {
            const items = visibleItems.filter((i) => i.group === group);
            return (
              <div key={group}>
                {!slim ? (
                  <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {group}
                  </div>
                ) : null}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      section === item.id ||
                      (item.id === "members" && section === "archive") ||
                      (item.id === "payments" && section === "invoices");
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={slim ? item.label : undefined}
                        onClick={() => {
                          onSelectSection(item.id);
                          setMobileOpen(false);
                        }}
                        style={
                          active
                            ? {
                                backgroundColor: "var(--sidebar-active-bg)",
                                borderColor: "var(--sidebar-active-border)",
                                color: "var(--sidebar-active-text)",
                              }
                            : undefined
                        }
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-colors border ${
                          slim ? "justify-center px-2" : ""
                        } ${
                          active
                            ? "keep-white shadow-sm"
                            : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span
                          className={`h-6 w-6 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? "bg-white/15"
                              : theme === "light"
                                ? "bg-[#F1F5F9]"
                                : "bg-white/[0.04]"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 ${active ? "text-white" : item.iconColor}`}
                          />
                        </span>
                        {!slim ? <span className="truncate flex-1 text-left">{item.label}</span> : null}
                        {!slim && item.id === "whatsapp" && unreadWhatsApp > 0 ? (
                          <span className="font-mono-num text-[11px] font-semibold text-[#E32636]">
                            {unreadWhatsApp}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Appearance + Language + User row (matches screenshot!) */}
        <div className="p-3 border-t border-[var(--border-subtle)] space-y-2.5 shrink-0">
          {!slim ? (
            <>
              {/* Dual appearance switcher: Light / Dark */}
              <div className="flex items-center gap-1 p-1 rounded-xl neu-inset">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`flex-1 h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    theme === "light"
                      ? "bg-[#0F2744] text-white keep-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`flex-1 h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    theme === "dark"
                      ? "bg-[#E32636] text-white keep-white shadow-sm"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  Dark
                </button>
              </div>

              {/* Compact 0-9 Digit Theme selector */}
              <div className="flex items-center justify-between gap-2 px-1">
                <label
                  htmlFor="sidebar-digit-theme"
                  className="text-[11px] font-semibold text-[var(--text-secondary)] whitespace-nowrap font-mono-num"
                >
                  0–9 Digits
                </label>
                <select
                  id="sidebar-digit-theme"
                  value={digitTheme}
                  onChange={(e) => setDigitTheme(e.target.value as DigitTheme)}
                  className="h-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[11px] font-medium text-[var(--text-primary)] cursor-pointer focus:outline-none focus:border-[#E32636]"
                >
                  {DIGIT_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Language switcher: English / हिन्दी */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] overflow-hidden text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => setUiLanguage("en")}
                    className={`px-2.5 py-1 cursor-pointer ${
                      uiLanguage === "en"
                        ? theme === "light"
                          ? "bg-[#0F2744] text-white keep-white"
                          : "bg-[#262626] text-white"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setUiLanguage("hi")}
                    className={`px-2.5 py-1 cursor-pointer ${
                      uiLanguage === "hi"
                        ? theme === "light"
                          ? "bg-[#0F2744] text-white keep-white"
                          : "bg-[#262626] text-white"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    हिंदी
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onViewWebsite}
                  title="Public Website"
                  className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5" />
                  Site
                </button>
              </div>

              {/* User profile strip */}
              <div className="flex items-center gap-2 pt-1">
                <div className="h-8 w-8 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-xs font-bold flex items-center justify-center shrink-0">
                  {userInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{user.name}</div>
                  <div className="text-[10px] font-medium capitalize text-[var(--text-muted)] truncate">
                    {user.role === "admin" ? "Owner" : user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectSection("settings");
                    setMobileOpen(false);
                  }}
                  title="Security & Passkeys"
                  className="h-7 w-7 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Sign Out"
                  className="h-7 w-7 rounded-lg border border-[#FCA5A5]/60 flex items-center justify-center text-[#EF4444] hover:bg-[#FEE2E2]/30 cursor-pointer shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
                className="h-8 w-8 rounded-lg neu-btn flex items-center justify-center cursor-pointer"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign Out"
                className="h-8 w-8 rounded-lg text-[#EF4444] neu-ghost flex items-center justify-center cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen surface-main flex">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          collapsed ? "w-[68px]" : "w-[258px]"
        } h-screen sticky top-0 no-print`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[268px] max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-[52px] sm:h-14 px-3.5 sm:px-6 surface-topbar backdrop-blur-md border-b flex items-center justify-between gap-3 sm:gap-4 no-print">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden h-10 w-10 rounded-xl neu-btn flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex items-center gap-3">
              <h1 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-wide leading-none truncate">
                {activeTitle}
              </h1>
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium ${
                  syncStatus === "synced"
                    ? "text-[#16A34A]"
                    : syncStatus === "saving"
                      ? "text-[#D97706]"
                      : syncStatus === "conflict"
                        ? "text-[#DC2626]"
                        : "text-[var(--text-muted)]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncStatus === "synced"
                      ? "bg-[#22C55E]"
                      : syncStatus === "saving"
                        ? "bg-[#F59E0B]"
                        : syncStatus === "conflict"
                          ? "bg-[#EF4444]"
                          : "bg-[#71717A]"
                  }`}
                />
                {syncStatus === "synced"
                  ? "Synced"
                  : syncStatus === "saving"
                    ? "Saving..."
                    : syncStatus === "conflict"
                      ? "Conflict"
                      : "Offline"}
              </span>
              {syncMessage ? (
                <span className="hidden md:inline text-[11px] text-[var(--text-muted)] truncate">
                  · {syncMessage}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
              className="h-9 px-2.5 sm:px-3 rounded-xl neu-btn inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-[#FBBF24]" /> : <Moon className="h-3.5 w-3.5 text-[#0F2744]" />}
              <span className="hidden sm:inline">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>

            {syncStatus === "conflict" ? (
              <Button variant="danger" size="sm" onClick={onReloadState}>
                <RefreshCw className="h-3.5 w-3.5" />
                Reload
              </Button>
            ) : syncStatus === "offline" ? (
              <Button variant="secondary" size="sm" onClick={onRetrySync}>
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            ) : null}
          </div>
        </header>

        <main className="flex-1 px-3.5 sm:px-6 py-4 sm:py-6 pb-24 sm:pb-28 lg:pb-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>

        {/* Floating liquid-glass bottom thumb navigation for mobile & tablet */}
        {mobileDockItems.length > 0 ? (
          <nav
            aria-label="Quick navigation"
            className="lg:hidden fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:bottom-[max(0.875rem,env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(calc(100%-2.5rem),540px)] z-40 floating-glass-dock rounded-2xl sm:rounded-[20px] px-1.5 sm:px-2 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 no-print"
          >
            <RubberSegment
              aria-label="Quick navigation tabs"
              className="flex-1 min-w-0"
              stacked
              equalSlots
              draggable
              trackColor="transparent"
              thumbColor="#E32636"
              textColor="var(--text-secondary)"
              activeTextColor="#FFFFFF"
              thumbClassName="shadow-[0_6px_16px_rgba(227,38,54,0.32)]"
              radius={12}
              inset={0}
              stretch={100}
              squash={3}
              speed={1}
              glide={75}
              value={
                section === "archive"
                  ? "members"
                  : section === "invoices"
                    ? "payments"
                    : section
              }
              onChange={(nextId) => {
                if (dockNavTimerRef.current !== null) {
                  window.clearTimeout(dockNavTimerRef.current);
                }
                dockNavTimerRef.current = window.setTimeout(() => {
                  dockNavTimerRef.current = null;
                  startTransition(() => {
                    onSelectSection(nextId as AppSection);
                  });
                }, 210);
              }}
              items={mobileDockItems.map((item) => {
                const Icon = item.icon;
                const shortLabel =
                  item.id === "payments"
                    ? "Billing"
                    : item.id === "whatsapp"
                      ? "WhatsApp"
                      : item.id === "portal"
                        ? "Portal"
                        : item.label.split(" ")[0];
                return {
                  value: item.id,
                  label: shortLabel,
                  icon: <Icon className={`h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 ${item.iconColor}`} />,
                  activeIcon: <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 text-white" />,
                };
              })}
            />
            <span aria-hidden="true" className="hidden sm:block h-7 w-px bg-[var(--border-subtle)]/80 shrink-0" />
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="w-14 sm:w-[74px] shrink-0 min-h-[46px] sm:min-h-[52px] px-1 sm:px-2 rounded-xl sm:rounded-[14px] flex flex-col items-center justify-center gap-0.5 sm:gap-1 text-[10px] sm:text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <Menu className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              <span>More</span>
            </button>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
