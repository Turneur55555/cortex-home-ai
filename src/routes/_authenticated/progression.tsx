import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ProgressView } from "@/components/progress/ProgressView";

/** « Progrès » : la page unique de l'évolution, ouverte depuis la carte de l'Accueil et les Chroniques. */
export const Route = createFileRoute("/_authenticated/progression")({
  head: () => ({
    meta: [
      { title: "Progrès — ICORTEX" },
      { name: "description", content: "Tes séances, tes records et tes muscles, mois par mois." },
    ],
  }),
  component: ProgressionPage,
});

function ProgressionPage() {
  const router = useRouter();
  const goBack = () =>
    router.history.canGoBack() ? router.history.back() : void router.navigate({ to: "/" });
  return (
    <main className="flex flex-1 flex-col px-5 pb-8 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.375rem))]">
      <ProgressView
        title={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={goBack}
              aria-label="Retour"
              className="-ml-3 flex h-11 w-11 items-center justify-center text-[#c3c3cf]"
            >
              <ArrowLeft aria-hidden className="h-5 w-5" />
            </button>
            <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Progrès</h1>
          </div>
        }
      />
    </main>
  );
}
