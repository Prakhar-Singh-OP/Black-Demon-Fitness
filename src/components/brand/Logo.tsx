import { useState } from "react";

import { DEFAULT_LOGO_URL } from "@/src/lib/brand";

const LOGO_SRC = DEFAULT_LOGO_URL;

export function BrandLogo({
  size = "md",
  subtitle,
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const iconBox =
    size === "sm" ? "h-9 w-9 rounded-lg" : size === "lg" ? "h-13 w-13 rounded-2xl" : "h-11 w-11 rounded-xl";
  const titleSize =
    size === "sm" ? "text-lg" : size === "lg" ? "text-2xl" : "text-xl";

  return (
    <div className={`inline-flex items-center gap-3 select-none shrink-0 ${className}`}>
      <div
        className={`${iconBox} relative overflow-hidden bg-black border border-white/15 shadow-[0_6px_16px_rgba(0,0,0,0.65)] flex items-center justify-center shrink-0`}
      >
        {!imgError ? (
          <img
            src={LOGO_SRC}
            alt="Black Demon Fitness emblem"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <svg viewBox="0 0 36 36" className="h-6 w-6 text-[#E32636]" fill="none" aria-hidden="true">
            <path d="M6 12h4v12H6zM26 12h4v12h-4zM10 16h16v4H10z" fill="currentColor" />
            <path d="M4 15h2v6H4zM30 15h2v6h-2z" fill="currentColor" opacity="0.7" />
          </svg>
        )}
      </div>
      <div className="leading-none min-w-0">
        <div className={`font-display font-bold tracking-[0.06em] uppercase text-white whitespace-nowrap ${titleSize}`}>
          BLACK <span className="text-[#E32636]">DEMON</span> FITNESS
        </div>
        {subtitle ? (
          <div className="mt-0.5 text-[11px] font-medium tracking-[0.08em] uppercase text-[#A1A1AA] whitespace-nowrap">
            {subtitle}
          </div>
        ) : null}
      </div>
    </div>
  );
}
