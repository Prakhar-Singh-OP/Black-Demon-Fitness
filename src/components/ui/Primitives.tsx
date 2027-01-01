import React, { useEffect, useRef } from "react";
import { X, CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react";

export function Card({
  children,
  className = "",
  elevated = false,
  padding = "p-5 sm:p-6",
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
  padding?: string;
}) {
  return (
    <div className={`${elevated ? "neu-elevated" : "neu-card"} ${padding} ${className}`}>
      {children}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export function Button({
  children,
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const variantCls =
    variant === "primary"
      ? "neu-btn-red font-semibold"
      : variant === "danger"
        ? "bg-[#2A1113] border border-[#6E1B24] text-[#FCA5A5] hover:bg-[#3A161A] hover:border-[#E32636] transition-colors"
        : variant === "ghost"
          ? "neu-ghost"
          : "neu-btn font-medium";

  const sizeCls =
    size === "sm"
      ? "h-9 px-3.5 text-xs rounded-xl gap-1.5"
      : size === "lg"
        ? "h-12 px-6 text-sm rounded-2xl gap-2"
        : "h-10 px-4 text-sm rounded-xl gap-2";

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${variantCls} ${sizeCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function FieldLabel({
  children,
  htmlFor,
  hint,
}: {
  children: React.ReactNode;
  htmlFor?: string;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 mb-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-medium tracking-wide text-[#D4D4D8]">
        {children}
      </label>
      {hint ? <span className="text-[11px] text-[#71717A]">{hint}</span> : null}
    </div>
  );
}

function normalizeNumberDraft(raw: string): string {
  if (raw === "") return "";
  const negative = raw.startsWith("-");
  const body = negative ? raw.slice(1) : raw;
  // Strip redundant leading zeros before digits while preserving "0" before "." or a lone "0"
  const cleaned = body.replace(/^0+(?=\d)/, "");
  return negative ? `-${cleaned}` : cleaned;
}

export function Input({
  className = "",
  type,
  value,
  onChange,
  onFocus,
  onBlur,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  const [focused, setFocused] = React.useState(false);
  const [draft, setDraft] = React.useState<string>("");

  if (type !== "number" || value === undefined) {
    return (
      <input
        type={type}
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`neu-input h-11 w-full px-3.5 text-sm ${className}`}
        {...props}
      />
    );
  }

  const propStr = value === null ? "" : String(value);
  const displayedValue = focused ? draft : propStr;

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    const initial = normalizeNumberDraft(propStr);
    setFocused(true);
    setDraft(initial);
    // Select a lone "0" so the next digit immediately replaces it
    if (initial === "0") {
      const target = e.currentTarget;
      requestAnimationFrame(() => {
        if (document.activeElement === target && target.value === "0") {
          try {
            target.select();
          } catch {
            // ignore browsers that restrict selection on number inputs
          }
        }
      });
    }
    onFocus?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleaned = normalizeNumberDraft(raw);
    if (cleaned !== raw) {
      e.target.value = cleaned;
    }
    setDraft(cleaned);
    onChange?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    setDraft("");
    onBlur?.(e);
  };

  return (
    <input
      type="number"
      value={displayedValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={`neu-input h-11 w-full px-3.5 text-sm ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`neu-input h-11 w-full px-3.5 text-sm bg-[#0e0e0e] cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`neu-input w-full p-3.5 text-sm resize-y min-h-[96px] ${className}`} {...props} />;
}

export function StatusText({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "err" | "info" | "muted";
  children: React.ReactNode;
}) {
  const color =
    tone === "ok"
      ? "text-[#4ADE80]"
      : tone === "warn"
        ? "text-[#FBBF24]"
        : tone === "err"
          ? "text-[#F87171]"
          : tone === "info"
            ? "text-[#38BDF8]"
            : "text-[#A1A1AA]";
  const dot =
    tone === "ok"
      ? "bg-[#22C55E]"
      : tone === "warn"
        ? "bg-[#F59E0B]"
        : tone === "err"
          ? "bg-[#EF4444]"
          : tone === "info"
            ? "bg-[#38BDF8]"
            : "bg-[#52525B]";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = "max-w-xl",
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`neu-elevated w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden my-auto`}
      >
        <div className="flex items-start justify-between gap-4 px-4 sm:px-6 py-4 border-b border-[#292929] shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-wide uppercase text-white leading-tight">
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-xs text-[#A1A1AA]">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="h-10 w-10 rounded-xl neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onClose} maxWidth="max-w-md">
      <p className="text-sm text-[#D4D4D8] leading-relaxed">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
      <div className="h-12 w-12 rounded-2xl neu-inset flex items-center justify-center text-[#A1A1AA] mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-[#A1A1AA] max-w-md">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export interface ToastItem {
  id: string;
  message: string;
  tone: "ok" | "warn" | "err" | "info";
}

export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 lg:bottom-4 right-3 sm:right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-2rem)] pointer-events-none no-print"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === "ok"
            ? CheckCircle2
            : t.tone === "warn"
              ? AlertTriangle
              : t.tone === "err"
                ? XCircle
                : Info;
        const accent =
          t.tone === "ok"
            ? "text-[#4ADE80]"
            : t.tone === "warn"
              ? "text-[#FBBF24]"
              : t.tone === "err"
                ? "text-[#F87171]"
                : "text-[#38BDF8]";
        return (
          <div
            key={t.id}
            className="pointer-events-auto neu-elevated px-4 py-3 flex items-start gap-3 text-sm text-white"
          >
            <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${accent}`} />
            <div className="flex-1 min-w-0 leading-snug">{t.message}</div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-[#71717A] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
