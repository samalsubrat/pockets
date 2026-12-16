import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { RulesView } from "@/components/views/rules";

export const metadata: Metadata = { title: "Merchant rules" };

export default function RulesPage() {
  return (
    <ClientPage>
      <RulesView />
    </ClientPage>
  );
}
