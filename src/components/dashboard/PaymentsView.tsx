import React, { useMemo, useState, useEffect } from "react";
import { CheckCircle2, CreditCard, Eye, Printer, QrCode, Receipt, Search, Trash2, Wallet, XCircle } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select, StatusText } from "@/src/components/ui/Primitives";
import { UpiQrDualPanel, readLocalUpiQr } from "@/src/components/shared/UpiQrDualPanel";
import { apiRequest } from "@/src/lib/api";
import { formatDate, money, todayISO, uid } from "@/src/lib/format";
import type { GymState, PaymentEntry, PaymentProofEntry, UserRole } from "@/src/types";

export function PaymentsView({
  state,
  initialTab = "payments",
  role,
  paymentTrigger,
  onSaveState,
  onRefreshState,
  onToast,
  onOpenMembersDues,
}: {
  state: GymState;
  initialTab?: "payments" | "invoices";
  role: UserRole;
  phonePeEnabled?: boolean;
  paymentTrigger: number;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onRefreshState?: () => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
  onOpenMembersDues?: () => void;
}) {
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [query, setQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrAmount, setQrAmount] = useState("");
  const [receiptPayment, setReceiptPayment] = useState<PaymentEntry | null>(null);

  // Record payment form
  const [memberId, setMemberId] = useState(state.members[0]?.id || "");
  const [amount, setAmount] = useState(1500);
  const [method, setMethod] = useState("UPI");
  const [status, setStatus] = useState<"Paid" | "Pending">("Paid");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [previewProof, setPreviewProof] = useState<PaymentProofEntry | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [reviewingProofId, setReviewingProofId] = useState("");

  const canWrite = ["admin", "manager", "frontdesk", "accountant"].includes(role);
  const canDelete = ["admin", "manager", "accountant"].includes(role);

  const paymentProofs = useMemo(() => {
    const list = (state.records.paymentProofs || []) as unknown as PaymentProofEntry[];
    return [...list].sort((a, b) => {
      if (a.status === "Pending" && b.status !== "Pending") return -1;
      if (a.status !== "Pending" && b.status === "Pending") return 1;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
  }, [state.records.paymentProofs]);
  const pendingProofCount = paymentProofs.filter((p) => p.status === "Pending").length;

  const handleReviewProof = async (proof: PaymentProofEntry, decision: "Approved" | "Rejected", reasonNote?: string) => {
    setReviewingProofId(proof.id);
    try {
      await apiRequest(`/api/payment-proofs/${encodeURIComponent(proof.id)}/review`, {
        method: "POST",
        body: { decision, note: reasonNote || "" },
      });
      onToast(
        decision === "Approved"
          ? `Approved ₹${proof.amount} for ${proof.memberName} & created receipt.`
          : `Rejected payment proof from ${proof.memberName}.`,
        decision === "Approved" ? "ok" : "info",
      );
      setPreviewProof(null);
      setRejectNote("");
      onRefreshState?.();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update payment proof.", "err");
    } finally {
      setReviewingProofId("");
    }
  };

  useEffect(() => {
    if (paymentTrigger > 0 && canWrite) {
      setMemberId(state.members[0]?.id || "");
      setModalOpen(true);
    }
  }, [paymentTrigger, canWrite, state.members]);

  const inRange = (d?: string) => {
    const val = d || "";
    if (fromDate && val < fromDate) return false;
    if (toDate && val > toDate) return false;
    return true;
  };

  const metrics = useMemo(() => {
    const paidInRange = state.payments.filter(
      (p) => p.status.toLowerCase() === "paid" && inRange(p.date),
    );
    const collected = paidInRange.reduce((s, p) => s + Number(p.amount || 0), 0);
    const cash = paidInRange
      .filter((p) => (p.method || "").toLowerCase() === "cash")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const upi = paidInRange
      .filter((p) => ["upi", "phonepe"].includes((p.method || "").toLowerCase()))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const card = paidInRange
      .filter((p) => (p.method || "").toLowerCase() === "card")
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const bank = paidInRange
      .filter((p) => (p.method || "").toLowerCase().includes("bank"))
      .reduce((s, p) => s + Number(p.amount || 0), 0);
    const outstanding = state.members.reduce((s, m) => s + Number(m.pending || 0), 0);
    const duesCount = state.members.filter((m) => Number(m.pending || 0) > 0).length;
    return { collected, cash, upi, card, bank, outstanding, duesCount };
  }, [state.payments, state.members, fromDate, toDate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.payments]
      .filter((p) => {
        if (!inRange(p.date)) return false;
        if (methodFilter !== "all" && p.method !== methodFilter) return false;
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          (p.memberName || "").toLowerCase().includes(q) ||
          (p.invoiceNumber || "").toLowerCase().includes(q) ||
          (p.note || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [state.payments, query, methodFilter, statusFilter, fromDate, toDate]);

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return;
    const numericAmount = Math.max(0, Number(amount || 0));
    if (numericAmount <= 0) {
      onToast("Enter a valid payment amount.", "warn");
      return;
    }
    const invNum = `${state.settings.invoicePrefix || "BDF"}-${state.settings.nextInvoiceNumber || 1001}`;
    const entry: PaymentEntry = {
      id: uid("pay"),
      invoiceNumber: invNum,
      memberId: member.id,
      memberName: member.name,
      amount: numericAmount,
      method,
      status,
      date,
      plan: member.plan,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const nextMembers =
      status === "Paid"
        ? state.members.map((m) =>
            m.id === member.id
              ? {
                  ...m,
                  paid: Number(m.paid || 0) + numericAmount,
                  pending: Math.max(0, Number(m.pending || 0) - numericAmount),
                }
              : m,
          )
        : state.members;

    onSaveState(
      {
        ...state,
        settings: { ...state.settings, nextInvoiceNumber: (state.settings.nextInvoiceNumber || 1001) + 1 },
        members: nextMembers,
        payments: [entry, ...state.payments],
      },
      `Recorded ${money(numericAmount)} ${status.toLowerCase()} payment for ${member.name}`,
    );
    setModalOpen(false);
    setNote("");
    onToast(`Invoice ${invNum} recorded.`, "ok");
  };

  const handleMarkPaid = (p: PaymentEntry) => {
    const payments = state.payments.map((x) => (x.id === p.id ? { ...x, status: "Paid" } : x));
    const members = state.members.map((m) =>
      m.id === p.memberId
        ? {
            ...m,
            paid: Number(m.paid || 0) + Number(p.amount || 0),
            pending: Math.max(0, Number(m.pending || 0) - Number(p.amount || 0)),
          }
        : m,
    );
    onSaveState({ ...state, payments, members }, `Marked invoice ${p.invoiceNumber || p.id} as Paid`);
    onToast("Payment marked paid and member balance updated.", "ok");
  };

  const handleDelete = (p: PaymentEntry) => {
    onSaveState(
      { ...state, payments: state.payments.filter((x) => x.id !== p.id) },
      `Removed payment ${p.invoiceNumber || p.id}`,
    );
    onToast("Payment entry removed.", "info");
  };

  return (
    <div className="space-y-5">
      {/* Uploaded Payment Screenshot Verification Queue */}
      {paymentProofs.length > 0 ? (
        <Card className="space-y-3 no-print border-[#F59E0B]/35">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-xl font-bold uppercase text-[var(--text-primary)]">
                Uploaded Payment Screenshots {pendingProofCount > 0 ? `(${pendingProofCount} Pending)` : ""}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Check the screenshot and UTR in your bank/UPI app before approving.
              </p>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {paymentProofs.slice(0, 8).map((pf) => (
              <div key={pf.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectNote("");
                      setPreviewProof(pf);
                    }}
                    className="h-12 w-12 rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)] shrink-0 cursor-pointer"
                    title="View full screenshot"
                  >
                    <img src={pf.screenshotDataUrl} alt={`Payment screenshot from ${pf.memberName}`} className="h-full w-full object-cover" />
                  </button>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {pf.memberName} · <span className="font-mono-num text-[#16A34A]">{money(pf.amount)}</span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      UTR: <strong className="font-mono-num text-[var(--text-primary)]">{pf.utr}</strong>
                      {pf.plan ? ` · ${pf.plan}` : ""}
                      {pf.invoiceNumber ? ` · ${pf.invoiceNumber}` : ""}
                    </div>
                    {pf.note ? <div className="text-[11px] text-[var(--text-muted)] truncate">{pf.note}</div> : null}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusText tone={pf.status === "Approved" ? "ok" : pf.status === "Pending" ? "warn" : "err"}>
                    {pf.status}
                  </StatusText>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setRejectNote("");
                      setPreviewProof(pf);
                    }}
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </Button>
                  {pf.status === "Pending" && canWrite ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={reviewingProofId === pf.id}
                      onClick={() => handleReviewProof(pf, "Approved")}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Date range toolbar matching screenshot */}
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <FieldLabel htmlFor="pay-from">From</FieldLabel>
            <Input id="pay-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
          </div>
          <div>
            <FieldLabel htmlFor="pay-to">To</FieldLabel>
            <Input id="pay-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFromDate(today);
              setToDate(today);
            }}
          >
            Today
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFromDate(monthStart);
              setToDate(today);
            }}
          >
            This month
          </Button>
        </div>
        {onOpenMembersDues ? (
          <Button variant="secondary" size="sm" onClick={onOpenMembersDues}>
            Members with dues ({metrics.duesCount}) →
          </Button>
        ) : null}
      </div>

      {/* 4 Method cards (CASH / UPI / CARD / BANK) + Total strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">CASH</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--text-primary)]">{money(metrics.cash)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">UPI</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-[#16A34A]">{money(metrics.upi)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">CARD</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--text-primary)]">{money(metrics.card)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">BANK</div>
          <div className="mt-2 font-mono-num text-2xl font-bold text-[var(--text-primary)]">{money(metrics.bank)}</div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm px-1">
        <span className="text-[var(--text-secondary)]">
          Collected in range: <strong className="font-mono-num text-[var(--text-primary)]">{money(metrics.collected)}</strong>
        </span>
        <span className="text-[var(--text-secondary)]">
          Total pending dues: <strong className="font-mono-num text-[#D97706]">{money(metrics.outstanding)}</strong>
        </span>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search member or invoice..."
              className="pl-10"
            />
          </div>
          <Select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="w-auto min-w-[140px]">
            <option value="all">All Methods</option>
            <option value="UPI">UPI</option>
            <option value="PhonePe">PhonePe</option>
            <option value="Cash">Cash</option>
            <option value="Card">Card</option>
            <option value="Bank Transfer">Bank Transfer</option>
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-auto min-w-[130px]">
            <option value="all">All Status</option>
            <option value="Paid">Paid</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setQrModalOpen(true)}>
            <QrCode className="h-4 w-4" />
            Show UPI QR
          </Button>
          {canWrite ? (
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              <CreditCard className="h-4 w-4" />
              Record Payment
            </Button>
          ) : null}
        </div>
      </div>

      {/* Table */}
      <Card padding="p-0" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={initialTab === "invoices" ? <Receipt className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
            title={initialTab === "invoices" ? "No invoices generated yet" : "No payments found"}
            description="Record a cash, UPI, or card payment to generate numbered receipts automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#242424] bg-[#121212] text-left text-[11px] uppercase tracking-wider text-[#71717A]">
                  <th className="py-3.5 pl-5 pr-4 font-medium">Invoice</th>
                  <th className="py-3.5 pr-4 font-medium">Member</th>
                  <th className="py-3.5 pr-4 font-medium">Date</th>
                  <th className="py-3.5 pr-4 font-medium">Method</th>
                  <th className="py-3.5 pr-4 font-medium">Amount</th>
                  <th className="py-3.5 pr-4 font-medium">Status</th>
                  <th className="py-3.5 pr-5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {filtered.map((p) => {
                  const tone = p.status === "Paid" ? "ok" : p.status === "Pending" ? "warn" : "err";
                  return (
                    <tr key={p.id}>
                      <td className="py-3.5 pl-5 pr-4 font-mono-num text-xs text-white">
                        {p.invoiceNumber || p.id.slice(0, 10)}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-white">{p.memberName}</div>
                        {p.plan ? <div className="text-xs text-[#71717A]">{p.plan}</div> : null}
                      </td>
                      <td className="py-3.5 pr-4 text-[#A1A1AA] tabular-nums">
                        {formatDate(p.date, state.settings.dateFormat)}
                      </td>
                      <td className="py-3.5 pr-4 text-[#D4D4D8]">{p.method}</td>
                      <td className="py-3.5 pr-4 font-mono-num font-semibold text-white">{money(p.amount)}</td>
                      <td className="py-3.5 pr-4">
                        <StatusText tone={tone}>{p.status}</StatusText>
                      </td>
                      <td className="py-3.5 pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            title="View Printable Receipt"
                            onClick={() => setReceiptPayment(p)}
                            className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                          >
                            <Receipt className="h-4 w-4" />
                          </button>
                          {p.status === "Pending" && canWrite ? (
                            <>
                              <button
                                type="button"
                                title="Mark as Paid"
                                onClick={() => handleMarkPaid(p)}
                                className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#4ADE80] hover:bg-white/5 cursor-pointer"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                            </>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              title="Remove Payment"
                              onClick={() => handleDelete(p)}
                              className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[#A1A1AA] hover:text-[#F87171] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record payment modal */}
      <Modal open={modalOpen} title="Record Payment" subtitle="Creates a numbered invoice and updates member balance." onClose={() => setModalOpen(false)} maxWidth="max-w-md">
        {state.members.length === 0 ? (
          <p className="text-sm text-[#A1A1AA]">Register a member first before recording payments.</p>
        ) : (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <FieldLabel htmlFor="pay-member">Member</FieldLabel>
              <Select id="pay-member" value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} {Number(m.pending || 0) > 0 ? `(Due ${money(m.pending)})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="pay-amt">Amount (INR)</FieldLabel>
                <Input id="pay-amt" type="number" min={1} required value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
              </div>
              <div>
                <FieldLabel htmlFor="pay-date">Date</FieldLabel>
                <Input id="pay-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <FieldLabel htmlFor="pay-method">Method</FieldLabel>
                <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="pay-status">Status</FieldLabel>
                <Select id="pay-status" value={status} onChange={(e) => setStatus(e.target.value as "Paid" | "Pending")}>
                  <option value="Paid">Paid</option>
                  <option value="Pending">Pending</option>
                </Select>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="pay-note" hint="Optional">Reference / Note</FieldLabel>
              <Input id="pay-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="UPI Ref / remark" />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button variant="primary" type="submit">Save Invoice</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Receipt Modal */}
      {receiptPayment ? (
        <Modal
          open
          title="Payment Receipt"
          subtitle={receiptPayment.invoiceNumber || receiptPayment.id}
          onClose={() => setReceiptPayment(null)}
          maxWidth="max-w-lg"
        >
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#2c2c2c] bg-[#111111] p-6 space-y-5">
              <div className="flex items-start justify-between border-b border-[#262626] pb-4">
                <div>
                  <div className="font-display text-2xl font-bold uppercase text-white">
                    {state.settings.name || "Black Demon Fitness"}
                  </div>
                  <div className="text-xs text-[#A1A1AA] mt-0.5">
                    {state.settings.address || "Official Gym Payment Receipt"}
                  </div>
                  {state.settings.taxId ? (
                    <div className="text-xs text-[#71717A] mt-0.5 font-mono-num">GST/Tax: {state.settings.taxId}</div>
                  ) : null}
                </div>
                <div className="text-right text-xs">
                  <div className="font-mono-num font-semibold text-white">
                    {receiptPayment.invoiceNumber || receiptPayment.id}
                  </div>
                  <div className="text-[#A1A1AA] mt-0.5 tabular-nums">
                    {formatDate(receiptPayment.date, state.settings.dateFormat)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <div className="text-[#71717A] uppercase tracking-wider">Received From</div>
                  <div className="mt-1 text-sm font-medium text-white">{receiptPayment.memberName}</div>
                </div>
                <div className="text-right">
                  <div className="text-[#71717A] uppercase tracking-wider">Payment Status</div>
                  <div className={`mt-1 text-sm font-semibold ${receiptPayment.status === "Paid" ? "text-[#4ADE80]" : "text-[#FBBF24]"}`}>
                    {receiptPayment.status}
                  </div>
                </div>
                <div>
                  <div className="text-[#71717A] uppercase tracking-wider">Plan</div>
                  <div className="mt-1 text-sm text-[#D4D4D8]">{receiptPayment.plan || "Membership Fee"}</div>
                </div>
                <div className="text-right">
                  <div className="text-[#71717A] uppercase tracking-wider">Method</div>
                  <div className="mt-1 text-sm text-[#D4D4D8]">{receiptPayment.method}</div>
                </div>
              </div>

              <div className="border-t border-[#262626] pt-4 flex items-center justify-between">
                <span className="text-sm font-medium text-[#A1A1AA]">Total Amount</span>
                <span className="font-mono-num text-2xl font-bold text-white">
                  {money(receiptPayment.amount)}
                </span>
              </div>
              {receiptPayment.note ? (
                <div className="text-xs text-[#71717A]">Note: {receiptPayment.note}</div>
              ) : null}
            </div>

            <div className="flex justify-end gap-3 no-print">
              <Button variant="ghost" onClick={() => setReceiptPayment(null)}>Close</Button>
              <Button variant="primary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print Receipt
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
      {/* Show UPI QR Checkout Modal */}
      <Modal
        open={qrModalOpen}
        title="Scan & Pay via UPI"
        subtitle="Members can scan either QR with PhonePe, GPay, Paytm, or any UPI app to pay their fee."
        onClose={() => setQrModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-5">
          {state.settings.upi || state.settings.customUpiQr || readLocalUpiQr() ? (
            <>
              <div className="max-w-xs mx-auto no-print">
                <FieldLabel htmlFor="qr-modal-amount" hint="Optional — pre-fills auto QR">
                  Fee Amount (INR)
                </FieldLabel>
                <Input
                  id="qr-modal-amount"
                  type="number"
                  min={0}
                  value={qrAmount}
                  onChange={(e) => setQrAmount(e.target.value)}
                  placeholder="e.g. 1500"
                />
              </div>
              <UpiQrDualPanel
                upi={state.settings.upi}
                upiName={state.settings.upiName || state.settings.name}
                customQr={state.settings.customUpiQr}
                amount={Number(qrAmount) > 0 ? Number(qrAmount) : undefined}
                note={`${state.settings.name || "Black Demon Fitness"} Fee`}
                showPrintButton
              />
            </>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-6 text-center space-y-2">
              <QrCode className="h-8 w-8 mx-auto text-[var(--text-muted)]" />
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                No UPI ID or QR standee uploaded yet
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Open Payment Settings to add your UPI ID and upload your own PhonePe, Paytm, GPay, or bank QR standee image.
              </p>
            </div>
          )}
          <div className="flex justify-end no-print">
            <Button variant="ghost" onClick={() => setQrModalOpen(false)}>Close</Button>
          </div>
        </div>
      </Modal>

      {/* Payment Proof Screenshot Preview & Review Modal */}
      {previewProof ? (
        <Modal
          open={Boolean(previewProof)}
          title={`Payment Proof · ${previewProof.memberName}`}
          subtitle={`Amount: ${money(previewProof.amount)} · UTR: ${previewProof.utr}`}
          onClose={() => setPreviewProof(null)}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 flex justify-center">
              <img
                src={previewProof.screenshotDataUrl}
                alt={`Payment proof from ${previewProof.memberName}`}
                className="max-h-[420px] rounded-lg object-contain"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[var(--text-muted)] uppercase tracking-wider">UTR / Ref #</div>
                <div className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">{previewProof.utr}</div>
              </div>
              <div>
                <div className="text-[var(--text-muted)] uppercase tracking-wider">Status</div>
                <div className="mt-0.5">
                  <StatusText tone={previewProof.status === "Approved" ? "ok" : previewProof.status === "Pending" ? "warn" : "err"}>
                    {previewProof.status}
                  </StatusText>
                </div>
              </div>
              {previewProof.plan ? (
                <div>
                  <div className="text-[var(--text-muted)] uppercase tracking-wider">Plan</div>
                  <div className="text-[var(--text-primary)] mt-0.5">{previewProof.plan}</div>
                </div>
              ) : null}
              {previewProof.reviewedBy ? (
                <div>
                  <div className="text-[var(--text-muted)] uppercase tracking-wider">Reviewed By</div>
                  <div className="text-[var(--text-primary)] mt-0.5">{previewProof.reviewedBy}</div>
                </div>
              ) : null}
            </div>
            {previewProof.note ? (
              <div className="text-xs text-[var(--text-secondary)]">Member note: {previewProof.note}</div>
            ) : null}
            {previewProof.decisionNote ? (
              <div className="text-xs text-[var(--text-muted)]">Staff note: {previewProof.decisionNote}</div>
            ) : null}

            {previewProof.status === "Pending" && canWrite ? (
              <div className="space-y-3 pt-2 border-t border-[var(--border-divider)]">
                <div>
                  <FieldLabel htmlFor="proof-reject-note" hint="Required only if rejecting">
                    Rejection Reason (Optional)
                  </FieldLabel>
                  <Input
                    id="proof-reject-note"
                    maxLength={200}
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="e.g. UTR not found in bank statement"
                  />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    disabled={reviewingProofId === previewProof.id}
                    onClick={() => handleReviewProof(previewProof, "Rejected", rejectNote.trim())}
                  >
                    <XCircle className="h-4 w-4 text-[#EF4444]" />
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    disabled={reviewingProofId === previewProof.id}
                    onClick={() => handleReviewProof(previewProof, "Approved")}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve &amp; Record Paid
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end">
                <Button variant="ghost" onClick={() => setPreviewProof(null)}>Close</Button>
              </div>
            )}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
