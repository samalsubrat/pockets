import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { GoalsView } from "@/components/views/goals";

export const metadata: Metadata = { title: "Goals & badges" };

export default function GoalsPage() {
  return (
    <ClientPage>
      <GoalsView />
    </ClientPage>
  );
}
