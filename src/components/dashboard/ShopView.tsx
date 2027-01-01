import React, { useMemo, useState } from "react";
import { Package, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, FieldLabel, Input, Modal, Select } from "@/src/components/ui/Primitives";
import { money, todayISO, uid } from "@/src/lib/format";
import type { GenericRecord, GymState, PaymentEntry } from "@/src/types";

export function ShopView({
  state,
  onSaveState,
  onToast,
}: {
  state: GymState;
  onSaveState: (next: GymState, activitySummary?: string) => void;
  onToast: (msg: string, tone?: "ok" | "warn" | "err" | "info") => void;
}) {
  const today = todayISO();
  const products = useMemo(() => (state.records.shopProducts || []) as GenericRecord[], [state.records.shopProducts]);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Supplements");
  const [price, setPrice] = useState(1200);
  const [stock, setStock] = useState(10);

  const [sellItem, setSellItem] = useState<GenericRecord | null>(null);
  const [sellQty, setSellQty] = useState(1);
  const [sellMemberId, setSellMemberId] = useState("");
  const [sellMethod, setSellMethod] = useState("UPI");

  const monthPrefix = today.slice(0, 7);
  const shopSalesMonth = state.payments
    .filter((p) => p.status === "Paid" && p.incomeType === "Shop" && (p.date || "").startsWith(monthPrefix))
    .reduce((s, p) => s + Number(p.amount || 0), 0);

  const lowStockCount = products.filter((p) => Number(p.stock || 0) <= 3).length;

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const item: GenericRecord = {
      id: uid("prd"),
      name: name.trim(),
      category,
      price: Math.max(0, Number(price || 0)),
      stock: Math.max(0, Math.floor(Number(stock || 0))),
      createdAt: new Date().toISOString(),
    };
    onSaveState(
      { ...state, records: { ...state.records, shopProducts: [item, ...products] } },
      `Added shop product ${String(item.name)}`,
    );
    setAddOpen(false);
    setName("");
    setPrice(1200);
    setStock(10);
    onToast("Product added to shop.", "ok");
  };

  const handleDelete = (p: GenericRecord) => {
    onSaveState(
      { ...state, records: { ...state.records, shopProducts: products.filter((x) => x.id !== p.id) } },
      `Removed shop product ${String(p.name || "")}`,
    );
    onToast("Product removed.", "info");
  };

  const handleSell = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellItem) return;
    const qty = Math.max(1, Math.floor(Number(sellQty || 1)));
    const available = Number(sellItem.stock || 0);
    if (qty > available) {
      onToast(`Only ${available} units left in stock.`, "warn");
      return;
    }
    const total = qty * Number(sellItem.price || 0);
    const member = state.members.find((m) => m.id === sellMemberId);
    const invNum = `${state.settings.invoicePrefix || "BDF"}-${state.settings.nextInvoiceNumber || 1001}`;
    const payment: PaymentEntry = {
      id: uid("pay"),
      invoiceNumber: invNum,
      memberId: member?.id || "walkin",
      memberName: member?.name || "Walk-in customer",
      amount: total,
      method: sellMethod,
      status: "Paid",
      incomeType: "Shop",
      date: today,
      plan: `${String(sellItem.name || "Item")} × ${qty}`,
      note: "Shop sale",
      createdAt: new Date().toISOString(),
    };
    const nextProducts = products.map((p) =>
      p.id === sellItem.id ? { ...p, stock: Math.max(0, available - qty) } : p,
    );
    onSaveState(
      {
        ...state,
        settings: { ...state.settings, nextInvoiceNumber: (state.settings.nextInvoiceNumber || 1001) + 1 },
        payments: [payment, ...state.payments],
        records: { ...state.records, shopProducts: nextProducts },
      },
      `Sold ${qty}× ${String(sellItem.name || "Item")} (${money(total)})`,
    );
    setSellItem(null);
    setSellQty(1);
    onToast(`Sale recorded — invoice ${invNum}.`, "ok");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--text-secondary)]">
          Sell protein, creatine, shakers, gloves, and merchandise with automatic stock tracking.
        </p>
        <Button variant="primary" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add product
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Products</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[var(--text-primary)]">{products.length}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Shop Sales (Month)</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#16A34A]">{money(shopSalesMonth)}</div>
        </Card>
        <Card padding="p-5">
          <div className="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Low Stock (≤3)</div>
          <div className="mt-2 font-mono-num text-3xl font-semibold text-[#D97706]">{lowStockCount}</div>
        </Card>
      </div>

      {products.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Package className="h-5 w-5" />}
            title="Your gym shop is empty"
            description="Add supplements, bottles, or accessories to sell right from the front desk."
            action={
              <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="h-4 w-4" />
                Add first product
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {products.map((p) => {
            const qty = Number(p.stock || 0);
            return (
              <Card key={p.id} padding="p-5" className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider">{String(p.category || "Gear")}</div>
                      <h3 className="mt-1 font-semibold text-base text-[var(--text-primary)]">{String(p.name || "Product")}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="h-8 w-8 rounded-lg neu-ghost flex items-center justify-center text-[var(--text-muted)] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)]">{money(Number(p.price || 0))}</span>
                    <span className={`text-xs font-medium ${qty <= 3 ? "text-[#D97706]" : "text-[#16A34A]"}`}>
                      {qty} in stock
                    </span>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={qty <= 0}
                  onClick={() => {
                    setSellItem(p);
                    setSellQty(1);
                  }}
                >
                  <ShoppingCart className="h-4 w-4" />
                  {qty > 0 ? "Sell item" : "Out of stock"}
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={addOpen} title="Add shop product" onClose={() => setAddOpen(false)} maxWidth="max-w-md">
        <form onSubmit={handleAddProduct} className="space-y-4">
          <div>
            <FieldLabel htmlFor="sh-name">Product Name</FieldLabel>
            <Input id="sh-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Whey Protein 1kg" />
          </div>
          <div>
            <FieldLabel htmlFor="sh-cat">Category</FieldLabel>
            <Select id="sh-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="Supplements">Supplements</option>
              <option value="Drinks">Drinks</option>
              <option value="Accessories">Accessories</option>
              <option value="Apparel">Apparel</option>
              <option value="Other">Other</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="sh-price">Price (₹)</FieldLabel>
              <Input id="sh-price" type="number" min={0} required value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            </div>
            <div>
              <FieldLabel htmlFor="sh-stock">Opening Stock</FieldLabel>
              <Input id="sh-stock" type="number" min={0} required value={stock} onChange={(e) => setStock(Number(e.target.value))} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Add Product</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(sellItem)} title={`Sell ${String(sellItem?.name || "")}`} onClose={() => setSellItem(null)} maxWidth="max-w-md">
        {sellItem ? (
          <form onSubmit={handleSell} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="sl-qty">Quantity</FieldLabel>
                <Input
                  id="sl-qty"
                  type="number"
                  min={1}
                  max={Number(sellItem.stock || 1)}
                  value={sellQty}
                  onChange={(e) => setSellQty(Number(e.target.value))}
                />
              </div>
              <div>
                <FieldLabel htmlFor="sl-method">Payment Method</FieldLabel>
                <Select id="sl-method" value={sellMethod} onChange={(e) => setSellMethod(e.target.value)}>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Card">Card</option>
                </Select>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="sl-member" hint="Optional">Member</FieldLabel>
              <Select id="sl-member" value={sellMemberId} onChange={(e) => setSellMemberId(e.target.value)}>
                <option value="">Walk-in customer</option>
                {state.members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            </div>
            <div className="neu-inset p-3 text-sm flex items-center justify-between">
              <span className="text-[var(--text-secondary)]">Total</span>
              <span className="font-mono-num font-bold text-[var(--text-primary)]">
                {money(sellQty * Number(sellItem.price || 0))}
              </span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setSellItem(null)}>Cancel</Button>
              <Button variant="primary" type="submit">Complete Sale</Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
