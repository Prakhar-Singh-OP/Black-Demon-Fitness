import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Printer, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/src/components/ui/Primitives";
import { money } from "@/src/lib/format";

export const LOCAL_UPI_QR_KEY = "bdf_custom_upi_qr";

const RASTER_DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/]+=*$/i;

export function readLocalUpiQr(): string {
  try {
    const raw = window.localStorage.getItem(LOCAL_UPI_QR_KEY) || "";
    return RASTER_DATA_URL_RE.test(raw) ? raw : "";
  } catch {
    return "";
  }
}

export function writeLocalUpiQr(dataUrl: string) {
  try {
    if (dataUrl && RASTER_DATA_URL_RE.test(dataUrl)) {
      window.localStorage.setItem(LOCAL_UPI_QR_KEY, dataUrl);
    } else {
      window.localStorage.removeItem(LOCAL_UPI_QR_KEY);
    }
  } catch {
    // ignore quota/private-mode storage errors
  }
}

export function resizeUpiQrFile(file: File, maxDim = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable."));
        // Clean white backdrop so transparent PNG QRs remain scannable
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Prefer crisp WebP/PNG if compact; fallback to high-quality JPEG under server limit
        let out = canvas.toDataURL("image/webp", 0.88);
        if (out.length > 380000 || !out.startsWith("data:image/webp")) {
          out = canvas.toDataURL("image/jpeg", 0.88);
        }
        if (out.length > 420000) {
          out = canvas.toDataURL("image/jpeg", 0.72);
        }
        resolve(out);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function UpiQrDualPanel({
  upi,
  upiName,
  customQr,
  amount,
  note,
  compact = false,
  showPrintButton = true,
}: {
  upi?: string;
  upiName?: string;
  customQr?: string;
  amount?: number;
  note?: string;
  compact?: boolean;
  showPrintButton?: boolean;
}) {
  const [autoQrUrl, setAutoQrUrl] = useState("");
  const safeCustomProp = customQr && RASTER_DATA_URL_RE.test(customQr) ? customQr : "";
  const effectiveCustomQr = safeCustomProp || readLocalUpiQr();

  const upiUri = upi?.trim()
    ? `upi://pay?pa=${encodeURIComponent(upi.trim())}&pn=${encodeURIComponent(
        upiName?.trim() || "Black Demon Fitness",
      )}${amount && amount > 0 ? `&am=${encodeURIComponent(String(amount))}` : ""}${
        note ? `&tn=${encodeURIComponent(note.slice(0, 50))}` : ""
      }&cu=INR`
    : "";

  useEffect(() => {
    if (!upiUri) {
      setAutoQrUrl("");
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, {
      margin: 1,
      width: 360,
      color: { dark: "#090909", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setAutoQrUrl(url);
      })
      .catch(() => {
        if (active) setAutoQrUrl("");
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  if (!autoQrUrl && !effectiveCustomQr) return null;

  const bothPresent = Boolean(autoQrUrl && effectiveCustomQr);

  const downloadImage = (url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${bothPresent ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 max-w-xs mx-auto"}`}>
        {autoQrUrl ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex flex-col items-center text-center gap-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              Auto-Generated UPI QR
            </div>
            <div className="rounded-xl bg-white p-2.5 shadow-sm">
              <img
                src={autoQrUrl}
                alt="Auto-generated UPI QR code"
                className={compact ? "h-40 w-40 object-contain" : "h-48 w-48 object-contain"}
              />
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              <div className="font-mono-num font-semibold text-[var(--text-primary)]">{upi}</div>
              {amount && amount > 0 ? (
                <div className="text-[#E32636] font-semibold mt-0.5 tabular-nums">
                  Pre-filled: {money(amount)}
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-center gap-2 no-print">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => downloadImage(autoQrUrl, "black-demon-upi-qr.png")}
              >
                <Download className="h-3.5 w-3.5" />
                Save
              </Button>
              <a
                href={upiUri}
                className="h-9 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white keep-white transition-colors sm:hidden"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Pay App
              </a>
            </div>
          </div>
        ) : null}

        {effectiveCustomQr ? (
          <div className="rounded-2xl border border-[#E32636]/40 bg-[var(--bg-inset)] p-4 flex flex-col items-center text-center gap-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E32636] inline-flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5" />
              Uploaded QR Standee
            </div>
            <div className="rounded-xl bg-white p-2 shadow-sm">
              <img
                src={effectiveCustomQr}
                alt="Uploaded PhonePe, Paytm, GPay, or bank QR standee"
                className={compact ? "h-40 w-40 object-contain" : "h-48 w-48 object-contain"}
              />
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Scan with PhonePe, GPay, Paytm, or any UPI app
            </div>
            <div className="flex flex-wrap justify-center gap-2 no-print">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const ext = effectiveCustomQr.startsWith("data:image/jpeg")
                    ? "jpg"
                    : effectiveCustomQr.startsWith("data:image/png")
                      ? "png"
                      : effectiveCustomQr.startsWith("data:image/gif")
                        ? "gif"
                        : "webp";
                  downloadImage(effectiveCustomQr, `black-demon-qr-standee.${ext}`);
                }}
              >
                <Download className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {showPrintButton ? (
        <div className="flex justify-center no-print">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print Standee QR
          </Button>
        </div>
      ) : null}
    </div>
  );
}
