import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { InvestmentsView } from "@/components/views/investments";

export const metadata: Metadata = { title: "Investments" };

export default function InvestmentsPage() {
  return (
    <ClientPage>
      <InvestmentsView />
    </ClientPage>
  );
}
