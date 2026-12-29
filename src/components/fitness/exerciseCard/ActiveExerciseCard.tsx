// Carte d'un exercice pendant la séance, dans la vue en liste : séries, charges, répétitions ou temps,
// duel avec la dernière fois. Le cadre, l'en-tête et les boutons viennent d'ExerciseCardPrimitives.

import { useEffect, useMemo, useState } from "react";
import { BarChart3, ChevronDown, ChevronUp, RotateCcw, Timer, Trash2, Trophy } from "lucide-react";
import type { ActiveExercise, ActiveSet } from "@/hooks/use-fitness";
import {
  useAddExerciseSet,
  useUpdateExerciseSet,
  useDeleteExerciseSet,
  useDeleteExercises,
} from "@/hooks/use-fitness";
import { useUpsertExercisePhoto } from "@/hooks/useUserExercisePhotos";
import { restTimer } from "@/hooks/useRestTimer";
import { RestTimerInline } from "../RestTimerInline";
import type { LastSession, LastSessionSet } from "@/hooks/useLastExerciseSession";
import type { MuscleId } from "@/lib/fitness/muscleMapping";
import type { MuscleRecovery } from "@/lib/fitness/recovery";
import { estimate1RM } from "@/lib/fitness/strength";
import { identityKey } from "@/lib/fitness/recentExercises";
import { parseSetFieldInput } from "@/lib/fitness/sets";
import {
  effortChange,
  effortOf,
  heldFor,
  heldSeconds,
  isTimedSet,
  type Effort,
} from "@/lib/fitness/timedSets";
import { vibrate } from "@/lib/haptics";
import { GhostDuelStrip } from "@/components/fitness/exerciseCard/GhostDuelStrip";
import {
  ExerciseCardConfirmDelete,
  ExerciseCardContainer,
  ExerciseCardDoneButton,
  ExerciseCardHeader,
  ExerciseCardIconButton,
  ExerciseCardPillButton,
  ExerciseCardRowDelete,
  ExerciseCardSetIndex,
  ExerciseCardSetRow,
  ExerciseCardStatField,
  ExerciseCardTrend,
  ExercisePhotoTile,
} from "./ExerciseCardPrimitives";

type ActiveExerciseCardProps = {
  exercise: ActiveExercise;
  imageUrl: string | null;
  lastSession: LastSession | null;
  pr: number | null;
  recoveryMap?: Map<MuscleId, MuscleRecovery>;
  onOpenStats?: () => void;
  /** Réordonnancement manuel (flèches ↑ ↓) — voir useReorderActiveExercises.
   *  Position/désactivation calculées par ActiveWorkoutView (seul détenteur
   *  de la liste complète triée), jamais recalculées ici. */
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
};

function compareToLast(
  current: Effort & { weight: number | null },
  last: LastSessionSet | undefined,
): "up" | "down" | "equal" | null {
  if (!last) return null;
  if (current.weight == null && current.reps == null) return null;
  const cw = current.weight ?? 0;
  const lw = last.weight ?? 0;
  if (cw > lw) return "up";
  if (cw < lw) return "down";
  const cr = heldSeconds(current) ?? current.reps ?? 0;
  const lr = heldSeconds(last) ?? last.reps ?? 0;
  if (cr > lr) return "up";
  if (cr < lr) return "down";
  return "equal";
}

/**
 * CHANTIER 9 (C1) — texte affiché dans un champ de série.
 * `Number.isFinite` plutôt qu'un simple `!= null` : une valeur `NaN` écrite en
 * local AVANT ce chantier (IndexedDB conserve `NaN`, contrairement à JSON)
 * s'affichait littéralement « NaN » dans le champ. Elle apparaît désormais
 * comme vide, et la première saisie valide la remplace.
 */
function fieldText(value: number | null | undefined): string {
  return Number.isFinite(value) ? String(value) : "";
}

function SetRow({
  set,
  timed,
  index,
  isMax,
  lastSet,
  onDelete,
  onUpdate,
  onToggleDone,
}: {
  set: ActiveSet;
  /** L'exercice se fait au temps : le second champ se saisit en secondes. */
  timed: boolean;
  index: number;
  isMax: boolean;
  lastSet: LastSessionSet | undefined;
  onDelete: () => void;
  onUpdate: (change: Partial<Effort & { weight: number | null }>) => void;
  onToggleDone: (done: boolean) => void;
}) {
  // Dans l'autre unité, la valeur enregistrée ne veut rien dire : le champ est vide.
  const inUnit = (from: Effort | undefined) =>
    fieldText(timed ? heldSeconds(from) : heldSeconds(from) === null ? from?.reps : null);
  const stored = inUnit(set);
  const [effort, setEffort] = useState(stored);
  const [weight, setWeight] = useState(() => fieldText(set.weight));
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    setEffort(stored);
  }, [stored]);
  useEffect(() => {
    setWeight(fieldText(set.weight));
  }, [set.weight]);

  const trend = compareToLast(set, lastSet);
  const done = set.completed;

  /**
   * CHANTIER 9 (C1) — validation d'un champ de série.
   *
   * Trois issues, jamais une quatrième :
   * - champ vide  → `null` assumé (l'utilisateur efface sa valeur) ;
   * - valeur exploitable → écrite NORMALISÉE (entier pour les répétitions,
   *   deux décimales pour la charge — exactement ce que la colonne stocke) ;
   * - saisie inexploitable (« abc », « -5 », « 1e9 ») → RIEN n'est écrit et
   *   le champ revient à la valeur enregistrée. Surtout pas `null`, qui
   *   effacerait une valeur valide, ni `NaN`, qui partait auparavant tel quel
   *   dans la donnée métier (cf. `lib/fitness/sets.ts`).
   */
  const commitWeight = (raw: string) => {
    const parsed = parseSetFieldInput("weight", raw);
    if (parsed.kind === "invalid") {
      setWeight(fieldText(set.weight));
      return;
    }
    const value = parsed.kind === "cleared" ? null : parsed.value;
    setWeight(fieldText(value));
    onUpdate({ weight: value });
  };
  const commitEffort = (raw: string) => {
    const parsed = parseSetFieldInput(timed ? "duration_seconds" : "reps", raw);
    // Un champ laissé vide après un changement d'unité n'efface pas ce qui était noté.
    if (parsed.kind === "invalid" || (parsed.kind === "cleared" && stored === "")) {
      setEffort(stored);
      return;
    }
    const value = parsed.kind === "cleared" ? null : parsed.value;
    setEffort(fieldText(value));
    onUpdate(effortChange(set, timed && value ? heldFor(value) : { reps: timed ? null : value }));
  };

  const liveE1RM = useMemo(() => {
    if (timed) return null;
    // Même lecture que la validation (virgule française comprise) : l'estimation
    // affichée ne peut pas diverger de la valeur qui sera enregistrée.
    const w = parseSetFieldInput("weight", weight);
    const r = parseSetFieldInput("reps", effort);
    if (w.kind !== "value" || r.kind !== "value" || w.value <= 0 || r.value <= 0) return null;
    return estimate1RM(w.value, r.value);
  }, [timed, weight, effort]);

  if (confirmDel) {
    return (
      <ExerciseCardRowDelete
        question={`Supprimer la série ${index} ?`}
        onCancel={() => setConfirmDel(false)}
        onConfirm={onDelete}
      />
    );
  }

  const weightPh = lastSet?.weight != null ? String(lastSet.weight) : "";

  return (
    <ExerciseCardSetRow tone={done ? "success" : isMax ? "warning" : null}>
      <ExerciseCardSetIndex>
        <span
          className={`text-sm font-extrabold tabular-nums leading-none ${
            isMax ? "text-warning" : done ? "text-success" : "text-foreground"
          }`}
        >
          {index}
        </span>
        {liveE1RM != null && (
          <span className="text-[8px] font-medium leading-none tabular-nums text-primary/60">
            {Math.round(liveE1RM)}¹
          </span>
        )}
        <ExerciseCardTrend trend={trend} />
      </ExerciseCardSetIndex>

      <ExerciseCardStatField
        value={weight}
        onChange={setWeight}
        onCommit={commitWeight}
        placeholder={weightPh}
        unit="kg"
        step="0.5"
        ariaLabel={`Charge de la série ${index} en kilogrammes`}
      />

      <ExerciseCardStatField
        value={effort}
        onChange={setEffort}
        onCommit={commitEffort}
        placeholder={inUnit(lastSet)}
        unit={timed ? "sec" : "reps"}
        ariaLabel={`${timed ? "Temps" : "Répétitions"} de la série ${index}${timed ? " en secondes" : ""}`}
      />

      <ExerciseCardDoneButton
        done={done}
        label={done ? "Série validée" : "Valider la série"}
        onToggle={() => onToggleDone(!done)}
      />

      <button
        type="button"
        onClick={() => setConfirmDel(true)}
        className="flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground/25 transition-colors hover:text-destructive"
        aria-label="Supprimer la série"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </ExerciseCardSetRow>
  );
}

export function ActiveExerciseCard({
  exercise,
  imageUrl,
  lastSession,
  pr,
  onOpenStats,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
}: ActiveExerciseCardProps) {
  const addSet = useAddExerciseSet();
  const updateSet = useUpdateExerciseSet();
  const deleteSet = useDeleteExerciseSet();
  const deleteExercises = useDeleteExercises();
  const upsertPhoto = useUpsertExercisePhoto();

  const [confirmDeleteEx, setConfirmDeleteEx] = useState(false);
  // Carte fermée par défaut (retour Nathan 2026-07-30) — l'ouverture est
  // TOUJOURS une décision explicite de l'utilisateur (flèche), jamais une
  // conséquence d'un ajout/suppression de série ou d'un refetch : ce state
  // local n'est modifié que par onToggleCollapse ci-dessous.
  const [collapsed, setCollapsed] = useState(true);

  const handlePhotoFile = (file: File) => {
    upsertPhoto.mutate({ exerciseName: exercise.name, file, exerciseId: exercise.id });
  };

  const sortedSets = [...(exercise.exercise_sets ?? [])].sort(
    (a, b) => a.set_number - b.set_number,
  );

  // Au temps ou en répétitions : les séries le disent, sauf si le joueur vient de choisir.
  const [chosenTimed, setChosenTimed] = useState<boolean | null>(null);
  const timed = chosenTimed ?? sortedSets.some((s) => isTimedSet(s, exercise.name));

  const lastSetsByNumber = useMemo(() => {
    const m = new Map<number, LastSessionSet>();
    for (const s of lastSession?.sets ?? []) m.set(s.set_number, s);
    return m;
  }, [lastSession]);

  const maxWeight = sortedSets.reduce<number | null>(
    (m, s) => (s.weight != null ? (m == null ? s.weight : Math.max(m, s.weight)) : m),
    null,
  );

  const doneCount = sortedSets.filter((s) => s.completed).length;

  const isPR = maxWeight != null && pr != null && maxWeight >= pr;
  const isNewPR = maxWeight != null && pr != null && maxWeight > pr;

  const [isBusy, setIsBusy] = useState(false);

  const handleAddSet = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const last = sortedSets[sortedSets.length - 1];
      const nextNumber = sortedSets.reduce((m, st) => Math.max(m, st.set_number), 0) + 1;
      const fallback = lastSetsByNumber.get(sortedSets.length + 1) ?? lastSession?.sets[0];
      await addSet.mutateAsync({
        exerciseId: exercise.id,
        setNumber: nextNumber,
        ...effortOf((last?.reps == null ? fallback : last) ?? { reps: null }),
        weight: last?.weight ?? fallback?.weight ?? null,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRestoreLastSession = async () => {
    if (isBusy) return;
    const lastSets = lastSession?.sets ?? [];
    if (lastSets.length === 0) return;
    setIsBusy(true);
    try {
      for (const s of sortedSets) {
        const ref = lastSetsByNumber.get(s.set_number);
        if (!ref) continue;
        updateSet.mutate({ id: s.id, ...effortChange(s, ref), weight: ref.weight });
      }
      const existingNumbers = new Set(sortedSets.map((s) => s.set_number));
      const toCreate = lastSets.filter((s) => !existingNumbers.has(s.set_number));
      for (const ref of toCreate) {
        await addSet.mutateAsync({
          exerciseId: exercise.id,
          setNumber: ref.set_number,
          ...effortOf(ref),
          weight: ref.weight,
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleDone = (set: ActiveSet, done: boolean) => {
    updateSet.mutate({ id: set.id, completed: done });
    if (done) {
      restTimer.startForExercise(exercise.id, undefined, identityKey(exercise));
      vibrate(50);
    }
  };

  const handleDeleteSet = (id: string) => deleteSet.mutate(id);
  const handleDeleteExercise = () => deleteExercises.mutate([exercise.id]);

  // Carte fermée : SEULS la miniature, le nom et le nombre de séries restent visibles (retours de
  // Nathan, 30/07 et 05/08/2026). Le record ne s'affiche qu'une fois la carte dépliée ; le reste
  // n'existe que dans la fiche détaillée (bouton statistiques → ExerciseSheet).
  const setsCount = sortedSets.length;
  const badges = setsCount > 0 && (
    <div className="mt-0.5 flex w-full flex-col items-center gap-0.5">
      <span className="text-[10px] font-medium leading-none text-muted-foreground/60">
        {setsCount} série{setsCount > 1 ? "s" : ""}
      </span>
    </div>
  );

  return (
    <ExerciseCardContainer>
      <ExerciseCardHeader
        photo={
          <ExercisePhotoTile
            imageUrl={imageUrl}
            name={exercise.name}
            onOpenPreview={onOpenStats}
            onPickPhoto={handlePhotoFile}
            uploading={upsertPhoto.isPending}
          />
        }
        title={exercise.name}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        badges={badges}
        actions={
          <>
            <ExerciseCardIconButton
              icon={BarChart3}
              onClick={() => onOpenStats?.()}
              label="Voir la fiche détaillée de l'exercice"
            />
            <ExerciseCardIconButton
              icon={Trash2}
              onClick={() => setConfirmDeleteEx(true)}
              label="Supprimer l'exercice"
              variant="destructive"
            />
            <ExerciseCardIconButton
              icon={ChevronUp}
              onClick={onMoveUp}
              label="Monter l'exercice"
              disabled={isFirst}
            />
            <ExerciseCardIconButton
              icon={ChevronDown}
              onClick={onMoveDown}
              label="Descendre l'exercice"
              disabled={isLast}
            />
          </>
        }
      />

      {confirmDeleteEx && (
        <ExerciseCardConfirmDelete
          label={`Supprimer « ${exercise.name} » ?`}
          detail="Toutes les séries associées seront supprimées."
          onCancel={() => setConfirmDeleteEx(false)}
          onConfirm={handleDeleteExercise}
        />
      )}

      {lastSession && lastSession.sets.length > 0 && (
        <GhostDuelStrip
          current={sortedSets}
          ghostSets={lastSession.sets}
          ghostDate={lastSession.date}
        />
      )}

      {!collapsed && (isPR || sortedSets.length > 0) && (
        <div className="mt-2 flex items-center justify-center gap-2 text-[11px]">
          {isPR && (
            <span className="flex items-center gap-1 font-semibold text-warning">
              <Trophy className="h-3 w-3" />
              {isNewPR ? "Nouveau record" : `Record ${pr} kg`}
            </span>
          )}
          {isPR && sortedSets.length > 0 && <span className="text-muted-foreground/30">•</span>}
          {sortedSets.length > 0 && (
            <span className="text-muted-foreground tabular-nums">
              {doneCount} / {sortedSets.length} série{sortedSets.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      )}

      {!collapsed && (
        <div className="animate-in fade-in slide-in-from-top-1 duration-200">
          {lastSession && lastSession.sets.length > 0 && (
            <button
              type="button"
              onClick={handleRestoreLastSession}
              disabled={isBusy}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary/[0.07] py-2.5 text-[12px] font-semibold text-primary transition-colors hover:bg-primary/[0.12] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reprendre les charges précédentes
            </button>
          )}

          <div className="mt-3">
            {sortedSets.length === 0 ? (
              <p className="rounded-2xl bg-white/[0.02] py-5 text-center text-xs text-muted-foreground/50">
                Aucune série — ajoutez-en une ci-dessous
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {sortedSets.map((s, idx) => (
                  <SetRow
                    key={s.id}
                    set={s}
                    timed={timed}
                    index={idx + 1}
                    isMax={s.weight != null && s.weight === maxWeight && maxWeight != null}
                    lastSet={lastSetsByNumber.get(s.set_number) ?? lastSession?.sets[idx]}
                    onUpdate={(change) => updateSet.mutate({ id: s.id, ...change })}
                    onToggleDone={(done) => handleToggleDone(s, done)}
                    onDelete={() => handleDeleteSet(s.id)}
                  />
                ))}
              </ul>
            )}

            <ExerciseCardPillButton
              label="Ajouter une série"
              onClick={handleAddSet}
              disabled={isBusy}
            />
            <button
              type="button"
              onClick={() => setChosenTimed(!timed)}
              className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 text-[12px] font-semibold text-muted-foreground"
            >
              <Timer aria-hidden className="h-3.5 w-3.5" />
              {timed ? "Compter en répétitions" : "Compter en temps"}
            </button>
          </div>
        </div>
      )}
      <RestTimerInline exerciseId={exercise.id} />
    </ExerciseCardContainer>
  );
}
