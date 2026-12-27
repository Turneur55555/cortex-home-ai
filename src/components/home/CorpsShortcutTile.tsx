import { Link } from "@tanstack/react-router";
import { ChevronRight, PersonStanding } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useBodyMeasurements } from "@/hooks/use-fitness";
import { useLocalToday } from "@/hooks/useLocalToday";
import { findLatestValue } from "@/lib/fitness/body";
import { relativeDaysLabel } from "@/lib/fitness/todayCard";
import { formatWeightKg } from "@/lib/fitness/weightLog";

/**
 * Raccourci vers ton cap (Profil), sur l'Accueil — gardé à la demande de Nathan (30/09/2026).
 *
 * Dit le dernier poids et sa date, rien d'autre. « −0,5 kg depuis 7 semaines » comparait le poids de
 * départ à une pesée vieille de 7 semaines : un progrès annoncé sans aucune mesure (25/12/2026).
 *
 * `useBodyMeasurements` lit le serveur directement (il n'est pas offline-first) :
 * hors connexion la requête échoue et `data` reste vide. Ce n'est PAS « aucune
 * mesure » — dire « Ajoute ta première mesure » à quelqu'un qui en a cent serait
 * faux. Sans réponse, la tuile se contente de mener à Profil.
 */
export function CorpsShortcutTile() {
  const { data, isLoading } = useBodyMeasurements();
  const today = useLocalToday();

  const latestWeight = findLatestValue(data, "weight");
  const latestDate = data?.find((d) => d.weight != null)?.date ?? null;

  return (
    <Link
      to="/profil"
      className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] p-3.5 active:scale-[0.99]"
    >
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"
      >
        <PersonStanding className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">Corps</span>
        {isLoading ? (
          <Skeleton className="mt-1 h-3.5 w-32" />
        ) : data === undefined ? (
          <span className="mt-0.5 block text-xs text-muted-foreground">Voir mes mesures</span>
        ) : latestWeight == null ? (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Ajoute ta première mesure
          </span>
        ) : (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {formatWeightKg(latestWeight)} kg
            {latestDate ? ` · ${relativeDaysLabel(latestDate, today)}` : ""}
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}
