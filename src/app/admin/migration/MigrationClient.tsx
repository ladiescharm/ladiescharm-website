"use client";

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Loader2,
  RefreshCw,
  Boxes,
  Calculator,
  Sparkles,
  CheckCircle2,
  ChevronRight,
  AlertTriangle,
  Undo2,
  Play,
  RotateCcw,
  Search,
  ArrowUp,
  ArrowDown,
  Filter,
} from "lucide-react";

// ── SSE helper ──────────────────────────────────────────────────────────────

type StepEvent = {
  type: "step_start" | "step_progress" | "step_complete" | "step_error" | "done" | "error" | "quota_exceeded";
  step?: number;
  message?: string;
  progress?: number;
  data?: Record<string, unknown>;
  offset?: number;
};

function useSSE() {
  const abortRef = useRef<AbortController | null>(null);

  const run = useCallback(async (url: string, onEvent: (e: StepEvent) => void) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch(url, { method: "POST", signal: ctrl.signal });
      if (!res.ok) {
        const text = await res.text();
        onEvent({ type: "error", message: `HTTP ${res.status}: ${text.slice(0, 200)}` });
        return;
      }
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              onEvent(JSON.parse(line.slice(6)));
            } catch {}
          }
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      onEvent({ type: "error", message: err instanceof Error ? err.message : "Connection failed" });
    }
  }, []);

  const abort = useCallback(() => abortRef.current?.abort(), []);
  return { run, abort };
}

// ── Layout helpers ──────────────────────────────────────────────────────────

function SectionHeading({ title, hint, icon: Icon }: {
  title: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-start gap-2.5 py-4 border-b border-border mb-6">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary mt-0.5">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground mt-1 normal-case tracking-normal">{hint}</p>}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6 items-start py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function ProgressBar({ value, className = "" }: { value: number; className?: string }) {
  return (
    <div className={`w-full bg-muted rounded-full overflow-hidden ${className}`}>
      <div
        className="h-full bg-primary transition-all duration-300 rounded-full"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function StepIndicator({ steps, currentStep }: { steps: string[]; currentStep: number }) {
  return (
    <div className="flex items-center gap-1 text-xs flex-wrap">
      {steps.map((label, i) => {
        const status = i < currentStep ? "done" : i === currentStep ? "active" : "pending";
        return (
          <div key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="w-3 h-3 text-muted-foreground" />}
            <span className={`px-2 py-0.5 rounded-full font-medium ${
              status === "done" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
              : status === "active" ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground"
            }`}>
              {status === "done" ? "✓ " : ""}{label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Always-visible progress row — idle state included, nothing pops in/out. */
function ProgressField({ running, progress, message }: { running: boolean; progress: number; message: string }) {
  return (
    <Field label="Progress">
      <div className="space-y-2">
        <ProgressBar value={progress} className="h-2" />
        <p className="text-xs text-muted-foreground">
          {running ? message || "Working..." : progress >= 100 ? "Completed." : "Idle — press the action button to run."}
        </p>
      </div>
    </Field>
  );
}

// ── Sync Stock Section ──────────────────────────────────────────────────────

function SyncStockSection() {
  const { run } = useSSE();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{ checked: number; updated: number; notInCatalog: number } | null>(null);

  function handleSync() {
    setRunning(true);
    setProgress(0);
    setMessage("Starting stock sync...");
    setResult(null);
    run("/api/admin/migration/sync-stock", (e) => {
      if (e.type === "step_progress") { setProgress(e.progress ?? 0); setMessage(e.message ?? ""); }
      else if (e.type === "done") {
        const d = e.data as any;
        setResult({ checked: d.checked ?? 0, updated: d.updated ?? 0, notInCatalog: d.not_in_catalog ?? 0 });
        setProgress(100); setRunning(false); toast.success("Stock sync complete");
      } else if (e.type === "error") { setMessage(e.message ?? "Failed"); setRunning(false); toast.error(e.message ?? "Stock sync failed"); }
    });
  }

  return (
    <div>
      <SectionHeading title="Sync Stock" icon={Boxes} hint="Push Daraz stock levels onto linked website products." />
      <Field label="Action" hint="Run stock sync now">
        <Button onClick={handleSync} disabled={running} variant="outline" size="sm" className="gap-2">
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Boxes className="w-3.5 h-3.5" />}
          {running ? "Syncing..." : "Sync Stock"}
        </Button>
      </Field>
      <ProgressField running={running} progress={progress} message={message} />
      <Field label="Result">
        {result ? (
          <div className="text-xs text-muted-foreground space-y-1">
            <p>Checked: {result.checked} | Updated: {result.updated}</p>
            {result.notInCatalog > 0 && <p className="text-amber-600">Not in catalog: {result.notInCatalog}</p>}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">—</p>
        )}
      </Field>
    </div>
  );
}

// ── Sync Daraz Section ──────────────────────────────────────────────────────

const DARAZ_STEPS = ["Fetch Catalog", "Compare IDs", "AI Rewrite", "Notify"];

function SyncDarazSection() {
  const { run } = useSSE();
  const [running, setRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [stepMessages, setStepMessages] = useState<string[]>(["", "", "", ""]);
  const [stepProgresses, setStepProgresses] = useState([0, 0, 0, 0]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  function handleSync() {
    setRunning(true); setCurrentStep(0);
    setStepMessages(["Starting...", "", "", ""]); setStepProgresses([0, 0, 0, 0]); setResult(null);
    run("/api/admin/migration/sync-daraz", (e) => {
      if (e.type === "step_start" && e.step != null) {
        setCurrentStep(e.step);
        setStepMessages((p) => { const n = [...p]; n[e.step!] = e.message ?? ""; return n; });
      } else if (e.type === "step_progress" && e.step != null) {
        if (e.progress != null) setStepProgresses((p) => { const n = [...p]; n[e.step!] = e.progress!; return n; });
        setStepMessages((p) => { const n = [...p]; n[e.step!] = e.message ?? ""; return n; });
      } else if (e.type === "step_complete" && e.step != null) {
        setStepProgresses((p) => { const n = [...p]; n[e.step!] = 100; return n; });
        setStepMessages((p) => { const n = [...p]; n[e.step!] = e.message ?? "Done"; return n; });
      } else if (e.type === "done") {
        setResult(e.data ?? null); setRunning(false); setCurrentStep(3); toast.success("Daraz sync complete");
      } else if (e.type === "error") {
        setRunning(false); toast.error(e.message ?? "Daraz sync failed");
        setStepMessages((p) => { const n = [...p]; if (currentStep >= 0) n[currentStep] = `Error: ${e.message}`; return n; });
      }
    });
  }

  return (
    <div>
      <SectionHeading title="Sync Daraz" icon={RefreshCw} hint="Full catalog sync broken into visible steps." />
      <Field label="Action" hint="Run full Daraz catalog sync">
        <Button onClick={handleSync} disabled={running} variant="outline" size="sm" className="gap-2">
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
          {running ? "Syncing..." : "Sync Daraz"}
        </Button>
      </Field>
      <Field label="Steps">
        <div className={`space-y-3 transition-opacity ${running || currentStep >= 0 ? "" : "opacity-50"}`}>
          <StepIndicator steps={DARAZ_STEPS} currentStep={currentStep} />
          {DARAZ_STEPS.map((label, i) => (
            <div key={i} className={`space-y-1 ${currentStep >= 0 && i > currentStep ? "opacity-40" : ""}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">{label}</span>
                {i < currentStep ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                  : i === currentStep && running ? <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  : i === currentStep && stepProgresses[i] === 100 ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : null}
              </div>
              <ProgressBar value={stepProgresses[i]} className="h-1.5" />
              {stepMessages[i] && <p className="text-[11px] text-muted-foreground">{stepMessages[i]}</p>}
            </div>
          ))}
        </div>
      </Field>
      <Field label="Result">
        {result ? (
          <div className="text-xs text-muted-foreground space-y-1 bg-muted/50 rounded-lg p-3">
            <p>Total: {(result as any).total_ids} | New: {((result as any).new_ids?.length ?? 0)} | Missing: {((result as any).missing_ids?.length ?? 0)}</p>
            {(result as any).whatsapp_skipped && <p className="text-amber-600">WhatsApp not configured</p>}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">—</p>
        )}
      </Field>
    </div>
  );
}

// ── Recalculate SKUs Section ────────────────────────────────────────────────

function RecalculateSKUSection() {
  const { run } = useSSE();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [source, setSource] = useState<"title" | "daraz">("title");
  const [result, setResult] = useState<{ total: number; updated: number; skipped?: number } | null>(null);

  function handleRecalc() {
    setRunning(true); setProgress(0); setMessage("Starting..."); setResult(null);
    run(`/api/admin/migration/recalculate-skus?source=${source}`, (e) => {
      if (e.type === "step_progress") { setProgress(e.progress ?? 0); setMessage(e.message ?? ""); }
      else if (e.type === "done") {
        const d = e.data as any;
        setResult({ total: d.total ?? 0, updated: d.updated ?? 0, skipped: d.skipped ?? 0 });
        setProgress(100); setRunning(false); toast.success(source === "daraz" ? "SKUs imported from Daraz" : "SKU recalculation complete");
      } else if (e.type === "error") { setProgress(100); setRunning(false); toast.error(e.message ?? "Failed"); }
    });
  }

  return (
    <div>
      <SectionHeading
        title="Recalculate SKUs"
        icon={Calculator}
        hint="Override every product's SKU — either regenerate it from the title with the built-in SKU maker, or import the seller SKU from the linked Daraz listing."
      />
      <Field label="Source" hint="Where the new SKUs come from">
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as typeof source)}
          disabled={running}
          className="text-sm border border-border rounded-md px-3 py-1.5 bg-background text-foreground"
        >
          <option value="title">SKU maker — regenerate from product title</option>
          <option value="daraz">Import from Daraz — use the listing&apos;s seller SKU</option>
        </select>
      </Field>
      <Field label="Action" hint="Applies to ALL products and overrides current SKUs">
        <Button onClick={handleRecalc} disabled={running} variant="outline" size="sm" className="gap-2">
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calculator className="w-3.5 h-3.5" />}
          {running
            ? "Working..."
            : source === "daraz"
              ? "Import SKUs from Daraz"
              : "Recalculate All SKUs"}
        </Button>
      </Field>
      <ProgressField running={running} progress={progress} message={message} />
      <Field label="Result">
        {result ? (
          <p className="text-xs text-muted-foreground">
            Total: {result.total} | Updated: {result.updated}
            {result.skipped ? ` | No Daraz link: ${result.skipped}` : ""}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">—</p>
        )}
      </Field>
    </div>
  );
}

// ── AI Batch Section ────────────────────────────────────────────────────────

type AiAction = "recategorize" | "rewrite_highlights" | "rewrite_descriptions" | "rewrite_titles" | "generate_tags";
const AI_ACTIONS: { value: AiAction; label: string }[] = [
  { value: "recategorize", label: "Recategorize" },
  { value: "rewrite_highlights", label: "Rewrite Highlights" },
  { value: "rewrite_descriptions", label: "Rewrite Descriptions" },
  { value: "rewrite_titles", label: "Rewrite Titles" },
  { value: "generate_tags", label: "Generate Tags" },
];

type Product = {
  id: number; name: string; slug: string; description: string; highlights: string;
  category: string | null; categoryId: number | null; sku: string | null; tags: string[];
};

type CategoryOption = { id: number; name: string };
type EditableField = "name" | "product_description" | "highlights" | "tags" | "category_id";

type StatusFilter = "all" | "changed" | "unchanged" | "pending";
type SortKey = "name" | "category" | "status";
interface SortState {
  key: SortKey;
  dir: "asc" | "desc";
}

// Session-only AI audit trail — lives in sessionStorage, gone when the window closes.
type SessionEntry = { status: "changed" | "unchanged"; before?: Record<string, unknown> };
const SESSION_KEY = "migration_ai_session";

const STATUS_RANK: Record<Exclude<StatusFilter, "all">, number> = { pending: 0, unchanged: 1, changed: 2 };

function AIBatchSection() {
  const { run } = useSSE();
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedAction, setSelectedAction] = useState<AiAction>("rewrite_descriptions");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [processedTotal, setProcessedTotal] = useState(0);
  const [quotaHit, setQuotaHit] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState>({ key: "name", dir: "asc" });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aiSession, setAiSession] = useState<Record<number, SessionEntry>>({});
  const [editing, setEditing] = useState<{ id: number; field: EditableField } | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) setAiSession(JSON.parse(raw));
    } catch {}
    loadAllProducts();
  }, []);

  /** Merge server results into the session audit trail. */
  function mergeSessionResults(results: Array<{ id: number; updated: boolean; before?: Record<string, unknown>; error?: string }>) {
    setAiSession((prev) => {
      const next = { ...prev };
      for (const r of results) {
        if (r.error) continue;
        next[r.id] = {
          status: r.updated ? "changed" : "unchanged",
          ...(r.updated && r.before ? { before: r.before } : next[r.id]?.before ? { before: next[r.id].before } : {}),
        };
      }
      try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function loadAllProducts() {
    setLoading(true);
    setLoadError(null);
    fetch("/api/admin/migration/ai-batch?action=list-products")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setLoadError(data.error);
          setAllProducts([]);
        } else {
          setAllProducts(data.products ?? []);
          setCategories(data.categories ?? []);
        }
        setLoading(false);
      })
      .catch(() => { toast.error("Failed to load products"); setLoading(false); });
  }

  function getStatus(product: Product): Exclude<StatusFilter, "all"> {
    const entry = aiSession[product.id];
    if (!entry) return "pending";
    return entry.status === "changed" ? "changed" : "unchanged";
  }

  // ── Inline editing ────────────────────────────────────────────────────────

  function getRawValue(product: Product, field: EditableField): string {
    switch (field) {
      case "name": return product.name;
      case "product_description": return product.description;
      case "highlights": return product.highlights;
      case "tags": return product.tags.join(", ");
      case "category_id": return product.categoryId != null ? String(product.categoryId) : "";
    }
  }

  function startEdit(product: Product, field: EditableField) {
    if (running) return;
    setEditing({ id: product.id, field });
    setDraft(getRawValue(product, field));
  }

  async function commitEdit(product: Product, field: EditableField) {
    setEditing(null);
    if (draft === getRawValue(product, field)) return;

    try {
      const res = await fetch("/api/admin/migration/ai-batch?action=edit-field", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, field, value: draft }),
      });
      const d = await res.json().catch(() => ({ success: res.ok }));
      if (!res.ok || d.success === false) throw new Error(d.error ?? `HTTP ${res.status}`);
      toast.success("Saved");
      loadAllProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    }
  }

  function categoryName(id: number | null): string {
    if (id == null) return "";
    return categories.find((c) => c.id === id)?.name ?? `Category #${id}`;
  }

  /** Original value struck through under a cell the AI changed this session. */
  function getOriginalDisplay(product: Product, field: EditableField): string | null {
    const before = aiSession[product.id]?.before;
    if (!before || before[field] === undefined) return null;
    const v = before[field];
    if (field === "tags") return Array.isArray(v) ? v.map(String).join(", ") : null;
    if (field === "category_id") {
      const n = Number(v);
      return Number.isFinite(n) ? categoryName(n) : null;
    }
    return typeof v === "string" ? v : null;
  }

  // ── Batch runs ────────────────────────────────────────────────────────────

  function handleStartFrom(product: Product) {
    const idx = allProducts.findIndex((p) => p.id === product.id);
    if (idx < 0) return;
    processBatches(allProducts.slice(idx).map((p) => p.id), 0, `from "${product.name}"`);
  }

  function handleProcessAll() {
    processBatches(allProducts.map((p) => p.id), 0);
  }

  function handleRepass(product: Product) {
    if (running) return;
    setQuotaHit(false);
    setMessage(`Re-running AI on "${product.name}"...`);
    run(`/api/admin/migration/ai-batch?action=${selectedAction}&ids=${product.id}&offset=0`, (e) => {
      if (e.type === "step_progress") { setMessage(e.message ?? ""); }
      else if (e.type === "done") {
        const d = e.data as any;
        mergeSessionResults(d.results ?? []);
        toast.success(d.processed ? `AI updated "${product.name}"` : `"${product.name}" unchanged by AI`);
        loadAllProducts();
        setMessage("");
      } else if (e.type === "quota_exceeded") {
        setQuotaHit(true); toast.warning("Gemini quota reached");
        setMessage("");
      } else if (e.type === "error") {
        toast.error(e.message ?? "AI re-pass failed");
        setMessage("");
      }
    });
  }

  /** Sends ids to AI 10 at a time, auto-continuing until done or quota hit.
   *  Stays in `running` state the whole way; refreshes statuses after each batch. */
  function processBatches(ids: number[], startIdx: number, scope = "") {
    if (ids.length === 0) return;
    setEditing(null);
    setRunning(true); setProgress(0); setQuotaHit(false);

    function step(idx: number) {
      const batch = ids.slice(idx, idx + 10);
      if (batch.length === 0) {
        setRunning(false);
        setMessage(`Done — processed ${ids.length} product(s)${scope ? ` ${scope}` : ""}.`);
        loadAllProducts();
        toast.success(`All ${ids.length} product(s) processed`);
        return;
      }
      setMessage(
        `Processing products ${startIdx + idx + 1}–${startIdx + idx + batch.length} of ${startIdx + ids.length}${scope ? ` ${scope}` : ""}...`
      );

      run(`/api/admin/migration/ai-batch?action=${selectedAction}&ids=${batch.join(",")}&offset=${startIdx + idx}`, (e) => {
        if (e.type === "step_progress") { setProgress(e.progress ?? 0); setMessage(e.message ?? ""); }
        else if (e.type === "done") {
          const d = e.data as any;
          setProcessedTotal((p) => p + (d.processed ?? 0));
          mergeSessionResults(d.results ?? []);
          loadAllProducts(); // live status refresh between batches
          setTimeout(() => step(idx + 10), 500);
        } else if (e.type === "quota_exceeded") {
          setQuotaHit(true); setRunning(false);
          loadAllProducts();
          setMessage(`Gemini quota reached at product ${startIdx + idx + 1}. Use "Start from here" on a pending product to resume.`);
          toast.warning("Gemini quota reached");
        } else if (e.type === "error") {
          setRunning(false); loadAllProducts();
          toast.error(e.message ?? "AI batch failed");
          setMessage("");
        }
      });
    }

    step(startIdx);
  }

  function handleRevert(product: Product) {
    const entry = aiSession[product.id];
    if (!entry?.before || Object.keys(entry.before).length === 0) {
      toast.error("No original saved for this session");
      return;
    }
    fetch("/api/admin/migration/ai-batch?action=revert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: product.id, values: entry.before }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setAiSession((prev) => {
            const next = { ...prev };
            delete next[product.id];
            try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(next)); } catch {}
            return next;
          });
          toast.success("Reverted to original");
          loadAllProducts();
        } else toast.error("Failed to revert");
      })
      .catch(() => toast.error("Failed to revert"));
  }

  // ── Derived view ──────────────────────────────────────────────────────────

  const filteredProducts = useMemo(() => {
    let rows = allProducts;
    if (statusFilter !== "all") rows = rows.filter((p) => getStatus(p) === statusFilter);
    const q = search.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          (p.sku ?? "").toLowerCase().includes(q)
      );
    }
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      switch (sort.key) {
        case "category":
          return dir * (a.category ?? "").localeCompare(b.category ?? "");
        case "status":
          return dir * (STATUS_RANK[getStatus(a)] - STATUS_RANK[getStatus(b)]);
        default:
          return dir * a.name.localeCompare(b.name);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allProducts, statusFilter, search, sort, aiSession]);

  const statusCounts = useMemo(() => ({
    all: allProducts.length,
    changed: allProducts.filter((p) => getStatus(p) === "changed").length,
    unchanged: allProducts.filter((p) => getStatus(p) === "unchanged").length,
    pending: allProducts.filter((p) => getStatus(p) === "pending").length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [allProducts, aiSession]);

  const hasFilters = search !== "" || statusFilter !== "all";

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));

  const sortHead = (label: string, k: SortKey, className = "") => (
    <th className={`text-left px-3 py-2 font-medium text-muted-foreground ${className}`}>
      <button
        type="button"
        onClick={() => toggleSort(k)}
        className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        aria-label={`Sort by ${label}`}
      >
        {label}
        {sort.key === k &&
          (sort.dir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
      </button>
    </th>
  );

  /** Click-to-edit cell wrapper: renders editor while active, display otherwise. */
  function Cell({
    product, field, display, multiline = false,
  }: {
    product: Product;
    field: EditableField;
    display: React.ReactNode;
    multiline?: boolean;
  }) {
    const isActive = editing?.id === product.id && editing.field === field;
    const original = getOriginalDisplay(product, field);

    if (isActive) {
      const commit = () => commitEdit(product, field);
      const cancel = () => setEditing(null);

      // Category edits pick from the real category list
      if (field === "category_id") {
        return (
          <select
            autoFocus
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              commitEdit(product, field);
            }}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
            }}
            className="w-full text-xs border border-rose-petal/60 rounded px-2 py-1 bg-background"
          >
            <option value="">— No category —</option>
            {categories.map((c) => (
              <option key={c.id} value={String(c.id)}>{c.name}</option>
            ))}
          </select>
        );
      }

      return (
        multiline ? (
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
            }}
            className="w-full text-xs border border-rose-petal/60 rounded px-2 py-1 bg-background min-h-[80px]"
            rows={4}
          />
        ) : (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") cancel();
              if (e.key === "Enter") commit();
            }}
            className="w-full text-xs border border-rose-petal/60 rounded px-2 py-1 bg-background"
          />
        )
      );
    }

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => startEdit(product, field)}
        onKeyDown={(e) => {
          if (e.key === "Enter") startEdit(product, field);
        }}
        title="Click to edit"
        className="cursor-text rounded hover:bg-muted/60 transition-colors -mx-1 px-1 py-0.5"
      >
        {display}
        {original && (
          <span className="block text-[10px] text-muted-foreground/70 line-through truncate max-w-full" title={`Original: ${original}`}>
            {original}
          </span>
        )}
      </div>
    );
  }

  return (
    <div>
      <SectionHeading
        title="AI Batch Processing"
        icon={Sparkles}
        hint="Pick what the batch should do and run it. Every field is editable in place — click any cell."
      />

      {/* Controls */}
      <Field label="AI Action" hint="What AI should do when you run a batch">
        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={selectedAction}
            onChange={(e) => setSelectedAction(e.target.value as AiAction)}
            className="text-sm border border-border rounded-md px-3 py-1.5 bg-background text-foreground"
            disabled={running}
          >
            {AI_ACTIONS.map((a) => (
              <option key={a.value} value={a.value}>{a.label}</option>
            ))}
          </select>
          <Button onClick={handleProcessAll} disabled={running || loading || allProducts.length === 0} size="sm" className="gap-2">
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {running ? "Processing..." : `Process All ${allProducts.length} Products`}
          </Button>
          <Button onClick={loadAllProducts} variant="ghost" size="sm" disabled={loading || running}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </Field>

      <ProgressField running={running} progress={progress} message={message} />

      <Field label="Processed">
        <p className="text-xs text-muted-foreground">{processedTotal > 0 ? `${processedTotal} product(s) processed by AI this session.` : "—"}</p>
      </Field>

      {quotaHit && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 mb-4">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-medium text-amber-700 dark:text-amber-400">Gemini quota reached</p>
            <p className="text-amber-600 dark:text-amber-500 mt-0.5">Resume tomorrow via &ldquo;Start from here&rdquo; on a pending product.</p>
          </div>
        </div>
      )}

      {loadError && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-destructive/5 border border-destructive/30 mb-4">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-medium text-destructive">Failed to load products</p>
            <p className="text-muted-foreground mt-0.5">{loadError}</p>
          </div>
        </div>
      )}

      {/* Toolbar: search + status filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-card p-3 rounded-xl border border-border my-4">
        <div className="relative flex-1 max-w-xs">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, slug or SKU..."
            className="pl-9 text-sm h-9"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted-foreground flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
          </span>
          {(["all", "changed", "unchanged", "pending"] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                statusFilter === s
                  ? s === "changed" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                    : s === "unchanged" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                    : s === "pending" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                    : "bg-primary/10 text-primary"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              {s === "all" ? "All" : s === "changed" ? "AI Changed" : s === "unchanged" ? "AI Unchanged" : "Pending"}
              <span className="ml-1.5 text-[10px] opacity-70">{statusCounts[s]}</span>
            </button>
          ))}
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
              }}
              className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Reset
            </button>
          )}
        </div>
        <span className="sm:ml-auto text-xs text-muted-foreground whitespace-nowrap">
          {filteredProducts.length} of {allProducts.length}
        </span>
      </div>

      {/* Product table — every AI-editable field is click-to-edit in place */}
      {loading ? (
        <div className="py-8 text-center text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading products...</div>
      ) : filteredProducts.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">
          {hasFilters ? "No products match these filters." : "No products yet."}
        </div>
      ) : (
        <div className="border border-border rounded-lg overflow-hidden overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                {sortHead("Status", "status", "w-28")}
                {sortHead("Title", "name", "w-56")}
                {sortHead("Category", "category", "w-36")}
                <th className="text-left px-3 py-2 font-medium text-muted-foreground w-64">Description</th>
                <th className="text-left px-3 py-2 font-medium text-muted-foreground w-48">Highlights</th>
                <th className="text-left px-3 py-2 font-medium text-muted-foreground w-44">Tags</th>
                <th className="text-right px-3 py-2 font-medium text-muted-foreground w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => {
                const status = getStatus(product);

                return (
                  <tr key={product.id} className="border-b border-border last:border-0 hover:bg-muted/20 align-top">
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        status === "changed" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : status === "unchanged" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                      }`}>
                        {status === "changed" ? "AI Changed" : status === "unchanged" ? "AI Unchanged" : "Pending"}
                      </span>
                    </td>

                    <td className="px-3 py-2">
                      <Cell
                        product={product}
                        field="name"
                        display={
                          <>
                            <p className="font-medium line-clamp-2" title={product.name}>{product.name}</p>
                            <p className="text-[10px] text-muted-foreground">{product.sku ?? "No SKU"}</p>
                          </>
                        }
                      />
                    </td>

                    <td className="px-3 py-2">
                      <Cell
                        product={product}
                        field="category_id"
                        display={<p className="text-xs truncate" title={categoryName(product.categoryId)}>{categoryName(product.categoryId) || "—"}</p>}
                      />
                    </td>

                    <td className="px-3 py-2">
                      <Cell
                        product={product}
                        field="product_description"
                        multiline
                        display={
                          <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-line" title={product.description}>
                            {product.description || "—"}
                          </p>
                        }
                      />
                    </td>

                    <td className="px-3 py-2">
                      <Cell
                        product={product}
                        field="highlights"
                        multiline
                        display={
                          <p className="text-xs text-muted-foreground line-clamp-3 whitespace-pre-line" title={product.highlights}>
                            {product.highlights || "—"}
                          </p>
                        }
                      />
                    </td>

                    <td className="px-3 py-2">
                      <Cell
                        product={product}
                        field="tags"
                        display={
                          <div className="flex flex-wrap gap-1">
                            {product.tags.length > 0
                              ? product.tags.map((t) => (
                                  <span key={t} className="px-1.5 py-0.5 rounded bg-muted text-[10px] text-muted-foreground">{t}</span>
                                ))
                              : <span className="text-xs text-muted-foreground">—</span>}
                          </div>
                        }
                      />
                    </td>

                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {status === "changed" && (
                          <Button
                            size="sm" variant="ghost" className="h-6 w-6 p-0 text-destructive hover:text-destructive"
                            title="Revert to original"
                            disabled={running}
                            onClick={() => handleRevert(product)}
                          >
                            <Undo2 className="w-3 h-3" />
                          </Button>
                        )}
                        <Button
                          size="sm" variant="ghost" className="h-6 w-6 p-0"
                          title={`Re-pass with AI (${AI_ACTIONS.find((a) => a.value === selectedAction)?.label})`}
                          disabled={running}
                          onClick={() => handleRepass(product)}
                        >
                          <RotateCcw className="w-3 h-3" />
                        </Button>
                        <Button
                          size="sm" variant="ghost" className="h-6 w-6 p-0"
                          title="Start batch from here"
                          disabled={running}
                          onClick={() => handleStartFrom(product)}
                        >
                          <Play className="w-3 h-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Main ────────────────────────────────────────────────────────────────────

export function MigrationClient() {
  return (
    <Tabs defaultValue="stock">
      <TabsList className="mb-2 flex-wrap h-auto">
        <TabsTrigger value="stock" className="gap-1.5">
          <Boxes className="h-3.5 w-3.5" />
          Stock Sync
        </TabsTrigger>
        <TabsTrigger value="daraz" className="gap-1.5">
          <RefreshCw className="h-3.5 w-3.5" />
          Daraz Sync
        </TabsTrigger>
        <TabsTrigger value="skus" className="gap-1.5">
          <Calculator className="h-3.5 w-3.5" />
          SKUs
        </TabsTrigger>
        <TabsTrigger value="ai" className="gap-1.5">
          <Sparkles className="h-3.5 w-3.5" />
          AI Tools
        </TabsTrigger>
      </TabsList>

      <TabsContent value="stock">
        <SyncStockSection />
      </TabsContent>

      <TabsContent value="daraz">
        <SyncDarazSection />
      </TabsContent>

      <TabsContent value="skus">
        <RecalculateSKUSection />
      </TabsContent>

      <TabsContent value="ai">
        <AIBatchSection />
      </TabsContent>
    </Tabs>
  );
}
