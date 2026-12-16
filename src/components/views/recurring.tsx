"use client";

import { Repeat, Trash } from "lucide-react";
import { api } from "@/client/api";
import { useAddEntry } from "@/client/add-entry-context";
import { useCategoryMap } from "@/client/hooks";
import { useMeta, useMetaMutation } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { PageHeader } from "@/components/page-header";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { friendlyDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

const FREQ = { DAILY: "Every day", WEEKLY: "Every week", MONTHLY: "Every month" } as const;

export function RecurringView() {
  const meta = useMeta();
  const cats = useCategoryMap();
  const { open } = useAddEntry();
  const toggle = useMetaMutation(({ id, active }: { id: string; active: boolean }) =>
    api(`/api/recurring/${id}`, { method: "PATCH", json: { active } }),
  );
  const remove = useMetaMutation((id: string) => api(`/api/recurring/${id}`, { method: "DELETE" }), {
    success: "Repeat stopped. Past entries were kept.",
  });

  return (
    <div>
      <PageHeader title="Recurring" subtitle="Auto-generated entries" />
      {meta.isError ? (
        <ErrorState error={meta.error} onRetry={() => meta.refetch()} />
      ) : !meta.data ? (
        <ListSkeleton rows={4} />
      ) : meta.data.recurring.length === 0 ? (
        <Card>
          <EmptyState
            icon={Repeat}
            title="No repeating entries"
            body="Rent, SIPs, subscriptions… turn on “Repeat” under Note & repeat when adding an entry and Pocket logs it for you."
            action={
              <Button className="rounded-full" onClick={() => open()}>
                Add a repeating entry
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="gap-0 py-1">
          {meta.data.recurring.map((r) => (
            <div key={r.id} className="flex items-center gap-3 border-b px-5 py-3.5 last:border-0">
              <CategoryAvatar category={cats.get(r.categoryId)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {r.merchant || cats.get(r.categoryId)?.name} · {formatMoney(r.amount)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {FREQ[r.frequency]} · {r.active ? `next ${friendlyDate(r.nextDate)}` : "paused"}
                </p>
              </div>
              <Switch
                checked={r.active}
                onCheckedChange={(active) => toggle.mutate({ id: r.id, active })}
                aria-label={r.active ? "Pause" : "Resume"}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground hover:text-coral"
                onClick={() => remove.mutate(r.id)}
                aria-label="Stop repeating"
              >
                <Trash />
              </Button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
