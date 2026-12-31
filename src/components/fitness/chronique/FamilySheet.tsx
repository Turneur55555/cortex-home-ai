import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { ExerciseSheet } from "@/components/fitness/ExerciseSheet";
import { DragSheet } from "@/components/shared/DragSheet";
import { SOFT_TEXT } from "@/components/shared/noteStyles";
import type { TrainingSession } from "@/hooks/use-fitness";
import { computeLegends, familyOfExercise, type FamilyWork } from "@/lib/fitness/chronicles";
import { shortTonnage } from "@/lib/fitness/strength";
import { buildGroups } from "@/lib/fitness/workoutGrouping";
import type { ExerciseStats } from "@/utils/fitness/exercise-stats";

interface Line {
  key: string;
  name: string;
  detail: string;
  value: string;
}

const plural = (count: number, one: string) =>
  `${count.toLocaleString("fr-FR")} ${one}${count > 1 ? "s" : ""}`;

/** Ce qui a été fait dans la semaine, l'exercice le plus lourd d'abord. */
function weekLines(sessions: readonly TrainingSession[], family: FamilyWork): Line[] {
  const rows = sessions
    .flatMap((session) => session.exercises ?? [])
    .filter((row) => familyOfExercise(row.name, row.muscle_groups) === family.id);
  return buildGroups(rows)
    .sort((a, b) => b.volume - a.volume || b.totalSeries - a.totalSeries)
    .map((group) => ({
      key: group.key,
      name: group.name,
      detail: [
        plural(group.totalSeries, "série"),
        ...(group.maxWeight ? [`jusqu'à ${group.maxWeight.toLocaleString("fr-FR")} kg`] : []),
      ].join(", "),
      value: group.volume > 0 ? shortTonnage(group.volume) : "",
    }));
}

/** Depuis le départ : les exercices faits au moins deux fois, avec leur record. */
function overallLines(sessions: readonly TrainingSession[], family: FamilyWork): Line[] {
  return computeLegends([...sessions], 999)
    .filter((exercise) => familyOfExercise(exercise.name) === family.id)
    .slice(0, 12)
    .map((exercise) => ({
      key: exercise.key,
      name: exercise.name,
      detail: [
        plural(exercise.sessions, "séance"),
        ...(exercise.progressionPct ? [`+${exercise.progressionPct} % depuis la première`] : []),
      ].join(", "),
      value: exercise.pr > 0 ? `${exercise.pr.toLocaleString("fr-FR")} kg` : "",
    }));
}

/** Une famille musculaire : ce qu'elle a porté, exercice par exercice. */
export function FamilySheet({
  family,
  sessions,
  overall,
  period,
  stats,
  onClose,
}: {
  family: FamilyWork | null;
  sessions: readonly TrainingSession[];
  /** Vrai : tout depuis le départ, avec les records. Faux : la semaine seule. */
  overall: boolean;
  /** « du 14 au 20 décembre », « depuis juin », « dans cette séance ». */
  period: string;
  stats: ExerciseStats;
  onClose: () => void;
}) {
  const [exercise, setExercise] = useState<Line | null>(null);
  const lines = useMemo(
    () =>
      family === null ? [] : overall ? overallLines(sessions, family) : weekLines(sessions, family),
    [family, overall, sessions],
  );

  return (
    <>
      <DragSheet
        open={family !== null}
        title={family?.name ?? ""}
        subtitle={
          family && family.sets > 0
            ? [
                ...(family.volume > 0 ? [shortTonnage(family.volume)] : []),
                `${plural(family.sets, "série")} ${period}`,
              ].join(", ")
            : `Aucune série ${period}`
        }
        onClose={onClose}
      >
        {lines.length === 0 ? (
          // Rien dans la semaine ou la séance : le sous-titre vient de le dire.
          overall && (
            <p className={`${SOFT_TEXT} pb-4`}>
              Fais un exercice de ce groupe au moins deux fois pour le voir ici.
            </p>
          )
        ) : (
          <ul className="pb-3">
            {lines.map((line) => (
              <li key={line.key} className="border-t border-white/[0.07] first:border-t-0">
                <button
                  type="button"
                  onClick={() => setExercise(line)}
                  className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left active:opacity-70"
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[14.5px] font-semibold leading-[18px] first-letter:uppercase">
                      {line.name}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-[#a3a3b3]">{line.detail}</span>
                  </span>
                  {line.value && (
                    <span className="shrink-0 font-card text-[23px] font-extrabold leading-none text-primary-glow">
                      {line.value}
                    </span>
                  )}
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-[#8f8f9e]" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DragSheet>
      {exercise && (
        <ExerciseSheet
          exerciseName={stats.nameByKey.get(exercise.key) ?? exercise.name}
          onClose={() => setExercise(null)}
        />
      )}
    </>
  );
}
