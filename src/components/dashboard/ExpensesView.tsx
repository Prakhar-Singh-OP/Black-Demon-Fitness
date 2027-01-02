import React, { useMemo, useState } from "react";
import { Plus, Trash2, Wallet } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Select } from "@/src/components/ui/Primitives";
import { formatDate, money, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState } from "@/src/types";

export function ExpensesView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Rent");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState("Cash");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");

  const expenses = useMemo(() => (state.records.expenses || []) as GenericRecord[], [state.records.expenses]);

  const filtered = useMemo(
    () =>
      expenses
        .filter((e) => {
          const d = String(e.date || "");
          if (fromDate && d < fromDate) return false;
          if (toDate && d > toDate) return false;
          return true;
        })
        .sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
    [expenses, fromDate, toDate],
  );

  const total = filtered.reduce((s, e) => s + Number(e.amount || 0), 0);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount || 0);
    if (!title.trim() || numAmt <= 0) {
      onToast("Enter a title and valid amount.", "warn");
      return;
    }
    const entry: GenericRecord = {
      id: uid("exp"),
      title: title.trim(),
      category,
      amount: numAmt,
      paidBy,
      date,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, expenses: [entry, ...expenses] } },
      `Recorded expense ${entry.title} (${money(numAmt)})`,
    );
    setTitle("");
    setAmount("");
    setNote("");
    onToast("Expense added.", "ok");
  };

  const handleDelete = (exp: GenericRecord) => {
    onSaveState(
      { ...state, records: { ...state.records, expenses: expenses.filter((x) => x.id !== exp.id) } },
      `Deleted expense ${String(exp.title || "")}`,
    );
    onToast("Expense removed.", "info");
  };

  return (
    <div className="space-y-5">
      {/* Inline quick-add bar */}
      <Card padding="p-4">
        <form onSubmit={handleQuickAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div className="lg:col-span-2">
            <FieldLabel htmlFor="ex-title">Title</FieldLabel>
            <Input id="ex-title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Electricity bill, Rent..." />
          </div>
          <div>
            <FieldLabel htmlFor="ex-cat">Category</FieldLabel>
            <Select id="ex-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="Rent">Rent</option>
              <option value="Electricity">Electricity</option>
              <option value="Salaries">Salaries</option>
              <option value="Equipment">Equipment</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Marketing">Marketing</option>
              <option value="Supplements">Supplements</option>
              <option value="Other">Other</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="ex-amt">Amount (₹)</FieldLabel>
            <Input id="ex-amt" type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
          </div>
          <div>
            <FieldLabel htmlFor="ex-by">Paid by</FieldLabel>
            <Select id="ex-by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Bank">Bank</option>
              <option value="Card">Card</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="ex-date">Date</FieldLabel>
            <Input id="ex-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <Button variant="primary" type="submit" className="h-10">
            <Plus className="h-4 w-4" />
            Add
          </Button>
          <div className="sm:col-span-2 lg:col-span-7">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional note or bill reference..." />
          </div>
        </form>
      </Card>

      {/* Date range + live total */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <FieldLabel htmlFor="ex-from">From</FieldLabel>
            <Input id="ex-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
          </div>
          <div>
            <FieldLabel htmlFor="ex-to">To</FieldLabel>
            <Input id="ex-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
          </div>
        </div>
        <Card padding="px-5 py-3" className="flex items-center gap-3">
          <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Total Expenses</span>
          <span className="font-mono-num text-2xl font-bold text-[#DC2626]">{money(total)}</span>
        </Card>
      </div>

      <Card padding="p-0" className="overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={<Wallet className="h-5 w-5" />} title="No expenses in this period" description="Use the quick-add bar above to track rent, utilities, repairs, and salaries." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 pl-5 pr-3 font-medium">Title</th>
                  <th className="py-3 pr-3 font-medium">Category</th>
                  <th className="py-3 pr-3 font-medium">Paid by</th>
                  <th className="py-3 pr-3 font-medium">Date</th>
                  <th className="py-3 pr-3 font-medium text-right">Amount</th>
                  <th className="py-3 pr-5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {filtered.map((exp) => (
                  <tr key={exp.id}>
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-medium text-[var(--text-primary)]">{String(exp.title || exp.name || "Expense")}</div>
                      {exp.note ? <div className="text-xs text-[var(--text-muted)]">{String(exp.note)}</div> : null}
                    </td>
                    <td className="py-3 pr-3 text-xs text-[var(--text-secondary)]">{String(exp.category || "Other")}</td>
                    <td className="py-3 pr-3 text-xs text-[var(--text-secondary)]">{String(exp.paidBy || "Cash")}</td>
                    <td className="py-3 pr-3 text-xs text-[var(--text-secondary)] tabular-nums">
                      {exp.date ? formatDate(String(exp.date), state.settings.dateFormat) : "—"}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono-num font-semibold text-[#DC2626]">
                      {money(Number(exp.amount || 0))}
                    </td>
                    <td className="py-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(exp)}
                        className="h-8 w-8 rounded-lg neu-ghost inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
