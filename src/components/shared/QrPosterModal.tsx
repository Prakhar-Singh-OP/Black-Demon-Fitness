import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Download, ImageDown, Printer, Star, X } from "lucide-react";
import { Button, FieldLabel, Input } from "@/src/components/ui/Primitives";
import { DEFAULT_LOGO_URL } from "@/src/lib/brand";
import { renderStyledPosterBlob, type PosterSize, type PosterTheme } from "@/src/components/shared/qrPosterCanvas";

export interface QrPosterConfig {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  path: string;
  steps?: [string, string, string];
  showStars?: boolean;
}

const DEFAULT_LOGO = DEFAULT_LOGO_URL;

function safeLogoSrc(raw?: string): string {
  if (!raw) return DEFAULT_LOGO;
  const trimmed = raw.trim();
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/")) return trimmed;
  return DEFAULT_LOGO;
}

export function QrPosterModal({
  poster,
  gymName,
  logo,
  timings,
  phone,
  onClose,
  onToast,
}: {
  poster: QrPosterConfig | null;
  gymName: string;
  logo?: string;
  timings?: string;
  phone?: string;
  onClose: () => void;
  onToast?: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const [theme, setTheme] = useState<PosterTheme>("classic");
  const [size, setSize] = useState<PosterSize>("a4");
  const [headline, setHeadline] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [showLogo, setShowLogo] = useState(true);
  const [showUrl, setShowUrl] = useState(true);
  const [showTimings, setShowTimings] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloadingPoster, setDownloadingPoster] = useState(false);

  useEffect(() => {
    if (!poster) return;
    setHeadline(poster.title);
    setSubtitle(poster.subtitle);
    setCopied(false);
  }, [poster]);

  useEffect(() => {
    if (!poster) return;
    document.body.classList.add("qr-poster-open");
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.classList.remove("qr-poster-open");
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [poster, onClose]);

  if (!poster) return null;

  const origin = window.location.origin;
  const fullUrl = `${origin}${poster.path}`;
  const qrSrc = `/api/public/qr.svg?path=${encodeURIComponent(poster.path)}`;
  const resolvedGymName = gymName || "Black Demon Fitness";
  const resolvedLogo = safeLogoSrc(logo);
  const initials = resolvedGymName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const steps = poster.steps || ["Open Camera", "Point at QR", "Tap the Link"];

  const handlePrint = () => {
    document.body.classList.add("printing-qr-poster");
    const cleanup = () => {
      document.body.classList.remove("printing-qr-poster");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.setTimeout(() => {
      window.print();
      // Fallback cleanup in case browser doesn't fire afterprint (e.g., cancelled dialog in some mobile webviews)
      window.setTimeout(cleanup, 1500);
    }, 60);
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(fullUrl);
    setCopied(true);
    onToast?.(`${poster.title} link copied.`, "ok");
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadSvg = async () => {
    try {
      const res = await fetch(qrSrc);
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = poster.id.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
      a.href = url;
      a.download = `${slug}-qr.svg`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast?.("QR SVG downloaded.", "ok");
    } catch {
      onToast?.("Could not download QR right now.", "err");
    }
  };

  const handleDownloadPoster = async () => {
    setDownloadingPoster(true);
    try {
      const blob = await renderStyledPosterBlob({
        poster,
        theme,
        size,
        gymName: resolvedGymName,
        logoSrc: resolvedLogo,
        initials,
        headline: headline || poster.title,
        subtitle: subtitle || poster.subtitle,
        fullUrl,
        qrSrc,
        steps,
        timings,
        phone,
        showLogo,
        showUrl,
        showTimings,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = poster.id.replace(/[^a-z0-9-]+/gi, "-").toLowerCase();
      a.href = url;
      a.download = `${slug}-${theme}-${size}-poster.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast?.("Styled poster downloaded as PNG.", "ok");
    } catch {
      onToast?.("Could not generate poster image right now.", "err");
    } finally {
      setDownloadingPoster(false);
    }
  };

  const sizeClasses: Record<PosterSize, string> = {
    a4: "max-w-[520px] min-h-[700px] sm:min-h-[720px] p-8 sm:p-10",
    a5: "max-w-[440px] min-h-[580px] p-7 sm:p-8",
    square: "max-w-[480px] aspect-square p-7 sm:p-8",
  };

  const themeSurface: Record<PosterTheme, string> = {
    classic: "bg-white text-[#090909] border-2 border-[#090909]/10",
    dark: "bg-[#090909] text-white border-2 border-[#E32636]/70",
    crimson: "bg-white text-[#090909] border-[6px] border-[#E32636]",
  };

  const mutedText = theme === "dark" ? "text-white/65" : "text-[#475569]";
  const subtleBorder = theme === "dark" ? "border-white/15" : "border-[#E2E8F0]";
  const stepBg = theme === "dark" ? "bg-white/[0.06] border-white/10" : "bg-[#F8FAFC] border-[#E2E8F0]";

  const content = (
    <div
      id="qr-poster-print-portal"
      className="fixed inset-0 z-[80] flex flex-col lg:flex-row bg-black/80 backdrop-blur-sm overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Printable poster preview for ${poster.title}`}
    >
      {/* Left/Top Control Panel (hidden during print) */}
      <aside className="no-print w-full lg:w-80 xl:w-96 shrink-0 bg-[#111111] text-white border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col max-h-[42vh] lg:max-h-full">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#E32636]">
              Printable QR Poster
            </p>
            <h2 className="text-base font-bold truncate">{poster.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close poster preview"
            className="h-9 w-9 rounded-xl bg-white/5 hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Style Picker */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/60 mb-2">
              Poster Style
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "classic", label: "White", swatch: "bg-white border-slate-300" },
                  { id: "dark", label: "Dark", swatch: "bg-[#090909] border-[#E32636]" },
                  { id: "crimson", label: "Crimson", swatch: "bg-[#E32636] border-[#E32636]" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTheme(opt.id)}
                  className={`rounded-xl border px-2.5 py-2.5 text-xs font-medium flex flex-col items-center gap-1.5 cursor-pointer transition-colors ${
                    theme === opt.id
                      ? "border-[#E32636] bg-[#E32636]/15 text-white"
                      : "border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08]"
                  }`}
                >
                  <span className={`h-4 w-8 rounded border ${opt.swatch}`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paper Size */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-white/60 mb-2">
              Layout Format
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "a4", label: "A4 Poster" },
                  { id: "a5", label: "A5 Standee" },
                  { id: "square", label: "Square" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSize(opt.id)}
                  className={`rounded-xl border px-2 py-2 text-xs font-medium cursor-pointer transition-colors ${
                    size === opt.id
                      ? "border-[#E32636] bg-[#E32636]/15 text-white"
                      : "border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Editable Text */}
          <div className="space-y-3">
            <div>
              <FieldLabel htmlFor="poster-headline">Headline</FieldLabel>
              <Input
                id="poster-headline"
                maxLength={60}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="bg-white/5 border-white/15 text-white"
              />
            </div>
            <div>
              <FieldLabel htmlFor="poster-subtitle">Scan Instructions</FieldLabel>
              <Input
                id="poster-subtitle"
                maxLength={140}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="bg-white/5 border-white/15 text-white"
              />
            </div>
          </div>

          {/* Display Toggles */}
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2.5 cursor-pointer text-white/80">
              <input
                type="checkbox"
                checked={showLogo}
                onChange={(e) => setShowLogo(e.target.checked)}
                className="h-4 w-4 accent-[#E32636]"
              />
              Show gym logo &amp; initials badge
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-white/80">
              <input
                type="checkbox"
                checked={showUrl}
                onChange={(e) => setShowUrl(e.target.checked)}
                className="h-4 w-4 accent-[#E32636]"
              />
              Show short link below QR
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-white/80">
              <input
                type="checkbox"
                checked={showTimings}
                onChange={(e) => setShowTimings(e.target.checked)}
                className="h-4 w-4 accent-[#E32636]"
              />
              Show gym timings &amp; phone footer
            </label>
          </div>
        </div>

        {/* Sticky Actions Footer */}
        <div className="px-5 py-4 border-t border-white/10 space-y-2.5 bg-[#0D0D0D]">
          <Button
            variant="primary"
            className="w-full h-11"
            onClick={handleDownloadPoster}
            disabled={downloadingPoster}
          >
            <ImageDown className="h-4 w-4" />
            {downloadingPoster ? "Generating Poster…" : "Download Poster (PNG)"}
          </Button>
          <Button variant="secondary" className="w-full h-10" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            Print / Save as PDF
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" onClick={handleDownloadSvg} className="h-9">
              <Download className="h-3.5 w-3.5" />
              QR Only (SVG)
            </Button>
            <Button variant="secondary" size="sm" onClick={handleCopy} className="h-9">
              {copied ? <Check className="h-3.5 w-3.5 text-[#22C55E]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy Link"}
            </Button>
          </div>
        </div>
      </aside>

      {/* Live Printable Canvas */}
      <main
        className="flex-1 overflow-y-auto p-4 sm:p-8 lg:p-10 flex items-start lg:items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          id="qr-poster-sheet"
          className={`w-full ${sizeClasses[size]} ${themeSurface[theme]} rounded-2xl shadow-2xl flex flex-col items-center justify-between text-center relative overflow-hidden`}
        >
          {/* Top Crimson Accent Banner for Crimson / Classic theme */}
          {theme === "crimson" ? (
            <div
              className={`${
                size === "a4"
                  ? "-mx-8 sm:-mx-10 -mt-8 sm:-mt-10 w-[calc(100%+4rem)] sm:w-[calc(100%+5rem)]"
                  : "-mx-7 sm:-mx-8 -mt-7 sm:-mt-8 w-[calc(100%+3.5rem)] sm:w-[calc(100%+4rem)]"
              } mb-5 bg-[#E32636] text-white px-6 py-4 flex items-center justify-center gap-3`}
            >
              {showLogo ? (
                <img
                  src={resolvedLogo}
                  alt={resolvedGymName}
                  className="h-10 w-10 rounded-lg bg-black/90 p-1 object-contain"
                />
              ) : null}
              <span className="font-display text-xl sm:text-2xl font-bold uppercase tracking-wider">
                {resolvedGymName}
              </span>
            </div>
          ) : (
            <div className="w-full flex flex-col items-center">
              {theme === "classic" ? (
                <div className="w-16 h-1.5 rounded-full bg-[#E32636] mb-5" />
              ) : null}
              {showLogo ? (
                <div
                  className={`h-14 w-14 rounded-2xl p-1.5 flex items-center justify-center mb-3 overflow-hidden ${
                    theme === "dark" ? "bg-black border border-white/15" : "bg-[#090909]"
                  }`}
                >
                  <img
                    src={resolvedLogo}
                    alt={resolvedGymName}
                    className="h-full w-full object-contain"
                  />
                </div>
              ) : null}
              <p className="font-display text-lg sm:text-xl font-bold uppercase tracking-[0.14em]">
                {resolvedGymName}
              </p>
            </div>
          )}

          {/* Headline Block */}
          <div className="my-4 space-y-2 max-w-md">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E32636]">
              {poster.eyebrow}
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              {headline || poster.title}
            </h1>
            <p className={`text-xs sm:text-sm leading-relaxed ${mutedText}`}>
              {subtitle || poster.subtitle}
            </p>
            {poster.showStars ? (
              <div className="pt-1 flex items-center justify-center gap-1.5 text-[#F59E0B]" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="h-5 w-5 fill-current" />
                ))}
              </div>
            ) : null}
          </div>

          {/* Crisp High-Contrast QR Box */}
          <div className="my-3 flex flex-col items-center">
            <div className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-3xl bg-white p-4 border-2 border-[#090909]/15 shadow-lg flex items-center justify-center">
              <img
                src={qrSrc}
                alt={`QR code for ${poster.title}`}
                className="w-full h-full object-contain"
              />
              {showLogo ? (
                <div className="absolute h-10 w-10 rounded-xl bg-[#0F2744] text-white keep-white font-bold text-xs flex items-center justify-center border-2 border-white shadow">
                  {initials}
                </div>
              ) : null}
            </div>
            {showUrl ? (
              <p className={`mt-3 font-mono-num text-[11px] break-all max-w-xs ${mutedText}`}>
                {fullUrl}
              </p>
            ) : null}
          </div>

          {/* How to scan steps */}
          {size !== "square" ? (
            <div className="w-full grid grid-cols-3 gap-2 my-4">
              {steps.map((step, idx) => (
                <div
                  key={step}
                  className={`rounded-xl border px-2 py-2.5 text-center ${stepBg}`}
                >
                  <span className="inline-flex h-5 w-5 rounded-full bg-[#E32636] text-white text-[10px] font-bold items-center justify-center mb-1">
                    {idx + 1}
                  </span>
                  <p className="text-[10px] sm:text-[11px] font-semibold leading-tight">
                    {step}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Footer info */}
          {showTimings && (timings || phone) ? (
            <div className={`w-full pt-3 border-t ${subtleBorder} flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] font-medium ${mutedText}`}>
              {timings ? <span>Open: {timings}</span> : null}
              {phone ? <span>Desk: {phone}</span> : null}
            </div>
          ) : (
            <div className="h-1" />
          )}
        </div>
      </main>
    </div>
  );

  return createPortal(content, document.body);
}
