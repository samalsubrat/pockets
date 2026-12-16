import { ClientPage } from "@/components/shell/client-page";
import type { Metadata } from "next";
import { CategoriesView } from "@/components/views/categories";

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage() {
  return (
    <ClientPage>
      <CategoriesView />
    </ClientPage>
  );
}
