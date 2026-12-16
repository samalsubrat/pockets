"use client";

import Papa from "papaparse";
import { ClipboardPaste, FileSpreadsheet, MessageSquareText, Upload, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { newId } from "@/client/api";
import { useAddEntry } from "@/client/add-entry-context";
import { useCategoryMap } from "@/client/hooks";
import { txnWindowStart, useMeta, useTxns, useTxnsRange, useTxnWriter } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildImportRows, guessColumns, type ColumnMap, type ImportRow } from "@/lib/csv-import";
import { FALLBACK_CATEGORY, PAYMENT_MODE_LABEL } from "@/lib/defaults";
import { friendlyDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { parseSms, type SmsDraft } from "@/lib/sms";
import { buildSuggester } from "@/lib/suggest";
import type { TxnInput } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ImportView() {
  const [tab, setTab] = useState<"sms" | "csv">(() =>
    new URLSearchParams(window.location.search).get("tab") === "csv" ? "csv" : "sms",
  );
  return (
    <div>
      <PageHeader title="Import" subtitle="Optional helpers" />
      <div className="mb-5 flex w-fit rounded-full bg-muted p-1 text-sm font-medium" role="tablist">
        {(
          [
            ["sms", "Paste bank SMS", MessageSquareText],
            ["csv", "Statement CSV", FileSpreadsheet],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5", tab === k ? "bg-card shadow-soft" : "text-muted-foreground")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>
      {tab === "sms" ? <SmsImport /> : <CsvImport />}
    </div>
  );
}

// ───────────── SMS ─────────────

const SAMPLE =
  "Rs.450.00 debited from A/c XX1234 on 28-11-26 to VPA swiggy@icici UPI Ref 633412345678. Not you? Call 1800...";

function SmsImport() {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<SmsDraft | null>(null);
  const meta = useMeta();
  const tq = useTxns();
  const cats = useCategoryMap();
  const { open } = useAddEntry();

  const suggestion = useMemo(() => {
    if (!draft?.merchant || !meta.data) return null;
    return buildSuggester(tq.data ?? [], meta.data.categories, meta.data.rules).suggest(draft.merchant, draft.type);
  }, [draft, meta.data, tq.data]);

  const parse = (t = text) => {
    if (!t.trim()) return;
    const d = parseSms(t);
    setDraft(d);
    if (!d.amount) toast.error("Couldn't find an amount in that message");
  };

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      setText(t);
      parse(t);
    } catch {
      toast.error("Clipboard access was blocked — paste into the box instead");
    }
  };

  const review = () => {
    if (!draft) return;
    open({
      prefill: {
        type: draft.type,
        amount: draft.amount,
        merchant: draft.merchant,
        date: draft.date,
        paymentMode: draft.paymentMode,
        categoryId: suggestion?.categoryId ?? null,
        source: "SMS",
      },
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="gap-3">
        <div className="px-5">
          <p className="font-semibold">Paste a UPI or bank alert</p>
          <p className="text-sm text-muted-foreground">
            We read the amount, merchant, direction and date, then open the add sheet so you can confirm. Nothing is saved
            automatically, and the SMS text never leaves your device.
          </p>
        </div>
        <div className="px-5">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            placeholder={SAMPLE}
            className="w-full resize-none rounded-2xl bg-muted/60 p-4 text-sm outline-none ring-primary/40 focus:ring-2"
            aria-label="Bank SMS text"
          />
        </div>
        <div className="flex flex-wrap gap-2 px-5">
          <Button className="rounded-full" onClick={() => parse()} disabled={!text.trim()}>
            <Wand2 /> Read message
          </Button>
          <Button variant="outline" className="rounded-full" onClick={paste}>
            <ClipboardPaste /> Paste from clipboard
          </Button>
          {!text && (
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => {
                setText(SAMPLE);
                parse(SAMPLE);
              }}
            >
              Try a sample
            </Button>
          )}
        </div>
      </Card>

      {draft && (
        <Card className="gap-4">
          <div className="flex items-center justify-between px-5">
            <p className="font-semibold">Here&apos;s what we found</p>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                draft.confidence === "high" ? "bg-success-soft text-success" : "bg-amber-soft text-amber",
              )}
            >
              {draft.confidence === "high" ? "Looks right" : "Please double-check"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-5 text-sm">
            <Field label="Amount" value={draft.amount ? formatMoney(draft.amount) : "—"} strong />
            <Field label="Direction" value={draft.type === "INCOME" ? "Money in" : "Money out"} />
            <Field label="Merchant" value={draft.merchant ?? "—"} />
            <Field label="Date" value={friendlyDate(draft.date)} />
            <Field label="Paid via" value={PAYMENT_MODE_LABEL[draft.paymentMode]} />
            <div>
              <dt className="text-xs text-muted-foreground">Category</dt>
              <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
                {suggestion ? (
                  <>
                    <CategoryAvatar category={cats.get(suggestion.categoryId)} size="sm" className="size-6 [&_svg]:size-3" />
                    {cats.get(suggestion.categoryId)?.name}
                  </>
                ) : (
                  "Pick in next step"
                )}
              </dd>
            </div>
          </dl>
          <div className="px-5">
            <Button className="h-11 w-full rounded-2xl" onClick={review} disabled={!draft.amount}>
              Review & save
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 truncate font-medium", strong && "text-lg font-bold")}>{value}</dd>
    </div>
  );
}

// ───────────── CSV ─────────────

type Raw = Record<string, unknown>;
const NONE = "__none";

function CsvImport() {
  const meta = useMeta();
  const main = useTxns();
  const writer = useTxnWriter();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [raw, setRaw] = useState<Raw[]>([]);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [include, setInclude] = useState<Record<string, boolean>>({});
  const [catOverride, setCatOverride] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = (file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error("That file is over 5 MB");
    setFileName(file.name);
    Papa.parse<Raw>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim(),
      complete: (res) => {
        const hs = (res.meta.fields ?? []).filter(Boolean);
        if (!hs.length || !res.data.length) return toast.error("Couldn't read any rows from that CSV");
        setHeaders(hs);
        setRaw(res.data.slice(0, 5000));
        setMap(guessColumns(hs));
        setInclude({});
        setCatOverride({});
      },
      error: () => toast.error("Couldn't read that file"),
    });
  };

  const prelim = useMemo(() => (map ? buildImportRows(raw, map, []) : []), [raw, map]);
  const minDate = prelim.reduce<string | null>((m, r) => (r.date && (!m || r.date < m) ? r.date : m), null);
  const windowStart = txnWindowStart();
  const needOlder = !!minDate && minDate < windowStart;
  const older = useTxnsRange(needOlder ? minDate : null, windowStart, needOlder);
  const existing = useMemo(() => [...(main.data ?? []), ...(older.data ?? [])], [main.data, older.data]);

  const rows: ImportRow[] = useMemo(() => (map ? buildImportRows(raw, map, existing) : []), [raw, map, existing]);

  const suggester = useMemo(
    () => (meta.data ? buildSuggester(existing, meta.data.categories, meta.data.rules) : null),
    [existing, meta.data],
  );
  const fallback = useMemo(() => {
    const cats = meta.data?.categories ?? [];
    return {
      EXPENSE: cats.find((c) => c.type === "EXPENSE" && c.name === FALLBACK_CATEGORY.EXPENSE)?.id ?? cats.find((c) => c.type === "EXPENSE")?.id,
      INCOME: cats.find((c) => c.type === "INCOME" && c.name === FALLBACK_CATEGORY.INCOME)?.id ?? cats.find((c) => c.type === "INCOME")?.id,
    };
  }, [meta.data]);

  const categoryFor = (r: ImportRow) =>
    catOverride[r.key] ??
    suggester?.suggest(`${r.merchant} ${r.description}`, r.type)?.categoryId ??
    (r.type === "INCOME" ? fallback.INCOME : fallback.EXPENSE) ??
    "";
  const isIncluded = (r: ImportRow) => !r.error && (include[r.key] ?? !r.duplicate);
  const chosen = rows.filter(isIncluded);
  const dupes = rows.filter((r) => r.duplicate).length;
  const errors = rows.filter((r) => r.error).length;

  const doImport = async () => {
    const items: TxnInput[] = chosen
      .map((r) => ({
        id: newId(),
        type: r.type,
        amount: r.amount,
        categoryId: categoryFor(r),
        merchant: r.merchant || null,
        note: r.description && r.description !== r.merchant ? r.description.slice(0, 200) : null,
        date: r.date,
        paymentMode: r.paymentMode,
        source: "CSV" as const,
        recurringId: null,
      }))
      .filter((t) => t.categoryId);
    if (!items.length) return;
    setBusy(true);
    try {
      await writer.saveMany(items);
      toast.success(`Imported ${items.length} entr${items.length === 1 ? "y" : "ies"}`, {
        description: navigator.onLine ? "Syncing now" : "Saved offline — will sync when you're back online",
      });
      router.push("/transactions");
    } finally {
      setBusy(false);
    }
  };

  const cats = meta.data?.categories.filter((c) => !c.archived) ?? [];

  return (
    <div className="space-y-4">
      <Card className="gap-3">
        <div className="px-5">
          <p className="font-semibold">Upload a bank statement (.csv)</p>
          <p className="text-sm text-muted-foreground">
            Most Indian banks let you download statements as CSV. We&apos;ll map the columns, auto-categorize from your rules and
            history, and skip duplicates (same date, amount and merchant).
          </p>
        </div>
        <div className="px-5">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && load(e.target.files[0])}
          />
          <button
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) load(f);
            }}
            className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-8 text-sm text-muted-foreground transition hover:border-primary hover:bg-accent/40"
          >
            <Upload className="size-6" />
            {fileName ? (
              <span>
                <b className="text-foreground">{fileName}</b> · {raw.length} rows · tap to change
              </span>
            ) : (
              "Choose a CSV file or drop it here"
            )}
          </button>
        </div>
      </Card>

      {map && (
        <>
          <SectionTitle>Map columns</SectionTitle>
          <Card>
            <div className="grid gap-3 px-5 sm:grid-cols-2 lg:grid-cols-5">
              {(
                [
                  ["date", "Date"],
                  ["description", "Description"],
                  ["debit", "Debit (money out)"],
                  ["credit", "Credit (money in)"],
                  ["amount", "Single amount (±)"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="space-y-1">
                  <span className="text-xs font-medium text-muted-foreground">{label}</span>
                  <Select value={map[k] ?? NONE} onValueChange={(v) => setMap({ ...map, [k]: v === NONE ? null : v })}>
                    <SelectTrigger className="w-full rounded-xl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>— None —</SelectItem>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              ))}
            </div>
          </Card>

          <SectionTitle>
            Preview · {chosen.length} to import
            {dupes ? ` · ${dupes} duplicate${dupes === 1 ? "" : "s"} skipped` : ""}
            {errors ? ` · ${errors} unreadable` : ""}
          </SectionTitle>
          <Card className="gap-0 overflow-x-auto py-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="w-10 px-4 py-3" />
                  <th className="px-2 py-3 font-medium">Date</th>
                  <th className="px-2 py-3 font-medium">Merchant</th>
                  <th className="px-2 py-3 text-right font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 300).map((r) => {
                  const inc = isIncluded(r);
                  const cid = categoryFor(r);
                  return (
                    <tr key={r.key} className={cn("border-b last:border-0", !inc && "opacity-50")}>
                      <td className="px-4 py-2">
                        <input
                          type="checkbox"
                          checked={inc}
                          disabled={!!r.error}
                          onChange={(e) => setInclude((s) => ({ ...s, [r.key]: e.target.checked }))}
                          className="size-4 accent-[var(--primary)]"
                          aria-label="Include row"
                        />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 tabular-nums">{r.date ? friendlyDate(r.date) : "—"}</td>
                      <td className="max-w-56 px-2 py-2">
                        <p className="truncate font-medium">{r.merchant || "—"}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {r.error ?? (r.duplicate ? "Already in Pocket" : r.description)}
                        </p>
                      </td>
                      <td className={cn("whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums", r.type === "INCOME" && "text-success")}>
                        {r.amount ? `${r.type === "INCOME" ? "+" : "−"}${formatMoney(r.amount)}` : "—"}
                      </td>
                      <td className="px-4 py-2">
                        {!r.error && (
                          <Select value={cid} onValueChange={(v) => setCatOverride((s) => ({ ...s, [r.key]: v }))}>
                            <SelectTrigger size="sm" className="w-40 rounded-lg">
                              <SelectValue placeholder="Category" />
                            </SelectTrigger>
                            <SelectContent className="max-h-72">
                              {cats
                                .filter((c) => c.type === r.type)
                                .map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    <span className="flex items-center gap-2">
                                      <CategoryAvatar category={c} size="sm" className="size-5 rounded-md [&_svg]:size-3" />
                                      {c.name}
                                    </span>
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length > 300 && (
              <p className="border-t px-5 py-3 text-xs text-muted-foreground">
                Showing the first 300 of {rows.length} rows. All selected rows will be imported.
              </p>
            )}
          </Card>

          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+80px)] z-10 flex justify-end md:bottom-6">
            <Button className="h-12 rounded-2xl px-6 text-[15px] shadow-lift" disabled={!chosen.length || busy} onClick={doImport}>
              Import {chosen.length} entr{chosen.length === 1 ? "y" : "ies"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
