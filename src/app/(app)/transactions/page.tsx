import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { TransactionsView } from "@/components/views/transactions";

export const metadata: Metadata = { title: "Transactions" };

export default function TransactionsPage() {
  return (
    <ClientPage>
      <TransactionsView />
    </ClientPage>
  );
}
