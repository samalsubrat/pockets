import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { RecurringView } from "@/components/views/recurring";

export const metadata: Metadata = { title: "Recurring" };

export default function RecurringPage() {
  return (
    <ClientPage>
      <RecurringView />
    </ClientPage>
  );
}
