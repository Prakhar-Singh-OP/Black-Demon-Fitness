import React, { useMemo, useState } from "react";
import {
  Award,
  Camera,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  UserCheck,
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
  Textarea,
} from "@/src/components/ui/Primitives";
import { compressMemberPhoto, uid } from "@/src/lib/format";
import type { CoachProfile, GenericRecord, GymState, TransformationEntry } from "@/src/types";

type ShowcaseTab = "transformations" | "coaches";

function toTransformation(r: GenericRecord, idx: number): TransformationEntry {
  return {
    id: String(r.id || `tr_${idx + 1}`),
    name: String(r.name || "Member"),
    goal: String(r.goal || "Strength & Fat Loss"),
    duration: String(r.duration || "12 weeks"),
    quote: String(r.quote || ""),
    coachName: String(r.coachName || ""),
    beforePhoto: typeof r.beforePhoto === "string" ? r.beforePhoto : "",
    afterPhoto: typeof r.afterPhoto === "string" ? r.afterPhoto : "",
  };
}

function toCoach(r: GenericRecord, idx: number): CoachProfile {
  const specs = Array.isArray(r.specialties)
    ? r.specialties.map((s) => String(s || "").trim()).filter(Boolean)
    : String(r.specialties || "")
        .split(/[,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
  return {
    id: String(r.id || `ch_${idx + 1}`),
    name: String(r.name || "Coach"),
    role: String(r.role || "Performance Coach"),
    specialties: specs,
    experience: String(r.experience || ""),
    bio: String(r.bio || ""),
    availability: String(r.availability || ""),
    photo: typeof r.photo === "string" ? r.photo : "",
  };
}

export function ShowcaseView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState) => Promise<void>;
  onToast: (msg: string, tone?: "ok" | "err" | "info") => void;
}) {
  const [tab, setTab] = useState<ShowcaseTab>("transformations");
  const [saving, setSaving] = useState(false);

  const transformations = useMemo(
    () =>
      (Array.isArray(state.records?.transformations) ? state.records.transformations : []).map(
        (r, i) => toTransformation(r, i),
      ),
    [state.records?.transformations],
  );

  const coaches = useMemo(
    () =>
      (Array.isArray(state.records?.coaches) ? state.records.coaches : []).map((r, i) =>
        toCoach(r, i),
      ),
    [state.records?.coaches],
  );

  const [editingTr, setEditingTr] = useState<TransformationEntry | null>(null);
  const [deleteTr, setDeleteTr] = useState<TransformationEntry | null>(null);

  const [editingCoach, setEditingCoach] = useState<(Omit<CoachProfile, "specialties"> & { specialtiesText: string }) | null>(null);
  const [deleteCoach, setDeleteCoach] = useState<CoachProfile | null>(null);

  const handlePhotoUpload = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      onToast("Please upload a JPG, PNG, or WebP image.", "err");
      return;
    }
    try {
      const compressed = await compressMemberPhoto(file, 480, 0.78);
      if (compressed.length > 350000) {
        const smaller = await compressMemberPhoto(file, 360, 0.65);
        onDone(smaller);
      } else {
        onDone(compressed);
      }
    } catch {
      onToast("Could not process image file.", "err");
    }
  };

  const persistTransformations = async (next: TransformationEntry[], msg: string) => {
    setSaving(true);
    try {
      await onSaveState({
        ...state,
        records: {
          ...state.records,
          transformations: next as unknown as GenericRecord[],
        },
      });
      onToast(msg, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save transformations.", "err");
    } finally {
      setSaving(false);
    }
  };

  const persistCoaches = async (next: CoachProfile[], msg: string) => {
    setSaving(true);
    try {
      await onSaveState({
        ...state,
        records: {
          ...state.records,
          coaches: next as unknown as GenericRecord[],
        },
      });
      onToast(msg, "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save coaches.", "err");
    } finally {
      setSaving(false);
    }
  };

  const saveTrForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTr || !editingTr.name.trim()) return;
    const item: TransformationEntry = {
      ...editingTr,
      id: editingTr.id || uid("tr"),
      name: editingTr.name.trim().slice(0, 60),
      goal: editingTr.goal.trim().slice(0, 60) || "Transformation",
      duration: editingTr.duration.trim().slice(0, 40),
      quote: (editingTr.quote || "").trim().slice(0, 200),
      coachName: (editingTr.coachName || "").trim().slice(0, 60),
    };
    const exists = transformations.some((x) => x.id === item.id);
    const updated = exists
      ? transformations.map((x) => (x.id === item.id ? item : x))
      : [item, ...transformations];
    await persistTransformations(updated, exists ? "Transformation updated." : "Transformation published live.");
    setEditingTr(null);
  };

  const saveCoachForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoach || !editingCoach.name.trim()) return;
    const specialties = editingCoach.specialtiesText
      .split(/[,;]+/)
      .map((s) => s.trim().slice(0, 32))
      .filter(Boolean)
      .slice(0, 5);
    const item: CoachProfile = {
      id: editingCoach.id || uid("ch"),
      name: editingCoach.name.trim().slice(0, 60),
      role: editingCoach.role.trim().slice(0, 60) || "Performance Coach",
      specialties,
      experience: (editingCoach.experience || "").trim().slice(0, 40),
      bio: (editingCoach.bio || "").trim().slice(0, 200),
      availability: (editingCoach.availability || "").trim().slice(0, 60),
      photo: editingCoach.photo || "",
    };
    const exists = coaches.some((x) => x.id === item.id);
    const updated = exists ? coaches.map((x) => (x.id === item.id ? item : x)) : [...coaches, item];
    await persistCoaches(updated, exists ? "Coach profile updated." : "Coach added to public spotlight.");
    setEditingCoach(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
            Results &amp; Coaches
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Publish real member transformations and spotlight your coaching team on the main page. Always get member consent before posting photos.
          </p>
        </div>
        {tab === "transformations" ? (
          <Button
            variant="primary"
            onClick={() =>
              setEditingTr({
                id: "",
                name: "",
                goal: "-10 kg Fat Loss",
                duration: "16 weeks",
                quote: "",
                coachName: coaches[0]?.name || "",
                beforePhoto: "",
                afterPhoto: "",
              })
            }
          >
            <Plus className="h-4 w-4" />
            Add Result
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() =>
              setEditingCoach({
                id: "",
                name: "",
                role: "Strength & Conditioning Coach",
                specialtiesText: "Hypertrophy, Fat Loss, Mobility",
                experience: "5+ yrs",
                bio: "",
                availability: "Mon–Sat · Morning & Evening",
                photo: "",
              })
            }
          >
            <Plus className="h-4 w-4" />
            Add Coach
          </Button>
        )}
      </div>

      {/* Tab Strip */}
      <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setTab("transformations")}
          className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            tab === "transformations"
              ? "bg-[#E32636] text-white keep-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          Transformations ({transformations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("coaches")}
          className={`h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            tab === "coaches"
              ? "bg-[#E32636] text-white keep-white"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          Coaches ({coaches.length})
        </button>
      </div>

      {/* Transformations Tab */}
      {tab === "transformations" ? (
        transformations.length === 0 ? (
          <Card>
            <EmptyState
              icon={<TrendingUp className="h-6 w-6" />}
              title="No transformations published yet"
              description="Upload before/after photos and short stories to build trust with new online visitors."
              action={
                <Button
                  variant="primary"
                  onClick={() =>
                    setEditingTr({
                      id: "",
                      name: "",
                      goal: "-10 kg Fat Loss",
                      duration: "16 weeks",
                      quote: "",
                      coachName: "",
                      beforePhoto: "",
                      afterPhoto: "",
                    })
                  }
                >
                  <Plus className="h-4 w-4" />
                  Add First Transformation
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {transformations.map((tr) => (
              <Card key={tr.id} padding="p-4" className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center">
                    {tr.beforePhoto ? (
                      <img src={tr.beforePhoto} alt={`${tr.name} before`} className="h-full w-full object-cover" />
                    ) : (
                      <Camera className="h-5 w-5 text-[var(--text-muted)]" />
                    )}
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                      Before
                    </span>
                  </div>
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[var(--bg-inset)] border border-[#E32636]/50 flex items-center justify-center">
                    {tr.afterPhoto ? (
                      <img src={tr.afterPhoto} alt={`${tr.name} after`} className="h-full w-full object-cover" />
                    ) : (
                      <Camera className="h-5 w-5 text-[var(--text-muted)]" />
                    )}
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-[#E32636] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                      After
                    </span>
                  </div>
                </div>
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">{tr.name}</h3>
                    <span className="text-xs font-semibold text-[#E32636] shrink-0">{tr.goal}</span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {tr.duration}
                    {tr.coachName ? ` · Coach ${tr.coachName}` : ""}
                  </div>
                  {tr.quote ? (
                    <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                      &ldquo;{tr.quote}&rdquo;
                    </p>
                  ) : null}
                </div>
                <div className="flex justify-end gap-1.5 pt-2 border-t border-[var(--border-divider)]">
                  <Button variant="secondary" size="sm" onClick={() => setEditingTr(tr)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => setDeleteTr(tr)} aria-label={`Delete ${tr.name}`}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : coaches.length === 0 ? (
        <Card>
          <EmptyState
            icon={<UserCheck className="h-6 w-6" />}
            title="No coach spotlights yet"
            description="Introduce your trainers, specialties, and floor availability directly on the public website."
            action={
              <Button
                variant="primary"
                onClick={() =>
                  setEditingCoach({
                    id: "",
                    name: "",
                    role: "Strength & Conditioning Coach",
                    specialtiesText: "Strength, Fat Loss",
                    experience: "5+ yrs",
                    bio: "",
                    availability: "Mon–Sat · Morning & Evening",
                    photo: "",
                  })
                }
              >
                <Plus className="h-4 w-4" />
                Add First Coach
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {coaches.map((c) => (
            <Card key={c.id} padding="p-5" className="flex flex-col gap-3">
              <div className="flex items-center gap-3.5">
                {c.photo ? (
                  <img
                    src={c.photo}
                    alt={c.name}
                    className="h-14 w-14 rounded-2xl object-cover border border-[#E32636]/50 shrink-0"
                  />
                ) : (
                  <div className="h-14 w-14 rounded-2xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center font-display text-xl font-bold text-[#E32636] shrink-0">
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-semibold text-[var(--text-primary)] truncate">{c.name}</h3>
                  <div className="text-xs text-[#E32636] font-medium truncate">{c.role}</div>
                  {c.experience ? <div className="text-[11px] text-[var(--text-muted)]">{c.experience}</div> : null}
                </div>
              </div>
              {c.bio ? <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{c.bio}</p> : null}
              {c.specialties.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {c.specialties.map((s) => (
                    <span
                      key={s}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[11px] text-[var(--text-tertiary)]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              ) : null}
              {c.availability ? (
                <div className="text-[11px] text-[var(--text-muted)]">Available: {c.availability}</div>
              ) : null}
              <div className="flex justify-end gap-1.5 pt-2 border-t border-[var(--border-divider)] mt-auto">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setEditingCoach({
                      id: c.id,
                      name: c.name,
                      role: c.role,
                      specialtiesText: c.specialties.join(", "),
                      experience: c.experience || "",
                      bio: c.bio || "",
                      availability: c.availability || "",
                      photo: c.photo || "",
                    })
                  }
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button variant="danger" size="sm" onClick={() => setDeleteCoach(c)} aria-label={`Delete ${c.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Transformation Modal */}
      <Modal
        open={Boolean(editingTr)}
        onClose={() => setEditingTr(null)}
        title={editingTr?.id ? "Edit Transformation" : "Add Transformation"}
        maxWidth="max-w-lg"
      >
        {editingTr ? (
          <form onSubmit={saveTrForm} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="tr-name">Member Name / Initials</FieldLabel>
                <Input
                  id="tr-name"
                  required
                  maxLength={60}
                  value={editingTr.name}
                  onChange={(e) => setEditingTr({ ...editingTr, name: e.target.value })}
                  placeholder="e.g. Rohan K."
                />
              </div>
              <div>
                <FieldLabel htmlFor="tr-goal">Result Headline</FieldLabel>
                <Input
                  id="tr-goal"
                  required
                  maxLength={60}
                  value={editingTr.goal}
                  onChange={(e) => setEditingTr({ ...editingTr, goal: e.target.value })}
                  placeholder="e.g. -14 kg Fat Loss"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="tr-dur">Duration</FieldLabel>
                <Input
                  id="tr-dur"
                  maxLength={40}
                  value={editingTr.duration}
                  onChange={(e) => setEditingTr({ ...editingTr, duration: e.target.value })}
                  placeholder="e.g. 16 weeks"
                />
              </div>
              <div>
                <FieldLabel htmlFor="tr-coach" hint="Optional">Coach Name</FieldLabel>
                <Input
                  id="tr-coach"
                  maxLength={60}
                  value={editingTr.coachName || ""}
                  onChange={(e) => setEditingTr({ ...editingTr, coachName: e.target.value })}
                  placeholder="Coach name"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="tr-quote" hint="Optional">Short Quote</FieldLabel>
              <Textarea
                id="tr-quote"
                maxLength={200}
                className="min-h-[68px]"
                value={editingTr.quote || ""}
                onChange={(e) => setEditingTr({ ...editingTr, quote: e.target.value })}
                placeholder="What changed most for this member?"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {(["beforePhoto", "afterPhoto"] as const).map((field) => {
                const label = field === "beforePhoto" ? "Before Photo" : "After Photo";
                const val = editingTr[field] || "";
                return (
                  <div key={field} className="space-y-2">
                    <FieldLabel>{label}</FieldLabel>
                    <div className="relative aspect-[3/4] rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-inset)] overflow-hidden flex items-center justify-center">
                      {val ? (
                        <>
                          <img src={val} alt={label} className="h-full w-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setEditingTr({ ...editingTr, [field]: "" })}
                            className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                            aria-label={`Remove ${label}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <label className="cursor-pointer flex flex-col items-center gap-1 text-xs text-[var(--text-muted)] p-2 text-center">
                          <Camera className="h-5 w-5" />
                          <span>Upload {label}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              void handlePhotoUpload(e.target.files?.[0], (url) =>
                                setEditingTr((prev) => (prev ? { ...prev, [field]: url } : prev)),
                              )
                            }
                          />
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingTr(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save Result"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Coach Modal */}
      <Modal
        open={Boolean(editingCoach)}
        onClose={() => setEditingCoach(null)}
        title={editingCoach?.id ? "Edit Coach" : "Add Coach Spotlight"}
        maxWidth="max-w-lg"
      >
        {editingCoach ? (
          <form onSubmit={saveCoachForm} className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-inset)] overflow-hidden flex items-center justify-center shrink-0">
                {editingCoach.photo ? (
                  <>
                    <img src={editingCoach.photo} alt="Coach" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setEditingCoach({ ...editingCoach, photo: "" })}
                      className="absolute top-1 right-1 h-5 w-5 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </>
                ) : (
                  <label className="cursor-pointer flex flex-col items-center gap-1 text-[10px] text-[var(--text-muted)] text-center p-1">
                    <Camera className="h-4 w-4" />
                    <span>Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        void handlePhotoUpload(e.target.files?.[0], (url) =>
                          setEditingCoach((prev) => (prev ? { ...prev, photo: url } : prev)),
                        )
                      }
                    />
                  </label>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <Input
                  required
                  maxLength={60}
                  placeholder="Coach full name"
                  value={editingCoach.name}
                  onChange={(e) => setEditingCoach({ ...editingCoach, name: e.target.value })}
                />
                <Input
                  required
                  maxLength={60}
                  placeholder="Role (e.g. Head Strength Coach)"
                  value={editingCoach.role}
                  onChange={(e) => setEditingCoach({ ...editingCoach, role: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ch-exp">Experience</FieldLabel>
                <Input
                  id="ch-exp"
                  maxLength={40}
                  placeholder="e.g. 7+ years"
                  value={editingCoach.experience || ""}
                  onChange={(e) => setEditingCoach({ ...editingCoach, experience: e.target.value })}
                />
              </div>
              <div>
                <FieldLabel htmlFor="ch-avail">Availability</FieldLabel>
                <Input
                  id="ch-avail"
                  maxLength={60}
                  placeholder="e.g. Mon–Sat · 6 AM–11 AM"
                  value={editingCoach.availability || ""}
                  onChange={(e) => setEditingCoach({ ...editingCoach, availability: e.target.value })}
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="ch-specs" hint="Comma-separated">Specialties</FieldLabel>
              <Input
                id="ch-specs"
                placeholder="Hypertrophy, Fat Loss, Mobility"
                value={editingCoach.specialtiesText}
                onChange={(e) => setEditingCoach({ ...editingCoach, specialtiesText: e.target.value })}
              />
            </div>

            <div>
              <FieldLabel htmlFor="ch-bio" hint="Optional">Short Bio</FieldLabel>
              <Textarea
                id="ch-bio"
                maxLength={200}
                className="min-h-[68px]"
                placeholder="Coaching style, certifications, or focus..."
                value={editingCoach.bio || ""}
                onChange={(e) => setEditingCoach({ ...editingCoach, bio: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingCoach(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? "Saving…" : "Save Coach"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTr)}
        title="Remove Transformation?"
        message={deleteTr ? `Remove "${deleteTr.name}" from the public showcase?` : ""}
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (deleteTr) {
            void persistTransformations(
              transformations.filter((x) => x.id !== deleteTr.id),
              "Transformation removed.",
            );
          }
        }}
        onClose={() => setDeleteTr(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteCoach)}
        title="Remove Coach?"
        message={deleteCoach ? `Remove "${deleteCoach.name}" from the Coach Spotlight?` : ""}
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (deleteCoach) {
            void persistCoaches(
              coaches.filter((x) => x.id !== deleteCoach.id),
              "Coach removed.",
            );
          }
        }}
        onClose={() => setDeleteCoach(null)}
      />
    </div>
  );
}
