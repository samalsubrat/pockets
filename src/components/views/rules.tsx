"use client";

import { ArrowRight, Plus, Tag, Trash } from "lucide-react";
import { useState } from "react";
import { api } from "@/client/api";
import { useCategoryMap } from "@/client/hooks";
import { useMeta, useMetaMutation } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TYPE_LABEL } from "@/lib/defaults";
import { TXN_TYPES, type Category } from "@/lib/types";

export function RulesView() {
  const meta = useMeta();
  const cats = useCategoryMap();
  const [pattern, setPattern] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");

  const create = useMetaMutation(
    () => api("/api/rules", { method: "POST", json: { pattern: pattern.trim().toLowerCase(), categoryId } }),
    { success: "Rule saved" },
  );
  const patch = useMetaMutation(({ id, categoryId }: { id: string; categoryId: string }) =>
    api(`/api/rules/${id}`, { method: "PATCH", json: { categoryId } }),
  );
  const remove = useMetaMutation((id: string) => api(`/api/rules/${id}`, { method: "DELETE" }), { success: "Rule removed" });

  const categories = meta.data?.categories.filter((c) => !c.archived) ?? [];

  return (
    <div>
      <PageHeader title="Merchant rules" subtitle="Auto-categorize by merchant" />

      <Card className="gap-3">
        <p className="px-5 text-sm text-muted-foreground">
          When a merchant or bank description <b className="text-foreground">contains</b> this text, use this category. Rules win over
          learned suggestions.
        </p>
        <form
          className="flex flex-col gap-2 px-5 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (pattern.trim().length >= 2 && categoryId)
              create.mutate(undefined, {
                onSuccess: () => {
                  setPattern("");
                },
              });
          }}
        >
          <input
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="Merchant contains… e.g. swiggy"
            maxLength={60}
            className="h-10 flex-1 rounded-xl border bg-background px-3 text-sm outline-none ring-primary/40 focus:ring-2"
            aria-label="Merchant text"
          />
          <CategorySelect categories={categories} value={categoryId} onChange={setCategoryId} />
          <Button type="submit" className="h-10 rounded-xl" disabled={pattern.trim().length < 2 || !categoryId || create.isPending}>
            <Plus /> Add rule
          </Button>
        </form>
      </Card>

      <div className="mt-6">
        {meta.isError ? (
          <ErrorState error={meta.error} onRetry={() => meta.refetch()} />
        ) : !meta.data ? (
          <ListSkeleton rows={4} />
        ) : meta.data.rules.length === 0 ? (
          <EmptyState
            icon={Tag}
            title="No rules yet"
            body="Add one above, or fix a category while editing an entry — Pocket will offer to remember it."
          />
        ) : (
          <Card className="gap-0 py-1">
            {meta.data.rules.map((r) => (
              <div key={r.id} className="flex items-center gap-3 border-b px-5 py-3 last:border-0">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-2 py-1 text-sm">{r.pattern}</code>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                <CategoryAvatar category={cats.get(r.categoryId)} size="sm" className="hidden sm:grid" />
                <CategorySelect
                  categories={categories}
                  value={r.categoryId}
                  onChange={(categoryId) => patch.mutate({ id: r.id, categoryId })}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="rounded-full text-muted-foreground hover:text-coral"
                  onClick={() => remove.mutate(r.id)}
                  aria-label={`Delete rule ${r.pattern}`}
                >
                  <Trash />
                </Button>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

function CategorySelect({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-10 w-40 rounded-xl" aria-label="Category">
        <SelectValue placeholder="Category" />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {TXN_TYPES.map((t) => (
          <SelectGroup key={t}>
            <SelectLabel>{TYPE_LABEL[t]}</SelectLabel>
            {categories
              .filter((c) => c.type === t)
              .map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
