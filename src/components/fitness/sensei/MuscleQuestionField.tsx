// Choix des muscles d'une séance Sensei, avec leur état de récupération.

import { BatteryWarning } from "lucide-react";
import { MUSCLE_META, type MuscleId } from "@/lib/fitness/muscleMapping";
import { RECOVERY_COLORS, RECOVERY_LABELS, type MuscleRecovery } from "@/lib/fitness/recovery";
import {
  worstStatus,
  selectionRecovery,
  buildAiRecoveryContext,
} from "@/lib/fitness/recoveryAdvice";
import {
  inferSenseiAutoProfile,
  type AutoProfileWorkout,
} from "@/lib/fitness/engines/senseiAutoProfile";
import type { StrengthContext } from "@/lib/fitness/engines/strengthEngine";

interface MuscleOption {
  id: string;
  label: string;
  /** Muscles du domaine sollicités — vide pour le cardio. */
  muscles: MuscleId[];
}

const muscleOption = (id: MuscleId): MuscleOption => ({
  id,
  label: MUSCLE_META[id].label,
  muscles: [id],
});

// Seulement les grands groupes, pas les 14 entrées de MUSCLE_META.
const MUSCLE_OPTIONS: MuscleOption[] = [
  muscleOption("pectoraux"),
  muscleOption("dos"),
  muscleOption("epaules"),
  muscleOption("biceps"),
  muscleOption("triceps"),
  muscleOption("fessiers"),
  muscleOption("abdos"),
  { id: "jambes", label: "Jambes", muscles: ["quadriceps", "ischio", "fessiers"] },
  { id: "cardio", label: "Cardio", muscles: [] },
];

// Résout les sélections UI → MuscleId[] du domaine (cardio ignoré, alias étendus).
export function resolveMuscleIds(selected: string[]): MuscleId[] {
  return selected.flatMap((id) => MUSCLE_OPTIONS.find((o) => o.id === id)?.muscles ?? []);
}

// Le profil brut calcule des candidats "jamais pratiqués" sur TOUS les
// muscles (voir senseiAutoProfile.ts) ; on ne garde ici que ceux pertinents
// pour LA sélection de cette séance, et on resserre le nombre envoyé à l'IA.
const MAX_NEVER_DONE_FOR_SESSION = 5;

/** Récupération et profil d'entraînement déduits de l'historique, jamais demandés à l'utilisateur. */
export function buildMuscuSenseiContext(
  selectedMuscleOptionIds: string[],
  recoveryMap: Map<MuscleId, MuscleRecovery>,
  workouts: ReadonlyArray<AutoProfileWorkout> | null | undefined,
): StrengthContext {
  const selectedIds = resolveMuscleIds(selectedMuscleOptionIds);
  const selectedIdSet = new Set(selectedIds);
  const profile = inferSenseiAutoProfile(workouts);
  const relevantNeverDone = profile.neverDoneExercises
    .filter((c) => c.muscles.some((m) => selectedIdSet.has(m)))
    .slice(0, MAX_NEVER_DONE_FOR_SESSION);

  return {
    recovery: buildAiRecoveryContext(selectedIds, recoveryMap),
    autoProfile: { ...profile, neverDoneExercises: relevantNeverDone },
  };
}

export function MuscleQuestionField({
  value,
  onChange,
  recoveryMap,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  recoveryMap: Map<MuscleId, MuscleRecovery>;
}) {
  const toggleMuscle = (id: string) =>
    onChange(value.includes(id) ? value.filter((m) => m !== id) : [...value, id]);

  const selectedIds = resolveMuscleIds(value);
  const { fatigued: fatiguedSel, recovering: recoveringSel } = selectionRecovery(
    selectedIds,
    recoveryMap,
  );
  // Alternatives prêtes : options non sélectionnées dont tous les muscles sont 'ready'.
  const readyOptions = MUSCLE_OPTIONS.filter(
    (o) => !value.includes(o.id) && worstStatus(o.muscles, recoveryMap) === "ready",
  );
  const hasRecoveryData = recoveryMap.size > 0;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {MUSCLE_OPTIONS.map((m) => {
          const active = value.includes(m.id);
          const status = worstStatus(m.muscles, recoveryMap);
          const showDot = hasRecoveryData && status !== "unknown";
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => toggleMuscle(m.id)}
              title={showDot ? `Récupération : ${RECOVERY_LABELS[status]}` : undefined}
              className={
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all " +
                (active
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border bg-surface text-muted-foreground hover:text-foreground")
              }
            >
              {showDot && (
                <span
                  aria-hidden
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: RECOVERY_COLORS[status].stroke }}
                />
              )}
              {m.label}
            </button>
          );
        })}
      </div>

      {(fatiguedSel.length > 0 || recoveringSel.length > 0) && (
        <div className="mt-3 rounded-xl border border-border bg-surface p-3">
          <div className="flex items-start gap-2">
            <BatteryWarning className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="space-y-1 text-xs">
              {fatiguedSel.length > 0 && (
                <p className="text-foreground">
                  <span className="font-semibold">Encore fatigué :</span>{" "}
                  {fatiguedSel
                    .map((f) =>
                      f.hoursRemaining ? `${f.label} (récup ~${f.hoursRemaining}h)` : f.label,
                    )
                    .join(", ")}
                  . Le coach l'évitera ou l'allègera.
                </p>
              )}
              {recoveringSel.length > 0 && (
                <p className="text-muted-foreground">
                  <span className="font-semibold">En récupération :</span>{" "}
                  {recoveringSel
                    .map((f) => (f.hoursRemaining ? `${f.label} (~${f.hoursRemaining}h)` : f.label))
                    .join(", ")}
                  . Volume réduit conseillé.
                </p>
              )}
              {readyOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-muted-foreground">Prêts :</span>
                  {readyOptions.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => toggleMuscle(o.id)}
                      className="rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary transition hover:bg-primary/20"
                    >
                      + {o.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
