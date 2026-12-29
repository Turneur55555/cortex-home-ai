import { createFileRoute } from "@tanstack/react-router";
import { AnalysesPage } from "@/components/corps/AnalysesPage";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({
    meta: [
      { title: "Mes analyses — ICORTEX" },
      {
        name: "description",
        content: "Tes PDF et tes photos, lus puis rangés au bon endroit.",
      },
    ],
  }),
  component: AnalysesPage,
});
