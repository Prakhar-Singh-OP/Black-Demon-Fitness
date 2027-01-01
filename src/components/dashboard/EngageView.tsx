import React, { useMemo, useState } from "react";
import { Copy, ExternalLink, Plus, Star, Trash2, Trophy } from "lucide-react";
import { Button, Card, FieldLabel, Input, Modal, Textarea } from "@/src/components/ui/Primitives";
import { safeHttpUrl, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

export function EngageView({
  state,
  onSaveState,
  onToast,
  onOpenSettings,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenSettings: () => void;
}) {
  const today = todayISO();
  const cutoff = useMemo(() => {
    const d = new Date(`${today}T00:00:00`);
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  }, [today]);

  const challenges = useMemo(() => (state.records.challenges || []) as GenericRecord[], [state.records.challenges]);
  const reviews = useMemo(() => (state.records.reviews || []) as GenericRecord[], [state.records.reviews]);

  const [challengeOpen, setChallengeOpen] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cGoal, setCGoal] = useState("20 check-ins in 30 days");
  const [cReward, setCReward] = useState("Free whey shaker");

  const [reviewOpen, setReviewOpen] = useState(false);
  const [rName, setRName] = useState("");
  const [rStars, setRStars] = useState(3);
  const [rComment, setRComment] = useState("");

  // Leaderboard 1: Most consistent (30 days) from real attendance
  const consistent = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    for (const a of state.attendance) {
      if ((a.date || "") < cutoff) continue;
      const prev = counts.get(a.memberId) || { name: a.memberName, count: 0 };
      prev.count += 1;
      counts.set(a.memberId, prev);
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [state.attendance, cutoff]);

  // Leaderboard 2: Weight loss (30 days) from member.weightChangeKg
  const weightLoss = useMemo(
    () =>
      state.members
        .filter((m) => Number(m.weightChangeKg || 0) > 0)
        .sort((a, b) => Number(b.weightChangeKg || 0) - Number(a.weightChangeKg || 0))
        .slice(0, 5)
        .map((m) => ({ name: m.name, value: `${Number(m.weightChangeKg).toFixed(1)} kg` })),
    [state.members],
  );

  // Leaderboard 3: Top referrers from referredBy + referrals records
  const referrers = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of state.members) {
      if (m.referredBy && m.referredBy.trim()) {
        const key = m.referredBy.trim();
        map.set(key, (map.get(key) || 0) + 1);
      }
    }
    for (const r of (state.records.referrals || []) as GenericRecord[]) {
      const key = String(r.referrerName || r.name || "").trim();
      if (key) map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [state.members, state.records.referrals]);

  const handleAddChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: GenericRecord = {
      id: uid("chl"),
      title: cTitle.trim(),
      goal: cGoal.trim(),
      reward: cReward.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, challenges: [rec, ...challenges] } },
      `Created challenge "${String(rec.title)}"`,
    );
    setChallengeOpen(false);
    setCTitle("");
    onToast("Challenge created.", "ok");
  };

  const handleLogPrivateReview = (e: React.FormEvent) => {
    e.preventDefault();
    const rec: GenericRecord = {
      id: uid("rev"),
      memberName: rName.trim() || "Anonymous",
      stars: rStars,
      comment: rComment.trim(),
      date: today,
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, reviews: [rec, ...reviews] } },
      `Logged ${rStars}-star feedback from ${String(rec.memberName)}`,
    );
    setReviewOpen(false);
    setRName("");
    setRComment("");
    onToast("Feedback saved privately.", "ok");
  };

  const googleUrl = safeHttpUrl(state.settings.googleReviewUrl);

  const copyReviewLink = () => {
    const url = `${window.location.origin}/review`;
    navigator.clipboard?.writeText(url);
    onToast("Review Router link copied.", "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)]">
          Leaderboard and challenges appear on members&apos; QR link — it keeps them coming back.
        </p>
        <Button variant="primary" onClick={() => setChallengeOpen(true)}>
          <Trophy className="h-4 w-4" />
          New challenge
        </Button>
      </div>

      {/* 3 Leaderboard Cards matching screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card padding="p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Most consistent (30 days)</h3>
          {consistent.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No data yet</p>
          ) : (
            <div className="space-y-2">
              {consistent.map((r, i) => (
                <div key={r.name} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">#{i + 1} {r.name}</span>
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">{r.count} visits</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Weight loss (30 days)</h3>
          {weightLoss.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No data yet</p>
          ) : (
            <div className="space-y-2">
              {weightLoss.map((r, i) => (
                <div key={r.name} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">#{i + 1} {r.name}</span>
                  <span className="font-mono-num font-semibold text-[#16A34A]">−{r.value}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card padding="p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Top referrers</h3>
          {referrers.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No data yet</p>
          ) : (
            <div className="space-y-2">
              {referrers.map((r, i) => (
                <div key={r.name} className="flex items-center justify-between text-sm">
                  <span className="text-[var(--text-secondary)]">#{i + 1} {r.name}</span>
                  <span className="font-mono-num font-semibold text-[var(--text-primary)]">{r.count}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Active Challenges */}
      {challenges.length > 0 ? (
        <Card padding="p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3">Active challenges</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {challenges.map((c) => (
              <div key={c.id} className="neu-inset p-3.5 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm text-[var(--text-primary)]">{String(c.title || "")}</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">{String(c.goal || "")}</div>
                  {c.reward ? <div className="text-[11px] text-[#D97706] mt-1">Reward: {String(c.reward)}</div> : null}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSaveState({ ...state, records: { ...state.records, challenges: challenges.filter((x) => x.id !== c.id) } })
                  }
                  className="text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Review Router card matching screenshot */}
      <Card padding="p-5" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">Google Review Router</h3>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Happy members (4–5 stars) go straight to your Google review page. 1–3 star feedback comes only here, so you can fix it privately.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={copyReviewLink}>
              <Copy className="h-3.5 w-3.5" /> Copy /review link
            </Button>
            <a
              href="/review"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border border-[var(--border-divider)] text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Preview /review
            </a>
            <Button variant="secondary" size="sm" onClick={() => setReviewOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Log feedback
            </Button>
            {googleUrl ? (
              <a
                href={googleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium bg-[#16A34A] text-white"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Google Review Page
              </a>
            ) : (
              <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                Add Google link
              </Button>
            )}
          </div>
        </div>

        {reviews.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No private feedback logged yet from the counter QR.</p>
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {reviews.map((rev) => (
              <div key={rev.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-sm text-[var(--text-primary)]">{String(rev.memberName || "Member")}</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: Number(rev.stars || 3) }).map((_, i) => (
                        <Star key={i} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </span>
                    {rev.source ? (
                      <span className="text-[10px] font-medium text-[var(--text-muted)]">· {String(rev.source)}</span>
                    ) : null}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{String(rev.comment || "")}</p>
                  {rev.phone ? (
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Contact: {String(rev.phone)}</p>
                  ) : null}
                </div>
                <span className="text-[11px] text-[var(--text-muted)] shrink-0">{String(rev.date || "")}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal open={challengeOpen} title="New challenge" onClose={() => setChallengeOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAddChallenge} className="space-y-4">
          <div>
            <FieldLabel htmlFor="ch-t">Challenge Title</FieldLabel>
            <Input id="ch-t" required value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="30-Day Consistency Challenge" />
          </div>
          <div>
            <FieldLabel htmlFor="ch-g">Goal</FieldLabel>
            <Input id="ch-g" required value={cGoal} onChange={(e) => setCGoal(e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="ch-r">Reward</FieldLabel>
            <Input id="ch-r" value={cReward} onChange={(e) => setCReward(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setChallengeOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Create Challenge</Button>
          </div>
        </form>
      </Modal>

      <Modal open={reviewOpen} title="Log private feedback" onClose={() => setReviewOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleLogPrivateReview} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rv-n">Member Name</FieldLabel>
            <Input id="rv-n" value={rName} onChange={(e) => setRName(e.target.value)} placeholder="Optional" />
          </div>
          <div>
            <FieldLabel htmlFor="rv-s">Rating (1–3 private)</FieldLabel>
            <select
              id="rv-s"
              value={rStars}
              onChange={(e) => setRStars(Number(e.target.value))}
              className="w-full h-10 rounded-xl border border-[var(--border-subtle)] bg-transparent px-3 text-sm text-[var(--text-primary)]"
            >
              <option value={1}>1 Star</option>
              <option value={2}>2 Stars</option>
              <option value={3}>3 Stars</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="rv-c">Feedback</FieldLabel>
            <Textarea id="rv-c" required value={rComment} onChange={(e) => setRComment(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Feedback</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
