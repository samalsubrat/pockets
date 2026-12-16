import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { BudgetsView } from "@/components/views/budgets";

export const metadata: Metadata = { title: "Budgets" };

export default function BudgetsPage() {
  return (
    <ClientPage>
      <BudgetsView />
    </ClientPage>
  );
}
