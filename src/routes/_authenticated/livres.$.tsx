import { createFileRoute, redirect } from "@tanstack/react-router";

// L'ancienne adresse de la bibliothèque : tout est passé dans « Mes sagas » le 29/12/2026.
export const Route = createFileRoute("/_authenticated/livres/$")({
  beforeLoad: ({ params: { _splat: rest = "" } }) => {
    const [id, page] = rest.split("/");
    if (!id) throw redirect({ to: "/sagas", replace: true });
    if (id === "ajouter") throw redirect({ to: "/sagas/ajouter", replace: true });
    throw redirect({
      to: page === "modifier" ? "/sagas/$id/modifier" : "/sagas/$id",
      params: { id },
      replace: true,
    });
  },
});
