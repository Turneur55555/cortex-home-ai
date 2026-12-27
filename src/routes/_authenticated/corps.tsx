import { createFileRoute, redirect } from "@tanstack/react-router";
import { CorpsScreen } from "@/components/corps/CorpsScreen";
import { corpsSearchSchema } from "@/lib/fitness/corpsTabs";

// Les détails du corps (Objectif | Mesures | Santé), choisis par l'URL (`?onglet=`). Sans onglet,
// l'adresse mène à Profil : les deux pages n'en font plus qu'une depuis le 27/12/2026.
export const Route = createFileRoute("/_authenticated/corps")({
  head: () => ({
    meta: [
      { title: "Corps — ICORTEX" },
      {
        name: "description",
        content: "Ton objectif, ta composition corporelle, tes mensurations et ta santé.",
      },
    ],
  }),
  validateSearch: corpsSearchSchema,
  beforeLoad: ({ search }) => {
    if (!search.onglet) throw redirect({ to: "/profil", replace: true });
  },
  component: CorpsPage,
});

function CorpsPage() {
  const { onglet } = Route.useSearch();
  return onglet && <CorpsScreen onglet={onglet} />;
}
