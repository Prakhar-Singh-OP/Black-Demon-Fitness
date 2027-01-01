import React, { useMemo, useState } from "react";
import { Dumbbell, MessageSquare, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Textarea } from "@/src/components/ui/Primitives";
import { uid } from "@/src/lib/format";
import type { GenericRecord, GymState, Member } from "@/src/types";

type TplType = "workout" | "diet" | "tips";

const READY_INDIAN_TEMPLATES: Array<{ type: TplType; title: string; summary: string; body: string }> = [
  {
    type: "workout",
    title: "Beginner — Full body",
    summary: "3 days/week compound routine for new joiners",
    body: "Warmup 10 min brisk walk.\n1. Goblet Squats — 3×12\n2. Push-ups / Chest Press — 3×10\n3. Lat Pulldown — 3×12\n4. Dumbbell Shoulder Press — 3×10\n5. Plank — 3×30s\nCooldown stretching 5 min.",
  },
  {
    type: "workout",
    title: "Muscle gain — 6 day split",
    summary: "Push / Pull / Legs hypertrophy program",
    body: "Mon/Thu (Push): Bench Press, Incline DB Press, Overhead Press, Lateral Raises, Tricep Rope Pushdown.\nTue/Fri (Pull): Deadlift/Rack Pull, Lat Pulldown, Barbell Row, Face Pulls, Bicep Curls.\nWed/Sat (Legs): Squats, Romanian Deadlift, Leg Press, Calf Raises, Core.",
  },
  {
    type: "diet",
    title: "Weight loss — veg",
    summary: "High-protein vegetarian Indian fat loss plan (~1600 kcal)",
    body: "Morning: Warm water + soaked almonds (5).\nBreakfast: 2 Moong dal chilla + mint chutney.\nMid-snack: 1 apple or guava.\nLunch: 1–2 multigrain roti + 1 bowl dal + sabzi + paneer/curd + salad.\nEvening: Roasted chana / black coffee.\nDinner: Paneer bhurji or tofu stir-fry + soup.",
  },
  {
    type: "diet",
    title: "Lean bulk — high protein",
    summary: "Balanced Indian muscle gain meal template (~2500 kcal)",
    body: "Breakfast: Oats with milk, banana, peanut butter + 3 eggs or paneer.\nLunch: Rice/2 roti + chicken breast/soya chunks + dal + veggies.\nPre-workout: Banana + black coffee.\nPost-workout: 1 scoop whey protein.\nDinner: 2 roti + paneer/eggs/fish + green salad.",
  },
  {
    type: "tips",
    title: "Hydration & recovery tips",
    summary: "Daily fundamentals for consistent results",
    body: "• Drink 3–4L water daily (more in summer).\n• Aim for 7–8 hours sleep for muscle recovery.\n• Take 1.2–1.6g protein per kg bodyweight.\n• Track progressive overload every week.\n• Never skip warmup or mobility work.",
  },
];

export function TrainingView({
  state,
  onSaveState,
  onToast,
  onDraftWhatsApp,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onDraftWhatsApp: (member: Member, body: string) => void;
}) {
  const templates = useMemo(
    () => (state.records.trainingTemplates || []) as GenericRecord[],
    [state.records.trainingTemplates],
  );
  const [modalType, setModalType] = useState<TplType | null>(null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [fitnessCorner, setFitnessCorner] = useState(true);
  const [assignMemberId, setAssignMemberId] = useState(state.members[0]?.id || "");
  const [shareTpl, setShareTpl] = useState<GenericRecord | null>(null);

  const openCreate = (type: TplType) => {
    setModalType(type);
    setTitle("");
    setSummary("");
    setBody("");
    setFitnessCorner(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalType) return;
    const rec: GenericRecord = {
      id: uid("tpl"),
      type: modalType,
      title: title.trim(),
      summary: summary.trim(),
      body: body.trim(),
      inFitnessCorner: fitnessCorner,
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, trainingTemplates: [rec, ...templates] } },
      `Added ${modalType} template "${String(rec.title)}"`,
    );
    setModalType(null);
    onToast("Template saved.", "ok");
  };

  const handleSeedReady = () => {
    const existingTitles = new Set(templates.map((t) => String(t.title || "").toLowerCase()));
    const fresh = READY_INDIAN_TEMPLATES.filter((t) => !existingTitles.has(t.title.toLowerCase())).map((t) => ({
      id: uid("tpl"),
      type: t.type,
      title: t.title,
      summary: t.summary,
      body: t.body,
      inFitnessCorner: true,
      createdAt: new Date().toISOString(),
    }));
    if (fresh.length === 0) {
      onToast("All ready-made templates are already added.", "info");
      return;
    }
    onSaveState(
      { ...state, records: { ...state.records, trainingTemplates: [...fresh, ...templates] } },
      `Added ${fresh.length} ready-made Indian workout & diet templates`,
    );
    onToast(`Added ${fresh.length} ready plans & tips.`, "ok");
  };

  const toggleCorner = (tpl: GenericRecord) => {
    const next = templates.map((t) =>
      t.id === tpl.id ? { ...t, inFitnessCorner: !t.inFitnessCorner } : t,
    );
    onSaveState({ ...state, records: { ...state.records, trainingTemplates: next } });
  };

  const handleDelete = (tpl: GenericRecord) => {
    onSaveState(
      { ...state, records: { ...state.records, trainingTemplates: templates.filter((t) => t.id !== tpl.id) } },
      `Removed template "${String(tpl.title || "")}"`,
    );
  };

  const labelFor = (t: string) => (t === "diet" ? "Diet" : t === "tips" ? "Health tips" : "Workout");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Workout &amp; Diet templates</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => openCreate("tips")}>
            <Plus className="h-3.5 w-3.5" /> Health tips
          </Button>
          <Button variant="secondary" size="sm" onClick={() => openCreate("diet")}>
            <Plus className="h-3.5 w-3.5" /> Diet
          </Button>
          <Button variant="primary" size="sm" onClick={() => openCreate("workout")}>
            <Plus className="h-3.5 w-3.5" /> Workout
          </Button>
        </div>
      </div>

      {/* Info banner matching screenshot */}
      <Card padding="p-5" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl">
          Templates marked <strong className="text-[var(--text-primary)]">&ldquo;In Fitness Corner&rdquo;</strong> show to{" "}
          <strong className="text-[var(--text-primary)]">everyone</strong> who scans your gym QR. Load ready-made workouts, Indian diet plans and health tips in one click.
        </p>
        <Button variant="primary" size="sm" onClick={handleSeedReady} className="shrink-0">
          <Sparkles className="h-4 w-4" />
          Add ready plans &amp; tips
        </Button>
      </Card>

      {/* Quick template chips */}
      {templates.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Dumbbell className="h-5 w-5" />}
            title="No templates yet"
            description="Click 'Add ready plans & tips' to load beginner workouts, muscle gain splits, Indian diet plans, and recovery tips."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <Card key={tpl.id} padding="p-5" className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E32636]">
                      {labelFor(String(tpl.type || "workout"))}
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">{String(tpl.title || "Template")}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(tpl)}
                    className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {tpl.summary ? <p className="mt-1 text-xs text-[var(--text-muted)]">{String(tpl.summary)}</p> : null}
                <pre className="mt-3 text-xs text-[var(--text-secondary)] whitespace-pre-wrap font-sans neu-inset p-3">
                  {String(tpl.body || "")}
                </pre>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-divider)]">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tpl.inFitnessCorner)}
                    onChange={() => toggleCorner(tpl)}
                    className="h-4 w-4 accent-[#E32636]"
                  />
                  In Fitness Corner
                </label>
                {state.members.length > 0 ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setShareTpl(tpl);
                      setAssignMemberId(state.members[0]?.id || "");
                    }}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Send to member
                  </Button>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(modalType)}
        title={`New ${modalType ? labelFor(modalType) : ""} template`}
        onClose={() => setModalType(null)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tpl-title">Title</FieldLabel>
            <Input id="tpl-title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="tpl-sum" hint="Optional">Short Summary</FieldLabel>
            <Input id="tpl-sum" value={summary} onChange={(e) => setSummary(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="tpl-body">Plan Details</FieldLabel>
            <Textarea id="tpl-body" required value={body} onChange={(e) => setBody(e.target.value)} className="min-h-[140px]" />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={fitnessCorner}
              onChange={(e) => setFitnessCorner(e.target.checked)}
              className="h-4 w-4 accent-[#E32636]"
            />
            Show publicly in Fitness Corner QR
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalType(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Template</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(shareTpl)} title="Send template via WhatsApp" onClose={() => setShareTpl(null)} maxWidth="max-w-md">
        {shareTpl ? (
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="sh-mem">Select Member</FieldLabel>
              <select
                id="sh-mem"
                value={assignMemberId}
                onChange={(e) => setAssignMemberId(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-subtle)] bg-transparent px-3 text-sm text-[var(--text-primary)]"
              >
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.phone})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShareTpl(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const m = state.members.find((x) => x.id === assignMemberId);
                  if (!m) return;
                  onDraftWhatsApp(m, `Hi ${m.name},\n\n*${String(shareTpl.title || "")}*\n${String(shareTpl.body || "")}\n\n— ${state.settings.name || "Black Demon Fitness"}`);
                  setShareTpl(null);
                }}
              >
                Open in WhatsApp Center
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
