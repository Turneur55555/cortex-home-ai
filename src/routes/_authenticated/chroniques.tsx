import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import {
  chroniquesSearchSchema,
  createChroniquesRouting,
  type ChroniquesSearch,
} from "@/lib/fitness/chroniquesRouting";
import { SeancesTab } from "./fitness/SeancesTab";

// Second étage de « Séances » (E20) : une VRAIE route. La semaine choisie (`?semaine=`) et la séance
// ouverte (`?seance=`) vivent dans l'URL — retour arrière du navigateur, lien direct et reprise après
// rechargement fonctionnent. Les choix de navigation (remplacer ou empiler, revenir en arrière ou
// remplacer) sont dans `lib/fitness/chroniquesRouting.ts`, pure et testée : cette route ne fait que
// fournir les effets.
export const Route = createFileRoute("/_authenticated/chroniques")({
  head: () => ({
    meta: [
      { title: "Chroniques — ICORTEX" },
      { name: "description", content: "Tes semaines d'entraînement, une par une." },
    ],
  }),
  validateSearch: chroniquesSearchSchema,
  // Les trois modules (Légendes, Forge, Progression) ont fondu dans la page le 29/12/2026.
  beforeLoad: ({ search: { module, ...search } }) => {
    if (module === "progression") throw redirect({ to: "/progression", replace: true });
    if (module) throw redirect({ to: "/chroniques", search, replace: true });
  },
  component: ChroniquesRoute,
});

function ChroniquesRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();

  const routing = createChroniquesRouting({
    search,
    setSearch: (patch, { replace }) =>
      void navigate({
        search: (previous: ChroniquesSearch) => ({ ...previous, ...patch }),
        replace,
        // Changer de semaine ne fait pas remonter la page.
        resetScroll: "seance" in patch,
      }),
    canGoBack: () => router.history.canGoBack(),
    goBack: () => router.history.back(),
  });

  return (
    <main className="flex flex-1 flex-col px-5 pb-6 pt-[max(2.5rem,calc(env(safe-area-inset-top)+0.5rem))]">
      <SeancesTab view="chroniques" chroniques={routing} />
    </main>
  );
}
