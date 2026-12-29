import { createFileRoute, redirect } from "@tanstack/react-router";

// Profil et Corps n'en font plus qu'une depuis le 29/12/2026 : un lien existant ne casse jamais.
export const Route = createFileRoute("/_authenticated/profil")({
  beforeLoad: () => {
    throw redirect({ to: "/corps", replace: true });
  },
});
