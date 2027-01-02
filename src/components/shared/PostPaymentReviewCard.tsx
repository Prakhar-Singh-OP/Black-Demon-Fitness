import React, { useEffect, useId, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CheckCircle2, Download, ExternalLink, IdCard, Lock, RotateCcw, Send, X } from "lucide-react";
import FoldSend from "@/src/components/ui/FoldSend";
import PeekRating from "@/src/components/ui/PeekRating";
import { Button, FieldLabel, Input, Textarea } from "@/src/components/ui/Primitives";
import { apiRequest } from "@/src/lib/api";
import { safeHttpUrl } from "@/src/lib/format";

export type ReviewPromptTrigger = "payment" | "renewal";

interface ReviewResponse {
  ok: boolean;
  routedTo: "google" | "private";
  googleReviewUrl?: string;
  message?: string;
}

const RATING_COPY: Record<number, { title: string; subtitle: string }> = {
  1: {
    title: "We're sorry to hear that",
    subtitle: "Tell us what went wrong so our team can fix it right away.",
  },
  2: {
    title: "We can do better",
    subtitle: "Share what disappointed you — this goes privately to management.",
  },
  3: {
    title: "Thanks for the honest rating",
    subtitle: "What would turn your next visit into a 5-star experience?",
  },
  4: {
    title: "Glad you're enjoying it",
    subtitle: "A quick Google review helps more lifters discover us.",
  },
  5: {
    title: "Awesome — thank you!",
    subtitle: "Mind sharing a quick Google review? It means a lot to our team.",
  },
};

export interface PostPaymentReviewCardProps {
  open: boolean;
  trigger: ReviewPromptTrigger;
  contextLabel?: string;
  gymName: string;
  googleReviewUrl?: string;
  defaultMemberName?: string;
  defaultPhone?: string;
  onClose: () => void;
  onSubmitted?: () => void;
  onViewMembershipCard?: () => void;
  onDownloadMembershipCard?: () => void;
}

export function PostPaymentReviewCard({
  open,
  trigger,
  contextLabel,
  gymName,
  googleReviewUrl,
  defaultMemberName = "",
  defaultPhone = "",
  onClose,
  onSubmitted,
  onViewMembershipCard,
  onDownloadMembershipCard,
}: PostPaymentReviewCardProps) {
  const titleId = useId();
  const commentId = useId();
  const nameId = useId();
  const phoneId = useId();

  const [stars, setStars] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [routingGoogle, setRoutingGoogle] = useState(false);
  const [resolvedGoogleUrl, setResolvedGoogleUrl] = useState("");
  const [googleReady, setGoogleReady] = useState(false);

  const [comment, setComment] = useState("");
  const [includeDetails, setIncludeDetails] = useState(false);
  const [memberName, setMemberName] = useState(defaultMemberName);
  const [phone, setPhone] = useState(defaultPhone);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [privateDone, setPrivateDone] = useState(false);
  const [googleReviewOpened, setGoogleReviewOpened] = useState(false);
  const [error, setError] = useState("");

  // Reset form state cleanly every time the prompt opens
  useEffect(() => {
    if (!open) return;
    setStars(0);
    setHovered(0);
    setRoutingGoogle(false);
    setResolvedGoogleUrl("");
    setGoogleReady(false);
    setComment("");
    setIncludeDetails(false);
    setMemberName(defaultMemberName);
    setPhone(defaultPhone);
    setConsentAccepted(false);
    setSubmitting(false);
    setPrivateDone(false);
    setGoogleReviewOpened(false);
    setError("");
  }, [open, trigger, contextLabel, defaultMemberName, defaultPhone]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const resetRating = () => {
    setStars(0);
    setHovered(0);
    setRoutingGoogle(false);
    setResolvedGoogleUrl("");
    setGoogleReady(false);
    setPrivateDone(false);
    setGoogleReviewOpened(false);
    setError("");
  };

  const handleSelectStar = async (value: number) => {
    setStars(value);
    setError("");
    setPrivateDone(false);
    setGoogleReady(false);
    setGoogleReviewOpened(false);

    if (value <= 3) {
      setResolvedGoogleUrl("");
      setRoutingGoogle(false);
      return;
    }

    setRoutingGoogle(true);
    try {
      const res = await apiRequest<ReviewResponse>("/api/public/review", {
        method: "POST",
        body: { stars: value, source: "Member Portal" },
      });
      setResolvedGoogleUrl(safeHttpUrl(res.googleReviewUrl || googleReviewUrl));
      setGoogleReady(true);
    } catch {
      setResolvedGoogleUrl(safeHttpUrl(googleReviewUrl));
      setGoogleReady(true);
    } finally {
      setRoutingGoogle(false);
    }
  };

  const sendPrivateFeedback = async () => {
    setError("");
    const trimmed = comment.trim();
    const safeName = includeDetails ? memberName.trim() : "";
    const safePhone = includeDetails ? phone.trim() : "";
    const hasPersonalInfo = Boolean(
      (safeName && safeName.toLowerCase() !== "anonymous") || safePhone,
    );

    if (trimmed.length < 3) {
      const msg = "Please share a few words so we can improve.";
      setError(msg);
      throw new Error(msg);
    }
    if (hasPersonalInfo && !consentAccepted) {
      const msg = "Please accept the privacy notice to share your name or phone number.";
      setError(msg);
      throw new Error(msg);
    }

    setSubmitting(true);
    try {
      await apiRequest<ReviewResponse>("/api/public/review", {
        method: "POST",
        body: {
          stars,
          source: "Member Portal",
          comment: trimmed,
          memberName: safeName,
          phone: safePhone,
          consentAccepted: hasPersonalInfo ? true : undefined,
        },
      });
      onSubmitted?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send feedback right now. Please try again.",
      );
      throw err;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await sendPrivateFeedback();
      setPrivateDone(true);
    } catch {
      // Inline validation or API error already shown.
    }
  };

  const activeStar = hovered || stars;
  const copy = activeStar ? RATING_COPY[activeStar] : null;
  const heading =
    trigger === "renewal"
      ? "Renewal request sent"
      : "Payment confirmed";
  const kicker = contextLabel
    ? `${gymName} · ${contextLabel}`
    : gymName;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {open ? (
          <motion.div
            key="review-prompt-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.div
              key="review-prompt-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={{ opacity: 0, y: 28, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-elevated,var(--bg-surface))] text-[var(--text-primary)] shadow-2xl p-6 sm:p-7 max-h-[92vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={onClose}
                aria-label="Close review prompt"
                className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Header */}
              <div className="pr-10">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#E32636]">
                  {kicker}
                </p>
                <h2
                  id={titleId}
                  className="mt-1 font-display text-3xl font-bold uppercase leading-none text-[var(--text-primary)]"
                >
                  {privateDone ? "Thank you" : heading}
                </h2>
                {!privateDone ? (
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    How has your experience at {gymName} been so far? Tap a star to let us know.
                  </p>
                ) : null}
              </div>

              {/* Animated Star Picker */}
              {!privateDone ? (
                <div className="mt-6">
                  <div className="flex items-center justify-center pt-5 pb-1">
                    <PeekRating
                      value={stars}
                      count={5}
                      shape="star"
                      labels={["Poor", "Fair", "Good", "Great", "Superb"]}
                      activeColor="#ffb627"
                      idleColor="var(--text-muted)"
                      tipColor="#202023"
                      tipTextColor="#f5f5f5"
                      size={34}
                      lift={7}
                      magnify={1.15}
                      riseDuration={320}
                      popScale={1.3}
                      showTip
                      allowClear
                      ariaLabel="Rate your gym experience from 1 to 5 stars"
                      onPreview={(val) => setHovered(val ?? 0)}
                      onChange={(next) => {
                        if (next === 0) resetRating();
                        else void handleSelectStar(next);
                      }}
                    />
                  </div>

                  <div className="mt-3 min-h-[42px] text-center">
                    {copy ? (
                      <>
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          {copy.title}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {copy.subtitle}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)]">
                        1 = Needs work &middot; 5 = Loved it
                      </p>
                    )}
                  </div>
                </div>
              ) : null}

              <AnimatePresence mode="wait">
                {/* 4–5 Stars: Direct Google Review Handoff */}
                {stars >= 4 && !privateDone ? (
                  <motion.div
                    key="portal-review-google"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="mt-5 pt-5 border-t border-[var(--border-divider,var(--border-subtle))] text-center space-y-4"
                  >
                    <CheckCircle2 className="h-9 w-9 text-[#16A34A] mx-auto" />
                    {routingGoogle ? (
                      <p className="text-sm text-[var(--text-secondary)]">
                        Preparing your Google Review link…
                      </p>
                    ) : googleReady && resolvedGoogleUrl ? (
                      googleReviewOpened && (onViewMembershipCard || onDownloadMembershipCard) ? (
                        <div className="space-y-3">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            Thank you for supporting {gymName}!
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            Your official membership pass is ready.
                          </p>
                          <div className="flex flex-col gap-2 pt-1">
                            {onViewMembershipCard ? (
                              <Button
                                variant="primary"
                                type="button"
                                onClick={onViewMembershipCard}
                                className="w-full min-h-[44px]"
                              >
                                <IdCard className="h-4 w-4" />
                                View Membership Card
                              </Button>
                            ) : null}
                            {onDownloadMembershipCard ? (
                              <Button
                                variant="secondary"
                                type="button"
                                onClick={onDownloadMembershipCard}
                                className="w-full min-h-[44px]"
                              >
                                <Download className="h-4 w-4" />
                                Download Membership Card
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <a
                            href={resolvedGoogleUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              if (onViewMembershipCard || onDownloadMembershipCard) {
                                setGoogleReviewOpened(true);
                                onSubmitted?.();
                              } else {
                                onClose();
                              }
                            }}
                            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#E32636] hover:bg-[#c81e2d] text-white keep-white text-sm font-semibold transition-colors"
                          >
                            <ExternalLink className="h-4 w-4" />
                            Review us on Google
                          </a>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            Opens Google Reviews in a new tab.
                          </p>
                        </div>
                      )
                    ) : (
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            Thank you for rating us {stars} stars!
                          </p>
                          <p className="text-xs text-[var(--text-secondary)]">
                            We appreciate your support and look forward to seeing you on the gym floor.
                          </p>
                        </div>
                        {onViewMembershipCard || onDownloadMembershipCard ? (
                          <div className="flex flex-col gap-2 pt-1">
                            {onViewMembershipCard ? (
                              <Button
                                variant="primary"
                                type="button"
                                onClick={onViewMembershipCard}
                                className="w-full min-h-[44px]"
                              >
                                <IdCard className="h-4 w-4" />
                                View Membership Card
                              </Button>
                            ) : null}
                            {onDownloadMembershipCard ? (
                              <Button
                                variant="secondary"
                                type="button"
                                onClick={onDownloadMembershipCard}
                                className="w-full min-h-[44px]"
                              >
                                <Download className="h-4 w-4" />
                                Download Membership Card
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-4 pt-1">
                      <button
                        type="button"
                        onClick={resetRating}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Change rating
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex items-center min-h-[40px] px-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </motion.div>
                ) : null}

                {/* 1–3 Stars: Private Feedback Form */}
                {stars >= 1 && stars <= 3 && !privateDone ? (
                  <motion.form
                    key="portal-review-private"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    onSubmit={handleSubmitForm}
                    className="mt-5 pt-5 border-t border-[var(--border-divider,var(--border-subtle))] space-y-4"
                  >
                    <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <Lock className="h-3.5 w-3.5 text-[#E32636] shrink-0" />
                      <span>Private message sent directly to gym management.</span>
                    </div>

                    {error ? (
                      <div className="rounded-xl border border-[#E32636]/40 bg-[#E32636]/10 px-3.5 py-2.5 text-xs text-[#E32636]">
                        {error}
                      </div>
                    ) : null}

                    <div>
                      <FieldLabel htmlFor={commentId}>What can we improve?</FieldLabel>
                      <Textarea
                        id={commentId}
                        required
                        minLength={3}
                        maxLength={1000}
                        rows={3}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Billing, equipment, cleanliness, timings, coaching…"
                      />
                    </div>

                    <div className="space-y-3">
                      <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={includeDetails}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIncludeDetails(checked);
                            if (!checked) setConsentAccepted(false);
                          }}
                          className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
                        />
                        <span>Share my name &amp; phone so the gym can follow up (otherwise sent anonymously).</span>
                      </label>

                      {includeDetails ? (
                        <div className="space-y-3 pl-6">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <FieldLabel htmlFor={nameId} hint="Optional">Name</FieldLabel>
                              <Input
                                id={nameId}
                                maxLength={80}
                                value={memberName}
                                onChange={(e) => setMemberName(e.target.value)}
                                placeholder="Your name"
                              />
                            </div>
                            <div>
                              <FieldLabel htmlFor={phoneId} hint="Optional">Phone</FieldLabel>
                              <Input
                                id={phoneId}
                                maxLength={24}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="WhatsApp or phone"
                              />
                            </div>
                          </div>

                          {(memberName.trim() && memberName.trim().toLowerCase() !== "anonymous") || phone.trim() ? (
                            <label className="flex items-start gap-2.5 text-[11px] leading-relaxed text-[var(--text-muted)] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={consentAccepted}
                                onChange={(e) => setConsentAccepted(e.target.checked)}
                                required
                                className="mt-0.5 h-4 w-4 accent-[#E32636] shrink-0"
                              />
                              <span>
                                I consent to sharing my name and phone privately with {gymName} to follow up on this feedback.
                              </span>
                            </label>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
                      <div className="w-full sm:flex-1 flex justify-center sm:justify-start">
                        <FoldSend
                          type="submit"
                          onSend={sendPrivateFeedback}
                          onSuccess={() => {
                            window.setTimeout(() => setPrivateDone(true), 600);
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
                          width={232}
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
                        onClick={onClose}
                        className="w-full sm:w-auto min-h-[44px]"
                      >
                        Maybe later
                      </Button>
                    </div>
                  </motion.form>
                ) : null}

                {/* Private feedback confirmation */}
                {privateDone ? (
                  <motion.div
                    key="portal-review-done"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="mt-6 pt-5 border-t border-[var(--border-divider,var(--border-subtle))] text-center space-y-4"
                  >
                    <CheckCircle2 className="h-10 w-10 text-[#16A34A] mx-auto" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Feedback sent privately
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Our team received your note and will work on making your next workout better.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {onViewMembershipCard ? (
                        <Button variant="primary" onClick={onViewMembershipCard} className="w-full min-h-[44px]">
                          <IdCard className="h-4 w-4" />
                          View Membership Card
                        </Button>
                      ) : null}
                      {onDownloadMembershipCard ? (
                        <Button variant="secondary" onClick={onDownloadMembershipCard} className="w-full min-h-[44px]">
                          <Download className="h-4 w-4" />
                          Download Membership Card
                        </Button>
                      ) : null}
                      <Button variant={onViewMembershipCard ? "ghost" : "primary"} onClick={onClose} className="w-full min-h-[44px]">
                        Done
                      </Button>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              {/* Idle footer action */}
              {stars === 0 && !privateDone ? (
                <div className="mt-5 pt-4 border-t border-[var(--border-divider,var(--border-subtle))] flex justify-center">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[40px] px-4 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Maybe later
                  </button>
                </div>
              ) : null}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default PostPaymentReviewCard;
