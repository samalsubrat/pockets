"use client";

import { Pencil, Plus, Shapes, Trash } from "lucide-react";
import { useMemo, useState } from "react";
import { api } from "@/client/api";
import { useAddEntry } from "@/client/add-entry-context";
import { useDeleteWithUndo } from "@/client/hooks";
import { useMonth } from "@/client/month-context";
import { useMeta, useMetaMutation, useTxns } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { MonthSwitcher, PageHeader } from "@/components/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { TxnRow } from "@/components/txn-row";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { getPeriod, monthLabel, shiftMonthKey } from "@/lib/dates";
import { FALLBACK_CATEGORY, TYPE_LABEL } from "@/lib/defaults";
import { CategoryIcon, COLOR_SWATCHES, ICON_KEYS } from "@/lib/icons";
import { formatMoney } from "@/lib/money";
import { categoryRows, totalsFor } from "@/lib/stats";
import { TXN_TYPES, type Category, type TxnType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BudgetBar } from "./budget-bar";

export function CategoriesView() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const [type, setType] = useState<TxnType>("EXPENSE");
  // Deep link: /categories?c=<id> (this view only renders client-side, so window is available)
  const [detailId, setDetailId] = useState<string | null>(() => new URLSearchParams(window.location.search).get("c"));
  const [editing, setEditing] = useState<Category | "new" | null>(null);

  const rows = useMemo(
    () => (meta.data && tq.data ? categoryRows(tq.data, meta.data.categories, meta.data.budgets, m.key, m.resetDay, type) : null),
    [meta.data, tq.data, m.key, m.resetDay, type],
  );

  if (meta.isError || tq.isError) return <ErrorState error={meta.error ?? tq.error} onRetry={() => meta.refetch()} className="mt-16" />;

  const detail = meta.data?.categories.find((c) => c.id === detailId) ?? null;

  return (
    <div>
      <PageHeader
        title="Categories"
        actions={
          <Button className="rounded-full" onClick={() => setEditing("new")}>
            <Plus /> New
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-full bg-muted p-1 text-sm font-medium" role="tablist">
          {TXN_TYPES.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={type === t}
              onClick={() => setType(t)}
              className={cn("rounded-full px-4 py-1.5", type === t ? "bg-card shadow-soft" : "text-muted-foreground")}
            >
              {TYPE_LABEL[t]}
            </button>
          ))}
        </div>
        <MonthSwitcher />
      </div>

      {!rows ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState icon={Shapes} title="No categories" action={<Button onClick={() => setEditing("new")}>Create one</Button>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => (
            <button
              key={r.category.id}
              onClick={() => setDetailId(r.category.id)}
              className="rounded-2xl bg-card p-4 text-left shadow-soft ring-1 ring-foreground/[0.05] transition hover:shadow-lift"
            >
              <div className="flex items-center gap-3">
                <CategoryAvatar category={r.category} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.category.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.budget ? `${formatMoney(r.spent)} of ${formatMoney(r.budget)}` : `${formatMoney(r.spent)} this month`}
                  </p>
                </div>
                {r.budget ? (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                      r.tone === "over" ? "bg-coral-soft text-coral" : r.tone === "warn" ? "bg-amber-soft text-amber" : "bg-success-soft text-success",
                    )}
                  >
                    {Math.round(r.ratio * 100)}%
                  </span>
                ) : null}
              </div>
              {type === "EXPENSE" && (
                <div className="mt-3">
                  {r.budget ? (
                    <BudgetBar spent={r.spent} budget={r.budget} size="sm" />
                  ) : (
                    <p className="text-[11px] text-muted-foreground">No recommended spend set</p>
                  )}
                </div>
              )}
            </button>
          ))}
        </div>
      )}

      <CategoryDetail category={detail} onClose={() => setDetailId(null)} onEdit={(c) => setEditing(c)} />
      <CategoryEditor value={editing} defaultType={type} onClose={() => setEditing(null)} />
    </div>
  );
}

function CategoryDetail({
  category,
  onClose,
  onEdit,
}: {
  category: Category | null;
  onClose: () => void;
  onEdit: (c: Category) => void;
}) {
  const tq = useTxns();
  const meta = useMeta();
  const m = useMonth();
  const { open } = useAddEntry();
  const del = useDeleteWithUndo();
  const [confirm, setConfirm] = useState(false);

  const remove = useMetaMutation((id: string) => api(`/api/categories/${id}`, { method: "DELETE" }), {
    success: "Category deleted — its entries moved",
    invalidateTxns: true,
  });

  const stats = useMemo(() => {
    if (!category || !tq.data) return null;
    const mine = tq.data.filter((t) => t.categoryId === category.id);
    const cur = totalsFor(mine, m.period);
    const prev = totalsFor(mine, getPeriod(shiftMonthKey(m.key, -1), m.resetDay));
    let six = 0;
    for (let i = 1; i <= 6; i++) six += totalsFor(mine, getPeriod(shiftMonthKey(m.key, -i), m.resetDay)).byCategory.get(category.id) ?? 0;
    const budget = meta.data?.budgets.find((b) => b.categoryId === category.id && b.month === m.key)?.amount;
    return {
      cur: cur.byCategory.get(category.id) ?? 0,
      prev: prev.byCategory.get(category.id) ?? 0,
      avg: Math.round(six / 6),
      budget,
      list: mine.filter((t) => t.date >= m.period.start && t.date < m.period.end),
      total: mine.length,
    };
  }, [category, tq.data, m.period, m.key, m.resetDay, meta.data]);

  const protectedCat = category?.isDefault && category.name === FALLBACK_CATEGORY[category.type];

  return (
    <>
      <Drawer open={!!category} onOpenChange={(o) => !o && onClose()}>
        <DrawerContent className="max-h-[92dvh]">
          {category && stats && (
            <div className="mx-auto flex min-h-0 w-full max-w-lg flex-col">
              <div className="flex items-center gap-3 px-5 pt-3">
                <CategoryAvatar category={category} size="lg" />
                <div className="min-w-0 flex-1">
                  <DrawerTitle className="truncate text-lg font-semibold">{category.name}</DrawerTitle>
                  <DrawerDescription>
                    {TYPE_LABEL[category.type]} · {monthLabel(m.key)}
                  </DrawerDescription>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full" onClick={() => onEdit(category)} aria-label="Edit category">
                  <Pencil />
                </Button>
                {!protectedCat && (
                  <Button variant="ghost" size="icon" className="rounded-full text-coral" onClick={() => setConfirm(true)} aria-label="Delete category">
                    <Trash />
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 px-5 pt-4">
                {[
                  { l: "This month", v: stats.cur },
                  { l: "Last month", v: stats.prev },
                  { l: "6-mo avg", v: stats.avg },
                ].map((s) => (
                  <div key={s.l} className="rounded-2xl bg-muted/60 p-3">
                    <p className="text-[11px] text-muted-foreground">{s.l}</p>
                    <p className="text-base font-semibold tabular-nums">{formatMoney(s.v)}</p>
                  </div>
                ))}
              </div>
              {stats.budget ? (
                <div className="px-5 pt-4">
                  <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
                    <span>Recommended {formatMoney(stats.budget)}</span>
                    <span>
                      {stats.cur > stats.budget
                        ? `${formatMoney(stats.cur - stats.budget)} over`
                        : `${formatMoney(stats.budget - stats.cur)} left`}
                    </span>
                  </div>
                  <BudgetBar spent={stats.cur} budget={stats.budget} />
                </div>
              ) : null}
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-[max(env(safe-area-inset-bottom),16px)] pt-4">
                {stats.list.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">No entries in {monthLabel(m.key)}.</p>
                ) : (
                  stats.list.map((t) => (
                    <TxnRow
                      key={t.id}
                      txn={t}
                      category={category}
                      onEdit={(edit) => {
                        onClose();
                        open({ edit });
                      }}
                      onDelete={(x) => del([x])}
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </DrawerContent>
      </Drawer>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{category?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {stats?.total
                ? `Its entries will move to ${category ? FALLBACK_CATEGORY[category.type] : "Misc"}. Budgets and merchant rules for it are removed.`
                : "Budgets and merchant rules for it are removed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-coral text-white hover:bg-coral/90"
              onClick={() => category && remove.mutate(category.id, { onSuccess: onClose })}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CategoryEditor({
  value,
  defaultType,
  onClose,
}: {
  value: Category | "new" | null;
  defaultType: TxnType;
  onClose: () => void;
}) {
  const isNew = value === "new";
  const existing = value && value !== "new" ? value : null;
  const [name, setName] = useState("");
  const [type, setType] = useState<TxnType>(defaultType);
  const [icon, setIcon] = useState("sparkles");
  const [color, setColor] = useState(COLOR_SWATCHES[9]);
  const [last, setLast] = useState<typeof value>(null);
  if (value !== last) {
    setLast(value);
    if (value) {
      setName(existing?.name ?? "");
      setType(existing?.type ?? defaultType);
      setIcon(existing?.icon ?? "sparkles");
      setColor(existing?.color ?? COLOR_SWATCHES[9]);
    }
  }

  const save = useMetaMutation(
    () =>
      existing
        ? api(`/api/categories/${existing.id}`, { method: "PATCH", json: { name: name.trim(), icon, color } })
        : api("/api/categories", { method: "POST", json: { name: name.trim(), type, icon, color } }),
    { success: existing ? "Category updated" : "Category created" },
  );

  return (
    <Drawer open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="max-h-[92dvh]">
        <form
          className="mx-auto flex min-h-0 w-full max-w-lg flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) save.mutate(undefined, { onSuccess: onClose });
          }}
        >
          <div className="flex items-center gap-3 px-5 pt-3">
            <CategoryAvatar category={{ icon, color }} size="lg" />
            <div>
              <DrawerTitle className="text-lg font-semibold">{isNew ? "New category" : "Edit category"}</DrawerTitle>
              <DrawerDescription>Pick a name, icon and colour.</DrawerDescription>
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pets"
              maxLength={40}
              className="h-11 w-full rounded-2xl bg-muted/60 px-4 text-[15px] outline-none ring-primary/40 focus:ring-2"
              aria-label="Category name"
              autoFocus={isNew}
            />
            {isNew && (
              <div className="flex rounded-full bg-muted p-1 text-sm font-medium">
                {TXN_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setType(t)}
                    className={cn("flex-1 rounded-full py-1.5", type === t ? "bg-card shadow-soft" : "text-muted-foreground")}
                  >
                    {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            )}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Colour</p>
              <div className="flex flex-wrap gap-2">
                {COLOR_SWATCHES.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setColor(c)}
                    className={cn("size-8 rounded-full ring-offset-2 ring-offset-popover transition", color === c && "ring-2 ring-foreground")}
                    style={{ background: c }}
                    aria-label={`Colour ${c}`}
                    aria-pressed={color === c}
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Icon</p>
              <div className="grid grid-cols-8 gap-1.5">
                {ICON_KEYS.map((k) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => setIcon(k)}
                    className={cn(
                      "grid aspect-square place-items-center rounded-xl transition",
                      icon === k ? "bg-accent ring-2 ring-primary" : "hover:bg-muted",
                    )}
                    aria-label={k}
                    aria-pressed={icon === k}
                    style={icon === k ? { color } : undefined}
                  >
                    <CategoryIcon icon={k} className="size-5" />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="border-t px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
            <Button type="submit" className="h-12 w-full rounded-2xl text-[15px]" disabled={!name.trim() || save.isPending}>
              {isNew ? "Create category" : "Save changes"}
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
