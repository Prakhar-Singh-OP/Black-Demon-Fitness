import { useCallback, useEffect, useRef, useState } from "react";
import { PublicLayout } from "@/src/components/public/PublicLayout";
import { LandingPage } from "@/src/components/public/LandingPage";
import { AboutPage, ContactPage, FeaturesPage, LegalPage } from "@/src/components/public/PublicSubpages";
import { JoinOnlinePage } from "@/src/components/public/JoinOnlinePage";
import { ReviewRouterPage } from "@/src/components/public/ReviewRouterPage";
import { GymFlythroughSection } from "@/src/components/public/GymFlythroughSection";
import { LiveDemoSession } from "@/src/components/demo/LiveDemoSession";
import { AuthPage } from "@/src/components/auth/AuthPage";
import { AppShell, type SyncStatus } from "@/src/components/dashboard/AppShell";
import { DashboardOverview } from "@/src/components/dashboard/DashboardOverview";
import { MembersView } from "@/src/components/dashboard/MembersView";
import { AttendanceView } from "@/src/components/dashboard/AttendanceView";
import { PaymentsView } from "@/src/components/dashboard/PaymentsView";
import { ReportsView } from "@/src/components/dashboard/ReportsView";
import { PlansView } from "@/src/components/dashboard/PlansView";
import { ShowcaseView } from "@/src/components/dashboard/ShowcaseView";
import { GenericModuleView } from "@/src/components/dashboard/GenericModuleView";
import { MemberPortalView } from "@/src/components/dashboard/MemberPortalView";
import { WhatsAppCenterView } from "@/src/components/whatsapp/WhatsAppCenterView";
import { DevicesView } from "@/src/components/dashboard/DevicesView";
import { SettingsView } from "@/src/components/dashboard/SettingsView";
import { CounterQrView } from "@/src/components/dashboard/CounterQrView";
import { RemindersView } from "@/src/components/dashboard/RemindersView";
import { InquiriesView } from "@/src/components/dashboard/InquiriesView";
import { ShopView } from "@/src/components/dashboard/ShopView";
import { ExpensesView } from "@/src/components/dashboard/ExpensesView";
import { ImportDataView } from "@/src/components/dashboard/ImportDataView";
import { PaymentSettingsView } from "@/src/components/dashboard/PaymentSettingsView";
import { BranchesView } from "@/src/components/dashboard/BranchesView";
import { TrainingView } from "@/src/components/dashboard/TrainingView";
import { ClassesView } from "@/src/components/dashboard/ClassesView";
import { EngageView } from "@/src/components/dashboard/EngageView";
import { MyClientsView, TrainersPtView } from "@/src/components/dashboard/TrainersView";
import { HrView } from "@/src/components/dashboard/HrView";
import { StaffView } from "@/src/components/dashboard/StaffView";
import { ToastRegion, type ToastItem } from "@/src/components/ui/Primitives";
import { apiRequest, clearAuthTokens, setAuthTokens, subscribeEvents, ApiError } from "@/src/lib/api";
import { createDefaultState, downloadFile, todayISO, uid } from "@/src/lib/format";
import { canAccessTab, firstAllowedTab } from "@/src/lib/permissions";
import type {
  AppSection,
  AuthStatus,
  GymState,
  Member,
  PublicRoute,
  UserProfile,
} from "@/src/types";

function parsePublicRoute(pathname: string): PublicRoute {
  if (pathname === "/plans") return "/plans";
  if (pathname === "/demo") return "/demo";
  if (pathname === "/join") return "/join";
  if (pathname === "/review") return "/review";
  if (pathname === "/features") return "/features";
  if (pathname === "/about") return "/about";
  if (pathname === "/contact") return "/contact";
  if (pathname === "/login") return "/login";
  if (pathname === "/privacy") return "/privacy";
  if (pathname === "/terms") return "/terms";
  return "/";
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    setupRequired: false,
    authenticated: false,
    integrations: {},
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [state, setState] = useState<GymState>(() => createDefaultState());
  const revisionRef = useRef<number>(1);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("synced");
  const [syncMessage, setSyncMessage] = useState("");

  const [inApp, setInApp] = useState(false);
  const [publicRoute, setPublicRoute] = useState<PublicRoute>(() => parsePublicRoute(window.location.pathname));
  const [section, setSection] = useState<AppSection>("dashboard");

  const [inviteCodeFromUrl, setInviteCodeFromUrl] = useState("");
  const [googleError, setGoogleError] = useState("");
  const [phonePeEnabled, setPhonePeEnabled] = useState(false);
  const [whatsappReady, setWhatsappReady] = useState(false);
  const [unreadWhatsApp, setUnreadWhatsApp] = useState(0);

  const [waPrefill, setWaPrefill] = useState<{ phone: string; name: string; memberId?: string; body: string } | null>(null);
  const [addMemberTrigger, setAddMemberTrigger] = useState(0);
  const [checkinTrigger, setCheckinTrigger] = useState(0);
  const [paymentTrigger, setPaymentTrigger] = useState(0);
  const [pendingPortalReview, setPendingPortalReview] = useState<{ orderId: string; amount?: number } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastItem["tone"] = "info") => {
    const id = uid("t");
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4500);
  }, []);

  const navigatePublic = useCallback((route: PublicRoute) => {
    setInApp(false);
    setPublicRoute(route);
    if (window.location.pathname !== route) {
      window.history.pushState({}, "", route);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    const [sessionRes, stateRes] = await Promise.all([
      apiRequest<{ user: UserProfile; csrf: string; revision: number }>("/api/session"),
      apiRequest<{ state: GymState; revision: number }>("/api/state"),
    ]);
    setAuthTokens({ csrfToken: sessionRes.csrf });
    setUser(sessionRes.user);
    const merged: GymState = {
      ...createDefaultState(sessionRes.user.name ? "Black Demon Fitness" : undefined),
      ...(stateRes.state || {}),
      settings: { ...createDefaultState().settings, ...(stateRes.state?.settings || {}) },
      members: stateRes.state?.members || [],
      archivedMembers: stateRes.state?.archivedMembers || [],
      attendance: stateRes.state?.attendance || [],
      payments: stateRes.state?.payments || [],
      records: { ...createDefaultState().records, ...(stateRes.state?.records || {}) },
      activity: stateRes.state?.activity || [],
    };
    setState(merged);
    revisionRef.current = stateRes.revision || sessionRes.revision || 1;
    setSyncStatus("synced");
    setSyncMessage("");

    setSection(firstAllowedTab(sessionRes.user));

    // Load optional integration statuses
    apiRequest<{ enabled?: boolean; configured?: boolean }>("/api/payments/phonepe/status")
      .then((p) => setPhonePeEnabled(Boolean(p.enabled || p.configured)))
      .catch(() => setPhonePeEnabled(false));

    if (canAccessTab(sessionRes.user, "whatsapp")) {
      apiRequest<{ configured?: boolean }>("/api/whatsapp/status")
        .then((w) => setWhatsappReady(Boolean(w.configured)))
        .catch(() => setWhatsappReady(false));
      apiRequest<{ unread?: number }>("/api/whatsapp/stats")
        .then((s) => setUnreadWhatsApp(Number(s.unread || 0)))
        .catch(() => {});
    }

    return sessionRes.user;
  }, []);

  const bootstrap = useCallback(async () => {
    setBooting(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const inv = params.get("invite") || "";
      const gErr = params.get("google_error") || "";
      const phonePeOrder = params.get("phonepeOrder") || "";
      const wantsCheckin = params.get("checkin") === "1";
      const wantsStaffCheckin = params.get("staffCheckin") === "1";

      if (inv) setInviteCodeFromUrl(inv);
      if (gErr) setGoogleError(gErr);

      const [setupRes, googleRes] = await Promise.all([
        apiRequest<{
          setupRequired: boolean;
          gymName: string;
          setupTokenRequired?: boolean;
          setupBlockedUnconfigured?: boolean;
        }>("/api/setup-status"),
        apiRequest<{ configured?: boolean; enabled?: boolean }>("/api/auth/google/status").catch(() => ({
          configured: false,
          enabled: false,
        })),
      ]);

      try {
        const currentUser = await loadWorkspaceData();
        setAuthStatus({
          setupRequired: false,
          authenticated: true,
          user: currentUser,
          integrations: { google: { enabled: Boolean(googleRes.configured || googleRes.enabled) } },
        });
        const path = window.location.pathname;
        const stayPublicPaths = new Set(["/join", "/review", "/contact", "/privacy", "/terms", "/features", "/about"]);
        if (!stayPublicPaths.has(path) || inv || phonePeOrder || wantsCheckin || wantsStaffCheckin) {
          setInApp(true);
          if (path === "/" || path === "/login") {
            window.history.replaceState({}, "", "/app");
          }
        }
        if (wantsCheckin) {
          setSection(currentUser.role === "member" ? "portal" : "attendance");
        } else if (wantsStaffCheckin && canAccessTab(currentUser, "hr")) {
          setSection("hr");
        }
        if (phonePeOrder) {
          apiRequest<{ status?: string; amount?: number }>(`/api/payments/phonepe/orders/${encodeURIComponent(phonePeOrder)}`)
            .then((r) => {
              const isCompleted = String(r.status || "").toUpperCase() === "COMPLETED";
              toast(
                isCompleted ? "Payment completed! Thank you." : `PhonePe payment status: ${r.status || "Updated"}`,
                isCompleted ? "ok" : "info",
              );
              if (isCompleted) {
                let seen: string[] = [];
                try {
                  const raw = window.localStorage.getItem("bdf_seen_review_orders");
                  const parsed = raw ? JSON.parse(raw) : [];
                  if (Array.isArray(parsed)) seen = parsed.filter((x): x is string => typeof x === "string");
                } catch {
                  seen = [];
                }
                if (!seen.includes(phonePeOrder)) {
                  setSection("portal");
                  setPendingPortalReview({ orderId: phonePeOrder, amount: r.amount });
                }
              }
            })
            .catch(() => toast("Could not verify PhonePe order status right now.", "warn"));
        }
      } catch {
        setAuthStatus({
          setupRequired: setupRes.setupRequired,
          setupTokenRequired: Boolean(setupRes.setupTokenRequired),
          setupBlockedUnconfigured: Boolean(setupRes.setupBlockedUnconfigured),
          authenticated: false,
          integrations: { google: { enabled: Boolean(googleRes.configured || googleRes.enabled) } },
        });
        if (setupRes.setupRequired || inv || gErr) {
          setPublicRoute("/login");
        }
      }
    } catch {
      toast("Could not reach the server. Check your connection.", "err");
    } finally {
      setBooting(false);
    }
  }, [loadWorkspaceData, toast]);

  useEffect(() => {
    bootstrap();
    const onPop = () => {
      if (window.location.pathname === "/app") setInApp(true);
      else {
        setInApp(false);
        setPublicRoute(parsePublicRoute(window.location.pathname));
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [bootstrap]);

  // Real-time SSE subscription while signed in
  useEffect(() => {
    if (!user) return;
    return subscribeEvents((evt) => {
      if (evt.type === "state" && typeof evt.version === "number" && evt.version > revisionRef.current) {
        apiRequest<{ state: GymState; revision: number }>("/api/state")
          .then((res) => {
            setState((prev) => ({
              ...prev,
              ...res.state,
              settings: { ...prev.settings, ...(res.state?.settings || {}) },
            }));
            revisionRef.current = res.revision;
            setSyncStatus("synced");
          })
          .catch(() => {});
      }
      if (evt.type === "whatsapp" && canAccessTab(user, "whatsapp")) {
        apiRequest<{ unread?: number }>("/api/whatsapp/stats")
          .then((s) => setUnreadWhatsApp(Number(s.unread || 0)))
          .catch(() => {});
      }
    });
  }, [user]);

  useEffect(() => {
    if (user && !canAccessTab(user, section)) {
      setSection(firstAllowedTab(user));
    }
  }, [user, section]);

  const handleAuthenticated = async () => {
    const currentUser = await loadWorkspaceData();
    setAuthStatus((prev) => ({ ...prev, setupRequired: false, authenticated: true, user: currentUser }));
    setInApp(true);
    window.history.replaceState({}, "", "/app");
    toast(`Welcome back, ${currentUser.name}.`, "ok");
  };

  const handleSaveState = useCallback(
    async (next: GymState, activitySummary?: string) => {
      const nextWithActivity: GymState = activitySummary
        ? {
            ...next,
            activity: [
              {
                id: uid("act"),
                type: "update",
                summary: activitySummary,
                actor: user?.name || "User",
                role: user?.role || "admin",
                at: new Date().toISOString(),
              },
              ...(next.activity || []).slice(0, 149),
            ],
          }
        : next;

      setState(nextWithActivity);
      setSyncStatus("saving");
      setSyncMessage("");
      try {
        const res = await apiRequest<{ revision: number }>("/api/state", {
          method: "PUT",
          body: { state: nextWithActivity, revision: revisionRef.current },
        });
        revisionRef.current = res.revision;
        setSyncStatus("synced");
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setSyncStatus("conflict");
          setSyncMessage("Another session updated data.");
          toast("Sync conflict — click Reload to get the latest workspace.", "warn");
        } else {
          setSyncStatus("offline");
          setSyncMessage(err instanceof Error ? err.message : "Save failed");
          toast(err instanceof Error ? err.message : "Could not save changes.", "err");
        }
      }
    },
    [user, toast],
  );

  const handleSignOut = async () => {
    try {
      await apiRequest("/api/logout", { method: "POST" });
    } catch {}
    clearAuthTokens();
    setUser(null);
    setAuthStatus((prev) => ({ ...prev, authenticated: false, user: null }));
    setInApp(false);
    navigatePublic("/");
    toast("Signed out safely.", "info");
  };

  const handleExportBackup = async () => {
    try {
      const data = await apiRequest<object>("/api/backup/export");
      downloadFile(
        `black-demon-fitness-backup-${todayISO()}.json`,
        JSON.stringify(data, null, 2),
        "application/json",
      );
      toast("Backup JSON downloaded.", "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not export backup.", "err");
    }
  };

  const handleDraftWhatsAppFromMember = (member: Member, body: string) => {
    setWaPrefill({ phone: member.phone, name: member.name, memberId: member.id, body });
    setSection("whatsapp");
  };

  const handleDraftWhatsAppFromPhone = (phone: string, name: string, body: string) => {
    setWaPrefill({ phone, name, body });
    setSection("whatsapp");
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#090909] flex flex-col items-center justify-center gap-4 text-white">
        <div className="h-10 w-10 rounded-full border-2 border-[#292929] border-t-[#E32636] animate-spin" />
        <div className="font-display text-xl uppercase tracking-[0.14em] text-[#A1A1AA]">
          Black Demon Fitness
        </div>
      </div>
    );
  }

  // Authenticated private workspace
  if (inApp && user) {
    return (
      <>
        <AppShell
          user={user}
          gymName={state.settings.name || "Black Demon Fitness"}
          gymLogo={state.settings.logo}
          section={section}
          onSelectSection={setSection}
          syncStatus={syncStatus}
          syncMessage={syncMessage}
          onRetrySync={() => handleSaveState(state)}
          onReloadState={() => loadWorkspaceData().then(() => toast("Workspace reloaded.", "ok"))}
          onQuickAddMember={() => {
            setSection("members");
            setAddMemberTrigger((n) => n + 1);
          }}
          onExportBackup={user.role === "admin" ? handleExportBackup : undefined}
          onViewWebsite={() => navigatePublic("/")}
          onSignOut={handleSignOut}
          unreadWhatsApp={unreadWhatsApp}
        >
          {section === "dashboard" ? (
            <DashboardOverview
              state={state}
              role={user.role}
              whatsappCount={unreadWhatsApp}
              onNavigate={setSection}
              onOpenAddMember={() => {
                setSection("members");
                setAddMemberTrigger((n) => n + 1);
              }}
              onOpenCheckin={() => {
                setSection("attendance");
                setCheckinTrigger((n) => n + 1);
              }}
              onOpenRecordPayment={() => {
                setSection("payments");
                setPaymentTrigger((n) => n + 1);
              }}
              onDraftWhatsApp={handleDraftWhatsAppFromMember}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
            />
          ) : null}

          {section === "members" ? (
            <MembersView
              state={state}
              mode="active"
              role={user.role}
              whatsappReady={whatsappReady}
              addTrigger={addMemberTrigger}
              onSaveState={handleSaveState}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
              onDraftWhatsApp={handleDraftWhatsAppFromMember}
              onOpenWhatsAppPhone={handleDraftWhatsAppFromPhone}
            />
          ) : null}

          {section === "archive" ? (
            <MembersView
              state={state}
              mode="archive"
              role={user.role}
              whatsappReady={whatsappReady}
              addTrigger={0}
              onSaveState={handleSaveState}
              onToast={toast}
              onDraftWhatsApp={handleDraftWhatsAppFromMember}
            />
          ) : null}

          {section === "clients" ? (
            <MyClientsView state={state} user={user} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "trainers" ? (
            <TrainersPtView state={state} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "hr" ? (
            <HrView state={state} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "training" ? (
            <TrainingView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
              onDraftWhatsApp={handleDraftWhatsAppFromMember}
            />
          ) : null}

          {section === "classes" ? (
            <ClassesView state={state} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "engage" ? (
            <EngageView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
              onOpenSettings={() => setSection("qr-checkin")}
            />
          ) : null}

          {section === "shop" ? (
            <ShopView state={state} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "import" ? (
            <ImportDataView state={state} onSaveState={handleSaveState} onToast={toast} />
          ) : null}

          {section === "payment-settings" ? (
            <PaymentSettingsView
              state={state}
              phonePeEnabled={phonePeEnabled}
              onSaveState={handleSaveState}
              onToast={toast}
            />
          ) : null}

          {section === "attendance" ? (
            <AttendanceView
              state={state}
              initialTab="log"
              role={user.role}
              checkinTrigger={checkinTrigger}
              onSaveState={handleSaveState}
              onToast={toast}
              onOpenCounterQr={() => setSection("qr-checkin")}
            />
          ) : null}

          {section === "qr-checkin" ? (
            <CounterQrView
              state={state}
              onSaveState={handleSaveState}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
            />
          ) : null}

          {section === "payments" || section === "invoices" ? (
            <PaymentsView
              state={state}
              initialTab={section === "invoices" ? "invoices" : "payments"}
              role={user.role}
              phonePeEnabled={phonePeEnabled}
              paymentTrigger={paymentTrigger}
              onSaveState={handleSaveState}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
              onOpenMembersDues={() => setSection("members")}
            />
          ) : null}

          {section === "reports" ? <ReportsView state={state} /> : null}

          {section === "whatsapp" ? (
            <WhatsAppCenterView
              state={state}
              role={user.role}
              prefill={waPrefill}
              onClearPrefill={() => setWaPrefill(null)}
              onToast={toast}
              onUnreadChange={setUnreadWhatsApp}
            />
          ) : null}

          {section === "devices" ? <DevicesView role={user.role} onToast={toast} /> : null}

          {section === "plans" ? (
            <PlansView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
              onOpenPublicPlans={() => {
                setInApp(false);
                navigatePublic("/plans");
              }}
            />
          ) : null}
          {section === "showcase" ? (
            <ShowcaseView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
            />
          ) : null}
          {section === "expenses" ? <ExpensesView state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "enquiries" ? (
            <InquiriesView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
              onOpenWhatsAppPhone={handleDraftWhatsAppFromPhone}
            />
          ) : null}
          {section === "referrals" ? <GenericModuleView moduleKey="referrals" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "branches" ? <BranchesView state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "staff" ? (
            <StaffView
              state={state}
              user={user}
              onSaveState={handleSaveState}
              onToast={toast}
              onOpenWhatsAppPhone={handleDraftWhatsAppFromPhone}
            />
          ) : null}
          {section === "templates" ? <GenericModuleView moduleKey="templates" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "reminders" ? (
            <RemindersView
              state={state}
              onSaveState={handleSaveState}
              onToast={toast}
              onDraftWhatsApp={handleDraftWhatsAppFromMember}
            />
          ) : null}
          {section === "bulk-messages" ? <GenericModuleView moduleKey="bulkMessages" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "message-history" ? <GenericModuleView moduleKey="messageHistory" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "feedback" ? <GenericModuleView moduleKey="feedback" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}
          {section === "support" ? <GenericModuleView moduleKey="support" state={state} onSaveState={handleSaveState} onToast={toast} /> : null}

          {section === "settings" || section === "audit" ? (
            <SettingsView
              state={state}
              user={user}
              initialTab={section === "audit" ? "audit" : user.role === "admin" ? "gym" : "security"}
              onSaveState={handleSaveState}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
              onOpenWhatsAppPhone={handleDraftWhatsAppFromPhone}
            />
          ) : null}

          {section === "portal" ? (
            <MemberPortalView
              state={state}
              user={user}
              phonePeEnabled={phonePeEnabled}
              pendingPaymentReview={pendingPortalReview}
              onDismissPaymentReview={(orderId) => {
                try {
                  const raw = window.localStorage.getItem("bdf_seen_review_orders");
                  const parsed = raw ? JSON.parse(raw) : [];
                  const seen = Array.isArray(parsed)
                    ? parsed.filter((x): x is string => typeof x === "string")
                    : [];
                  if (!seen.includes(orderId)) {
                    window.localStorage.setItem(
                      "bdf_seen_review_orders",
                      JSON.stringify([orderId, ...seen].slice(0, 50)),
                    );
                  }
                } catch {
                  // Ignore storage restrictions.
                }
                setPendingPortalReview(null);
              }}
              onSaveState={handleSaveState}
              onRefreshState={() => { void loadWorkspaceData(); }}
              onToast={toast}
            />
          ) : null}
        </AppShell>
        <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  // Full-screen Real-Time Interactive Demo Session (Isolated Sandbox)
  if (publicRoute === "/demo") {
    return (
      <>
        <LiveDemoSession onNavigate={navigatePublic} />
        <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  // Unified Sign-In / Setup / Invite screen
  if (publicRoute === "/login") {
    return (
      <>
        <AuthPage
          authStatus={authStatus}
          inviteCodeFromUrl={inviteCodeFromUrl}
          googleError={googleError}
          onAuthenticated={handleAuthenticated}
          onBackPublic={navigatePublic}
        />
        <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
      </>
    );
  }

  // Public Marketing Website
  return (
    <>
      <PublicLayout
        route={publicRoute}
        onNavigate={navigatePublic}
        authenticated={Boolean(user)}
        onOpenApp={() => {
          setInApp(true);
          window.history.pushState({}, "", "/app");
        }}
      >
        {publicRoute === "/" ? (
          <LandingPage
            onNavigate={navigatePublic}
            authenticated={Boolean(user)}
            onOpenApp={() => {
              setInApp(true);
              window.history.pushState({}, "", "/app");
            }}
          />
        ) : null}
        {publicRoute === "/plans" ? <GymFlythroughSection standalone onNavigate={navigatePublic} /> : null}
        {publicRoute === "/join" ? <JoinOnlinePage onNavigate={navigatePublic} /> : null}
        {publicRoute === "/review" ? <ReviewRouterPage onNavigate={navigatePublic} /> : null}
        {publicRoute === "/features" ? <FeaturesPage onNavigate={navigatePublic} /> : null}
        {publicRoute === "/about" ? <AboutPage onNavigate={navigatePublic} /> : null}
        {publicRoute === "/contact" ? <ContactPage onNavigate={navigatePublic} /> : null}
        {publicRoute === "/privacy" ? <LegalPage type="privacy" /> : null}
        {publicRoute === "/terms" ? <LegalPage type="terms" /> : null}
      </PublicLayout>
      <ToastRegion toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))} />
    </>
  );
}
