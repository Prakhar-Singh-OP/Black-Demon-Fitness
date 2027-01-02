import React, { useRef, useState } from "react";
import { ImagePlus, Trash2, UploadCloud, Wallet } from "lucide-react";
import { Button, Card, FieldLabel, Input } from "@/src/components/ui/Primitives";
import {
  UpiQrDualPanel,
  readLocalUpiQr,
  resizeUpiQrFile,
  writeLocalUpiQr,
} from "@/src/components/shared/UpiQrDualPanel";
import type { GymState } from "@/src/types";

export function PaymentSettingsView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  phonePeEnabled?: boolean;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const [upi, setUpi] = useState(state.settings.upi || "");
  const [upiName, setUpiName] = useState(state.settings.upiName || state.settings.name || "");
  const [customQr, setCustomQr] = useState<string>(
    () => state.settings.customUpiQr || readLocalUpiQr(),
  );
  const [uploadingQr, setUploadingQr] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    writeLocalUpiQr(customQr);
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          upi: upi.trim(),
          upiName: upiName.trim(),
          customUpiQr: customQr,
        },
      },
      "Updated direct UPI payment settings",
    );
    onToast("Payment settings saved.", "ok");
  };

  const handleQrFile = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      onToast("Please upload a PNG, JPG, or WebP QR code image.", "err");
      return;
    }
    setUploadingQr(true);
    try {
      const resized = await resizeUpiQrFile(file, 720);
      setCustomQr(resized);
      writeLocalUpiQr(resized);
      onSaveState(
        {
          ...state,
          settings: {
            ...state.settings,
            upi: upi.trim(),
            upiName: upiName.trim(),
            customUpiQr: resized,
          },
        },
        "Uploaded custom UPI QR standee image",
      );
      onToast("UPI QR image uploaded & saved for checkout and Member Portal.", "ok");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not process QR image.", "err");
    } finally {
      setUploadingQr(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveQr = () => {
    setCustomQr("");
    writeLocalUpiQr("");
    onSaveState(
      {
        ...state,
        settings: {
          ...state.settings,
          customUpiQr: "",
        },
      },
      "Removed custom UPI QR image",
    );
    onToast("Custom UPI QR removed.", "info");
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card padding="p-6">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-green-500/15 text-[#16A34A] flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Direct UPI (0% gateway fee)
            </h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Members can scan your QR and pay directly to your gym UPI ID from Billing &amp; Dues and the Member Portal.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4 max-w-xl">
          <div>
            <FieldLabel htmlFor="ps-upi">UPI ID</FieldLabel>
            <Input
              id="ps-upi"
              value={upi}
              onChange={(e) => setUpi(e.target.value)}
              placeholder="blackdemonfitness@upi"
            />
          </div>
          <div>
            <FieldLabel htmlFor="ps-name">Payee Display Name</FieldLabel>
            <Input
              id="ps-name"
              value={upiName}
              onChange={(e) => setUpiName(e.target.value)}
              placeholder="Black Demon Fitness"
            />
          </div>
          <Button variant="primary" type="submit">
            Save UPI details
          </Button>
        </form>
      </Card>

      {/* Upload Your Own UPI QR Image */}
      <Card padding="p-6" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#E32636]/15 text-[#E32636] flex items-center justify-center shrink-0">
              <ImagePlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                Upload Your Own UPI QR Image
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mt-0.5">
                Optional: upload your PhonePe, Paytm, GPay, or bank QR standee photo to display alongside your auto-generated QR. Saved on this device and synced so members can scan and pay their fee.
              </p>
            </div>
          </div>
          {customQr ? (
            <Button variant="danger" size="sm" onClick={handleRemoveQr} className="shrink-0">
              <Trash2 className="h-3.5 w-3.5" />
              Remove QR
            </Button>
          ) : null}
        </div>

        {/* Click-to-upload dropzone */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => void handleQrFile(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingQr}
          className="w-full rounded-2xl border-2 border-dashed border-[var(--border-strong)] hover:border-[#E32636] bg-[var(--bg-inset)] p-7 sm:p-8 text-center flex flex-col items-center justify-center gap-2.5 cursor-pointer transition-colors"
        >
          <div className="h-12 w-12 rounded-2xl bg-[#E32636]/12 text-[#E32636] flex items-center justify-center">
            <UploadCloud className="h-6 w-6" />
          </div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {uploadingQr ? "Resizing & saving QR code…" : "Click to upload PNG, JPG, or WebP QR code"}
          </div>
          <div className="text-xs text-[var(--text-muted)] max-w-md">
            Resized neatly for sharp standee printing and fast checkout loading. Members scan this QR directly to pay their fee.
          </div>
        </button>

        {/* Live Side-by-Side QR Preview */}
        {upi.trim() || customQr ? (
          <div className="pt-2 border-t border-[var(--border-divider)] space-y-3">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Live Checkout &amp; Standee Preview
            </div>
            <UpiQrDualPanel
              upi={upi}
              upiName={upiName}
              customQr={customQr}
              showPrintButton
            />
          </div>
        ) : null}
      </Card>
    </div>
  );
}
