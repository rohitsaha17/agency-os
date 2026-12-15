"use client";

import { Glyph } from "@/components/ui/Glyph";
import { RequireCapability } from "@/components/layout/RequireCapability";
import { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Plus, Search, TrendingDown, RefreshCw, CheckCircle2, Clock, XCircle, Filter, Paperclip, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useDebounce } from "@/lib/hooks";
import { fileHref } from "@/lib/file-url";
import { formatMoney } from "@/lib/money";
import { useCurrentUser } from "@/lib/useCurrentUser";
import type { Expense, ExpenseCategory, ExpenseStatus, Project, ClientSummary } from "@/types";
import { Select } from "@/components/ui/Select";
import { todayKey } from "@/lib/date-key";
import { TableCards } from "@/components/ui/TableCards";

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  SOFTWARE_TOOLS: "Software & Tools",
  FREELANCER_PAYMENT: "Freelancer Payment",
  VENDOR_PAYMENT: "Vendor Payment",
  STOCK_ASSETS: "Stock Assets",
  PRINTING: "Printing",
  TRAVEL: "Travel",
  ADVERTISING: "Advertising",
  OFFICE: "Office & Overhead",
  EQUIPMENT: "Equipment",
  COMMISSIONS: "Commissions",
  OTHER: "Other",
};

const STATUS_COLORS: Record<ExpenseStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-blue-50 text-blue-700",
  REJECTED: "bg-red-50 text-red-700",
  PAID: "bg-emerald-50 text-emerald-700",
};

const STATUS_ICONS: Record<ExpenseStatus, React.ReactNode> = {
  PENDING: <Clock className="w-3 h-3" />,
  APPROVED: <CheckCircle2 className="w-3 h-3" />,
  REJECTED: <XCircle className="w-3 h-3" />,
  PAID: <CheckCircle2 className="w-3 h-3" />,
};

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED"];

function formatCurrency(amount: number, currency: string) {
  return formatMoney(amount, currency, { precision: 0 });
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const EMPTY_FORM = {
  title: "", description: "", category: "OTHER" as ExpenseCategory,
  amount: "", currency: "USD", date: todayKey(),
  status: "PENDING" as ExpenseStatus, projectId: "", clientId: "", userId: "",
  isReimbursable: false, receiptUrl: "", notes: "",
};

function ExpensesPageInner() {
  const toast   = useToast();
  const confirm = useConfirm();
  const searchParams = useSearchParams();
  const { user: currentUser } = useCurrentUser();
  // Stat cards aggregate across records → use the organization currency
  // (fixes the old hardcoded "$" while table rows showed "₹").
  const orgCurrency = currentUser?.organization?.currency ?? "USD";

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterClientId, setFilterClientId] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  // New expenses default to the organization currency instead of USD.
  useEffect(() => {
    if (currentUser?.organization?.currency) {
      setForm((f) => (f === EMPTY_FORM ? { ...f, currency: orgCurrency } : f));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgCurrency]);
  const [saving, setSaving] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [projects, setProjects] = useState<Pick<Project, "id" | "name">[]>([]);
  const [allProjectsFull, setAllProjectsFull] = useState<(Pick<Project, "id" | "name"> & { clientId?: string })[]>([]);
  const [clients, setClients] = useState<Pick<ClientSummary, "id" | "name" | "companyName">[]>([]);

  const debouncedSearch = useDebounce(search, 300);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (filterCategory) params.set("category", filterCategory);
    if (filterStatus) params.set("status", filterStatus);
    const res = await fetch(`/api/expenses?${params}`);
    if (res.ok) setExpenses(await res.json());
    setLoading(false);
  }, [debouncedSearch, filterCategory, filterStatus]);

  useEffect(() => { fetchExpenses(); }, [fetchExpenses]);

  // Fetch projects and clients on mount for filter dropdowns
  useEffect(() => {
    fetch("/api/projects").then((r) => r.json()).then((d) => {
      const list: (Pick<Project, "id" | "name"> & { clientId?: string })[] = Array.isArray(d.projects) ? d.projects : Array.isArray(d) ? d : [];
      setProjects(list);
      setAllProjectsFull(list);
    }).catch(() => {});
    fetch("/api/clients").then((r) => r.json()).then((d) => {
      const list = Array.isArray(d) ? d : (d.clients ?? []);
      setClients(list);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (addOpen) {
    }
  }, [addOpen]);

  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    let receiptUrl = form.receiptUrl;
    // Upload receipt file if selected. On failure, clear the staged file,
    // surface a toast, and abort so the user can retry/fix rather than
    // silently saving an expense with no receipt attached.
    if (receiptFile) {
      const fd = new FormData();
      fd.append("file", receiptFile);
      try {
        const uploadRes = await fetch("/api/files", { method: "POST", body: fd });
        if (uploadRes.ok) {
          const uploaded = await uploadRes.json();
          // QA-005: store the authenticated, org-scoped download path — not the
          // raw storage URL. Older rows keep whatever URL they already have.
          receiptUrl = uploaded.id ? fileHref(uploaded.id) : (uploaded.url || uploaded.fileUrl || "");
        } else {
          setReceiptFile(null);
          toast.error("Receipt upload failed. Please try again.");
          setSaving(false);
          return;
        }
      } catch {
        setReceiptFile(null);
        toast.error("Receipt upload failed. Please try again.");
        setSaving(false);
        return;
      }
    }
    const res = await fetch("/api/expenses", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, receiptUrl }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Expense added");
      setAddOpen(false); setForm({ ...EMPTY_FORM, currency: orgCurrency }); setReceiptFile(null); fetchExpenses();
    } else {
      toast.error("Failed to add expense");
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: "Delete expense?",
      message: "This expense record will be permanently removed.",
      confirmLabel: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    toast.success("Expense deleted");
    fetchExpenses();
  };

  const handleStatusChange = async (id: string, status: ExpenseStatus) => {
    const res = await fetch(`/api/expenses/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) fetchExpenses();
    else toast.error("Failed to update status");
  };

  // Build a projectId → clientId lookup from the full projects list
  const projectClientMap = new Map(
    allProjectsFull.filter((p) => p.clientId).map((p) => [p.id, p.clientId!])
  );

  const filteredExpenses = expenses.filter((e) => {
    if (filterProjectId && e.projectId !== filterProjectId) return false;
    if (filterClientId) {
      // Direct client link wins; fall back to the client of the linked project.
      const expClientId = e.clientId ?? (e.projectId ? projectClientMap.get(e.projectId) : undefined);
      if (expClientId !== filterClientId) return false;
    }
    return true;
  });

  const totalPaid = filteredExpenses.filter((e) => e.status === "PAID").reduce((s, e) => s + Number(e.amount), 0);
  const totalPending = filteredExpenses.filter((e) => e.status === "PENDING").reduce((s, e) => s + Number(e.amount), 0);
  const reimbursable = filteredExpenses.filter((e) => e.isReimbursable && e.status !== "REJECTED").reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div data-sticky-head className="page-strip px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex-shrink-0">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Expenses</h1>
            <p className="text-sm text-gray-500 mt-0.5">Track all outgoing costs across projects</p>
          </div>
          <Button icon={<Plus className="w-4 h-4" />} onClick={() => setAddOpen(true)}>New Expense</Button>
        </div>

      </div>
      <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-1 flex-shrink-0">
        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Expenses", value: filteredExpenses.length, sub: "records", icon: <Glyph name="expenses" className="w-4 h-4" /> },
            { label: "Paid", value: formatCurrency(totalPaid, orgCurrency), sub: "settled", icon: <Glyph name="wallet" className="w-4 h-4" /> },
            { label: "Pending", value: formatCurrency(totalPending, orgCurrency), sub: "awaiting approval", icon: <Clock className="w-4 h-4" /> },
            { label: "Reimbursable", value: formatCurrency(reimbursable, orgCurrency), sub: "to bill to client", icon: <RefreshCw className="w-4 h-4" /> },
          ].map((s) => (
            <div key={s.label} className="kpi">
              <div className="relative flex items-center gap-2.5 mb-2"><span className="kpi-icon !w-8 !h-8 !rounded-lg">{s.icon}</span><span className="text-xs font-medium text-gray-500">{s.label}</span></div>
              <p className="relative font-display text-xl font-semibold text-gray-900 tabular-nums truncate">{s.value}</p>
              <p className="relative text-xs text-gray-400">{s.sub}</p>
            </div>
          ))}
        </div>

      </div>
      {/* Filters stay pinned under the title (StickyHeads); the stats above scroll away. */}
      <div data-sticky-head className="px-4 sm:px-6 lg:px-8 py-3 flex-shrink-0">
        {/* Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
            <input
              value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses..." type="text"
              className="pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-56"
            />
          </div>
          <Select
            value={filterClientId}
            onChange={(v) => { setFilterClientId(v); setFilterProjectId(""); }}
            options={[{ value: "", label: "All Clients" }, ...clients.map((c) => ({ value: c.id, label: String(c.companyName ? `${c.companyName} (${c.name})` : c.name) }))]}
            size="sm"
          />
          <Select
            value={filterProjectId}
            onChange={(v) => setFilterProjectId(v)}
            options={[{ value: "", label: "All Projects" }, ...allProjectsFull.filter((p) => !filterClientId || p.clientId === filterClientId).map((p) => ({ value: p.id, label: p.name }))]}
            size="sm"
          />
          <Select
            value={filterCategory}
            onChange={(v) => setFilterCategory(v)}
            options={[{ value: "", label: "All Categories" }, ...(Object.entries(CATEGORY_LABELS) as [ExpenseCategory, string][]).map(([v, l]) => ({ value: v, label: l }))]}
            size="sm"
          />
          <Select
            value={filterStatus}
            onChange={(v) => setFilterStatus(v)}
            options={[{ value: "", label: "All Statuses" }, ...(["PENDING", "APPROVED", "PAID", "REJECTED"] as ExpenseStatus[]).map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() }))]}
            size="sm"
          />
          {(filterCategory || filterStatus || search || filterProjectId || filterClientId) && (
            <button onClick={() => { setSearch(""); setFilterCategory(""); setFilterStatus(""); setFilterProjectId(""); setFilterClientId(""); }} className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-6 overflow-auto">
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="bg-white border border-gray-200 rounded-xl p-4 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-1/3" />
              </div>
            ))}
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <TrendingDown className="w-6 h-6 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-600 mb-1">
              {filterProjectId || filterClientId || filterCategory || filterStatus || search ? "No expenses match your filters" : "No expenses yet"}
            </p>
            <p className="text-xs text-gray-400 mb-5">
              {filterProjectId || filterClientId || filterCategory || filterStatus || search ? "Try adjusting your filters" : "Track costs for projects, tools, freelancers, and more"}
            </p>
            {!filterProjectId && !filterClientId && !filterCategory && !filterStatus && !search && (
              <Button size="sm" icon={<Plus className="w-3.5 h-3.5" />} onClick={() => setAddOpen(true)}>Add First Expense</Button>
            )}
          </div>
        ) : (
          <TableCards>
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <div className="sticky-head overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-xs font-medium text-gray-400 uppercase tracking-wide">
                  <th className="text-left px-5 py-3">Title</th>
                  <th className="text-left px-5 py-3">Category</th>
                  <th className="text-left px-5 py-3">Project</th>
                  <th className="text-left px-5 py-3">Date</th>
                  <th className="text-right px-5 py-3">Amount</th>
                  <th className="text-center px-5 py-3">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredExpenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-gray-50 transition-colors group">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900 inline-flex items-center gap-1.5">
                        {exp.title}
                        {exp.receiptUrl && (
                          <a href={exp.receiptUrl} target="_blank" rel="noreferrer" title="View receipt"
                            onClick={(e) => e.stopPropagation()}
                            className="text-gray-400 hover:text-indigo-600 transition-colors">
                            <Paperclip className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </p>
                      {exp.isReimbursable && (
                        <span className="text-[10px] text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded font-medium">Reimbursable</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{CATEGORY_LABELS[exp.category]}</td>
                    <td className="px-5 py-3 text-gray-500">
                      {exp.project && <Link href={`/projects/${exp.project.id}`} className="text-indigo-600 hover:underline">{exp.project.name}</Link>}
                      {!exp.project && <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-5 py-3 text-gray-500 whitespace-nowrap">{formatDate(exp.date)}</td>
                    <td className="px-5 py-3 text-right font-semibold text-gray-900">
                      {formatCurrency(Number(exp.amount), exp.currency)}
                    </td>
                    <td className="px-5 py-3 text-center">
                      <div className="relative inline-block">
                        <Select
                          value={exp.status}
                          onChange={(v) => handleStatusChange(exp.id, v as ExpenseStatus)}
                          options={(["PENDING", "APPROVED", "PAID", "REJECTED"] as ExpenseStatus[]).map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() }))}
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <button
                        onClick={() => handleDelete(exp.id)}
                        className="opacity-0 group-hover:opacity-100 text-xs text-red-500 hover:text-red-700 transition-surface duration-150"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          </TableCards>
        )}
      </div>

      {/* Add Expense Modal */}
      {addOpen && (
        <Modal
          open={addOpen}
          title="New Expense"
          onClose={() => setAddOpen(false)}
          width="max-w-lg"
          footer={
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
              {/* Outside the <form>, so it needs to name the form it submits. */}
              <Button type="submit" form="new-expense-form" loading={saving}>Add Expense</Button>
            </div>
          }
        >
          <form id="new-expense-form" onSubmit={handleAdd} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Title *</label>
              <input value={form.title} onChange={(e) => set("title", e.target.value)} required
                placeholder="e.g. Stock photos for homepage"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Amount *</label>
                <input value={form.amount} onChange={(e) => set("amount", e.target.value)} required type="number" step="0.01"
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Currency</label>
                <Select
                  value={form.currency}
                  onChange={(v) => set("currency", v)}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Category</label>
                <Select
                  value={form.category}
                  onChange={(v) => set("category", v)}
                  options={(Object.entries(CATEGORY_LABELS) as [ExpenseCategory, string][]).map(([v, l]) => ({ value: v, label: l }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Date</label>
                <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Project</label>
                <Select
                  value={form.projectId}
                  onChange={(v) => set("projectId", v)}
                  options={[{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: `${p.name}` }))]}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Notes</label>
              <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2}
                placeholder="Optional notes..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Receipt / Attachment</label>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-gray-600">
                  <Upload className="w-3.5 h-3.5" />
                  {receiptFile ? receiptFile.name : "Upload receipt"}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      setReceiptFile(f);
                    }}
                  />
                </label>
                {receiptFile && (
                  <button type="button" onClick={() => setReceiptFile(null)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input type="checkbox" id="reimb" checked={form.isReimbursable}
                onChange={(e) => set("isReimbursable", e.target.checked)}
                className="w-4 h-4 text-indigo-600 rounded"
              />
              <label htmlFor="reimb" className="text-sm text-gray-700">Reimbursable (bill to client)</label>
            </div>

          </form>
        </Modal>
      )}
    </div>
  );
}

function ExpensesPageBody() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500" /></div>}>
      <ExpensesPageInner />
    </Suspense>
  );
}

// Hiding the nav link was never a guard — the URL still worked.
export default function ExpensesPage() {
  return (
    <RequireCapability capability="expenses.create" what="Expenses">
      <ExpensesPageBody />
    </RequireCapability>
  );
}
