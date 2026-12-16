import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { ImportView } from "@/components/views/import";

export const metadata: Metadata = { title: "Import" };

export default function ImportPage() {
  return (
    <ClientPage>
      <ImportView />
    </ClientPage>
  );
}
