import { createFileRoute, redirect } from "@tanstack/react-router";

// Les compléments sont dans Corps, « Tes 7 derniers jours », depuis le 29/12/2026.
export const Route = createFileRoute("/_authenticated/supplements")({
  beforeLoad: () => {
    throw redirect({ to: "/corps", search: { ouvre: "complements" }, replace: true });
  },
});
