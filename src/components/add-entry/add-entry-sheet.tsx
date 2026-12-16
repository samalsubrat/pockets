"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, ChevronDown, Plus, Repeat, Sparkles, Trash, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, newId } from "@/client/api";
import { useAddEntry, type AddEntryRequest } from "@/client/add-entry-context";
import { useMeta, useTxns, useTxnWriter, toInput } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { addDays, friendlyDate, todayStr } from "@/lib/dates";
import { PAYMENT_MODE_LABEL, TYPE_LABEL } from "@/lib/defaults";
import { currencySymbol, formatMoney, MAX_AMOUNT_PAISE } from "@/lib/money";
import {
  buildSuggester,
  lastPaymentMode,
  normalizeMerchant,
  orderCategoriesByUsage,
  recentMerchants,
  tidyMerchant,
} from "@/lib/suggest";
import { PAYMENT_MODES, TXN_TYPES, type Frequency, type PaymentMode, type Txn, type TxnType } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AmountDisplay, Keypad, amountStrToPaise, applyKey, paiseToAmountStr, type KeypadKey } from "./keypad";

export function AddEntrySheet() {
  const { request, close } = useAddEntry();
  return (
    <Drawer open={!!request} onOpenChange={(o) => !o && close()} repositionInputs={false}>
      <DrawerContent className="max-h-[96dvh] data-[vaul-drawer-direction=bottom]:max-h-[96dvh] data-[vaul-drawer-direction=bottom]:rounded-t-3xl">
        {request && <EntryForm key={request.nonce} request={request} onDone={close} />}
      </DrawerContent>
    </Drawer>
  );
}

type Recurrence = "OFF" | Frequency;

function EntryForm({ request, onDone }: { request: AddEntryRequest; onDone: () => void }) {
  const meta = useMeta();
  const txnsQ = useTxns();
  const writer = useTxnWriter();
  const txns = useMemo(() => txnsQ.data ?? [], [txnsQ.data]);
  const categories = useMemo(() => meta.data?.categories ?? [], [meta.data]);
  const rules = useMemo(() => meta.data?.rules ?? [], [meta.data]);
  const edit = request.edit;
  const pre = request.prefill ?? {};

  const [type, setType] = useState<TxnType>(edit?.type ?? pre.type ?? "EXPENSE");
  const [amount, setAmount] = useState(paiseToAmountStr(edit?.amount ?? pre.amount));
  const [merchant, setMerchant] = useState(edit?.merchant ?? pre.merchant ?? "");
  const [pickedCategory, setPickedCategory] = useState<string | null>(edit?.categoryId ?? pre.categoryId ?? null);
  const [categoryTouched, setCategoryTouched] = useState(Boolean(edit || pre.categoryId));
  const [date, setDate] = useState(edit?.date ?? pre.date ?? todayStr());
  // null = "use the last mode I used", resolved from history (which may still be loading).
  const [chosenMode, setPaymentMode] = useState<PaymentMode | null>(edit?.paymentMode ?? pre.paymentMode ?? null);
  const paymentMode = chosenMode ?? lastPaymentMode(txns);
  const [note, setNote] = useState(edit?.note ?? pre.note ?? "");
  const [recurrence, setRecurrence] = useState<Recurrence>("OFF");
  const [showMore, setShowMore] = useState(Boolean(edit?.note || pre.note));
  const [showAllCats, setShowAllCats] = useState(false);
  const [textFocus, setTextFocus] = useState(false);
  const [shake, setShake] = useState<"amount" | "category" | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const dateInput = useRef<HTMLInputElement>(null);
  const symbol = currencySymbol();

  const suggester = useMemo(() => buildSuggester(txns, categories, rules), [txns, categories, rules]);
  const { ordered, topIds } = useMemo(() => orderCategoriesByUsage(categories, txns, type), [categories, txns, type]);
  const recents = useMemo(() => recentMerchants(txns, type, 10), [txns, type]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  // Smart category suggestion as the merchant is typed — until the user picks one themselves.
  const suggestion = useMemo(
    () => (categoryTouched ? null : suggester.suggest(merchant, type)),
    [categoryTouched, suggester, merchant, type],
  );
  const categoryId = categoryTouched ? pickedCategory : (suggestion?.categoryId ?? null);
  const suggestedReason = suggestion
    ? suggestion.reason === "rule"
      ? "From your rule"
      : suggestion.reason === "history"
        ? "Based on past entries"
        : "Suggested"
    : null;
  const pickCategory = (id: string | null) => {
    setPickedCategory(id);
    setCategoryTouched(id !== null);
  };

  const paise = amountStrToPaise(amount);

  const onKey = useCallback((k: KeypadKey) => setAmount((a) => applyKey(a, k)), []);

  // Physical keyboard support (desktop) when not typing in a text field.
  const saveRef = useRef<(another: boolean) => void>(() => {});
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (/^[0-9]$/.test(e.key)) onKey(e.key as KeypadKey);
      else if (e.key === "." || e.key === ",") onKey(".");
      else if (e.key === "Backspace") onKey("back");
      else if (e.key === "Enter") saveRef.current(e.shiftKey);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onKey]);

  const changeType = (t: TxnType) => {
    if (t === type) return;
    setType(t);
    pickCategory(null);
    setShowAllCats(false);
  };

  const pickRecent = (r: (typeof recents)[number]) => {
    setMerchant(r.merchant);
    pickCategory(r.categoryId);
    setAmount(paiseToAmountStr(r.typicalAmount));
    setPaymentMode(r.paymentMode);
  };

  const flash = (what: "amount" | "category") => {
    setShake(what);
    setTimeout(() => setShake(null), 400);
  };

  const save = async (another: boolean) => {
    if (paise <= 0) return flash("amount");
    if (paise > MAX_AMOUNT_PAISE) {
      toast.error(`Amounts up to ${formatMoney(MAX_AMOUNT_PAISE)} only`);
      return flash("amount");
    }
    if (!categoryId || catById.get(categoryId)?.type !== type) return flash("category");

    const cleanMerchant = merchant.trim() ? tidyMerchant(merchant) : null;
    const id = edit?.id ?? newId();
    const recurringId = !edit && recurrence !== "OFF" ? newId() : (edit?.recurringId ?? null);
    const txn = {
      id,
      type,
      amount: paise,
      categoryId,
      merchant: cleanMerchant,
      note: note.trim() || null,
      date,
      paymentMode,
      source: edit?.source ?? pre.source ?? "MANUAL",
      recurringId,
    } as const;

    try {
      await writer.save(
        txn,
        !edit && recurrence !== "OFF"
          ? {
              opId: newId(),
              kind: "recurring",
              ts: Date.now() - 1,
              rule: {
                id: recurringId!,
                frequency: recurrence,
                type,
                amount: paise,
                categoryId,
                merchant: cleanMerchant,
                note: note.trim() || null,
                paymentMode,
                startDate: date,
              },
            }
          : undefined,
      );
    } catch {
      toast.error("Couldn't save on this device. Is storage full?");
      return;
    }

    const cat = catById.get(categoryId);
    const label = `${edit ? "Updated" : "Saved"} ${formatMoney(paise)} · ${cat?.name ?? ""}`;
    const original: Txn | undefined = edit;
    toast.success(label, {
      description: !navigator.onLine ? "Offline — will sync when you're back online" : undefined,
      action: {
        label: "Undo",
        onClick: () => (original ? writer.save(toInput(original)) : writer.remove([id])),
      },
      duration: 5000,
    });

    // Learn from corrections: offer a merchant rule when an edit changes the category.
    if (edit && cleanMerchant && edit.categoryId !== categoryId && cat) {
      const pattern = normalizeMerchant(cleanMerchant);
      if (pattern.length >= 2 && !rules.some((r) => r.pattern === pattern && r.categoryId === categoryId)) {
        setTimeout(
          () =>
            toast(`Always categorize “${cleanMerchant}” as ${cat.name}?`, {
              duration: 8000,
              action: {
                label: "Yes",
                onClick: () =>
                  api("/api/rules", { method: "POST", json: { pattern, categoryId } })
                    .then(() => {
                      void meta.refetch();
                      toast.success("Rule saved");
                    })
                    .catch((e: Error) => toast.error(e.message)),
              },
            }),
          400,
        );
      }
    }

    if (another && !edit) {
      setSavedCount((n) => n + 1);
      setAmount("");
      setMerchant("");
      setNote("");
      pickCategory(null);
      setRecurrence("OFF");
    } else {
      onDone();
    }
  };
  useLayoutEffect(() => {
    saveRef.current = (another) => void save(another);
  });

  const remove = async () => {
    if (!edit) return;
    await writer.remove([edit.id]);
    toast("Entry deleted", { action: { label: "Undo", onClick: () => writer.save(toInput(edit)) } });
    onDone();
  };

  const today = todayStr();
  const yesterday = addDays(today, -1);
  const visibleCats = showAllCats ? ordered : ordered.slice(0, 8);
  const loading = meta.isPending;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-lg flex-1 flex-col">
      <DrawerTitle className="sr-only">{edit ? "Edit entry" : "Add entry"}</DrawerTitle>
      <DrawerDescription className="sr-only">Enter the amount, pick a category and save.</DrawerDescription>

      {/* Type toggle */}
      <div className="flex items-center gap-2 px-4 pt-2">
        <div className="grid flex-1 grid-cols-3 rounded-full bg-muted p-1" role="tablist" aria-label="Entry type">
          {TXN_TYPES.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={type === t}
              onClick={() => changeType(t)}
              className={cn(
                "relative rounded-full py-1.5 text-sm font-medium transition-colors",
                type === t ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {type === t && (
                <motion.span
                  layoutId="type-pill"
                  className="absolute inset-0 rounded-full bg-card shadow-soft"
                  transition={{ type: "spring", bounce: 0.15, duration: 0.35 }}
                />
              )}
              <span className="relative">{TYPE_LABEL[t]}</span>
            </button>
          ))}
        </div>
        {edit && (
          <Button variant="ghost" size="icon" className="rounded-full text-coral" onClick={remove} aria-label="Delete entry">
            <Trash />
          </Button>
        )}
        <Button variant="ghost" size="icon" className="rounded-full" onClick={onDone} aria-label="Close">
          <X />
        </Button>
      </div>

      <AmountDisplay
        value={amount}
        symbol={symbol}
        active={!textFocus}
        shake={shake === "amount"}
        onClick={() => (document.activeElement as HTMLElement | null)?.blur()}
      />
      {savedCount > 0 && !edit && (
        <p className="-mt-1 text-center text-xs text-success">
          <Check className="mr-1 inline size-3" />
          {savedCount} saved — keep going
        </p>
      )}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-3 pt-2">
        {/* Merchant + recents */}
        <div>
          <input
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            onFocus={() => setTextFocus(true)}
            onBlur={() => setTextFocus(false)}
            placeholder={type === "INCOME" ? "From (e.g. Acme Corp)" : type === "INVESTMENT" ? "Fund / stock (optional)" : "Merchant (e.g. Swiggy)"}
            maxLength={80}
            enterKeyHint="done"
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="h-11 w-full rounded-2xl border-0 bg-muted/60 px-4 text-[15px] outline-none ring-primary/40 placeholder:text-muted-foreground focus:ring-2"
            aria-label="Merchant"
          />
          {recents.length > 0 && (
            <div className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4" aria-label="Recent merchants">
              {recents.map((r) => (
                <button
                  key={r.merchant}
                  type="button"
                  onClick={() => pickRecent(r)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full border bg-card py-1 pl-1 pr-3 text-xs transition active:scale-95",
                    normalizeMerchant(merchant) === normalizeMerchant(r.merchant) && "border-primary bg-accent",
                  )}
                >
                  <CategoryAvatar category={catById.get(r.categoryId)} size="sm" className="size-6 rounded-full [&_svg]:size-3" />
                  <span className="font-medium">{r.merchant}</span>
                  <span className="text-muted-foreground">{formatMoney(r.typicalAmount)}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Categories */}
        <div className={cn(shake === "category" && "animate-[shake_0.35s_ease-in-out]")}>
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className={cn(shake === "category" && "font-medium text-coral")}>
              {shake === "category" ? "Pick a category" : "Category"}
            </span>
            {suggestedReason && categoryId && (
              <span className="inline-flex items-center gap-1 text-primary">
                <Sparkles className="size-3" /> {suggestedReason}
              </span>
            )}
          </div>
          {loading ? (
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-muted/60" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {visibleCats.map((c) => {
                const selected = c.id === categoryId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pickCategory(c.id)}
                    aria-pressed={selected}
                    className={cn(
                      "relative flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-medium transition active:scale-95",
                      selected ? "bg-accent ring-2 ring-primary" : "bg-muted/40 hover:bg-muted",
                    )}
                  >
                    <CategoryAvatar category={c} size="sm" />
                    <span className="w-full truncate text-center">{c.name}</span>
                    {topIds.has(c.id) && !selected && (
                      <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary/60" aria-hidden />
                    )}
                  </button>
                );
              })}
              {ordered.length > 8 && !showAllCats && (
                <button
                  type="button"
                  onClick={() => setShowAllCats(true)}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-muted/40 py-2 text-[11px] font-medium text-muted-foreground"
                >
                  <ChevronDown className="size-5" /> More
                </button>
              )}
              {showAllCats && (
                <Link
                  href="/categories"
                  onClick={onDone}
                  className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed py-2 text-[11px] font-medium text-muted-foreground"
                >
                  <Plus className="size-5" /> New
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Date + payment mode */}
        <div className="space-y-2">
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            <Chip active={date === today} onClick={() => setDate(today)}>
              Today
            </Chip>
            <Chip active={date === yesterday} onClick={() => setDate(yesterday)}>
              Yesterday
            </Chip>
            <Chip
              active={date !== today && date !== yesterday}
              onClick={() => {
                const el = dateInput.current;
                if (!el) return;
                try {
                  el.showPicker();
                } catch {
                  el.focus();
                  el.click();
                }
              }}
            >
              <CalendarDays className="size-3.5" />
              {date !== today && date !== yesterday ? friendlyDate(date) : "Pick date"}
            </Chip>
            <input
              ref={dateInput}
              type="date"
              value={date}
              max={addDays(today, 366)}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="pointer-events-none absolute size-0 opacity-0"
              tabIndex={-1}
              aria-label="Pick date"
            />
          </div>
          <div className="flex gap-2">
            {PAYMENT_MODES.map((m) => (
              <Chip key={m} active={paymentMode === m} onClick={() => setPaymentMode(m)} className="flex-1 justify-center">
                {PAYMENT_MODE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </div>

        {/* More options */}
        <div>
          <button
            type="button"
            onClick={() => setShowMore((s) => !s)}
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground"
            aria-expanded={showMore}
          >
            <ChevronDown className={cn("size-4 transition-transform", showMore && "rotate-180")} />
            Note{!edit && " & repeat"}
            {recurrence !== "OFF" && <Repeat className="ml-1 size-3 text-primary" />}
          </button>
          <AnimatePresence initial={false}>
            {showMore && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="space-y-3 pt-3">
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onFocus={() => setTextFocus(true)}
                    onBlur={() => setTextFocus(false)}
                    placeholder="Add a note"
                    maxLength={500}
                    rows={2}
                    className="w-full resize-none rounded-2xl bg-muted/60 px-4 py-3 text-sm outline-none ring-primary/40 focus:ring-2"
                    aria-label="Note"
                  />
                  {!edit && (
                    <div className="flex items-center gap-2">
                      <Repeat className="size-4 shrink-0 text-muted-foreground" />
                      {(["OFF", "DAILY", "WEEKLY", "MONTHLY"] as const).map((r) => (
                        <Chip key={r} active={recurrence === r} onClick={() => setRecurrence(r)}>
                          {r === "OFF" ? "Once" : r[0] + r.slice(1).toLowerCase()}
                        </Chip>
                      ))}
                    </div>
                  )}
                  {edit?.recurringId && (
                    <p className="text-xs text-muted-foreground">Part of a repeating entry. Manage repeats in Profile → Recurring.</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Keypad + actions */}
      <div className="border-t bg-popover px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
        {!textFocus && <Keypad onKey={onKey} className="mb-3" />}
        <div className="flex gap-2">
          {!edit && (
            <Button variant="secondary" className="h-12 flex-1 rounded-2xl text-[15px]" onClick={() => void save(true)}>
              Save & add another
            </Button>
          )}
          <Button className="h-12 flex-1 rounded-2xl text-[15px] font-semibold" onClick={() => void save(false)}>
            <Check /> {edit ? "Update" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition active:scale-95",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted",
        className,
      )}
    >
      {children}
    </button>
  );
}
