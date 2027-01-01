import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CalendarDays, Clock, Users } from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import type { ClassScheduleItem, PublicRoute } from "@/src/types";

const DAY_FILTERS = ["All", "Daily", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function WeeklyTimetableSection({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const [classes, setClasses] = useState<ClassScheduleItem[]>([]);
  const [dayFilter, setDayFilter] = useState("All");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiRequest<{ classes?: ClassScheduleItem[] }>("/api/public/classes")
      .then((res) => setClasses(Array.isArray(res.classes) ? res.classes : []))
      .catch(() => setClasses([]))
      .finally(() => setLoaded(true));
  }, []);

  const filtered = useMemo(() => {
    if (dayFilter === "All") return classes;
    return classes.filter((c) => c.day === dayFilter || c.day === "Daily");
  }, [classes, dayFilter]);

  if (!loaded || classes.length === 0) return null;

  return (
    <section
      id="class-timetable"
      className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E32636] inline-flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            Live Schedule
          </div>
          <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-[var(--text-primary)] leading-none">
            Weekly Class Timetable
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Preview today&apos;s live seat availability. Logged-in members can book or join the waitlist in one tap.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => onNavigate("/login")}>
          Reserve Seat in Portal
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Day Filter Strip */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1.5 pb-2 mb-5">
        {DAY_FILTERS.map((d) => {
          const active = dayFilter === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDayFilter(d)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                active
                  ? "bg-[#E32636] border-[#E32636] text-white keep-white"
                  : "border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="neu-card p-6 text-center text-sm text-[var(--text-secondary)]">
          No classes scheduled for {dayFilter}. Try selecting another day.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((cls) => {
            const seatsLeft = Math.max(0, cls.capacity - cls.bookedCount);
            const full = seatsLeft === 0;
            return (
              <div key={cls.id} className="neu-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E32636]">
                      {cls.day}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        full ? "text-[#F59E0B]" : "text-[#22C55E]"
                      }`}
                    >
                      {full ? "Full · Waitlist open" : `${seatsLeft} spots left`}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-bold uppercase tracking-wide text-[var(--text-primary)]">
                    {cls.name}
                  </h3>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#E32636]" />
                      {cls.time}
                    </span>
                    <span>Coach {cls.trainer}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {cls.bookedCount}/{cls.capacity} booked
                    {cls.waitlistCount > 0 ? ` · ${cls.waitlistCount} waiting` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate("/join")}
                    className="font-semibold text-[#E32636] hover:underline cursor-pointer"
                  >
                    Try free
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
