import React, { useEffect, useState } from "react";
import { AlertTriangle, Copy, Cpu, Plus, ShieldOff } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  StatusText,
} from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { formatTimestamp } from "@/src/lib/format";
import type { UserRole } from "@/src/types";

interface AdapterRow {
  id: string;
  name?: string;
  label?: string;
  vendor?: string;
  status: string;
  protocol?: string;
  description?: string;
}

interface DeviceRow {
  id: string;
  name: string;
  vendor: string;
  model?: string;
  protocol: string;
  serial_number?: string;
  location: string;
  status: string;
  last_heartbeat?: string | null;
  created_at: string;
  revoked_at?: string | null;
}

interface EventRow {
  id: string;
  device_id: string;
  event_id: string;
  external_user_id: string;
  member_id?: string | null;
  event_time: string;
  verification_method?: string;
  status: string;
  reason?: string | null;
  created_at: string;
}

export function DevicesView({
  role,
  onToast,
}: {
  role: UserRole;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const [adapters, setAdapters] = useState<AdapterRow[]>([]);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [oneTimeKey, setOneTimeKey] = useState<string>("");

  const [name, setName] = useState("");
  const [vendor, setVendor] = useState("ZKTeco");
  const [model, setModel] = useState("");
  const [protocol, setProtocol] = useState("zkteco-push");
  const [serialNumber, setSerialNumber] = useState("");
  const [location, setLocation] = useState("Main Entrance");

  const isAdmin = role === "admin";

  const load = async () => {
    try {
      const [ad, dev] = await Promise.all([
        apiRequest<{ adapters: AdapterRow[] }>("/api/devices/adapters"),
        apiRequest<{ devices: DeviceRow[]; events: EventRow[] }>("/api/devices"),
      ]);
      setAdapters(ad.adapters || []);
      setDevices(dev.devices || []);
      setEvents(dev.events || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load device registry.", "err");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ device: DeviceRow; oneTimeApiKey: string }>("/api/devices", {
        method: "POST",
        body: { name, vendor, model, protocol, serialNumber, location },
      });
      setOneTimeKey(res.oneTimeApiKey);
      setName("");
      setModel("");
      setSerialNumber("");
      await load();
      onToast("Device registered. Copy the one-time API key now.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not register device.", "err");
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await apiRequest(`/api/devices/${id}/revoke`, { method: "POST" });
      await load();
      onToast("Device API key revoked.", "warn");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not revoke device.", "err");
    }
  };

  const ingestUrl = `${window.location.origin}/api/devices/ingest`;
  const zktecoUrl = `${window.location.origin}/iclock/cdata`;

  return (
    <div className="space-y-6">
      <Card className="bg-[#161212] border-[#3d2525] flex items-start gap-3.5">
        <AlertTriangle className="h-5 w-5 text-[#FBBF24] shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-[#D4D4D8] leading-relaxed">
          <strong className="text-white">Hardware vs Browser Biometrics:</strong> Passkeys in Settings
          authenticate web logins using your phone or laptop biometrics. Physical fingerprint/face attendance
          terminals connect here via vendor adapters and authenticated webhook ingestion. No fake hardware
          streams are simulated.
        </div>
      </Card>

      {/* Adapter Registry */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="font-display text-2xl font-bold uppercase text-white">Adapter Registry</h2>
          {isAdmin ? (
            <Button variant="primary" size="sm" onClick={() => { setOneTimeKey(""); setModalOpen(true); }}>
              <Plus className="h-3.5 w-3.5" />
              Register Device
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {adapters.map((a) => (
            <Card key={a.id} padding="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="font-medium text-white">{a.name || a.label || a.id}</div>
                <StatusText tone={a.status === "active" || a.status === "ready" ? "ok" : "warn"}>
                  {a.status === "active" || a.status === "ready" ? "Ready" : "Awaiting Spec"}
                </StatusText>
              </div>
              <div className="text-xs text-[#71717A] font-mono-num mt-1">{a.id}</div>
              {a.description ? (
                <p className="mt-2.5 text-xs text-[#A1A1AA] leading-relaxed">{a.description}</p>
              ) : null}
            </Card>
          ))}
        </div>
      </div>

      {/* Endpoint Info */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-[#E32636]/35">
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#E32636]">
                  ZKTeco ADMS Push Endpoint (Live)
                </div>
                <code className="mt-1 block text-xs font-mono-num text-[var(--text-primary)] break-all">
                  {zktecoUrl}
                </code>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(zktecoUrl);
                  onToast("ZKTeco ADMS URL copied.", "ok");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              1. Click <strong>Register Device</strong> with your ZKTeco terminal&apos;s exact{" "}
              <strong>Serial Number</strong>.<br />
              2. On the ZKTeco machine (<em>Comm. → Cloud Server / ADMS</em>), enter your published domain and{" "}
              <strong>Enable Domain Name</strong> (HTTPS port 443).<br />
              3. Enrolled User ID / PIN should match the member&apos;s <strong>Member Code</strong> or{" "}
              <strong>phone number</strong>.
            </p>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">
                  Generic Webhook Endpoint (Bridge / Script)
                </div>
                <code className="mt-1 block text-xs font-mono-num text-[var(--text-primary)] break-all">
                  {ingestUrl}
                </code>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  navigator.clipboard?.writeText(ingestUrl);
                  onToast("Ingestion URL copied.", "ok");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
            <p className="text-[11px] text-[#71717A] leading-relaxed">
              Authenticate with <code className="text-[#D4D4D8]">X-Device-API-Key</code> header. Includes 7-day
              replay protection and duplicate event filtering.
            </p>
          </div>
        </Card>
      </div>

      {/* Registered Devices */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242424]">
          <h2 className="font-display text-2xl font-bold uppercase text-white">Registered Devices</h2>
        </div>
        {devices.length === 0 ? (
          <EmptyState
            icon={<Cpu className="h-5 w-5" />}
            title="No attendance terminals registered"
            description="Register a terminal to receive a one-time hashed API key for webhook attendance ingestion."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#242424] bg-[#121212] text-left text-[11px] uppercase tracking-wider text-[#71717A]">
                  <th className="py-3 px-5 font-medium">Device</th>
                  <th className="py-3 px-5 font-medium">Protocol</th>
                  <th className="py-3 px-5 font-medium">Location</th>
                  <th className="py-3 px-5 font-medium">Last Seen</th>
                  <th className="py-3 px-5 font-medium">Status</th>
                  <th className="py-3 px-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3.5 px-5">
                      <div className="font-medium text-white">{d.name}</div>
                      <div className="text-xs text-[#71717A]">{d.vendor} {d.model ? `· ${d.model}` : ""} {d.serial_number ? `· SN:${d.serial_number}` : ""}</div>
                    </td>
                    <td className="py-3.5 px-5 font-mono-num text-xs text-[#D4D4D8]">{d.protocol}</td>
                    <td className="py-3.5 px-5 text-[#A1A1AA]">{d.location}</td>
                    <td className="py-3.5 px-5 text-xs text-[#A1A1AA] tabular-nums">
                      {d.last_heartbeat ? formatTimestamp(d.last_heartbeat) : "Never"}
                    </td>
                    <td className="py-3.5 px-5">
                      <StatusText tone={d.status === "revoked" ? "err" : d.status === "active" ? "ok" : "warn"}>
                        {d.status}
                      </StatusText>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {isAdmin && d.status !== "revoked" ? (
                        <Button variant="danger" size="sm" onClick={() => handleRevoke(d.id)}>
                          <ShieldOff className="h-3.5 w-3.5" />
                          Revoke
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

      {/* Ingestion Audit Log */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242424]">
          <h2 className="font-display text-2xl font-bold uppercase text-white">Event Ingestion Log</h2>
        </div>
        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#71717A]">
            No hardware attendance events ingested yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#242424] bg-[#121212] text-left uppercase tracking-wider text-[#71717A]">
                  <th className="py-3 px-5">Event ID</th>
                  <th className="py-3 px-5">User Ref</th>
                  <th className="py-3 px-5">Method</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 px-5 font-mono-num text-[#D4D4D8]">{ev.event_id}</td>
                    <td className="py-2.5 px-5 font-mono-num text-white">{ev.external_user_id}</td>
                    <td className="py-2.5 px-5 text-[#A1A1AA]">{ev.verification_method || "—"}</td>
                    <td className="py-2.5 px-5">
                      <StatusText tone={ev.status === "accepted" ? "ok" : "warn"}>
                        {ev.status}{ev.reason ? ` (${ev.reason})` : ""}
                      </StatusText>
                    </td>
                    <td className="py-2.5 px-5 text-[#A1A1AA] tabular-nums">{formatTimestamp(ev.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Register Modal */}
      <Modal
        open={modalOpen}
        title={oneTimeKey ? "Save Device API Key" : "Register Biometric Device"}
        subtitle={oneTimeKey ? "This key is shown only once and stored as a SHA-256 hash." : "Provision a terminal for webhook attendance sync."}
        onClose={() => {
          setModalOpen(false);
          setOneTimeKey("");
        }}
        maxWidth="max-w-md"
      >
        {oneTimeKey ? (
          <div className="space-y-4">
            <div className="neu-inset p-4">
              <div className="text-[11px] uppercase tracking-wider text-[#FBBF24] mb-2">
                One-Time Device API Key
              </div>
              <code className="block font-mono-num text-xs text-white break-all">{oneTimeKey}</code>
            </div>
            <div className="flex justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  navigator.clipboard?.writeText(oneTimeKey);
                  onToast("API key copied.", "ok");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Key
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setModalOpen(false);
                  setOneTimeKey("");
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <FieldLabel htmlFor="dev-name">Device Name</FieldLabel>
              <Input id="dev-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Front Entrance Reader" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="dev-vendor">Vendor</FieldLabel>
                <Input id="dev-vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="dev-model">Model</FieldLabel>
                <Input id="dev-model" value={model} onChange={(e) => setModel(e.target.value)} />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="dev-proto">Adapter Protocol</FieldLabel>
              <Select id="dev-proto" value={protocol} onChange={(e) => setProtocol(e.target.value)}>
                {adapters.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name || a.label || a.id} ({a.status})
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="dev-sn">Serial Number</FieldLabel>
                <Input id="dev-sn" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="dev-loc">Location</FieldLabel>
                <Input id="dev-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button variant="primary" type="submit">Generate API Key</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
