import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings2,
  XCircle,
  Zap,
  FileText,
} from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusText,
  Textarea,
} from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { formatTimestamp, normalizeWhatsAppPhone } from "@/src/lib/format";
import type { GymState, UserRole } from "@/src/types";

interface ConvSummary {
  phone: string;
  memberId?: string | null;
  contactName: string;
  lastMessage: string;
  lastStatus: string;
  lastDirection: string;
  lastAt: string;
  assignedTo?: string | null;
  unreadCount: number;
  totalMessages: number;
}

interface WaMessageRow {
  id: string;
  phone: string;
  contact_name?: string;
  direction: "inbound" | "outbound";
  message_type?: string;
  template_name?: string | null;
  body: string;
  status: string;
  error_message?: string | null;
  created_at: string;
}

interface WaTemplateRow {
  id: string;
  name: string;
  category: string;
  language: string;
  status: string;
  header_type: string;
  body_text: string;
}

interface WaAutomationRow {
  id: string;
  automation_key: string;
  name: string;
  description: string;
  enabled: number | boolean;
  timing_label: string;
  timing_offset_hours: number;
  template_name: string;
  custom_body: string;
}

interface WaCampaignRow {
  id: string;
  name: string;
  target_filter: string;
  plan_filter: string;
  total_recipients: number;
  skipped_opt_out_count: number;
  status: string;
  scheduled_at?: string;
  body: string;
  created_at: string;
}

interface WaStatusInfo {
  configured: boolean;
  cloudApiEnabled: boolean;
  hasAccessToken: boolean;
  hasWebhookVerifyToken: boolean;
  phoneNumberId: string;
  wabaId: string;
  templateName: string;
  templateLanguage: string;
  defaultCountryCode: string;
  graphVersion: string;
}

type WaTab = "inbox" | "automations" | "templates" | "campaigns" | "settings";

export function WhatsAppCenterView({
  state,
  role,
  prefill,
  onClearPrefill,
  onToast,
  onUnreadChange,
}: {
  state: GymState;
  role: UserRole;
  prefill: { phone: string; name: string; memberId?: string; body: string } | null;
  onClearPrefill: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onUnreadChange?: (count: number) => void;
}) {
  const [tab, setTab] = useState<WaTab>("inbox");
  const [status, setStatus] = useState<WaStatusInfo | null>(null);
  const [stats, setStats] = useState({ sent: 0, delivered: 0, failed: 0, unread: 0, pendingCampaigns: 0 });
  const [conversations, setConversations] = useState<ConvSummary[]>([]);
  const [selectedPhone, setSelectedPhone] = useState<string>("");
  const [messages, setMessages] = useState<WaMessageRow[]>([]);
  const [convSearch, setConvSearch] = useState("");
  const [composerBody, setComposerBody] = useState("");
  const [composerPhone, setComposerPhone] = useState("");
  const [composerMemberId, setComposerMemberId] = useState<string | undefined>(undefined);
  const [composerTemplate, setComposerTemplate] = useState("");
  const [lastWaLink, setLastWaLink] = useState("");
  const [sending, setSending] = useState(false);

  const [templates, setTemplates] = useState<WaTemplateRow[]>([]);
  const [automations, setAutomations] = useState<WaAutomationRow[]>([]);
  const [campaigns, setCampaigns] = useState<WaCampaignRow[]>([]);

  const [tplModal, setTplModal] = useState(false);
  const [newTplName, setNewTplName] = useState("");
  const [newTplCat, setNewTplCat] = useState("UTILITY");
  const [newTplBody, setNewTplBody] = useState("");

  const [campModal, setCampModal] = useState(false);
  const [campName, setCampName] = useState("");
  const [campTarget, setCampTarget] = useState("active");
  const [campPlan, setCampPlan] = useState("all");
  const [campBody, setCampBody] = useState("");

  // Settings form
  const [cfgWaba, setCfgWaba] = useState("");
  const [cfgPhoneId, setCfgPhoneId] = useState("");
  const [cfgLang, setCfgLang] = useState("en");
  const [cfgCountry, setCfgCountry] = useState("91");
  const [cfgVersion, setCfgVersion] = useState("v22.0");
  const [cfgCardTpl, setCfgCardTpl] = useState("membership_card_thank_you");
  const [cfgVerifyToken, setCfgVerifyToken] = useState("");
  const [testingConn, setTestingConn] = useState(false);

  const isAdmin = role === "admin";
  const isManager = ["admin", "manager"].includes(role);

  const loadOverview = async () => {
    try {
      const [st, stat, convs] = await Promise.all([
        apiRequest<WaStatusInfo>("/api/whatsapp/status"),
        apiRequest<typeof stats>("/api/whatsapp/stats"),
        apiRequest<{ conversations: ConvSummary[] }>("/api/whatsapp/conversations"),
      ]);
      setStatus(st);
      setStats(stat);
      setConversations(convs.conversations || []);
      onUnreadChange?.(stat.unread || 0);
      setCfgWaba(st.wabaId || "");
      setCfgPhoneId(st.phoneNumberId || "");
      setCfgLang(st.templateLanguage || "en");
      setCfgCountry(st.defaultCountryCode || "91");
      setCfgVersion(st.graphVersion || "v22.0");
      setCfgCardTpl(st.templateName || "membership_card_thank_you");
    } catch {
      // handled cleanly by empty state
    }
  };

  const loadTemplates = async () => {
    try {
      const res = await apiRequest<{ templates: WaTemplateRow[] }>("/api/whatsapp/templates");
      setTemplates(res.templates || []);
    } catch {}
  };

  const loadAutomations = async () => {
    try {
      const res = await apiRequest<{ automations: WaAutomationRow[] }>("/api/whatsapp/automations");
      setAutomations(res.automations || []);
    } catch {}
  };

  const loadCampaigns = async () => {
    try {
      const res = await apiRequest<{ campaigns: WaCampaignRow[] }>("/api/whatsapp/campaigns");
      setCampaigns(res.campaigns || []);
    } catch {}
  };

  const loadThread = async (phone: string) => {
    try {
      const res = await apiRequest<{ messages: WaMessageRow[] }>(
        `/api/whatsapp/conversations/${encodeURIComponent(phone)}/messages`,
      );
      setMessages(res.messages || []);
      setConversations((prev) => prev.map((c) => (c.phone === phone ? { ...c, unreadCount: 0 } : c)));
    } catch {}
  };

  useEffect(() => {
    loadOverview();
    loadTemplates();
  }, []);

  useEffect(() => {
    if (tab === "automations") loadAutomations();
    if (tab === "templates") loadTemplates();
    if (tab === "campaigns") loadCampaigns();
  }, [tab]);

  useEffect(() => {
    if (prefill) {
      setTab("inbox");
      const norm = normalizeWhatsAppPhone(prefill.phone, status?.defaultCountryCode || "91");
      setSelectedPhone(norm);
      setComposerPhone(norm);
      setComposerMemberId(prefill.memberId);
      setComposerBody(prefill.body);
      setLastWaLink("");
      onClearPrefill();
    }
  }, [prefill]);

  const handleSelectConv = (conv: ConvSummary) => {
    setSelectedPhone(conv.phone);
    setComposerPhone(conv.phone);
    setComposerMemberId(conv.memberId || undefined);
    setLastWaLink("");
    loadThread(conv.phone);
  };

  const executeSendMessage = async () => {
    const target = composerPhone || selectedPhone;
    if (!target) {
      const msg = "Select a conversation or enter a phone number.";
      onToast(msg, "warn");
      throw new Error(msg);
    }
    if (!composerTemplate && !composerBody.trim()) {
      const msg = "Write a message before sending.";
      onToast(msg, "warn");
      throw new Error(msg);
    }
    setSending(true);
    setLastWaLink("");
    try {
      const res = await apiRequest<{ status: string; message?: string; waLink?: string }>("/api/whatsapp/send", {
        method: "POST",
        body: {
          phone: target,
          memberId: composerMemberId,
          body: composerBody,
          templateName: composerTemplate || undefined,
        },
      });
      if (res.status === "draft") {
        setLastWaLink(res.waLink || "");
        onToast("Saved as draft (Cloud API not enabled). Use WhatsApp Web link to send manually.", "info");
      } else {
        onToast("Accepted by Meta Cloud API. Status will update via webhook.", "ok");
      }
      setComposerBody("");
      setComposerTemplate("");
      await loadOverview();
      if (target) await loadThread(normalizeWhatsAppPhone(target, status?.defaultCountryCode || "91"));
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not send message.", "err");
      throw err;
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await executeSendMessage();
    } catch {
      // Handled via toast above.
    }
  };

  const handleToggleAutomation = async (a: WaAutomationRow) => {
    try {
      await apiRequest(`/api/whatsapp/automations/${a.id}`, {
        method: "PATCH",
        body: { enabled: !Boolean(a.enabled) },
      });
      setAutomations((prev) => prev.map((x) => (x.id === a.id ? { ...x, enabled: !Boolean(a.enabled) } : x)));
      onToast(`${a.name} ${!Boolean(a.enabled) ? "enabled" : "disabled"}.`, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed.", "err");
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/whatsapp/templates", {
        method: "POST",
        body: { name: newTplName, category: newTplCat, bodyText: newTplBody },
      });
      setTplModal(false);
      setNewTplName("");
      setNewTplBody("");
      await loadTemplates();
      onToast("Draft template saved.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save template.", "err");
    }
  };

  const handleSyncMetaTemplates = async () => {
    try {
      const res = await apiRequest<{ synced: number }>("/api/whatsapp/templates/sync", { method: "POST" });
      await loadTemplates();
      onToast(`Synced ${res.synced} templates from Meta.`, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Template sync unavailable.", "warn");
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ totalRecipients: number; skippedOptOut: number; status: string }>(
        "/api/whatsapp/campaigns",
        {
          method: "POST",
          body: { name: campName, targetFilter: campTarget, planFilter: campPlan, body: campBody },
        },
      );
      setCampModal(false);
      setCampName("");
      setCampBody("");
      await loadCampaigns();
      onToast(
        `Campaign saved (${res.status}): ${res.totalRecipients} opted-in, ${res.skippedOptOut} skipped (no consent).`,
        "ok",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not create campaign.", "err");
    }
  };

  const handleCancelCampaign = async (id: string) => {
    try {
      await apiRequest(`/api/whatsapp/campaigns/${id}/cancel`, { method: "POST" });
      await loadCampaigns();
      onToast("Campaign cancelled.", "info");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not cancel campaign.", "err");
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest("/api/whatsapp/settings", {
        method: "PUT",
        body: {
          wabaId: cfgWaba,
          phoneNumberId: cfgPhoneId,
          templateLanguage: cfgLang,
          defaultCountryCode: cfgCountry,
          graphVersion: cfgVersion,
          cardTemplate: cfgCardTpl,
          ...(cfgVerifyToken.trim() ? { webhookVerifyToken: cfgVerifyToken.trim() } : {}),
        },
      });
      setCfgVerifyToken("");
      await loadOverview();
      onToast("WhatsApp Business settings updated.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update settings.", "err");
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await apiRequest<{ connected: boolean; account?: { display_phone_number?: string; verified_name?: string } }>(
        "/api/whatsapp/test-connection",
        { method: "POST" },
      );
      onToast(
        `Connected: ${res.account?.verified_name || res.account?.display_phone_number || "Meta Cloud API OK"}`,
        "ok",
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Connection test failed.", "warn");
    } finally {
      setTestingConn(false);
    }
  };

  const filteredConvs = conversations.filter((c) => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return true;
    return c.contactName.toLowerCase().includes(q) || c.phone.includes(q) || c.lastMessage.toLowerCase().includes(q);
  });

  const webhookUrl = `${window.location.origin}/api/whatsapp/webhook`;

  const renderStatusIcon = (st: string) => {
    if (st === "read") return <CheckCheck className="h-3.5 w-3.5 text-[#38BDF8]" />;
    if (st === "delivered") return <CheckCheck className="h-3.5 w-3.5 text-[#A1A1AA]" />;
    if (st === "sent" || st === "accepted") return <Check className="h-3.5 w-3.5 text-[#A1A1AA]" />;
    if (st === "failed") return <XCircle className="h-3.5 w-3.5 text-[#F87171]" />;
    return <span className="text-[10px] uppercase text-[#FBBF24]">{st}</span>;
  };

  const planNames = Array.from(
    new Set((state.records.plans || []).map((p) => String(p.name || "")).filter(Boolean)),
  );

  return (
    <div className="space-y-5">
      {/* Status strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card padding="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Cloud API</div>
          <div className="mt-1.5">
            <StatusText tone={status?.configured ? "ok" : "warn"}>
              {status?.configured ? "Connected" : "Draft Mode"}
            </StatusText>
          </div>
        </Card>
        <Card padding="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Outbound</div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-white">{stats.sent}</div>
        </Card>
        <Card padding="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Delivered / Read</div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-[#4ADE80]">{stats.delivered}</div>
        </Card>
        <Card padding="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Unread Inbound</div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-[#E32636]">{stats.unread}</div>
        </Card>
        <Card padding="p-4">
          <div className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Failed</div>
          <div className="mt-1 font-mono-num text-2xl font-semibold text-[#F87171]">{stats.failed}</div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "inbox", label: "Inbox", icon: MessageSquare },
            { id: "automations", label: "Automations", icon: Zap },
            { id: "templates", label: "Templates", icon: FileText },
            { id: "campaigns", label: "Campaigns", icon: Megaphone },
            { id: "settings", label: "Settings", icon: Settings2 },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
              tab === t.id
                ? "bg-[#E32636] text-white shadow-[0_6px_18px_rgba(227,38,54,0.28)]"
                : "neu-btn text-[#A1A1AA] hover:text-white"
            }`}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab: Inbox */}
      {tab === "inbox" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[520px]">
          <Card padding="p-4" className="lg:col-span-4 flex flex-col gap-3">
            <Input
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              placeholder="Search conversations..."
            />
            <div className="flex-1 overflow-y-auto divide-y divide-[#222222] max-h-[420px]">
              {filteredConvs.length === 0 ? (
                <p className="text-xs text-[#71717A] py-8 text-center">
                  No threads yet. Use the composer on the right to draft or send a message.
                </p>
              ) : (
                filteredConvs.map((c) => (
                  <button
                    key={c.phone}
                    type="button"
                    onClick={() => handleSelectConv(c)}
                    className={`w-full text-left py-3 px-2.5 rounded-xl transition-colors cursor-pointer ${
                      selectedPhone === c.phone ? "bg-[#E32636]/15" : "hover:bg-white/[0.03]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white truncate">{c.contactName}</span>
                      {c.unreadCount > 0 ? (
                        <span className="font-mono-num text-[11px] font-bold text-[#E32636]">{c.unreadCount}</span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs text-[#A1A1AA] truncate">{c.lastMessage}</div>
                    <div className="mt-1 text-[10px] text-[#71717A] flex items-center justify-between">
                      <span className="font-mono-num">{c.phone}</span>
                      <span>{formatTimestamp(c.lastAt)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card padding="p-5" className="lg:col-span-8 flex flex-col justify-between gap-4">
            <div className="border-b border-[#242424] pb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">
                  {selectedPhone ? `Thread · ${selectedPhone}` : "New Message / Draft"}
                </div>
                <div className="text-xs text-[#A1A1AA]">
                  {status?.configured
                    ? "Live Meta Cloud API enabled · Delivery updates arrive via webhook"
                    : "Draft mode · Messages save safely without faking delivery"}
                </div>
              </div>
              {lastWaLink ? (
                <a
                  href={lastWaLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4ADE80] hover:underline"
                >
                  Open in WhatsApp <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 max-h-[300px] pr-1">
              {messages.length === 0 ? (
                <EmptyState
                  icon={<MessageSquare className="h-5 w-5" />}
                  title="Start a conversation"
                  description="Enter a member or enquiry phone number below and compose your message or select a template."
                />
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm ${
                      m.direction === "outbound"
                        ? "ml-auto bg-[#E32636]/18 border border-[#E32636]/30 text-white"
                        : "bg-[#1a1a1a] border border-[#292929] text-[#E4E4E7]"
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{m.body}</div>
                    {m.error_message ? (
                      <div className="mt-1 text-[11px] text-[#FCA5A5]">{m.error_message}</div>
                    ) : null}
                    <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-[#A1A1AA]">
                      <span>{formatTimestamp(m.created_at)}</span>
                      {m.direction === "outbound" ? renderStatusIcon(m.status) : null}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSend} className="border-t border-[#242424] pt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  value={composerPhone}
                  onChange={(e) => setComposerPhone(e.target.value)}
                  placeholder="Phone (e.g. 919876543210)"
                  className="font-mono-num"
                />
                <Select
                  value={composerTemplate}
                  onChange={(e) => {
                    setComposerTemplate(e.target.value);
                    const found = templates.find((t) => t.name === e.target.value);
                    if (found && !composerBody) setComposerBody(found.body_text);
                  }}
                >
                  <option value="">Plain Text (24h window or Draft)</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name} ({t.status})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-3 items-end">
                <Textarea
                  value={composerBody}
                  onChange={(e) => setComposerBody(e.target.value)}
                  placeholder="Write your message..."
                  className="min-h-[68px] flex-1"
                  required={!composerTemplate}
                />
                <FoldSend
                  type="submit"
                  onSend={executeSendMessage}
                  disabled={sending}
                  icon={<Send className="h-4 w-4" />}
                  label={status?.configured ? "Send" : "Save Draft"}
                  pendingLabel="Sending"
                  successLabel={status?.configured ? "Sent" : "Saved"}
                  retryLabel="Try again"
                  background="#E32636"
                  color="#fafafa"
                  successColor="#8cd8b6"
                  errorColor="#fde047"
                  width={136}
                  height={68}
                  radius={14}
                  foldDuration={480}
                  flightDuration={570}
                  resetDelay={1700}
                />
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      {/* Tab: Automations */}
      {tab === "automations" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {automations.map((a) => {
            const active = Boolean(a.enabled);
            return (
              <Card key={a.id} className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-white">{a.name}</h3>
                      <div className="text-xs text-[#A1A1AA] mt-0.5">{a.timing_label} · Template: {a.template_name}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!isManager}
                      onClick={() => handleToggleAutomation(a)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/40"
                          : "neu-btn text-[#A1A1AA]"
                      }`}
                    >
                      {active ? "Enabled" : "Disabled"}
                    </button>
                  </div>
                  <p className="mt-2.5 text-xs text-[#A1A1AA] leading-relaxed">{a.description}</p>
                  <div className="mt-3 neu-inset p-3 text-xs text-[#D4D4D8] leading-relaxed">{a.custom_body}</div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}

      {/* Tab: Templates */}
      {tab === "templates" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#A1A1AA]">
              Approved Meta templates are required to message members outside the 24-hour customer service window.
            </p>
            <div className="flex gap-2">
              {isAdmin ? (
                <Button variant="secondary" size="sm" onClick={handleSyncMetaTemplates}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Sync from Meta
                </Button>
              ) : null}
              {isManager ? (
                <Button variant="primary" size="sm" onClick={() => setTplModal(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  New Draft Template
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <Card key={t.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono-num text-sm font-semibold text-white">{t.name}</div>
                    <div className="text-xs text-[#71717A] mt-0.5">
                      {t.category} · {t.language} · Header: {t.header_type}
                    </div>
                  </div>
                  <StatusText tone={t.status === "APPROVED" ? "ok" : t.status === "REJECTED" ? "err" : "warn"}>
                    {t.status}
                  </StatusText>
                </div>
                <p className="mt-3 text-xs text-[#D4D4D8] neu-inset p-3 leading-relaxed">{t.body_text}</p>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Tab: Campaigns */}
      {tab === "campaigns" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#A1A1AA]">
              Bulk campaigns automatically enforce recorded opt-in consent and skip opted-out members.
            </p>
            {isManager ? (
              <Button variant="primary" size="sm" onClick={() => setCampModal(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create Campaign
              </Button>
            ) : null}
          </div>

          <Card padding="p-0" className="overflow-hidden">
            {campaigns.length === 0 ? (
              <EmptyState
                icon={<Megaphone className="h-5 w-5" />}
                title="No campaigns yet"
                description="Build an opt-in filtered announcement or renewal campaign."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#242424] bg-[#121212] text-left text-[11px] uppercase tracking-wider text-[#71717A]">
                      <th className="py-3.5 px-5 font-medium">Campaign</th>
                      <th className="py-3.5 px-5 font-medium">Target</th>
                      <th className="py-3.5 px-5 font-medium">Opted-In</th>
                      <th className="py-3.5 px-5 font-medium">Skipped</th>
                      <th className="py-3.5 px-5 font-medium">Status</th>
                      <th className="py-3.5 px-5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f1f1f]">
                    {campaigns.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-white">{c.name}</div>
                          <div className="text-xs text-[#71717A] truncate max-w-xs">{c.body}</div>
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#D4D4D8]">{c.target_filter} ({c.plan_filter})</td>
                        <td className="py-3.5 px-5 font-mono-num text-[#4ADE80]">{c.total_recipients}</td>
                        <td className="py-3.5 px-5 font-mono-num text-[#FBBF24]">{c.skipped_opt_out_count}</td>
                        <td className="py-3.5 px-5">
                          <StatusText tone={c.status === "cancelled" ? "err" : c.status === "draft" ? "warn" : "info"}>
                            {c.status}
                          </StatusText>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {isManager && ["draft", "scheduled", "paused"].includes(c.status) ? (
                            <Button variant="danger" size="sm" onClick={() => handleCancelCampaign(c.id)}>
                              Cancel
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Tab: Settings */}
      {tab === "settings" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <h3 className="font-display text-2xl font-bold uppercase text-white mb-4">
              Cloud API Configuration
            </h3>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <FieldLabel htmlFor="wa-waba">WhatsApp Business Account ID (WABA)</FieldLabel>
                <Input id="wa-waba" value={cfgWaba} onChange={(e) => setCfgWaba(e.target.value)} className="font-mono-num" disabled={!isAdmin} />
              </div>
              <div>
                <FieldLabel htmlFor="wa-phoneid">Phone Number ID</FieldLabel>
                <Input id="wa-phoneid" value={cfgPhoneId} onChange={(e) => setCfgPhoneId(e.target.value)} className="font-mono-num" disabled={!isAdmin} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel htmlFor="wa-lang">Template Language</FieldLabel>
                  <Input id="wa-lang" value={cfgLang} onChange={(e) => setCfgLang(e.target.value)} disabled={!isAdmin} />
                </div>
                <div>
                  <FieldLabel htmlFor="wa-cc">Default Country Code</FieldLabel>
                  <Input id="wa-cc" value={cfgCountry} onChange={(e) => setCfgCountry(e.target.value)} className="font-mono-num" disabled={!isAdmin} />
                </div>
                <div>
                  <FieldLabel htmlFor="wa-ver">Graph API Version</FieldLabel>
                  <Input id="wa-ver" value={cfgVersion} onChange={(e) => setCfgVersion(e.target.value)} className="font-mono-num" disabled={!isAdmin} />
                </div>
                <div>
                  <FieldLabel htmlFor="wa-tpl">Card Template Name</FieldLabel>
                  <Input id="wa-tpl" value={cfgCardTpl} onChange={(e) => setCfgCardTpl(e.target.value)} disabled={!isAdmin} />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="wa-verify" hint="Hashed server-side">
                  Webhook Verify Token Override (Optional)
                </FieldLabel>
                <Input
                  id="wa-verify"
                  type="password"
                  value={cfgVerifyToken}
                  onChange={(e) => setCfgVerifyToken(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  disabled={!isAdmin}
                />
              </div>
              {isAdmin ? (
                <div className="flex flex-wrap gap-3 pt-2">
                  <Button variant="primary" type="submit">Save Settings</Button>
                  <Button variant="secondary" type="button" onClick={handleTestConnection} disabled={testingConn}>
                    {testingConn ? "Testing..." : "Test Connection"}
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-[#71717A]">Only administrators can update WhatsApp settings.</p>
              )}
            </form>
          </Card>

          <Card className="space-y-5">
            <div>
              <h3 className="font-display text-2xl font-bold uppercase text-white">
                Webhook & Security Status
              </h3>
              <p className="mt-1 text-xs text-[#A1A1AA]">
                Access tokens are read exclusively from server environment variables and are never sent to the
                browser.
              </p>
            </div>

            <div className="neu-inset p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-[#71717A]">Callback Webhook URL</div>
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-mono-num text-white break-all">{webhookUrl}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(webhookUrl);
                    onToast("Webhook URL copied.", "ok");
                  }}
                  className="h-8 w-8 rounded-lg neu-btn flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">WHATSAPP_CLOUD_API_ENABLED</span>
                <StatusText tone={status?.cloudApiEnabled ? "ok" : "warn"}>
                  {status?.cloudApiEnabled ? "true" : "false"}
                </StatusText>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">Server Access Token Present</span>
                <StatusText tone={status?.hasAccessToken ? "ok" : "err"}>
                  {status?.hasAccessToken ? "Set (hidden)" : "Missing"}
                </StatusText>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#A1A1AA]">Webhook Verify Token Present</span>
                <StatusText tone={status?.hasWebhookVerifyToken ? "ok" : "warn"}>
                  {status?.hasWebhookVerifyToken ? "Set (hidden)" : "Missing"}
                </StatusText>
              </div>
            </div>
          </Card>
        </div>
      ) : null}

      {/* New Template Modal */}
      <Modal open={tplModal} title="New Draft Template" onClose={() => setTplModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleCreateTemplate} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tpl-name">Template Name (lowercase_underscore)</FieldLabel>
            <Input id="tpl-name" required value={newTplName} onChange={(e) => setNewTplName(e.target.value)} placeholder="renewal_offer" />
          </div>
          <div>
            <FieldLabel htmlFor="tpl-cat">Category</FieldLabel>
            <Select id="tpl-cat" value={newTplCat} onChange={(e) => setNewTplCat(e.target.value)}>
              <option value="UTILITY">UTILITY</option>
              <option value="MARKETING">MARKETING</option>
              <option value="AUTHENTICATION">AUTHENTICATION</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="tpl-body">Body Text</FieldLabel>
            <Textarea id="tpl-body" required value={newTplBody} onChange={(e) => setNewTplBody(e.target.value)} placeholder="Hi {{1}}, your plan at {{2}} expires soon." />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setTplModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Draft</Button>
          </div>
        </form>
      </Modal>

      {/* New Campaign Modal */}
      <Modal open={campModal} title="Create WhatsApp Campaign" subtitle="Opt-out members are automatically excluded." onClose={() => setCampModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleCreateCampaign} className="space-y-4">
          <div>
            <FieldLabel htmlFor="camp-name">Campaign Name</FieldLabel>
            <Input id="camp-name" required value={campName} onChange={(e) => setCampName(e.target.value)} placeholder="January Renewal Notice" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="camp-target">Target Group</FieldLabel>
              <Select id="camp-target" value={campTarget} onChange={(e) => setCampTarget(e.target.value)}>
                <option value="active">Active Members</option>
                <option value="expiring_7d">Expiring in 7 Days</option>
                <option value="expired">Expired Members</option>
                <option value="all">All Roster</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="camp-plan">Plan Filter</FieldLabel>
              <Select id="camp-plan" value={campPlan} onChange={(e) => setCampPlan(e.target.value)}>
                <option value="all">All Plans</option>
                {planNames.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="camp-body">Message Body</FieldLabel>
            <Textarea id="camp-body" required value={campBody} onChange={(e) => setCampBody(e.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setCampModal(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Create Campaign</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
