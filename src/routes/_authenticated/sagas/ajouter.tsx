import { createFileRoute } from "@tanstack/react-router";
import { AddSagaPage } from "@/components/sagas/AddSagaPage";

export const Route = createFileRoute("/_authenticated/sagas/ajouter")({
  head: () => ({ meta: [{ title: "Ajouter une saga — ICORTEX" }] }),
  component: AddSagaPage,
});
