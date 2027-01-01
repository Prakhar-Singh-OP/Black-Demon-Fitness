import React, { useCallback, useEffect, useState } from "react";
import { CalendarDays, Clock, Users, XCircle } from "lucide-react";
import { Button, Card, EmptyState, StatusText } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { todayISO } from "@/src/lib/format";
import type { ClassScheduleItem, GenericRecord, Member } from "@/src/types";

export function MemberClassesPanel({
  member,
  myBookings,
  onRefreshState,
  onToast,
}: {
  member: Member;
  myBookings: GenericRecord[];
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const [classes, setClasses] = useState<ClassScheduleItem[]>([]);
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(true);

  const loadSchedule = useCallback(async () => {
    try {
      const res = await apiRequest<{ classes?: ClassScheduleItem[] }>("/api/public/classes");
      setClasses(Array.isArray(res.classes) ? res.classes : []);
    } catch {
      setClasses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule, myBookings.length]);

  const handleBook = async (cls: ClassScheduleItem) => {
    setBusyId(cls.id);
    try {
      const res = await apiRequest<{ booking?: { status?: string } }>(`/api/classes/${cls.id}/book`, {
        method: "POST",
        body: { memberId: member.id, date: today },
      });
      const waitlisted = res.booking?.status === "Waitlisted";
      onToast(
        waitlisted
          ? `Added to waitlist for ${cls.name}. You'll be auto-promoted if a spot opens.`
          : `Seat confirmed for ${cls.name}!`,
        waitlisted ? "info" : "ok",
      );
      await loadSchedule();
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not reserve class.", "err");
    } finally {
      setBusyId("");
    }
  };

  const handleCancel = async (cls: ClassScheduleItem) => {
    setBusyId(cls.id);
    try {
      await apiRequest(`/api/classes/${cls.id}/book?memberId=${encodeURIComponent(member.id)}&date=${today}`, {
        method: "DELETE",
      });
      onToast(`Cancelled booking for ${cls.name}.`, "ok");
      await loadSchedule();
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not cancel booking.", "err");
    } finally {
      setBusyId("");
    }
  };

  if (loading) {
    return (
      <Card padding="p-6">
        <div className="text-sm text-[var(--text-secondary)]">Loading live class schedule…</div>
      </Card>
    );
  }

  if (classes.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title="No classes scheduled yet"
          description="Check back once your gym adds weekly HIIT, Strength, Mobility, or Yoga batches."
        />
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {classes.map((cls) => {
        const myBooking = myBookings.find(
          (b) => b.classId === cls.id && b.memberId === member.id && b.date === today,
        );
        const seatsLeft = Math.max(0, cls.capacity - cls.bookedCount);
        const full = seatsLeft === 0;
        const busy = busyId === cls.id;

        return (
          <Card key={cls.id} padding="p-5" className="flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E32636]">
                  {cls.day}
                </span>
                {myBooking ? (
                  <StatusText tone={myBooking.status === "Waitlisted" ? "warn" : "ok"}>
                    {myBooking.status === "Waitlisted" ? "Waitlisted" : "Booked"}
                  </StatusText>
                ) : (
                  <span className={`text-[11px] font-semibold ${full ? "text-[#F59E0B]" : "text-[#22C55E]"}`}>
                    {full ? "Full" : `${seatsLeft} left`}
                  </span>
                )}
              </div>
              <h3 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
                {cls.name}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#E32636]" />
                  {cls.time}
                </span>
                <span>Coach {cls.trainer}</span>
              </div>
              <div className="mt-3 text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5 tabular-nums">
                <Users className="h-3.5 w-3.5" />
                {cls.bookedCount}/{cls.capacity} booked
                {cls.waitlistCount > 0 ? ` · ${cls.waitlistCount} waiting` : ""}
              </div>
            </div>

            {myBooking ? (
              <Button
                variant="danger"
                size="sm"
                className="min-h-[42px]"
                disabled={busy}
                onClick={() => void handleCancel(cls)}
              >
                <XCircle className="h-4 w-4" />
                {busy ? "Updating…" : "Cancel Spot"}
              </Button>
            ) : (
              <Button
                variant={full ? "secondary" : "primary"}
                size="sm"
                className="min-h-[42px]"
                disabled={busy}
                onClick={() => void handleBook(cls)}
              >
                {busy ? "Booking…" : full ? "Join Waitlist" : "Reserve Seat"}
              </Button>
            )}
          </Card>
        );
      })}
    </div>
  );
}
