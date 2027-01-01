import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ExternalLink, Lock, RotateCcw, Send } from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import PeekRating from "@/src/components/ui/PeekRating";
import { Button, Card, FieldLabel, Input, Textarea } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { safeHttpUrl } from "@/src/lib/format";
import type { PublicRoute } from "@/src/types";

interface ReviewGymInfo {
  gymName: string;
  logo?: string;
  googleReviewUrl?: string;
}

interface ReviewResponse {
  ok: boolean;
  routedTo: "google" | "private";
  googleReviewUrl?: string;
  message?: string;
}

const DEFAULT_LOGO = DEFAULT_LOGO_URL;

const RATING_LABELS: Record<number, { title: string; subtitle: string }> = {
  1: { title: "We're sorry to hear that", subtitle: "Tell us what went wrong so our owner can fix it right away." },
  2: { title: "We can do better", subtitle: "Share what disappointed you — this goes privately to management." },
  3: { title: "Thanks for the honest rating", subtitle: "How can we turn your next visit into a 5-star experience?" },
  4: { title: "Glad you enjoyed it!", subtitle: "Your review helps other lifters find our gym." },
  5: { title: "Awesome! Thank you!", subtitle: "Mind sharing a quick Google review? It means the world to us." },
};

function safeLogoSrc(raw?: string): string {
  if (!raw) return DEFAULT_LOGO;
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return trimmed;
  return DEFAULT_LOGO;
}

export function ReviewRouterPage({ onNavigate }: { onNavigate: (route: PublicRoute) => void }) {
  const [info, setInfo] = useState<ReviewGymInfo>({ gymName: "Black Demon Fitness" });
  const [stars, setStars] = useState<number>(0);
  const [hovered, setHovered] = useState<number>(0);

  const [memberName, setMemberName] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [routingGoogle, setRoutingGoogle] = useState(false);
  const [googleUrl, setGoogleUrl] = useState("");
  const [googleDone, setGoogleDone] = useState(false);
  const [autoRedirecting, setAutoRedirecting] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [privateDone, setPrivateDone] = useState(false);
  const [error, setError] = useState("");

  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<ReviewGymInfo>("/api/public/join-info")
      .then((res) => {
        if (!active) return;
        setInfo({
          gymName: res.gymName || "Black Demon Fitness",
          logo: res.logo,
          googleReviewUrl: safeHttpUrl(res.googleReviewUrl),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
    setAutoRedirecting(false);
  };

  const resetAll = () => {
    clearRedirectTimer();
    setStars(0);
    setHovered(0);
    setMemberName("");
    setPhone("");
    setComment("");
    setConsentAccepted(false);
    setRoutingGoogle(false);
    setGoogleUrl("");
    setGoogleDone(false);
    setPrivateDone(false);
    setError("");
  };

  const handleSelectStar = async (value: number) => {
    clearRedirectTimer();
    setStars(value);
    setError("");
    setPrivateDone(false);
    setGoogleDone(false);

    if (value <= 3) {
      setGoogleUrl("");
      setRoutingGoogle(false);
      return;
    }

    setRoutingGoogle(true);
    try {
      const res = await apiRequest<ReviewResponse>("/api/public/review", {
        method: "POST",
        body: { stars: value },
      });
      const safeUrl = safeHttpUrl(res.googleReviewUrl || info.googleReviewUrl);
      setGoogleUrl(safeUrl);
      setGoogleDone(true);

      // Redirect automatically on real mobile browsers; stay put inside embedded preview iframes
      let inIframe = false;
      try {
        inIframe = window.self !== window.top;
      } catch {
        inIframe = true;
      }
      if (safeUrl && !inIframe) {
        setAutoRedirecting(true);
        redirectTimerRef.current = window.setTimeout(() => {
          window.location.assign(safeUrl);
        }, 1200);
      }
    } catch {
      const fallbackUrl = safeHttpUrl(info.googleReviewUrl);
      setGoogleUrl(fallbackUrl);
      setGoogleDone(true);
    } finally {
      setRoutingGoogle(false);
    }
  };

  const sendPrivateFeedback = async () => {
    setError("");
    const trimmed = comment.trim();
    const hasPersonalInfo = Boolean(
      (memberName.trim() && memberName.trim().toLowerCase() !== "anonymous") || phone.trim(),
    );
    if (trimmed.length < 3) {
      const msg = "Please share a few words so we can improve.";
      setError(msg);
      throw new Error(msg);
    }
    if (hasPersonalInfo && !consentAccepted) {
      const msg = "Please accept the privacy notice when sharing your name or phone number.";
      setError(msg);
      throw new Error(msg);
    }
    setSubmitting(true);
    try {
      await apiRequest<ReviewResponse>("/api/public/review", {
        method: "POST",
        body: {
          stars,
          memberName: memberName.trim(),
          phone: phone.trim(),
          comment: trimmed,
          consentAccepted: hasPersonalInfo ? true : undefined,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send feedback right now. Please try again.");
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPrivate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await sendPrivateFeedback();
      setPrivateDone(true);
    } catch {
      // Error message already displayed inline.
    }
  };

  const activeStar = hovered || stars;
  const label = activeStar ? RATING_LABELS[activeStar] : null;
  const logoSrc = safeLogoSrc(info.logo);

  return (
    <section className="px-4 py-10 sm:py-16 min-h-[calc(100vh-140px)] flex items-center justify-center">
      <div className="w-full max-w-lg">
        <Card padding="p-6 sm:p-8" className="bg-[#111111] border border-white/10 text-white shadow-2xl">
          {/* Brand header */}
          <div className="flex flex-col items-center text-center">
            <div className="h-16 w-16 rounded-2xl bg-black border border-white/10 p-2 flex items-center justify-center overflow-hidden shadow-lg">
              <img
                src={logoSrc}
                alt={info.gymName}
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-4 text-xs uppercase tracking-[0.2em] text-[#E32636] font-semibold">
              {info.gymName}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white">
              How was your workout today?
            </h1>
            <p className="mt-2 text-sm text-white/65 max-w-sm">
              Tap a star to rate your experience. It only takes a few seconds.
            </p>
          </div>

          {/* Interactive Star Picker */}
          {!privateDone ? (
            <div className="mt-8">
              <div className="flex items-center justify-center pt-5 pb-1">
                <PeekRating
                  value={stars}
                  count={5}
                  shape="star"
                  labels={["Poor", "Fair", "Good", "Great", "Superb"]}
                  activeColor="#ffb627"
                  idleColor="#52525b"
                  tipColor="#202023"
                  tipTextColor="#f5f5f5"
                  size={32}
                  lift={7}
                  magnify={1.15}
                  riseDuration={320}
                  popScale={1.3}
                  showTip
                  allowClear
                  ariaLabel="Rate your workout from 1 to 5 stars"
                  onPreview={(val) => setHovered(val ?? 0)}
                  onChange={(next) => {
                    if (next === 0) {
                      clearRedirectTimer();
                      setStars(0);
                      setGoogleDone(false);
                      setGoogleUrl("");
                      setRoutingGoogle(false);
                      setPrivateDone(false);
                      setError("");
                    } else {
                      void handleSelectStar(next);
                    }
                  }}
                />
              </div>

              <div className="mt-4 min-h-[44px] text-center">
                {label ? (
                  <>
                    <p className="text-base font-semibold text-white">{label.title}</p>
                    <p className="text-xs text-white/60 mt-1">{label.subtitle}</p>
                  </>
                ) : (
                  <p className="text-xs text-white/45">1 = Needs work &middot; 5 = Loved it</p>
                )}
              </div>
            </div>
          ) : null}

          <AnimatePresence mode="wait">
            {/* 4–5 Stars: Google Review handoff */}
            {stars >= 4 && !privateDone ? (
              <motion.div
                key="google-route"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="mt-6 rounded-2xl border border-[#16A34A]/35 bg-[#16A34A]/10 p-5 text-center space-y-4"
              >
                <CheckCircle2 className="h-9 w-9 text-[#22C55E] mx-auto" />
                {routingGoogle ? (
                  <p className="text-sm text-white/80">Preparing your review page…</p>
                ) : googleDone && googleUrl ? (
                  <>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-white">
                        {autoRedirecting ? "Redirecting you to Google Reviews…" : "Ready to post on Google"}
                      </p>
                      <p className="text-xs text-white/65">
                        Tap below if the page doesn&apos;t open automatically.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                      <a
                        href={googleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={clearRedirectTimer}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
                      >
                        <ExternalLink className="h-4 w-4" />
                        Write a Google Review
                      </a>
                      {autoRedirecting ? (
                        <Button variant="ghost" size="sm" onClick={clearRedirectTimer}>
                          Stay here
                        </Button>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-white">
                      Thank you for rating us {stars} stars!
                    </p>
                    <p className="text-xs text-white/65">
                      We appreciate your support and look forward to seeing you on the floor.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1.5 text-xs text-white/50 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Change rating
                </button>
              </motion.div>
            ) : null}

            {/* 1–3 Stars: Private feedback form */}
            {stars >= 1 && stars <= 3 && !privateDone ? (
              <motion.form
                key="private-form"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmitPrivate}
                className="mt-6 space-y-4 border-t border-white/10 pt-6"
              >
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Lock className="h-3.5 w-3.5 text-[#E32636] shrink-0" />
                  <span>Private message — sent directly to the gym owner, never posted publicly.</span>
                </div>

                {error ? (
                  <div className="rounded-xl border border-[#E32636]/40 bg-[#E32636]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
                    {error}
                  </div>
                ) : null}

                <div>
                  <FieldLabel htmlFor="rv-pub-comment">What can we do better?</FieldLabel>
                  <Textarea
                    id="rv-pub-comment"
                    required
                    minLength={3}
                    maxLength={1000}
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Equipment, cleanliness, staff, music, timings…"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="rv-pub-name" hint="Optional">Your Name</FieldLabel>
                    <Input
                      id="rv-pub-name"
                      maxLength={80}
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                      placeholder="Leave blank to stay anonymous"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="rv-pub-phone" hint="Optional">Phone / WhatsApp</FieldLabel>
                    <Input
                      id="rv-pub-phone"
                      maxLength={24}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="If you'd like a reply"
                    />
                  </div>
                </div>

                {(memberName.trim() && memberName.trim().toLowerCase() !== "anonymous") || phone.trim() ? (
                  <label className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] text-white/70 cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      required
                      className="mt-0.5 h-3.5 w-3.5 accent-[#E32636] shrink-0"
                    />
                    <span>
                      I consent to sharing my name/phone privately with the gym owner to follow up on this feedback (
                      <button
                        type="button"
                        onClick={() => onNavigate("/privacy")}
                        className="underline text-white hover:text-[#E32636] cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      ).
                    </span>
                  </label>
                ) : null}

                <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                  <div className="w-full sm:flex-1 flex justify-center sm:justify-start">
                    <FoldSend
                      type="submit"
                      onSend={sendPrivateFeedback}
                      onSuccess={() => {
                        window.setTimeout(() => setPrivateDone(true), 650);
                      }}
                      disabled={submitting}
                      icon={<Send className="h-4 w-4" />}
                      label="Send Private Feedback"
                      pendingLabel="Sending"
                      successLabel="Sent"
                      retryLabel="Try again"
                      background="#E32636"
                      color="#fafafa"
                      successColor="#8cd8b6"
                      errorColor="#fde047"
                      width={240}
                      height={44}
                      radius={12}
                      foldDuration={480}
                      flightDuration={570}
                      resetDelay={1700}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={resetAll}
                    className="w-full sm:w-auto h-11"
                  >
                    Cancel
                  </Button>
                </div>
              </motion.form>
            ) : null}

            {/* Private feedback confirmation */}
            {privateDone ? (
              <motion.div
                key="private-done"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-6 text-center space-y-4"
              >
                <CheckCircle2 className="h-10 w-10 text-[#22C55E] mx-auto" />
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-white">Thank you for letting us know</h2>
                  <p className="text-sm text-white/65">
                    Your feedback was sent privately to the gym owner so we can make your next workout better.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <Button variant="secondary" size="sm" onClick={() => onNavigate("/")}>
                    Back to Home
                  </Button>
                  <Button variant="ghost" size="sm" onClick={resetAll}>
                    Rate again
                  </Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </Card>
      </div>
    </section>
  );
}
