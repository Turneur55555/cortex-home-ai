import { createFileRoute } from "@tanstack/react-router";
import { CorpsShortcutTile } from "@/components/home/CorpsShortcutTile";
import { ToNoteCard } from "@/components/home/ToNoteCard";
import { TodayCard } from "@/components/home/TodayCard";
import { WeekReportTeaser } from "@/components/week/WeekReportTeaser";
import { WeekPlanCard } from "@/components/fitness/plan/WeekPlanCard";
import { ProfileHeroCard } from "@/components/profile/ProfileHeroCard";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "ICORTEX — Accueil" },
      { name: "description", content: "Ton tableau de bord personnel." },
    ],
  }),
  component: HomePage,
});

// Accueil : l'ACTION D'ABORD (décision de Nathan, 30/09/2026), puis ta carte.
//   À noter (dîner d'hier, pesée ; invisible si rien ne manque, 25/12/2026) → Carte du jour (invisible
//   une fois la journée finie, 26/12/2026) → (bandeau « Ta semaine est prête », lundi et mardi) → ton
//   rythme, cours compris → ta carte → Corps. La tenue du jour vit dans Dressing, plus ici (Nathan,
//   25/12/2026).
// Ce qui est fait se range, ce qui reste à faire s'affiche : un bloc sans action ne prend pas de place.
// La carte joueur est la seule progression affichée par l'app ; Nathan l'a voulue
// SOUS « Ton rythme » : d'abord quoi faire aujourd'hui et cette semaine, puis où l'on en est.
// La Carte du jour dit quoi faire aujourd'hui, uniquement par des faits (voir
// lib/fitness/todayCard.ts) ; la semaine n'apparaît que si un plan ou un cours existe (sans
// plan, c'est la Carte du jour qui invite à en créer un).
//
// La Classe principale a déménagé en tête du Livre des Chroniques
// (LivreChroniquesPage), l'identité du joueur (avatar + pseudo) reste sur
// l'écran Profil uniquement.
function HomePage() {
  return (
    <main className="flex flex-1 flex-col px-5 pb-4 pt-[max(1.25rem,calc(env(safe-area-inset-top)+0.375rem))]">
      <ToNoteCard />
      <TodayCard />
      <WeekReportTeaser />
      <div className="mb-4 empty:hidden">
        <WeekPlanCard />
      </div>
      <ProfileHeroCard />
      <CorpsShortcutTile />
    </main>
  );
}
