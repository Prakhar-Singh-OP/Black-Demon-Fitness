import React, { useMemo, useState } from "react";
import { CalendarDays, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select } from "@/src/components/ui/Primitives";
import { todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ClassesView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const todayDayName = DAYS[new Date().getDay()];
  const classes = useMemo(() => (state.records.classes || []) as GenericRecord[], [state.records.classes]);
  const bookings = useMemo(() => (state.records.classBookings || []) as GenericRecord[], [state.records.classBookings]);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [day, setDay] = useState(todayDayName);
  const [time, setTime] = useState("07:00 AM");
  const [trainer, setTrainer] = useState("");
  const [capacity, setCapacity] = useState(20);

  const [bookClass, setBookClass] = useState<GenericRecord | null>(null);
  const [bookMemberId, setBookMemberId] = useState(state.members[0]?.id || "");

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: GenericRecord = {
      id: uid("cls"),
      name: name.trim(),
      day,
      time: time.trim(),
      trainer: trainer.trim() || "Instructor",
      capacity: Math.max(1, Number(capacity || 20)),
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, classes: [rec, ...classes] } },
      `Added class ${String(rec.name)} (${day} ${time})`,
    );
    setModalOpen(false);
    setName("");
    onToast("Class batch added.", "ok");
  };

  const handleDeleteClass = (c: GenericRecord) => {
    onSaveState(
      {
        ...state,
        records: {
          ...state.records,
          classes: classes.filter((x) => x.id !== c.id),
          classBookings: bookings.filter((b) => b.classId !== c.id),
        },
      },
      `Removed class ${String(c.name || "")}`,
    );
  };

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookClass) return;
    const member = state.members.find((m) => m.id === bookMemberId);
    if (!member) return;
    const already = bookings.find(
      (b) => b.classId === bookClass.id && b.memberId === member.id && b.date === today,
    );
    if (already) {
      onToast(`${member.name} is already booked for this batch today.`, "warn");
      return;
    }
    const entry: GenericRecord = {
      id: uid("bk"),
      classId: bookClass.id,
      className: String(bookClass.name || ""),
      memberId: member.id,
      memberName: member.name,
      date: today,
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, classBookings: [entry, ...bookings] } },
      `Booked ${member.name} into ${String(bookClass.name || "")}`,
    );
    setBookClass(null);
    onToast(`${member.name} booked.`, "ok");
  };

  const handleCancelBooking = (bk: GenericRecord) => {
    onSaveState({
      ...state,
      records: { ...state.records, classBookings: bookings.filter((x) => x.id !== bk.id) },
    });
  };

  const todayBookings = bookings.filter((b) => b.date === today);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)]">
          Bookings for <strong className="text-[var(--text-primary)]">{todayDayName}</strong> · Add Zumba, Yoga, CrossFit batches. Members book a slot from their QR link.
        </p>
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Class
        </Button>
      </div>

      {classes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No classes scheduled yet"
            description="Add Zumba, Yoga, HIIT, or CrossFit batches so members can reserve slots."
            action={
              <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" /> Add first class
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((cls) => {
            const clsBookings = todayBookings.filter((b) => b.classId === cls.id);
            const cap = Number(cls.capacity || 20);
            return (
              <Card key={cls.id} padding="p-5" className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#65A30D]">
                        {String(cls.day || "Daily")} · {String(cls.time || "")}
                      </span>
                      <h3 className="mt-0.5 text-base font-semibold text-[var(--text-primary)]">{String(cls.name || "Class")}</h3>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">Trainer: {String(cls.trainer || "Staff")}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteClass(cls)}
                      className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <Users className="h-4 w-4" />
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">{clsBookings.length} / {cap}</span> booked today
                  </div>

                  {clsBookings.length > 0 ? (
                    <div className="mt-3 space-y-1">
                      {clsBookings.map((b) => (
                        <div key={b.id} className="flex items-center justify-between text-xs neu-inset px-2.5 py-1.5">
                          <span className="text-[var(--text-primary)] inline-flex items-center gap-1.5">
                            {String(b.memberName || "")}
                            {b.status === "Waitlisted" ? (
                              <span className="text-[10px] font-semibold uppercase text-[#F59E0B]">Waitlist</span>
                            ) : null}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b)}
                            className="text-[#DC2626] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                {state.members.length > 0 ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={clsBookings.length >= cap}
                    onClick={() => {
                      setBookClass(cls);
                      setBookMemberId(state.members[0]?.id || "");
                    }}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {clsBookings.length >= cap ? "Full" : "Book slot"}
                  </Button>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title="Add class batch" onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAddClass} className="space-y-4">
          <div>
            <FieldLabel htmlFor="cl-name">Class Name</FieldLabel>
            <Input id="cl-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Zumba, Yoga, CrossFit..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="cl-day">Day</FieldLabel>
              <Select id="cl-day" value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="Daily">Daily</option>
                {DAYS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="cl-time">Time</FieldLabel>
              <Input id="cl-time" required value={time} onChange={(e) => setTime(e.target.value)} placeholder="07:00 AM" />
            </div>
            <div>
              <FieldLabel htmlFor="cl-tr">Trainer</FieldLabel>
              <Input id="cl-tr" value={trainer} onChange={(e) => setTrainer(e.target.value)} placeholder="Coach name" />
            </div>
            <div>
              <FieldLabel htmlFor="cl-cap">Capacity</FieldLabel>
              <Input id="cl-cap" type="number" min={1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Add Class</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(bookClass)} title={`Book slot — ${String(bookClass?.name || "")}`} onClose={() => setBookClass(null)} maxWidth="max-w-md">
        <form onSubmit={handleBook} className="space-y-4">
          <div>
            <FieldLabel htmlFor="bk-mem">Select Member</FieldLabel>
            <Select id="bk-mem" value={bookMemberId} onChange={(e) => setBookMemberId(e.target.value)}>
              {state.members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setBookClass(null)}>Cancel</Button>
            <Button variant="primary" type="submit">Confirm Booking</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
