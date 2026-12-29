import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen } from "lucide-react";
import { AppSheet } from "@/components/profile/AppSheet";
import { HealthDataPanel } from "@/components/profile/HealthDataPanel";
import { PersonalizationPanel } from "@/components/profile/PersonalizationPanel";
import { SecurityPanel } from "@/components/profile/SecurityPanel";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import { Row, Rows } from "@/components/shared/Rows";

export const Route = createFileRoute("/_authenticated/reglages")({
  head: () => ({
    meta: [
      { title: "Réglages — ICORTEX" },
      { name: "description", content: "Tes données, toi, et ton compte." },
    ],
  }),
  component: ReglagesPage,
});

/** Les réglages, derrière la roue de Corps : tout se voit d'un coup, avec l'état de chaque chose. */
function ReglagesPage() {
  const [creditsOpen, setCreditsOpen] = useState(false);
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pb-6 pt-[max(1.75rem,calc(env(safe-area-inset-top)+0.75rem))]">
      <header className="flex items-center gap-1">
        <Link
          to="/corps"
          aria-label="Retour à Corps"
          className="-ml-3 flex h-11 w-11 items-center justify-center text-[#c3c3cf]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Réglages</h1>
      </header>

      <HealthDataPanel />
      <PersonalizationPanel />
      <SecurityPanel />
      <Rows title="Ailleurs">
        <Row
          icon={BookOpen}
          title="Mes sagas"
          detail="Livres, séries, films et jeux"
          link={{ to: "/sagas" }}
        />
      </Rows>

      <button
        type="button"
        onClick={() => setCreditsOpen(true)}
        className="min-h-[44px] self-center px-4 text-xs text-[#a9a9b8]"
      >
        Crédits et licences
      </button>
      <AppSheet
        open={creditsOpen}
        onOpenChange={setCreditsOpen}
        title="Crédits et licences"
        size="compact"
      >
        {/* La licence CC BY demande de citer l'auteur : docs/architecture/exercise-library.md. */}
        <p className={`pb-4 ${SOFT_TEXT}`}>
          Exercices animés :{" "}
          <a
            href="https://github.com/laurentwu/open-exercises-dataset"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            Open Exercises Dataset
          </a>
          , de Laurent Wu, sous licence{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/deed.fr"
            target="_blank"
            rel="noreferrer"
            className="underline"
          >
            CC BY 4.0
          </a>
          . Textes traduits et adaptés.
        </p>
        <p className={`pb-4 ${SOFT_TEXT}`}>
          Sagas : séries de{" "}
          <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer" className="underline">
            TVmaze
          </a>{" "}
          (CC BY-SA), livres de la Bibliothèque nationale de France, d'inventaire.io et d'Open
          Library, films et jeux de Wikidata et de Wikipédia.
        </p>
      </AppSheet>
    </main>
  );
}
