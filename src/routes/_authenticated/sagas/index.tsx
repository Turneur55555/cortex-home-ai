import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { SagasPage } from "@/components/sagas/SagasPage";

export const Route = createFileRoute("/_authenticated/sagas/")({
  head: () => ({
    meta: [
      { title: "Mes sagas — ICORTEX" },
      { name: "description", content: "Livres, séries, films et jeux : où tu en es." },
    ],
  }),
  validateSearch: z.object({ saga: z.string().max(400).optional().catch(undefined) }),
  component: SagasRoute,
});

function SagasRoute() {
  const { saga } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  return (
    <SagasPage
      chosen={saga}
      onChoose={(key) => void navigate({ search: { saga: key }, replace: true })}
    />
  );
}
