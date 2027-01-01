import React, { useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Button, Card, EmptyState } from "@/src/components/ui/Primitives";
import { addMonths, downloadFile, money, todayISO, uid } from "@/src/lib/format";
import type { GymState, Member } from "@/src/types";

interface ParsedRow {
  name: string;
  phone: string;
  plan: string;
  fee: number;
  paid: number;
  startDate: string;
  endDate: string;
  valid: boolean;
  reason?: string;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function ImportDataView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState("");

  const handleDownloadSample = () => {
    const sample = [
      "name,phone,plan,fee,paid,startDate,endDate",
      `Rahul Sharma,9876543210,Monthly,1500,1500,${today},${addMonths(today, 1)}`,
      `Priya Verma,9811122233,Quarterly,4000,2500,${today},${addMonths(today, 3)}`,
    ].join("\n");
    downloadFile("black-demon-members-template.csv", sample, "text/csv;charset=utf-8");
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        onToast("CSV file appears empty or missing data rows.", "warn");
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
      const idx = (keys: string[]) => headers.findIndex((h) => keys.some((k) => h.includes(k)));
      const iName = idx(["name", "member"]);
      const iPhone = idx(["phone", "mobile", "number"]);
      const iPlan = idx(["plan", "package"]);
      const iFee = idx(["fee", "amount", "total"]);
      const iPaid = idx(["paid", "received"]);
      const iStart = idx(["start", "join"]);
      const iEnd = idx(["end", "expiry", "valid"]);

      const existingPhones = new Set(state.members.map((m) => (m.phone || "").replace(/\D/g, "")));
      const parsed: ParsedRow[] = lines.slice(1).map((line) => {
        const cols = parseCsvLine(line);
        const name = (iName >= 0 ? cols[iName] : cols[0] || "").trim();
        const phone = (iPhone >= 0 ? cols[iPhone] : cols[1] || "").trim();
        const plan = (iPlan >= 0 ? cols[iPlan] : "Monthly").trim() || "Monthly";
        const fee = Math.max(0, Number(iFee >= 0 ? cols[iFee] : 1500) || 1500);
        const paid = Math.max(0, Number(iPaid >= 0 ? cols[iPaid] : fee) || 0);
        const startDate = (iStart >= 0 && cols[iStart] ? cols[iStart] : today).slice(0, 10);
        const endDate = (iEnd >= 0 && cols[iEnd] ? cols[iEnd] : addMonths(startDate, 1)).slice(0, 10);

        const cleanPhone = phone.replace(/\D/g, "");
        if (!name || !cleanPhone) return { name, phone, plan, fee, paid, startDate, endDate, valid: false, reason: "Missing name/phone" };
        if (existingPhones.has(cleanPhone)) return { name, phone, plan, fee, paid, startDate, endDate, valid: false, reason: "Duplicate phone" };
        return { name, phone, plan, fee, paid, startDate, endDate, valid: true };
      });
      setRows(parsed);
    };
    reader.readAsText(file);
  };

  const validRows = rows.filter((r) => r.valid);

  const handleImport = () => {
    if (validRows.length === 0) return;
    const newMembers: Member[] = validRows.map((r) => ({
      id: uid("mem"),
      memberCode: `BDF${Math.floor(1000 + Math.random() * 9000)}`,
      name: r.name,
      phone: r.phone,
      plan: r.plan,
      durationMonths: 1,
      fee: r.fee,
      paid: r.paid,
      pending: Math.max(0, r.fee - r.paid),
      joinDate: r.startDate,
      startDate: r.startDate,
      endDate: r.endDate,
      createdAt: new Date().toISOString(),
    }));
    onSaveState(
      { ...state, members: [...newMembers, ...state.members] },
      `Imported ${newMembers.length} members from CSV`,
    );
    setRows([]);
    setFileName("");
    onToast(`Successfully imported ${newMembers.length} members.`, "ok");
  };

  return (
    <div className="space-y-5">
      <Card padding="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Import old members (Excel / CSV)</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Export your old sheet as <strong>.csv</strong>, upload it here, review duplicates, and import in one click.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={handleDownloadSample}>
            <Download className="h-4 w-4" />
            Sample CSV
          </Button>
        </div>

        <label className="mt-5 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-subtle)] py-10 px-6 cursor-pointer hover:border-[#E32636] transition-colors">
          <Upload className="h-7 w-7 text-[#E32636]" />
          <span className="text-sm font-medium text-[var(--text-primary)]">
            {fileName || "Choose CSV file to preview"}
          </span>
          <span className="text-xs text-[var(--text-muted)]">Columns: name, phone, plan, fee, paid, startDate, endDate</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
        </label>
      </Card>

      {rows.length > 0 ? (
        <Card padding="p-0" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[var(--text-secondary)]">
              <strong className="text-[#16A34A]">{validRows.length} valid</strong> ·{" "}
              <strong className="text-[#DC2626]">{rows.length - validRows.length} skipped</strong>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setRows([])}>Clear</Button>
              <Button variant="primary" size="sm" disabled={validRows.length === 0} onClick={handleImport}>
                <CheckCircle2 className="h-4 w-4" />
                Import {validRows.length} members
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-divider)] text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="py-3 pl-5 pr-3">Name</th>
                  <th className="py-3 pr-3">Phone</th>
                  <th className="py-3 pr-3">Plan</th>
                  <th className="py-3 pr-3">Fee / Paid</th>
                  <th className="py-3 pr-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {rows.slice(0, 100).map((r, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pl-5 pr-3 font-medium text-[var(--text-primary)]">{r.name || "—"}</td>
                    <td className="py-2.5 pr-3 font-mono-num text-xs text-[var(--text-secondary)]">{r.phone || "—"}</td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--text-secondary)]">{r.plan}</td>
                    <td className="py-2.5 pr-3 font-mono-num text-xs text-[var(--text-secondary)]">{money(r.fee)} / {money(r.paid)}</td>
                    <td className="py-2.5 pr-5 text-xs">
                      {r.valid ? (
                        <span className="text-[#16A34A] font-medium">Ready</span>
                      ) : (
                        <span className="text-[#DC2626]">{r.reason}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card>
          <EmptyState icon={<FileSpreadsheet className="h-5 w-5" />} title="No file loaded" description="Download the sample CSV template if you are unsure about column names." />
        </Card>
      )}
    </div>
  );
}
