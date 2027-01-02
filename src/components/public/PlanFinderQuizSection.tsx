import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Calculator, Flame, RotateCcw, Target, Trophy } from "lucide-react";
import { Button, FieldLabel, Input } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { money } from "@/src/lib/format";
import type { MembershipPlan, PublicRoute } from "@/src/types";

type Goal = "fat-loss" | "muscle" | "strength" | "fitness";
type DaysChoice = "2-3" | "4-5" | "6+";
type Experience = "beginner" | "intermediate" | "advanced";

const GOALS: { id: Goal; label: string; desc: string }[] = [
  { id: "fat-loss", label: "Fat Loss", desc: "Drop body fat while preserving muscle" },
  { id: "muscle", label: "Build Muscle", desc: "Hypertrophy & progressive overload" },
  { id: "strength", label: "Strength", desc: "Heavy lifts & PR progression" },
  { id: "fitness", label: "General Fitness", desc: "Energy, mobility & consistency" },
];

function goToJoinWithPlan(onNavigate: (route: PublicRoute) => void, planName?: string) {
  if (planName) {
    try {
      window.sessionStorage.setItem("bdf_selected_plan", planName);
    } catch {
      // ignore storage errors
    }
  }
  onNavigate("/join");
}

export function PlanFinderQuizSection({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const [goal, setGoal] = useState<Goal>("fat-loss");
  const [days, setDays] = useState<DaysChoice>("4-5");
  const [exp, setExp] = useState<Experience>("beginner");

  const [sex, setSex] = useState<"male" | "female">("male");
  const [age, setAge] = useState(26);
  const [heightCm, setHeightCm] = useState(174);
  const [weightKg, setWeightKg] = useState(74);

  useEffect(() => {
    apiRequest<{ plans?: MembershipPlan[] }>("/api/public/join-info")
      .then((res) => {
        if (Array.isArray(res.plans) && res.plans.length) setPlans(res.plans);
      })
      .catch(() => {
        setPlans([]);
      });
  }, []);

  const calc = useMemo(() => {
    const h = Math.max(120, Math.min(230, Number(heightCm) || 170));
    const w = Math.max(30, Math.min(220, Number(weightKg) || 70));
    const a = Math.max(14, Math.min(85, Number(age) || 25));

    const bmi = w / ((h / 100) * (h / 100));
    const bmr = 10 * w + 6.25 * h - 5 * a + (sex === "male" ? 5 : -161);
    const activity = days === "2-3" ? 1.375 : days === "4-5" ? 1.55 : 1.725;
    const tdee = bmr * activity;

    const targetCalories = Math.round(
      goal === "fat-loss"
        ? tdee - 400
        : goal === "muscle"
          ? tdee + 250
          : goal === "strength"
            ? tdee + 150
            : tdee,
    );

    const proteinPerKg = goal === "muscle" ? 2.0 : goal === "strength" ? 1.9 : goal === "fat-loss" ? 1.8 : 1.5;
    const proteinGrams = Math.round(w * proteinPerKg);

    const bmiLabel =
      bmi < 18.5 ? "Underweight" : bmi < 25 ? "Healthy range" : bmi < 30 ? "Above range" : "High range";

    return {
      bmi: bmi.toFixed(1),
      bmiLabel,
      calories: Math.max(1200, targetCalories),
      proteinGrams: Math.max(50, proteinGrams),
      recommendedMonths:
        days === "6+" || goal === "strength" ? 12 : goal === "muscle" || goal === "fat-loss" ? 6 : 3,
    };
  }, [sex, age, heightCm, weightKg, days, goal]);

  const matchedPlan = useMemo(() => {
    if (!plans.length) return null;
    const sorted = [...plans].sort(
      (a, b) =>
        Math.abs(a.durationMonths - calc.recommendedMonths) -
        Math.abs(b.durationMonths - calc.recommendedMonths),
    );
    return sorted[0];
  }, [plans, calc.recommendedMonths]);

  return (
    <section
      id="plan-finder"
      className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16"
    >
      <div className="rounded-3xl border border-white/12 bg-[linear-gradient(155deg,#17171a_0%,#0d0d0f_55%,#140608_100%)] p-6 sm:p-10 hero-dark-zone">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-7">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E32636] inline-flex items-center gap-1.5">
              <Calculator className="h-3.5 w-3.5" />
              Interactive Tool
            </div>
            <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
              Find Your Plan &amp; Daily Targets
            </h2>
            <p className="mt-2 text-sm text-[#A1A1AA]">
              Answer 3 quick questions to estimate your BMI, daily calories, protein target, and best-fit membership.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-2 rounded-full transition-all ${
                  step >= n ? "w-10 bg-[#E32636]" : "w-6 bg-white/15"
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-6">
            <div className="text-sm font-semibold text-white">1. What&apos;s your primary training goal?</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {GOALS.map((g) => {
                const active = goal === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGoal(g.id)}
                    className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                      active
                        ? "border-[#E32636] bg-[#E32636]/15 text-white"
                        : "border-white/12 bg-black/45 text-[#D4D4D8] hover:border-white/30"
                    }`}
                  >
                    <Target className={`h-5 w-5 mb-2 ${active ? "text-[#E32636]" : "text-[#71717A]"}`} />
                    <div className="font-display text-2xl font-bold uppercase tracking-wide">{g.label}</div>
                    <div className="mt-1 text-xs text-[#A1A1AA]">{g.desc}</div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end">
              <Button variant="primary" size="lg" onClick={() => setStep(2)}>
                Next: Schedule
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-6">
            <div>
              <div className="text-sm font-semibold text-white mb-3">2. How many days per week will you train?</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    { id: "2-3", label: "2–3 Days / Week", desc: "Sustainable starter rhythm" },
                    { id: "4-5", label: "4–5 Days / Week", desc: "Sweet spot for progression" },
                    { id: "6+", label: "6+ Days / Week", desc: "Dedicated athletic split" },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDays(d.id)}
                    className={`rounded-2xl p-4 text-left border transition-all cursor-pointer ${
                      days === d.id
                        ? "border-[#E32636] bg-[#E32636]/15 text-white"
                        : "border-white/12 bg-black/45 text-[#D4D4D8] hover:border-white/30"
                    }`}
                  >
                    <div className="font-semibold text-base">{d.label}</div>
                    <div className="text-xs text-[#A1A1AA] mt-0.5">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold text-white mb-3">Training Experience</div>
              <div className="inline-flex flex-wrap gap-2">
                {(["beginner", "intermediate", "advanced"] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setExp(level)}
                    className={`h-10 px-4 rounded-xl text-xs font-semibold uppercase tracking-wider border cursor-pointer transition-colors ${
                      exp === level
                        ? "border-[#E32636] bg-[#E32636] text-white"
                        : "border-white/15 bg-black/45 text-[#D4D4D8] hover:text-white"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button variant="primary" size="lg" onClick={() => setStep(3)}>
                Next: Your Stats
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-6">
            <div className="text-sm font-semibold text-white">3. Quick stats for calorie &amp; protein estimates</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <FieldLabel>Profile</FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  {(["male", "female"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSex(s)}
                      className={`h-11 rounded-xl border text-xs font-semibold uppercase cursor-pointer ${
                        sex === s
                          ? "border-[#E32636] bg-[#E32636] text-white"
                          : "border-white/15 bg-black/45 text-[#D4D4D8]"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="pf-age">Age (yrs)</FieldLabel>
                <Input
                  id="pf-age"
                  type="number"
                  min={14}
                  max={85}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="pf-height">Height (cm)</FieldLabel>
                <Input
                  id="pf-height"
                  type="number"
                  min={120}
                  max={230}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="pf-weight">Weight (kg)</FieldLabel>
                <Input
                  id="pf-weight"
                  type="number"
                  min={30}
                  max={220}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep(2)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button variant="primary" size="lg" onClick={() => setStep(4)}>
                See My Recommendation
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/12 bg-black/55 p-5 flex flex-col justify-between">
                <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">Estimated BMI</div>
                <div className="mt-2 font-display text-5xl font-bold text-white tabular-nums">{calc.bmi}</div>
                <div className="text-xs text-[#FCA5A5]">{calc.bmiLabel}</div>
              </div>
              <div className="rounded-2xl border border-white/12 bg-black/55 p-5 flex flex-col justify-between">
                <div className="text-xs uppercase tracking-wider text-[#A1A1AA] inline-flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-[#E32636]" />
                  Daily Calories
                </div>
                <div className="mt-2 font-display text-5xl font-bold text-white tabular-nums">
                  {calc.calories}
                </div>
                <div className="text-xs text-[#A1A1AA]">kcal / day target</div>
              </div>
              <div className="rounded-2xl border border-white/12 bg-black/55 p-5 flex flex-col justify-between">
                <div className="text-xs uppercase tracking-wider text-[#A1A1AA]">Daily Protein</div>
                <div className="mt-2 font-display text-5xl font-bold text-[#E32636] tabular-nums">
                  {calc.proteinGrams}g
                </div>
                <div className="text-xs text-[#A1A1AA]">supports {goal.replace("-", " ")}</div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[#E32636]/70 bg-[linear-gradient(155deg,#2a0b10_0%,#110809_100%)] p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FCA5A5] inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" />
                  Recommended Plan
                </div>
                <div className="mt-1 font-display text-3xl font-bold uppercase text-white">
                  {matchedPlan ? matchedPlan.name : `${calc.recommendedMonths}-Month Plan`}
                </div>
                {matchedPlan ? (
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono-num text-2xl font-bold text-white">
                      {money(matchedPlan.fee)}
                    </span>
                    <span className="text-xs text-[#A1A1AA]">
                      / {matchedPlan.durationMonths} {matchedPlan.durationMonths === 1 ? "month" : "months"}
                    </span>
                  </div>
                ) : null}
                <p className="mt-2 text-xs text-[#D4D4D8] leading-relaxed">
                  Tailored for a <strong>{exp}</strong> lifter training <strong>{days} days/week</strong> focused on{" "}
                  <strong>{goal.replace("-", " ")}</strong>. Estimates are informational—confirm nutrition plans with a coach or physician.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="md"
                  className="flex-1 min-h-[44px]"
                  onClick={() => goToJoinWithPlan(onNavigate, matchedPlan?.name)}
                >
                  Book Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="secondary" size="md" onClick={() => setStep(1)} aria-label="Restart quiz">
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
