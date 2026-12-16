"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ListChecks, ListFilter, Search, SearchX, Trash, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { useAddEntry } from "@/client/add-entry-context";
import { useCategoryMap, useDeleteWithUndo } from "@/client/hooks";
import { txnWindowStart, useMeta, useTxns, useTxnsRange } from "@/client/queries";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { TxnRow } from "@/components/txn-row";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { addDays, friendlyDate } from "@/lib/dates";
import { PAYMENT_MODE_LABEL, TYPE_LABEL } from "@/lib/defaults";
import { formatMoney, parseMoney } from "@/lib/money";
import { PAYMENT_MODES, TXN_TYPES, type PaymentMode, type Txn, type TxnType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CategoryAvatar } from "@/components/category-avatar";

interface Filters {
  types: TxnType[];
  categories: string[];
  modes: PaymentMode[];
  from: string;
  to: string; // inclusive in UI
  min: string;
  max: string;
}

const EMPTY: Filters = { types: [], categories: [], modes: [], from: "", to: "", min: "", max: "" };
const PAGE = 120;

function countActive(f: Filters) {
  return (
    (f.types.length ? 1 : 0) +
    (f.categories.length ? 1 : 0) +
    (f.modes.length ? 1 : 0) +
    (f.from || f.to ? 1 : 0) +
    (f.min || f.max ? 1 : 0)
  );
}

export function TransactionsView() {
  const meta = useMeta();
  const windowStart = txnWindowStart();
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const needsRange = !!filters.from && filters.from < windowStart;
  const main = useTxns();
  const ranged = useTxnsRange(
    needsRange ? filters.from : null,
    needsRange && filters.to ? addDays(filters.to, 1) : null,
    needsRange,
  );
  const q = needsRange ? ranged : main;

  const cats = useCategoryMap();
  const { open } = useAddEntry();
  const del = useDeleteWithUndo();
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const rows = q.data ?? [];
    const s = deferred.trim().toLowerCase();
    const sAmount = parseMoney(s);
    const min = parseMoney(filters.min);
    const max = parseMoney(filters.max);
    return rows.filter((t) => {
      if (filters.types.length && !filters.types.includes(t.type)) return false;
      if (filters.categories.length && !filters.categories.includes(t.categoryId)) return false;
      if (filters.modes.length && !filters.modes.includes(t.paymentMode)) return false;
      if (filters.from && t.date < filters.from) return false;
      if (filters.to && t.date > filters.to) return false;
      if (min !== null && t.amount < min) return false;
      if (max !== null && t.amount > max) return false;
      if (s) {
        const hay = `${t.merchant ?? ""} ${t.note ?? ""} ${cats.get(t.categoryId)?.name ?? ""}`.toLowerCase();
        if (!hay.includes(s) && !(sAmount !== null && t.amount === sAmount)) return false;
      }
      return true;
    });
  }, [q.data, deferred, filters, cats]);

  const groups = useMemo(() => {
    const out: { date: string; items: Txn[]; spent: number; earned: number }[] = [];
    for (const t of filtered.slice(0, limit)) {
      let g = out[out.length - 1];
      if (!g || g.date !== t.date) {
        g = { date: t.date, items: [], spent: 0, earned: 0 };
        out.push(g);
      }
      g.items.push(t);
      if (t.type === "EXPENSE") g.spent += t.amount;
      if (t.type === "INCOME") g.earned += t.amount;
    }
    return out;
  }, [filtered, limit]);

  const totals = useMemo(() => {
    let spent = 0;
    let earned = 0;
    for (const t of filtered) {
      if (t.type === "EXPENSE") spent += t.amount;
      else if (t.type === "INCOME") earned += t.amount;
    }
    return { spent, earned };
  }, [filtered]);

  const active = countActive(filters);
  const toggle = (t: Txn) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(t.id)) n.delete(t.id);
      else n.add(t.id);
      return n;
    });
  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
  };
  const bulkDelete = async () => {
    const items = filtered.filter((t) => selected.has(t.id));
    await del(items);
    exitSelect();
  };

  return (
    <div>
      <PageHeader
        title="Transactions"
        actions={
          selectMode ? (
            <Button variant="ghost" className="rounded-full" onClick={exitSelect}>
              Done
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setSelectMode(true)} aria-label="Select entries">
              <ListChecks />
            </Button>
          )
        }
      />

      <div className="sticky top-0 z-10 -mx-4 bg-background/90 px-4 pb-3 pt-1 backdrop-blur-xl md:-mx-8 md:px-8">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Search merchant, note, category, amount"
              className="h-11 w-full rounded-2xl bg-card pl-10 pr-9 text-sm shadow-soft outline-none ring-1 ring-foreground/[0.05] focus:ring-2 focus:ring-primary/40"
              aria-label="Search transactions"
              type="search"
            />
            {query && (
              <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" onClick={() => setQuery("")} aria-label="Clear search">
                <X className="size-4" />
              </button>
            )}
          </div>
          <Button
            variant="outline"
            className={cn("relative h-11 rounded-2xl bg-card px-3.5", active && "border-primary text-primary")}
            onClick={() => setFilterOpen(true)}
            aria-label="Filters"
          >
            <ListFilter />
            {active > 0 && (
              <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                {active}
              </span>
            )}
          </Button>
        </div>
        {(active > 0 || deferred) && q.data && (
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {filtered.length} result{filtered.length === 1 ? "" : "s"} · spent {formatMoney(totals.spent)}
              {totals.earned ? ` · earned ${formatMoney(totals.earned)}` : ""}
            </span>
            {active > 0 && (
              <button className="font-medium text-primary" onClick={() => setFilters(EMPTY)}>
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.isPending || meta.isPending ? (
        <ListSkeleton rows={10} />
      ) : filtered.length === 0 ? (
        (q.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No transactions yet"
            body="Everything you log shows up here, grouped by day."
            action={
              <Button className="rounded-full" onClick={() => open()}>
                Add an entry
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={SearchX}
            title="Nothing matches"
            body="Try a different search or loosen the filters."
            action={
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => {
                  setFilters(EMPTY);
                  setQuery("");
                }}
              >
                Reset
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.date}>
              <div className="mb-1 flex items-baseline justify-between px-2">
                <h3 className="text-sm font-semibold">{friendlyDate(g.date)}</h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {g.spent > 0 && `−${formatMoney(g.spent)}`}
                  {g.spent > 0 && g.earned > 0 && " · "}
                  {g.earned > 0 && <span className="text-success">+{formatMoney(g.earned)}</span>}
                </span>
              </div>
              <div className="space-y-0.5">
                {g.items.map((t) => (
                  <TxnRow
                    key={t.id}
                    txn={t}
                    category={cats.get(t.categoryId)}
                    onEdit={(edit) => open({ edit })}
                    onDelete={(x) => del([x])}
                    selectMode={selectMode}
                    selected={selected.has(t.id)}
                    onToggleSelect={toggle}
                  />
                ))}
              </div>
            </section>
          ))}
          {filtered.length > limit && (
            <div className="flex justify-center">
              <Button variant="outline" className="rounded-full" onClick={() => setLimit((l) => l + PAGE)}>
                Show more ({filtered.length - limit} left)
              </Button>
            </div>
          )}
          {!needsRange && !filters.from && (
            <p className="pb-4 text-center text-xs text-muted-foreground">
              Showing the last 14 months. Use the date filter to look further back.
            </p>
          )}
        </div>
      )}

      {/* Bulk action bar */}
      <AnimatePresence>
        {selectMode && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+80px)] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-card p-2 pl-4 shadow-lift ring-1 ring-foreground/[0.06] md:bottom-8"
          >
            <span className="flex-1 text-sm font-medium">{selected.size} selected</span>
            <Button
              variant="ghost"
              className="rounded-xl"
              onClick={() =>
                setSelected((s) => (s.size === Math.min(filtered.length, limit) ? new Set() : new Set(filtered.slice(0, limit).map((t) => t.id))))
              }
            >
              {selected.size === Math.min(filtered.length, limit) ? "None" : "All"}
            </Button>
            <Button variant="destructive" className="rounded-xl" disabled={selected.size === 0} onClick={bulkDelete}>
              <Trash /> Delete
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      <FilterDrawer
        open={filterOpen}
        onOpenChange={setFilterOpen}
        value={filters}
        onApply={(f) => {
          setFilters(f);
          setLimit(PAGE);
        }}
      />
    </div>
  );
}

function FilterDrawer({
  open,
  onOpenChange,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  value: Filters;
  onApply: (f: Filters) => void;
}) {
  const meta = useMeta();
  const [f, setF] = useState(value);
  const [lastOpen, setLastOpen] = useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setF(value);
  }
  const cats = (meta.data?.categories ?? []).filter((c) => !c.archived && (!f.types.length || f.types.includes(c.type)));
  const tog = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90dvh]">
        <div className="mx-auto flex min-h-0 w-full max-w-lg flex-col">
          <div className="flex items-center justify-between px-5 pt-3">
            <DrawerTitle className="text-lg font-semibold">Filters</DrawerTitle>
            <button className="text-sm font-medium text-muted-foreground" onClick={() => setF(EMPTY)}>
              Reset
            </button>
          </div>
          <DrawerDescription className="sr-only">Filter transactions</DrawerDescription>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
            <Group label="Type">
              {TXN_TYPES.map((t) => (
                <Pill key={t} active={f.types.includes(t)} onClick={() => setF({ ...f, types: tog(f.types, t) })}>
                  {TYPE_LABEL[t]}
                </Pill>
              ))}
            </Group>
            <Group label="Payment mode">
              {PAYMENT_MODES.map((m) => (
                <Pill key={m} active={f.modes.includes(m)} onClick={() => setF({ ...f, modes: tog(f.modes, m) })}>
                  {PAYMENT_MODE_LABEL[m]}
                </Pill>
              ))}
            </Group>
            <Group label="Date range">
              <div className="grid w-full grid-cols-2 gap-2">
                <input
                  type="date"
                  value={f.from}
                  onChange={(e) => setF({ ...f, from: e.target.value })}
                  className="h-10 rounded-xl border bg-card px-3 text-sm"
                  aria-label="From date"
                />
                <input
                  type="date"
                  value={f.to}
                  min={f.from || undefined}
                  onChange={(e) => setF({ ...f, to: e.target.value })}
                  className="h-10 rounded-xl border bg-card px-3 text-sm"
                  aria-label="To date"
                />
              </div>
            </Group>
            <Group label="Amount (₹)">
              <div className="grid w-full grid-cols-2 gap-2">
                <input
                  inputMode="decimal"
                  placeholder="Min"
                  value={f.min}
                  onChange={(e) => setF({ ...f, min: e.target.value })}
                  className="h-10 rounded-xl border bg-card px-3 text-sm"
                  aria-label="Minimum amount"
                />
                <input
                  inputMode="decimal"
                  placeholder="Max"
                  value={f.max}
                  onChange={(e) => setF({ ...f, max: e.target.value })}
                  className="h-10 rounded-xl border bg-card px-3 text-sm"
                  aria-label="Maximum amount"
                />
              </div>
            </Group>
            <Group label="Categories">
              {cats.map((c) => (
                <Pill key={c.id} active={f.categories.includes(c.id)} onClick={() => setF({ ...f, categories: tog(f.categories, c.id) })}>
                  <CategoryAvatar category={c} size="sm" className="-ml-2 size-6 rounded-full [&_svg]:size-3" />
                  {c.name}
                </Pill>
              ))}
            </Group>
          </div>
          <div className="border-t px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
            <Button
              className="h-12 w-full rounded-2xl text-[15px]"
              onClick={() => {
                onApply(f);
                onOpenChange(false);
              }}
            >
              Show results
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition",
        active ? "border-primary bg-accent font-medium text-accent-foreground" : "bg-card hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}
