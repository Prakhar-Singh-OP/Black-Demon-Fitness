import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/src/components/ui/Primitives";
import { formatCountdownDays, isPromoActive, money, uid } from "@/src/lib/format";
import type { GenericRecord, GymState, MembershipPlan, PlanAddOn } from "@/src/types";

interface PlanFormState {
  id: string;
  name: string;
  subtitle: string;
  durationMonths: number;
  fee: number;
  originalFee: number;
  promoLabel: string;
  promoEndsAt: string;
  description: string;
  features: string[];
  featured: boolean;
}

interface AddOnFormState {
  id: string;
  name: string;
  price: number;
  billing: "monthly" | "one-time";
  description: string;
  active: boolean;
}

function normalizeFeatures(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => String(item ?? "").trim())
      .filter(Boolean)
      .slice(0, 10);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\n\r;•]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 10);
  }
  return [];
}

function toPlan(rec: GenericRecord, idx: number): MembershipPlan {
  return {
    id: String(rec.id || `plan_${idx + 1}`),
    name: String(rec.name || "Plan"),
    durationMonths: Math.max(1, Number(rec.durationMonths || 1) || 1),
    fee: Math.max(0, Number(rec.fee || 0) || 0),
    originalFee: Number(rec.originalFee || 0) > 0 ? Number(rec.originalFee) : 0,
    promoLabel: String(rec.promoLabel || ""),
    promoEndsAt: String(rec.promoEndsAt || ""),
    subtitle: String(rec.subtitle || ""),
    description: String(rec.description || ""),
    features: normalizeFeatures(rec.features),
    featured: Boolean(rec.featured),
  };
}

function toAddOn(rec: GenericRecord, idx: number): PlanAddOn {
  return {
    id: String(rec.id || `addon_${idx + 1}`),
    name: String(rec.name || "Add-On"),
    price: Math.max(0, Number(rec.price || 0) || 0),
    billing: rec.billing === "one-time" ? "one-time" : "monthly",
    description: String(rec.description || ""),
    active: rec.active !== false,
  };
}

function formatDuration(months: number): string {
  const m = Math.max(1, Math.round(months));
  if (m === 1) return "1 month";
  if (m === 12) return "12 months";
  return `${m} months`;
}

function PlanCardPreview({ plan }: { plan: PlanFormState }) {
  const perMonth = plan.durationMonths > 1 ? Math.round(plan.fee / plan.durationMonths) : null;
  const promoLive = isPromoActive(plan.promoEndsAt);
  const showStrike = promoLive && plan.originalFee > plan.fee;
  const countdown = promoLive ? formatCountdownDays(plan.promoEndsAt) : "";

  return (
    <div
      className={`relative rounded-2xl p-5 text-white border transition-colors ${
        plan.featured
          ? "bg-[linear-gradient(155deg,#2a0b10_0%,#110809_60%,#0a0a0a_100%)] border-[#E32636]/75 shadow-[0_18px_40px_rgba(227,38,54,0.22)]"
          : "bg-[linear-gradient(155deg,#18181b_0%,#0d0d0f_100%)] border-white/15"
      }`}
    >
      {promoLive && (plan.promoLabel.trim() || showStrike) ? (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-[#E32636]/18 border border-[#E32636]/50 px-3 py-1.5 text-[11px]">
          <span className="font-semibold text-[#FCA5A5] truncate inline-flex items-center gap-1.5">
            <Tag className="h-3 w-3 shrink-0" />
            {plan.promoLabel.trim() || `Save ${money(plan.originalFee - plan.fee)}`}
          </span>
          {countdown ? <span className="text-white font-mono-num shrink-0">{countdown}</span> : null}
        </div>
      ) : null}

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-display text-2xl font-bold uppercase tracking-wide text-white truncate">
            {plan.name.trim() || "Plan Name"}
          </div>
          {plan.subtitle.trim() ? (
            <div className="mt-0.5 text-xs font-medium text-[#FCA5A5] truncate">
              {plan.subtitle.trim()}
            </div>
          ) : null}
        </div>
        {plan.featured ? (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-md bg-[#E32636] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            <Star className="h-3 w-3 fill-white" />
            Featured
          </span>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-2">
        {showStrike ? (
          <span className="text-sm text-[#A1A1AA] line-through tabular-nums">
            {money(plan.originalFee)}
          </span>
        ) : null}
        <span className="font-display text-4xl font-bold tracking-tight text-white tabular-nums">
          {money(Number(plan.fee) || 0)}
        </span>
        <span className="text-xs text-[#A1A1AA] tabular-nums">
          / {formatDuration(Number(plan.durationMonths) || 1)}
        </span>
      </div>
      {perMonth !== null ? (
        <div className="mt-0.5 text-[11px] text-[#A1A1AA] tabular-nums">
          Approx. {money(perMonth)} per month
        </div>
      ) : null}

      {plan.description.trim() ? (
        <p className="mt-3 text-xs leading-relaxed text-[#D4D4D8]">{plan.description.trim()}</p>
      ) : null}

      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA] mb-2">
          What&apos;s Included
        </div>
        {plan.features.length > 0 ? (
          <ul className="space-y-1.5">
            {plan.features.map((feat, i) => (
              <li key={`${feat}-${i}`} className="flex items-start gap-2 text-xs text-[#E4E4E7]">
                <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#71717A] italic">Add included perks to display here.</p>
        )}
      </div>

      <div className="mt-5 h-9 rounded-xl bg-[#E32636] text-white text-xs font-semibold flex items-center justify-center">
        Choose {plan.name.trim() || "Plan"}
      </div>
    </div>
  );
}

export function PlansView({
  state,
  onSaveState,
  onToast,
  onOpenPublicPlans,
}: {
  state: GymState;
  onSaveState: (next: GymState) => Promise<void>;
  onToast: (msg: string, tone?: "ok" | "err" | "info") => void;
  onOpenPublicPlans?: () => void;
}) {
  const plans = useMemo<MembershipPlan[]>(() => {
    const raw = Array.isArray(state.records?.plans) ? state.records.plans : [];
    return raw.map((rec, idx) => toPlan(rec, idx));
  }, [state.records?.plans]);

  const addOns = useMemo<PlanAddOn[]>(() => {
    const raw = Array.isArray(state.records?.planAddOns) ? state.records.planAddOns : [];
    return raw.map((rec, idx) => toAddOn(rec, idx));
  }, [state.records?.planAddOns]);

  const [editing, setEditing] = useState<PlanFormState | null>(null);
  const [perkDraft, setPerkDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<MembershipPlan | null>(null);

  const [editingAddOn, setEditingAddOn] = useState<AddOnFormState | null>(null);
  const [confirmDeleteAddOn, setConfirmDeleteAddOn] = useState<PlanAddOn | null>(null);

  const openNew = () => {
    setPerkDraft("");
    setEditing({
      id: "",
      name: "",
      subtitle: "",
      durationMonths: 3,
      fee: 4000,
      originalFee: 0,
      promoLabel: "",
      promoEndsAt: "",
      description: "",
      features: ["Full gym floor & free weights", "Locker room & QR check-in"],
      featured: false,
    });
  };

  const openEdit = (plan: MembershipPlan) => {
    setPerkDraft("");
    setEditing({
      id: plan.id,
      name: plan.name,
      subtitle: plan.subtitle || "",
      durationMonths: plan.durationMonths,
      fee: plan.fee,
      originalFee: plan.originalFee || 0,
      promoLabel: plan.promoLabel || "",
      promoEndsAt: plan.promoEndsAt || "",
      description: plan.description || "",
      features: [...(plan.features || [])],
      featured: Boolean(plan.featured),
    });
  };

  const persistPlans = async (nextPlans: MembershipPlan[], successMsg: string) => {
    setSaving(true);
    try {
      const records = nextPlans.map((p) => ({
        id: p.id,
        name: p.name.trim(),
        durationMonths: Math.max(1, Math.min(60, Number(p.durationMonths) || 1)),
        fee: Math.max(0, Number(p.fee) || 0),
        originalFee: Number(p.originalFee || 0) > Number(p.fee || 0) ? Number(p.originalFee) : 0,
        promoLabel: (p.promoLabel || "").trim().slice(0, 48),
        promoEndsAt: (p.promoEndsAt || "").trim(),
        subtitle: (p.subtitle || "").trim(),
        description: (p.description || "").trim(),
        features: normalizeFeatures(p.features),
        featured: Boolean(p.featured),
      })) as unknown as GenericRecord[];

      const next: GymState = {
        ...state,
        records: {
          ...state.records,
          plans: records,
        },
      };
      await onSaveState(next);
      onToast(successMsg, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save plans.", "err");
    } finally {
      setSaving(false);
    }
  };

  const persistAddOns = async (nextAddOns: PlanAddOn[], successMsg: string) => {
    setSaving(true);
    try {
      const records = nextAddOns.map((a) => ({
        id: a.id,
        name: a.name.trim().slice(0, 60),
        price: Math.max(0, Number(a.price) || 0),
        billing: a.billing === "one-time" ? "one-time" : "monthly",
        description: (a.description || "").trim().slice(0, 120),
        active: a.active !== false,
      })) as unknown as GenericRecord[];

      await onSaveState({
        ...state,
        records: {
          ...state.records,
          planAddOns: records,
        },
      });
      onToast(successMsg, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save add-ons.", "err");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanName = editing.name.trim();
    if (!cleanName) {
      onToast("Please enter a plan name.", "err");
      return;
    }

    const pendingPerk = perkDraft.trim();
    const combinedFeatures = pendingPerk
      ? [...editing.features, pendingPerk].slice(0, 10)
      : editing.features;

    const record: MembershipPlan = {
      id: editing.id || uid("plan"),
      name: cleanName.slice(0, 60),
      subtitle: editing.subtitle.trim().slice(0, 80),
      durationMonths: Math.max(1, Math.min(60, Number(editing.durationMonths) || 1)),
      fee: Math.max(0, Number(editing.fee) || 0),
      originalFee: Number(editing.originalFee) > Number(editing.fee) ? Number(editing.originalFee) : 0,
      promoLabel: editing.promoLabel.trim().slice(0, 48),
      promoEndsAt: editing.promoEndsAt.trim(),
      description: editing.description.trim().slice(0, 220),
      features: normalizeFeatures(combinedFeatures),
      featured: editing.featured,
    };

    const exists = plans.some((p) => p.id === record.id);
    const updated = exists
      ? plans.map((p) =>
          p.id === record.id
            ? record
            : record.featured
              ? { ...p, featured: false }
              : p,
        )
      : [
          ...(record.featured ? plans.map((p) => ({ ...p, featured: false })) : plans),
          record,
        ];

    await persistPlans(
      updated,
      exists
        ? `"${record.name}" updated — live on Explore Plans.`
        : `"${record.name}" added — live on Explore Plans.`,
    );
    setEditing(null);
    setPerkDraft("");
  };

  const handleSaveAddOn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAddOn || !editingAddOn.name.trim()) {
      onToast("Enter an add-on name.", "err");
      return;
    }
    const item: PlanAddOn = {
      id: editingAddOn.id || uid("addon"),
      name: editingAddOn.name.trim().slice(0, 60),
      price: Math.max(0, Number(editingAddOn.price) || 0),
      billing: editingAddOn.billing,
      description: editingAddOn.description.trim().slice(0, 120),
      active: editingAddOn.active,
    };
    const exists = addOns.some((a) => a.id === item.id);
    const updated = exists ? addOns.map((a) => (a.id === item.id ? item : a)) : [...addOns, item];
    await persistAddOns(
      updated,
      exists ? `"${item.name}" updated.` : `"${item.name}" added to Explore Plans & Join Online.`,
    );
    setEditingAddOn(null);
  };

  const executeDelete = async (plan: MembershipPlan) => {
    await persistPlans(
      plans.filter((p) => p.id !== plan.id),
      `"${plan.name}" removed.`,
    );
  };

  const handleToggleFeatured = async (plan: MembershipPlan) => {
    const updated = plans.map((p) => ({
      ...p,
      featured: p.id === plan.id ? !plan.featured : false,
    }));
    await persistPlans(
      updated,
      !plan.featured
        ? `"${plan.name}" highlighted as featured.`
        : `"${plan.name}" unfeatured.`,
    );
  };

  const handleMove = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= plans.length) return;
    const copy = [...plans];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    await persistPlans(copy, "Plan order updated.");
  };

  const addPerk = () => {
    if (!editing) return;
    const val = perkDraft.trim();
    if (!val) return;
    if (editing.features.length >= 10) {
      onToast("Up to 10 included perks per plan.", "info");
      return;
    }
    setEditing({ ...editing, features: [...editing.features, val.slice(0, 90)] });
    setPerkDraft("");
  };

  const removePerk = (index: number) => {
    if (!editing) return;
    setEditing({ ...editing, features: editing.features.filter((_, i) => i !== index) });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
            Membership Plans &amp; Offers
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Customize plan names, promo offers, strike-through pricing, perks, and optional add-ons. Saved changes publish automatically to Explore Plans and Join Online.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenPublicPlans ? (
            <Button variant="secondary" onClick={onOpenPublicPlans}>
              <ExternalLink className="h-4 w-4" />
              View Live Plans
            </Button>
          ) : null}
          <Button variant="primary" onClick={openNew}>
            <Plus className="h-4 w-4" />
            Add Plan
          </Button>
        </div>
      </div>

      {/* Plans Grid */}
      {plans.length === 0 ? (
        <EmptyState
          icon={<Star className="h-6 w-6" />}
          title="No membership plans yet"
          description="Create your first plan to control pricing, durations, promo offers, and included perks across the gym."
          action={
            <Button variant="primary" onClick={openNew}>
              <Plus className="h-4 w-4" />
              Create First Plan
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((plan, idx) => {
            const perMonth = plan.durationMonths > 1 ? Math.round(plan.fee / plan.durationMonths) : null;
            const promoLive = isPromoActive(plan.promoEndsAt);
            const showStrike = promoLive && (plan.originalFee || 0) > plan.fee;
            const countdown = promoLive ? formatCountdownDays(plan.promoEndsAt) : "";
            return (
              <Card
                key={plan.id}
                padding="p-5"
                className={`flex flex-col h-full relative ${
                  plan.featured ? "ring-1 ring-[#E32636]/70" : ""
                }`}
              >
                {promoLive && (plan.promoLabel || showStrike) ? (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-[#E32636]/12 border border-[#E32636]/35 px-2.5 py-1 text-[11px]">
                    <span className="font-semibold text-[#E32636] truncate inline-flex items-center gap-1">
                      <Tag className="h-3 w-3 shrink-0" />
                      {plan.promoLabel || `Save ${money((plan.originalFee || 0) - plan.fee)}`}
                    </span>
                    {countdown ? (
                      <span className="text-[var(--text-primary)] font-mono-num shrink-0">{countdown}</span>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-[var(--text-primary)] truncate">
                        {plan.name}
                      </h2>
                      {plan.featured ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#E32636]/15 border border-[#E32636]/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E32636]">
                          <Star className="h-3 w-3 fill-[#E32636] text-[#E32636]" />
                          Featured
                        </span>
                      ) : null}
                    </div>
                    {plan.subtitle ? (
                      <p className="text-xs text-[#E32636] font-medium mt-0.5 truncate">
                        {plan.subtitle}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleMove(idx, -1)}
                      disabled={saving || idx === 0}
                      title="Move earlier"
                      aria-label={`Move ${plan.name} earlier`}
                      className="h-7 w-7 rounded-lg neu-ghost inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMove(idx, 1)}
                      disabled={saving || idx === plans.length - 1}
                      title="Move later"
                      aria-label={`Move ${plan.name} later`}
                      className="h-7 w-7 rounded-lg neu-ghost inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-baseline gap-2">
                  {showStrike ? (
                    <span className="text-sm text-[var(--text-muted)] line-through tabular-nums">
                      {money(plan.originalFee || 0)}
                    </span>
                  ) : null}
                  <span className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tabular-nums">
                    {money(plan.fee)}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    / {formatDuration(plan.durationMonths)}
                  </span>
                </div>
                {perMonth !== null ? (
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                    Approx. {money(perMonth)} / month
                  </div>
                ) : null}

                {plan.description ? (
                  <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">{plan.description}</p>
                ) : null}

                <div className="mt-4 pt-3 border-t border-[var(--border-divider)] flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] mb-2">
                    Included ({plan.features?.length || 0})
                  </div>
                  {plan.features && plan.features.length > 0 ? (
                    <ul className="space-y-1.5">
                      {plan.features.map((feat, i) => (
                        <li key={`${plan.id}-f-${i}`} className="flex items-start gap-2 text-xs text-[var(--text-tertiary)]">
                          <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">No perks listed yet.</p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-[var(--border-divider)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleFeatured(plan)}
                    className={`text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      plan.featured ? "text-[#E32636]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${plan.featured ? "fill-[#E32636]" : ""}`} />
                    {plan.featured ? "Featured" : "Feature"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(plan)}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={saving}
                      onClick={() => setConfirmDelete(plan)}
                      aria-label={`Delete ${plan.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Optional Add-Ons Section */}
      <div className="pt-2 border-t border-[var(--border-divider)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide text-[var(--text-primary)] flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#E32636]" />
              Optional Plan Add-Ons
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Offer extras like Personal Training packs, Diet Plans, or Dedicated Lockers. Active add-ons show on Explore Plans and can be selected on Join Online.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              setEditingAddOn({
                id: "",
                name: "",
                price: 1500,
                billing: "monthly",
                description: "",
                active: true,
              })
            }
          >
            <Plus className="h-4 w-4" />
            Add Add-On
          </Button>
        </div>

        {addOns.length === 0 ? (
          <Card padding="p-6" className="text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              No optional add-ons yet. Add extras like <strong>Personal Training (12 sessions)</strong>, <strong>Custom Diet Plan</strong>, or <strong>Dedicated Locker</strong>.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {addOns.map((addon) => (
              <Card key={addon.id} padding="p-4" className="flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">
                        {addon.name}
                      </h3>
                      <div className="text-xs text-[var(--text-muted)]">
                        {addon.billing === "one-time" ? "One-time fee" : "Per month"}
                        {addon.active === false ? " · Hidden from public" : " · Live"}
                      </div>
                    </div>
                    <div className="font-mono-num text-lg font-bold text-[#E32636] shrink-0">
                      {money(addon.price)}
                    </div>
                  </div>
                  {addon.description ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)]">{addon.description}</p>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[var(--border-divider)]">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setEditingAddOn({
                        id: addon.id,
                        name: addon.name,
                        price: addon.price,
                        billing: addon.billing,
                        description: addon.description || "",
                        active: addon.active !== false,
                      })
                    }
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmDeleteAddOn(addon)}
                    aria-label={`Delete ${addon.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Plan Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit ${editing.name || "Plan"}` : "Add Membership Plan"}
        maxWidth="max-w-4xl"
      >
        {editing ? (
          <form onSubmit={handleSaveForm} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="plan-name">Plan Name</FieldLabel>
                  <Input
                    id="plan-name"
                    required
                    maxLength={60}
                    placeholder="e.g. Quarterly Strength"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="plan-subtitle" hint="Short highlight">
                    Subtitle / Tagline
                  </FieldLabel>
                  <Input
                    id="plan-subtitle"
                    maxLength={80}
                    placeholder="e.g. Most popular · Save 11%"
                    value={editing.subtitle}
                    onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <FieldLabel htmlFor="plan-fee">Offer Price (INR)</FieldLabel>
                  <Input
                    id="plan-fee"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={editing.fee}
                    onChange={(e) => setEditing({ ...editing, fee: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="plan-orig-fee" hint="Strike-through">
                    Original Price
                  </FieldLabel>
                  <Input
                    id="plan-orig-fee"
                    type="number"
                    min={0}
                    step={1}
                    placeholder="Optional"
                    value={editing.originalFee || ""}
                    onChange={(e) => setEditing({ ...editing, originalFee: Number(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="plan-duration">Months</FieldLabel>
                  <Input
                    id="plan-duration"
                    type="number"
                    min={1}
                    max={60}
                    step={1}
                    required
                    value={editing.durationMonths}
                    onChange={(e) =>
                      setEditing({ ...editing, durationMonths: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="plan-promo-label" hint="Optional badge">
                    Promo / Offer Label
                  </FieldLabel>
                  <Input
                    id="plan-promo-label"
                    maxLength={48}
                    placeholder="e.g. New Year · 20% Off"
                    value={editing.promoLabel}
                    onChange={(e) => setEditing({ ...editing, promoLabel: e.target.value })}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="plan-promo-end" hint="Optional countdown">
                    Offer Ends On
                  </FieldLabel>
                  <Input
                    id="plan-promo-end"
                    type="date"
                    value={editing.promoEndsAt}
                    onChange={(e) => setEditing({ ...editing, promoEndsAt: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="plan-desc" hint="1–2 crisp lines">
                  Short Description
                </FieldLabel>
                <Textarea
                  id="plan-desc"
                  maxLength={220}
                  className="min-h-[72px]"
                  placeholder="Describe who this plan is best for..."
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>

              <div>
                <FieldLabel htmlFor="plan-perk-input" hint={`${editing.features.length}/10 perks`}>
                  What&apos;s Included
                </FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="plan-perk-input"
                    maxLength={90}
                    placeholder="e.g. Personal training intro session"
                    value={perkDraft}
                    onChange={(e) => setPerkDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addPerk();
                      }
                    }}
                  />
                  <Button type="button" variant="secondary" onClick={addPerk}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
                {editing.features.length > 0 ? (
                  <ul className="mt-2.5 space-y-1.5">
                    {editing.features.map((feat, idx) => (
                      <li
                        key={`${feat}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Check className="h-3.5 w-3.5 text-[#E32636] shrink-0" />
                          <span className="truncate">{feat}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePerk(idx)}
                          aria-label={`Remove perk ${feat}`}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editing.featured}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#E32636]"
                />
                <span className="text-sm text-[var(--text-secondary)]">
                  Highlight as Featured / Most Popular on Explore Plans
                </span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Saving…" : editing.id ? "Save Changes" : "Create Plan"}
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] mb-2">
                Live Explore Plans Preview
              </div>
              <PlanCardPreview plan={editing} />
              <p className="mt-2.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                Changes saved here automatically publish to the Black &amp; Red Gym Flythrough and Online Join form.
              </p>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Add / Edit Add-On Modal */}
      <Modal
        open={Boolean(editingAddOn)}
        onClose={() => setEditingAddOn(null)}
        title={editingAddOn?.id ? "Edit Plan Add-On" : "Add Plan Add-On"}
        maxWidth="max-w-md"
      >
        {editingAddOn ? (
          <form onSubmit={handleSaveAddOn} className="space-y-4">
            <div>
              <FieldLabel htmlFor="addon-name">Add-On Name</FieldLabel>
              <Input
                id="addon-name"
                required
                maxLength={60}
                placeholder="e.g. Dedicated Locker or Diet Plan"
                value={editingAddOn.name}
                onChange={(e) => setEditingAddOn({ ...editingAddOn, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="addon-price">Price (INR)</FieldLabel>
                <Input
                  id="addon-price"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={editingAddOn.price}
                  onChange={(e) => setEditingAddOn({ ...editingAddOn, price: Number(e.target.value) })}
                />
              </div>
              <div>
                <FieldLabel htmlFor="addon-billing">Billing</FieldLabel>
                <Select
                  id="addon-billing"
                  value={editingAddOn.billing}
                  onChange={(e) =>
                    setEditingAddOn({
                      ...editingAddOn,
                      billing: e.target.value === "one-time" ? "one-time" : "monthly",
                    })
                  }
                >
                  <option value="monthly">Per month</option>
                  <option value="one-time">One-time</option>
                </Select>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="addon-desc" hint="Optional">
                Short Description
              </FieldLabel>
              <Textarea
                id="addon-desc"
                maxLength={120}
                className="min-h-[68px]"
                placeholder="Brief details about what's included..."
                value={editingAddOn.description}
                onChange={(e) => setEditingAddOn({ ...editingAddOn, description: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={editingAddOn.active}
                onChange={(e) => setEditingAddOn({ ...editingAddOn, active: e.target.checked })}
                className="h-4 w-4 rounded accent-[#E32636]"
              />
              <span className="text-sm text-[var(--text-secondary)]">
                Show publicly on Explore Plans &amp; Join Online
              </span>
            </label>
            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingAddOn(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : editingAddOn.id ? "Save Add-On" : "Create Add-On"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmDelete ? `Delete ${confirmDelete.name}?` : "Delete Plan?"}
        message={
          confirmDelete
            ? `Are you sure you want to delete "${confirmDelete.name}"? It will be removed from Explore Plans and the online join form immediately.`
            : ""
        }
        confirmLabel="Delete Plan"
        danger
        onConfirm={() => {
          if (confirmDelete) void executeDelete(confirmDelete);
        }}
        onClose={() => setConfirmDelete(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteAddOn)}
        title={confirmDeleteAddOn ? `Delete ${confirmDeleteAddOn.name}?` : "Delete Add-On?"}
        message={
          confirmDeleteAddOn
            ? `Remove "${confirmDeleteAddOn.name}" from optional add-ons?`
            : ""
        }
        confirmLabel="Delete Add-On"
        danger
        onConfirm={() => {
          if (confirmDeleteAddOn) {
            void persistAddOns(
              addOns.filter((a) => a.id !== confirmDeleteAddOn.id),
              `"${confirmDeleteAddOn.name}" removed.`,
            );
          }
        }}
        onClose={() => setConfirmDeleteAddOn(null)}
      />
    </div>
  );
}
