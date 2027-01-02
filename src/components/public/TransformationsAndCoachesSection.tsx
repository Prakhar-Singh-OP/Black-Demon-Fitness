import React, { useEffect, useState } from "react";
import { ArrowRight, Award, Calendar, Dumbbell, TrendingUp } from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import type { CoachProfile, PublicRoute, TransformationEntry } from "@/src/types";

import featurePersonalTrainingImg from "@/src/assets/images/feature_personal_training_1798491764483.jpg";

interface ShowcasePayload {
  gymName?: string;
  transformations?: TransformationEntry[];
  coaches?: CoachProfile[];
}

export function TransformationsAndCoachesSection({
  onNavigate,
}: {
  onNavigate: (route: PublicRoute) => void;
}) {
  const [transformations, setTransformations] = useState<TransformationEntry[]>([]);
  const [coaches, setCoaches] = useState<CoachProfile[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiRequest<ShowcasePayload>("/api/public/showcase")
      .then((res) => {
        setTransformations(Array.isArray(res.transformations) ? res.transformations : []);
        setCoaches(Array.isArray(res.coaches) ? res.coaches : []);
      })
      .catch(() => {
        setTransformations([]);
        setCoaches([]);
      })
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) return null;

  const hasContent = transformations.length > 0 || coaches.length > 0;

  return (
    <section className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="rounded-3xl border border-white/10 bg-[linear-gradient(155deg,#130608_0%,#0b0b0d_55%,#090909_100%)] p-6 sm:p-10 hero-dark-zone overflow-hidden">
        {!hasContent ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E32636]">
                Coaching &amp; Accountability
              </div>
              <h2 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-[0.95]">
                Guided by Coaches. Proven on the Floor.
              </h2>
              <p className="text-sm sm:text-base text-[#D4D4D8] max-w-xl leading-relaxed">
                Train with structured strength splits, weekly form checks, and PR tracking built right into your member portal. Book a free coach intro to map out your first 90 days.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  className="min-h-[48px]"
                  onClick={() => onNavigate("/join")}
                >
                  Book Coach Intro
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                Gym owners can publish member before/after transformations and coach profiles live from Dashboard → Results &amp; Coaches.
              </p>
            </div>
            <div className="lg:col-span-5">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                <img
                  src={featurePersonalTrainingImg}
                  alt="Personal coaching session on the Black Demon Fitness training floor"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-12">
            {transformations.length > 0 ? (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E32636] inline-flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Member Proof
                    </div>
                    <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
                      Real Transformations
                    </h2>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onNavigate("/join")}>
                    Start Your Journey
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {transformations.map((tr) => (
                    <div
                      key={tr.id}
                      className="rounded-2xl border border-white/12 bg-black/50 p-4 flex flex-col gap-3"
                    >
                      {tr.beforePhoto || tr.afterPhoto ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#141416] border border-white/10">
                            {tr.beforePhoto ? (
                              <img src={tr.beforePhoto} alt={`${tr.name} before`} className="h-full w-full object-cover" />
                            ) : null}
                            <span className="absolute bottom-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                              Before
                            </span>
                          </div>
                          <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-[#141416] border border-[#E32636]/55">
                            {tr.afterPhoto ? (
                              <img src={tr.afterPhoto} alt={`${tr.name} after`} className="h-full w-full object-cover" />
                            ) : null}
                            <span className="absolute bottom-1.5 left-1.5 rounded bg-[#E32636] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                              After
                            </span>
                          </div>
                        </div>
                      ) : null}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-base font-semibold text-white">{tr.name}</div>
                          <div className="text-xs text-[#A1A1AA]">
                            {tr.duration}
                            {tr.coachName ? ` · Coach ${tr.coachName}` : ""}
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[#E32636] shrink-0">{tr.goal}</span>
                      </div>
                      {tr.quote ? (
                        <p className="text-xs text-[#D4D4D8] leading-relaxed italic">
                          &ldquo;{tr.quote}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {coaches.length > 0 ? (
              <div>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.22em] text-[#E32636] inline-flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5" />
                      Coaching Team
                    </div>
                    <h2 className="mt-1 font-display text-3xl sm:text-5xl font-bold uppercase tracking-wide text-white leading-none">
                      Meet Our Coaches
                    </h2>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {coaches.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-white/12 bg-black/50 p-5 flex flex-col gap-3.5"
                    >
                      <div className="flex items-center gap-3.5">
                        {c.photo ? (
                          <img
                            src={c.photo}
                            alt={c.name}
                            className="h-16 w-16 rounded-2xl object-cover border border-[#E32636]/55 shrink-0"
                          />
                        ) : (
                          <div className="h-16 w-16 rounded-2xl bg-[#18181b] border border-white/15 flex items-center justify-center font-display text-2xl font-bold text-[#E32636] shrink-0">
                            <Dumbbell className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white truncate">
                            {c.name}
                          </h3>
                          <div className="text-xs font-medium text-[#FCA5A5] truncate">{c.role}</div>
                          {c.experience ? (
                            <div className="text-[11px] text-[#A1A1AA]">{c.experience}</div>
                          ) : null}
                        </div>
                      </div>

                      {c.bio ? <p className="text-xs text-[#D4D4D8] leading-relaxed">{c.bio}</p> : null}

                      {c.specialties.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {c.specialties.map((spec) => (
                            <span
                              key={spec}
                              className="rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] text-[#E4E4E7]"
                            >
                              {spec}
                            </span>
                          ))}
                        </div>
                      ) : null}

                      {c.availability ? (
                        <div className="text-[11px] text-[#A1A1AA] inline-flex items-center gap-1.5">
                          <Calendar className="h-3 w-3 text-[#E32636]" />
                          {c.availability}
                        </div>
                      ) : null}

                      <Button
                        variant="secondary"
                        size="sm"
                        className="mt-auto min-h-[40px]"
                        onClick={() => onNavigate("/join")}
                      >
                        Train With {c.name.split(" ")[0]}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
