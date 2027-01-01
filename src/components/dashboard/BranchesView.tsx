import React, { useMemo, useState } from "react";
import { Building2, CheckCircle2, MapPin, Plus, Trash2 } from "lucide-react";
import { Button, Card, FieldLabel, Input, Modal } from "@/src/components/ui/Primitives";
import { uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

export function BranchesView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const branches = useMemo(() => {
    const raw = (state.records.branches || []) as GenericRecord[];
    if (raw.length > 0) return raw;
    const names = state.settings.branches?.length ? state.settings.branches : ["Main Branch"];
    return names.map((n, i) => ({
      id: `branch-default-${i}`,
      name: n,
      address: state.settings.address || "",
      phone: state.settings.phone || "",
    }));
  }, [state.records.branches, state.settings.branches, state.settings.address, state.settings.phone]);

  const activeBranch = state.settings.activeBranch || String(branches[0]?.name || "Main Branch");

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: GenericRecord = {
      id: uid("br"),
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      createdAt: new Date().toISOString(),
    };
    const nextList = [...branches, rec];
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          branches: nextList.map((b) => String(b.name || "Branch")),
        },
        records: { ...state.records, branches: nextList },
      },
      `Added branch ${String(rec.name)}`,
    );
    setModalOpen(false);
    setName("");
    setAddress("");
    setPhone("");
    onToast("Branch added.", "ok");
  };

  const handleSwitch = (branchName: string) => {
    onSaveState(
      { ...state, settings: { ...state.settings, activeBranch: branchName } },
      `Switched active branch to ${branchName}`,
    );
    onToast(`Switched to ${branchName}.`, "ok");
  };

  const handleDelete = (b: GenericRecord) => {
    if (branches.length <= 1) {
      onToast("At least one branch is required.", "warn");
      return;
    }
    const nextList = branches.filter((x) => x.id !== b.id);
    const nextActive = activeBranch === String(b.name) ? String(nextList[0].name) : activeBranch;
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          activeBranch: nextActive,
          branches: nextList.map((x) => String(x.name || "Branch")),
        },
        records: { ...state.records, branches: nextList },
      },
      `Removed branch ${String(b.name || "")}`,
    );
    onToast("Branch removed.", "info");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)]">
          Manage gym locations and switch which branch you are currently viewing.
        </p>
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Add branch
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.map((b) => {
          const bName = String(b.name || "Branch");
          const isHere = bName === activeBranch;
          const memberCount = state.members.filter((m) => (m.branch || activeBranch) === bName).length;
          return (
            <Card key={b.id} padding="p-5" className={isHere ? "ring-2 ring-[#E32636]" : ""}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-[#D97706] flex items-center justify-center shrink-0">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--text-primary)]">{bName}</h3>
                    {isHere ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A]">
                        <CheckCircle2 className="h-3 w-3" /> You are here
                      </span>
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">{memberCount} members</span>
                    )}
                  </div>
                </div>
                {branches.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(b)}
                    className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>

              {(b.address || b.phone) ? (
                <div className="mt-4 space-y-1 text-xs text-[var(--text-secondary)]">
                  {b.address ? (
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span>{String(b.address)}</span>
                    </div>
                  ) : null}
                  {b.phone ? <div className="font-mono-num">{String(b.phone)}</div> : null}
                </div>
              ) : null}

              <div className="mt-4 pt-3 border-t border-[var(--border-divider)]">
                {isHere ? (
                  <span className="text-xs font-medium text-[var(--text-muted)]">Active branch</span>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => handleSwitch(bName)}>
                    Switch to this branch
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={modalOpen} title="Add branch" onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <FieldLabel htmlFor="br-name">Branch Name</FieldLabel>
            <Input id="br-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Indiranagar Branch" />
          </div>
          <div>
            <FieldLabel htmlFor="br-addr" hint="Optional">Address</FieldLabel>
            <Input id="br-addr" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="br-phone" hint="Optional">Phone</FieldLabel>
            <Input id="br-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Add Branch</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
