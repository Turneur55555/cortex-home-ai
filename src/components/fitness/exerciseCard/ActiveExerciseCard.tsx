// ============================================================
// Carte exercice UNIQUE, en séance active — pour TOUTES les disciplines.
// Phase B (2026-07-15, retour de Nathan) : il ne doit plus exister
// plusieurs composants de haut niveau nommés par discipline
// (ActiveCourseExerciseCard, "ActiveMusculationExerciseCard"...). Un seul
// export, `ActiveExerciseCard`, appelé par ActiveWorkoutView.tsx
// (musculation) et ActiveGenericSessionView.tsx (les 5 autres
// disciplines) — voir docs/architecture/phase-b-carte-exercice-unique.md.
//
// En interne, `kind` sépare le rendu des lignes de répétition pour une
// raison structurelle, pas une préférence de code : la ligne musculation
// (poids/répétitions) porte une logique métier profonde sans équivalent
// déclaré ailleurs (1RM live, tendance vs dernière séance, PR, suggestion
// de charge liée à la récupération musculaire, photo d'exercice) — voir
// le document de phase pour la décision explicite de ne pas fusionner
// cette logique dans un système de capacités générique cette fois-ci.
// La ligne générique (ActiveSegmentCard) reste, elle, déjà 100% pilotée
// par configuration (SEGMENT_METRIC_CONFIG, segmentStats.ts) : c'est elle
// qui porte concrètement le principe "les métriques sont déclarées par la
// discipline" pour toute discipline hors musculation.
//
// Le conteneur, l'en-tête repliable, le bouton d'ajout et la confirmation
// de suppression — c'est-à-dire l'architecture au sens où Nathan
// l'entend — sont eux strictement partagés via ExerciseCardPrimitives,
// et le sont déjà depuis la Phase A (rien de nouveau à ce niveau, juste
// consolidé sous un seul nom désormais).
// ============================================================

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  History,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Repeat,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { parseSetFieldInput } from "@/lib/fitness/sets";
import type { ActiveGenericSegment } from "@/hooks/useGenericActiveSession";
import {
  useAddGenericSegment,
  useDeleteGenericSegment,
  useReorderGenericSegment,
  useUpdateGenericSegment,
} from "@/hooks/useGenericActiveSession";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { ENGINE_REGISTRY } from "@/lib/fitness/engines/registry";
import {
  bestMetricValue,
  primaryColumnsForInstances,
  SEGMENT_METRIC_CONFIG,
  type LabelGroup,
} from "@/lib/fitness/segmentStats";
import { useDisciplineSegmentHistory } from "@/hooks/useDisciplineSegmentHistory";
import {
  ActiveSegmentCard,
  inputUnit,
  metricLabel,
  parseMetricInput,
  toDisplayString,
} from "../session/ActiveSegmentCard";
import type { RankKey, RankState } from "@/lib/fitness/exerciseRanks";
import { RankFlag } from "@/components/rpg/RankFlag";
import { GhostDuelStrip } from "@/components/fitness/exerciseCard/GhostDuelStrip";
import {
  ExerciseCardConfirmDelete,
  ExerciseCardContainer,
  ExerciseCardHeader,
  ExerciseCardIconButton,
  ExerciseCardPillButton,
  ExerciseCardSetIndex,
  ExerciseCardSetRow,
  ExerciseCardStatField,
  ExercisePhotoTile,
} from "./ExerciseCardPrimitives";

// ─── Props publiques : un seul composant, discriminé par discipline ────────

type MuscuCardProps = {
  kind: "muscu";
  exercise: ActiveExercise;
  imageUrl: string | null;
  /** Photo/GIF du dataset — priorité sur `imageUrl` (voir ExercisePhotoTile). */
  datasetPhotoUrl?: string | null;
  datasetGifUrl?: string | null;
  /** Rang RPG déjà calculé (rang EN DIRECT, voir `lib/fitness/rank/liveRank.ts`) — jamais
   *  recalculé ici. */
  rank?: RankState | null;
  /** Ce qui sépare du grade suivant, déjà formulé (`describeNextRank`) — carte dépliée seulement. */
  nextRank?: { title: string; detail: string; rankKey: RankKey; rankLabel: string } | null;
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

type GenericCardProps = {
  kind: "generic";
  group: LabelGroup<ActiveGenericSegment>;
  workoutId: string;
  /** Discipline de la séance active (résolution exercise_id, voir
   *  services/exerciseResolution.ts). */
  discipline: DisciplineId;
  /** Position à utiliser pour une nouvelle répétition ajoutée à ce
   *  groupe — les positions sont globales à la séance. */
  nextPosition: number;
  onOpenStats: (rawLabel: string) => void;
  /** Musculation hybride (2026-08-04) — clé de cache React Query à cibler
   *  pour les mutations de segment (voir HYBRID_BLOCKS_KEY dans
   *  useGenericActiveSession.ts). Défaut absent : comportement 100%
   *  inchangé pour ActiveGenericSessionView (GENERIC_ACTIVE_KEY implicite
   *  dans chaque mutation). ActiveWorkoutView (blocs d'une séance muscu)
   *  passe HYBRID_BLOCKS_KEY pour ne jamais faire fuiter un faux "workout
   *  générique actif" dans le cache que SeancesTab utilise pour router
   *  entre ActiveWorkoutView et ActiveGenericSessionView. */
  cacheKey?: readonly unknown[];
};

export function ActiveExerciseCard(props: MuscuCardProps | GenericCardProps) {
  if (props.kind === "muscu") return <MuscuExerciseCard {...props} />;
  return <GenericExerciseCard {...props} />;
}

// ─── Branche musculation ─────────────────────────────────────────────────────

function compareToLast(
  current: { reps: number | null; weight: number | null },
  last: LastSessionSet | undefined,
): "up" | "down" | "equal" | null {
  if (!last) return null;
  if (current.weight == null && current.reps == null) return null;
  const cw = current.weight ?? 0;
  const lw = last.weight ?? 0;
  if (cw > lw) return "up";
  if (cw < lw) return "down";
  const cr = current.reps ?? 0;
  const lr = last.reps ?? 0;
  if (cr > lr) return "up";
  if (cr < lr) return "down";
  return "equal";
}

function TrendIcon({ trend }: { trend: "up" | "down" | "equal" | null }) {
  if (!trend) return null;
  if (trend === "up") return <ArrowUp className="h-3 w-3 text-success" aria-label="Progression" />;
  if (trend === "down")
    return <ArrowDown className="h-3 w-3 text-destructive" aria-label="Régression" />;
  return <Minus className="h-3 w-3 text-muted-foreground/50" aria-label="Identique" />;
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
  index,
  isMax,
  lastSet,
  onDelete,
  onUpdate,
  onToggleDone,
}: {
  set: ActiveSet;
  index: number;
  isMax: boolean;
  lastSet: LastSessionSet | undefined;
  onDelete: () => void;
  onUpdate: (field: "reps" | "weight", value: number | null) => void;
  onToggleDone: (done: boolean) => void;
}) {
  const [reps, setReps] = useState(() => fieldText(set.reps));
  const [weight, setWeight] = useState(() => fieldText(set.weight));
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    setReps(fieldText(set.reps));
  }, [set.reps]);
  useEffect(() => {
    setWeight(fieldText(set.weight));
  }, [set.weight]);

  const trend = compareToLast({ reps: set.reps, weight: set.weight }, lastSet);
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
  const commitField = (field: "reps" | "weight", raw: string) => {
    const stored = field === "reps" ? set.reps : set.weight;
    const setLocal = field === "reps" ? setReps : setWeight;
    const parsed = parseSetFieldInput(field, raw);
    if (parsed.kind === "invalid") {
      setLocal(fieldText(stored));
      return;
    }
    const value = parsed.kind === "cleared" ? null : parsed.value;
    setLocal(fieldText(value));
    onUpdate(field, value);
  };

  const liveE1RM = useMemo(() => {
    // Même lecture que la validation (virgule française comprise) : l'estimation
    // affichée ne peut pas diverger de la valeur qui sera enregistrée.
    const w = parseSetFieldInput("weight", weight);
    const r = parseSetFieldInput("reps", reps);
    if (w.kind !== "value" || r.kind !== "value" || w.value <= 0 || r.value <= 0) return null;
    return estimate1RM(w.value, r.value);
  }, [weight, reps]);

  if (confirmDel) {
    return (
      <li className="flex items-center justify-between gap-2 rounded-2xl bg-destructive/10 px-4 py-3 animate-in fade-in zoom-in-95 duration-150">
        <span className="text-xs font-medium text-muted-foreground">
          Supprimer la série {index} ?
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmDel(false)}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground"
          >
            Non
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg bg-destructive/20 px-2.5 py-1 text-xs font-bold text-destructive"
          >
            Oui
          </button>
        </div>
      </li>
    );
  }

  const repsPh = lastSet?.reps != null ? String(lastSet.reps) : "";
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
        {trend && (
          <span className="absolute -right-1 -top-1 rounded-full bg-background p-px">
            <TrendIcon trend={trend} />
          </span>
        )}
      </ExerciseCardSetIndex>

      <ExerciseCardStatField
        value={weight}
        onChange={setWeight}
        onCommit={(v) => commitField("weight", v)}
        placeholder={weightPh}
        unit="kg"
        step="0.5"
        ariaLabel={`Charge de la série ${index} en kilogrammes`}
      />

      <ExerciseCardStatField
        value={reps}
        onChange={setReps}
        onCommit={(v) => commitField("reps", v)}
        placeholder={repsPh}
        unit="reps"
        ariaLabel={`Répétitions de la série ${index}`}
      />

      <button
        type="button"
        onClick={() => onToggleDone(!done)}
        aria-label={done ? "Série validée" : "Valider la série"}
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-90 ${
          done
            ? "bg-success text-success-foreground shadow-[0_0_0_4px_rgba(34,197,94,0.12)]"
            : "bg-white/[0.06] text-muted-foreground/40 hover:text-muted-foreground"
        }`}
      >
        <Check
          className={`h-5 w-5 transition-transform duration-200 ${done ? "scale-100" : "scale-90"}`}
          strokeWidth={done ? 3 : 2.5}
        />
      </button>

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

function MuscuExerciseCard({
  exercise,
  imageUrl,
  datasetPhotoUrl,
  datasetGifUrl,
  rank,
  nextRank,
  lastSession,
  pr,
  onOpenStats,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
}: Omit<MuscuCardProps, "kind">) {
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
        reps: last?.reps ?? fallback?.reps ?? null,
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
        updateSet.mutate({ id: s.id, reps: ref.reps, weight: ref.weight });
      }
      const existingNumbers = new Set(sortedSets.map((s) => s.set_number));
      const toCreate = lastSets.filter((s) => !existingNumbers.has(s.set_number));
      for (const ref of toCreate) {
        await addSet.mutateAsync({
          exerciseId: exercise.id,
          setNumber: ref.set_number,
          reps: ref.reps,
          weight: ref.weight,
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdate = (set: ActiveSet, field: "reps" | "weight", value: number | null) => {
    updateSet.mutate({ id: set.id, [field]: value });
  };

  const handleToggleDone = (set: ActiveSet, done: boolean) => {
    updateSet.mutate({ id: set.id, completed: done });
    if (done) {
      restTimer.startForExercise(exercise.id);
      try {
        navigator.vibrate?.(50);
      } catch {
        // Vibration API non supportée — dégradation silencieuse, sans impact fonctionnel.
      }
    }
  };

  const handleDeleteSet = (id: string) => deleteSet.mutate(id);
  const handleDeleteExercise = () => deleteExercises.mutate([exercise.id]);

  // Carte de séance V5 (2026-07-30, retour de Nathan) — hiérarchie verticale
  // stricte sous le nom : Fanion de rang, seul sur sa ligne, parfaitement
  // centré — plus jamais de texte coloré, le fanion est l'unique
  // représentation du rang ici. Carte fermée (V6, 2026-07-30, retour de
  // Nathan) : SEULS la miniature, le nom et le fanion restent visibles.
  // Record ne s'affiche qu'une fois la carte dépliée (voir plus bas). Le
  // nombre de séries, lui, reste visible même carte fermée (2026-08-05,
  // retour de Nathan) — juste sous le fanion, texte secondaire discret ;
  // dérivé de `exercise.exercise_sets`, aucune colonne supplémentaire. Le
  // reste (groupe musculaire, équipement, type, historique...) n'existe
  // que dans la fiche détaillée (bouton statistiques → ExerciseSheet).
  const setsCount = sortedSets.length;
  const badges = (rank || setsCount > 0) && (
    <div className="mt-0.5 flex w-full flex-col items-center gap-0.5">
      {rank && <RankFlag rankKey={rank.rank.key} label={rank.rank.label} />}
      {setsCount > 0 && (
        <span className="text-[10px] font-medium leading-none text-muted-foreground/60">
          {setsCount} série{setsCount > 1 ? "s" : ""}
        </span>
      )}
    </div>
  );

  return (
    <ExerciseCardContainer>
      <ExerciseCardHeader
        photo={
          <ExercisePhotoTile
            imageUrl={imageUrl}
            datasetPhotoUrl={datasetPhotoUrl}
            datasetGifUrl={datasetGifUrl}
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

      {!collapsed && nextRank && (
        <div className="mt-2 flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2">
          <RankFlag
            rankKey={nextRank.rankKey}
            label={nextRank.rankLabel}
            className="h-6 max-w-[96px] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[12px] font-semibold leading-snug text-foreground">
              {nextRank.title}
            </p>
            <p className="text-[12px] leading-snug text-muted-foreground tabular-nums">
              {nextRank.detail}
            </p>
          </div>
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
                    index={idx + 1}
                    isMax={s.weight != null && s.weight === maxWeight && maxWeight != null}
                    lastSet={lastSetsByNumber.get(s.set_number) ?? lastSession?.sets[idx]}
                    onUpdate={(field, value) => handleUpdate(s, field, value)}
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
          </div>
        </div>
      )}
      <RestTimerInline exerciseId={exercise.id} />
    </ExerciseCardContainer>
  );
}

// ─── Branche générique (toutes les disciplines hors musculation) ───────────

function GenericExerciseCard({
  group,
  workoutId,
  discipline,
  nextPosition,
  onOpenStats,
  cacheKey,
}: Omit<GenericCardProps, "kind">) {
  const updateSegment = useUpdateGenericSegment();
  const deleteSegment = useDeleteGenericSegment();
  const reorderSegment = useReorderGenericSegment();
  const addSegment = useAddGenericSegment();

  // Carte fermée par défaut (même règle que MuscuExerciseCard) — seule la
  // flèche de l'utilisateur bascule ce state.
  const [collapsed, setCollapsed] = useState(true);
  const [confirmDeleteEx, setConfirmDeleteEx] = useState(false);

  const doneCount = group.instances.filter((s) => s.completed).length;
  // Lot V4 — le modèle métier de la répétition appartient à la discipline :
  // les champs proposés = clés déclarées par le moteur pour CET exercice
  // (repMetricKeysFor — un bloc Rameur expose distance/temps/allure/watts/
  // cadence/FC même vide, un Sled Push charge+distance...) ∪ clés déjà
  // saisies (rien n'est jamais perdu). Plus aucune répétition générique.
  const engineRepKeys = useMemo(() => {
    const entry = ENGINE_REGISTRY[discipline];
    return entry?.repMetricKeysFor?.(group.displayLabel) ?? [];
  }, [discipline, group.displayLabel]);
  const knownKeys = Array.from(
    new Set([...engineRepKeys, ...group.instances.flatMap((s) => Object.keys(s.metrics))]),
  );

  // Lot V5 (2026-07-16, "Premium Experience — Marche inclinée") : les
  // activités dont l'unité métier est LE KILOMÈTRE (marche inclinée,
  // tapis) ne se présentent plus comme une liste de répétitions mais
  // comme un VOYAGE — Km terminés ✓ / Km en cours ● / Km à venir ○ sur un
  // rail de progression, kilomètre courant en héros, validation-
  // récompense. Détection 100% présentation (mêmes données, mêmes
  // mutations, mêmes moteurs — rien d'autre ne change).
  // Lot V7 (Rameur + Vélo) : le voyage s'étend — même rail, mêmes cartes,
  // mêmes mutations ; seuls le storytelling et les métriques changent.
  // Marche/tapis/vélo avancent kilomètre par kilomètre, le rameur bloc
  // par bloc (500/750/1000/2000 m…). L'Assault Bike garde la liste
  // générique (modèle calories/watts, pas une "sortie"). `/marche/`
  // prioritaire : "Marche sur tapis" reste une marche (même règle que
  // REP_MODELS, cardioEngine).
  const kmJourneyFlavor = ((): JourneyFlavor | null => {
    if (discipline !== "cardio") return null;
    const label = group.displayLabel;
    if (/assault/i.test(label)) return null;
    if (/rameur|rowing|row\b/i.test(label)) return "rameur";
    if (/v[ée]lo|bike|cycl/i.test(label)) return "velo";
    if (/marche/i.test(label)) return "marche";
    if (/tapis|treadmill/i.test(label)) return "tapis";
    return null;
  })();
  const isKmJourney = kmJourneyFlavor !== null;
  const journeyWording = kmJourneyFlavor ? JOURNEY_WORDING[kmJourneyFlavor] : null;

  // Addendum 3 (2026-07-15, audit convergence UX) : badge "Nouveau record"
  // générique — pendant du badge Trophy de MuscuExerciseCard (isPR/isNewPR),
  // sans toucher au moteur de Rang/PR musculation (invariant 9.9, hors
  // scope). Historique = séances PASSÉES uniquement (la séance active n'est
  // pas encore sauvegardée) via le même hook que SegmentAnalysisSheet.
  const numericInstances = group.instances.map((s) => ({
    metrics: Object.fromEntries(
      Object.entries(s.metrics).filter((e): e is [string, number] => typeof e[1] === "number"),
    ),
  }));
  const primaryColumn = primaryColumnsForInstances(numericInstances)[0] ?? null;
  const { data: historyInstances } = useDisciplineSegmentHistory(discipline, group.displayLabel);
  const currentBest = primaryColumn ? bestMetricValue(numericInstances, primaryColumn.key) : null;
  const historicalBest =
    primaryColumn && historyInstances ? bestMetricValue(historyInstances, primaryColumn.key) : null;
  const isRecord =
    primaryColumn != null &&
    currentBest != null &&
    (historicalBest == null ||
      (SEGMENT_METRIC_CONFIG[primaryColumn.key].direction === "min"
        ? currentBest.value <= historicalBest.value
        : currentBest.value >= historicalBest.value));
  const isNewRecord =
    isRecord && historicalBest != null && currentBest!.value !== historicalBest.value;

  // Lot V3 — le duel : répétitions de la DERNIÈRE séance passée de cet
  // exercice (même hook/cache que le badge Record, aucune requête en plus).
  // Alimente le badge "Dernière fois", les placeholders/tendances des
  // lignes, et "Reprendre les valeurs précédentes" — pendant exact de
  // `lastSession` côté musculation, dans le vocabulaire de la discipline.
  const lastSession = useMemo(() => {
    const insts = historyInstances ?? [];
    if (insts.length === 0) return null;
    const byWorkout = new Map<string, { date: string; reps: typeof insts }>();
    for (const inst of insts) {
      const entry = byWorkout.get(inst.workoutId);
      if (entry) entry.reps.push(inst);
      else byWorkout.set(inst.workoutId, { date: inst.date, reps: [inst] });
    }
    let latest: { date: string; reps: typeof insts } | null = null;
    for (const entry of byWorkout.values()) {
      if (!latest || entry.date > latest.date) latest = entry;
    }
    return latest;
  }, [historyInstances]);

  const lastSummary = useMemo(() => {
    if (!lastSession) return null;
    const cols = primaryColumnsForInstances(lastSession.reps).slice(0, 2);
    const parts = cols
      .map((col) => bestMetricValue(lastSession.reps, col.key)?.formatted)
      .filter((f): f is string => !!f);
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [lastSession]);

  const isBusy = addSegment.isPending || updateSegment.isPending;

  const handleAddRep = () => {
    if (isBusy) return;
    // Valeurs de départ, même cascade que handleAddSet muscu : d'abord la
    // DERNIÈRE répétition de la séance en cours (ajouter le Km 3 reprend
    // vitesse/inclinaison du Km 2 — "l'utilisateur ajoute simplement un
    // nouveau kilomètre", lot V4.1), sinon la répétition suivante de la
    // dernière séance passée, sinon champs vides — jamais inventé.
    const currentLast = group.instances[group.instances.length - 1];
    const ref = lastSession?.reps[group.instances.length];
    addSegment.mutate({
      workoutId,
      label: group.displayLabel,
      metrics:
        currentLast && Object.keys(currentLast.metrics).length > 0
          ? { ...currentLast.metrics }
          : ref
            ? { ...ref.metrics }
            : {},
      metricKey: group.instances[0]?.metricKey ?? undefined,
      position: nextPosition,
      discipline,
      cacheKey,
    });
  };

  // "Reprendre les valeurs précédentes" — pendant exact du bouton muscu :
  // recopie rang par rang les métriques de la dernière séance, crée les
  // répétitions manquantes. Mutations existantes uniquement.
  const handleRestoreLastSession = async () => {
    if (isBusy || !lastSession) return;
    const refs = lastSession.reps;
    group.instances.forEach((segment, i) => {
      const ref = refs[i];
      if (!ref) return;
      updateSegment.mutate({ id: segment.id, metrics: { ...ref.metrics }, cacheKey });
    });
    for (let i = group.instances.length; i < refs.length; i++) {
      await addSegment.mutateAsync({
        workoutId,
        label: group.displayLabel,
        metrics: { ...refs[i].metrics },
        metricKey: group.instances[0]?.metricKey ?? undefined,
        position: nextPosition + (i - group.instances.length),
        discipline,
        cacheKey,
      });
    }
  };

  // Validation d'une répétition : mêmes retours que la série muscu —
  // vibration, et minuteur de repos quand l'exercice a plusieurs
  // répétitions (fractionné/circuits ; jamais pour un bloc unique type
  // Rameur 2000m, où un repos automatique n'aurait aucun sens).
  const handleUpdateRep = (
    segment: ActiveGenericSegment,
    fields: {
      label?: string;
      metrics?: Record<string, number | string>;
      completed?: boolean;
    },
  ) => {
    updateSegment.mutate({ id: segment.id, ...fields, cacheKey });
    if (fields.completed) {
      // Pas de minuteur de repos entre deux kilomètres (lot V5) : la
      // marche/le tapis/le vélo est un effort CONTINU — un repos
      // automatique par km n'a aucun sens. Le rameur, lui, enchaîne des
      // BLOCS séparés par une vraie récupération (lot V7) : le minuteur
      // revient dès que plusieurs blocs sont prévus — jamais entre deux
      // coups de rame (un bloc unique ne déclenche rien).
      if (group.instances.length > 1 && (!isKmJourney || kmJourneyFlavor === "rameur"))
        restTimer.startForExercise(group.key);
      try {
        navigator.vibrate?.(50);
      } catch {
        // Vibration API non supportée — dégradation silencieuse.
      }
    }
  };

  const handleDeleteExercise = () => {
    for (const segment of group.instances) deleteSegment.mutate({ id: segment.id, cacheKey });
  };

  const recordBadge = isRecord && (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">
      <Trophy className="h-3 w-3" />
      {isNewRecord ? "Nouveau record" : `Record ${currentBest!.formatted}`}
    </span>
  );

  const badges = (
    <>
      {recordBadge}
      {lastSummary && (
        <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          <History className="h-3 w-3" />
          {lastSummary}
        </span>
      )}
    </>
  );

  return (
    <ExerciseCardContainer>
      <ExerciseCardHeader
        photo={
          <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-2xl bg-black/25 ring-1 ring-white/10">
            <Repeat className="h-6 w-6 text-primary/70" />
          </div>
        }
        title={group.displayLabel}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        metaLine={
          journeyWording ? (
            // Lot V5 — la progression est le personnage principal : le
            // compteur de kilomètres (ou de blocs, lot V7) raconte la
            // séance, pas un compte de "répétitions".
            <div className="mt-1.5 flex items-center gap-1.5 text-[12px]">
              <span
                key={doneCount}
                className="font-bold tabular-nums text-foreground animate-in zoom-in-75 duration-300"
              >
                {doneCount > 0 ? journeyWording.counter(doneCount) : journeyWording.waiting}
              </span>
              {doneCount > 0 && group.instances.some((s) => !s.completed) && (
                <>
                  <span className="text-muted-foreground/30">•</span>
                  <span className="text-muted-foreground">
                    {journeyWording.unit} {group.instances.findIndex((s) => !s.completed) + 1} en
                    cours
                  </span>
                </>
              )}
            </div>
          ) : (
            <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="tabular-nums">
                {group.instances.length} répétition{group.instances.length > 1 ? "s" : ""}
                {doneCount > 0 && <span className="text-success"> ({doneCount}✓)</span>}
              </span>
              {currentBest && (
                <>
                  <span className="text-muted-foreground/30">•</span>
                  <span className="tabular-nums">{currentBest.formatted}</span>
                </>
              )}
            </div>
          )
        }
        badges={badges}
        actions={
          <>
            <ExerciseCardIconButton
              icon={BarChart3}
              onClick={() => onOpenStats(group.instances[0].label)}
              label="Statistiques de l'exercice"
            />
            <ExerciseCardIconButton
              icon={Trash2}
              onClick={() => setConfirmDeleteEx(true)}
              label="Supprimer l'exercice"
              variant="destructive"
            />
          </>
        }
      />

      {confirmDeleteEx && (
        <ExerciseCardConfirmDelete
          label={`Supprimer « ${group.displayLabel} » ?`}
          detail="Toutes les répétitions associées seront supprimées."
          onCancel={() => setConfirmDeleteEx(false)}
          onConfirm={handleDeleteExercise}
        />
      )}

      {!collapsed && (
        <div className="mt-3 animate-in fade-in slide-in-from-top-1 duration-200">
          {lastSession && lastSession.reps.length > 0 && (
            <button
              type="button"
              onClick={handleRestoreLastSession}
              disabled={isBusy}
              className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary/[0.07] py-2.5 text-[12px] font-semibold text-primary transition-colors hover:bg-primary/[0.12] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reprendre les valeurs précédentes
            </button>
          )}

          {kmJourneyFlavor ? (
            <KmJourneyBody
              instances={group.instances}
              lastReps={lastSession?.reps ?? []}
              knownKeys={knownKeys}
              flavor={kmJourneyFlavor}
              onUpdateRep={handleUpdateRep}
              onDeleteRep={(segment) => deleteSegment.mutate({ id: segment.id, cacheKey })}
              onMoveUp={(segment) =>
                reorderSegment.mutate({
                  segments: group.instances,
                  id: segment.id,
                  direction: "up",
                  cacheKey,
                })
              }
              onMoveDown={(segment) =>
                reorderSegment.mutate({
                  segments: group.instances,
                  id: segment.id,
                  direction: "down",
                  cacheKey,
                })
              }
              onAddKm={handleAddRep}
              addPending={addSegment.isPending}
            />
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {group.instances.map((segment, i) => (
                  <ActiveSegmentCard
                    key={segment.id}
                    segment={segment}
                    knownKeys={knownKeys}
                    index={i + 1}
                    lastRepMetrics={lastSession?.reps[i]?.metrics ?? null}
                    isFirst={i === 0}
                    isLast={i === group.instances.length - 1}
                    onUpdate={(fields) => handleUpdateRep(segment, fields)}
                    onDelete={() => deleteSegment.mutate({ id: segment.id, cacheKey })}
                    onMoveUp={() =>
                      reorderSegment.mutate({
                        segments: group.instances,
                        id: segment.id,
                        direction: "up",
                        cacheKey,
                      })
                    }
                    onMoveDown={() =>
                      reorderSegment.mutate({
                        segments: group.instances,
                        id: segment.id,
                        direction: "down",
                        cacheKey,
                      })
                    }
                  />
                ))}
              </ul>

              <ExerciseCardPillButton
                label="Ajouter une répétition"
                onClick={handleAddRep}
                disabled={addSegment.isPending}
              />
            </>
          )}
        </div>
      )}
      <RestTimerInline exerciseId={group.key} />
    </ExerciseCardContainer>
  );
}

// ─── Lot V5 — Le voyage kilomètre (Marche inclinée / Tapis) ─────────────────
// La séance ne se lit plus comme un formulaire mais comme un chemin :
// Km terminés ✓ (lignes compactes, célébrées), Km en cours ● (carte héros,
// grands champs, bouton "Valider le kilomètre"), Km à venir ○ (fantômes),
// reliés par un rail de progression vertical. Mêmes données, mêmes
// mutations, mêmes moteurs — uniquement l'expérience.

// Lot V7 — le storytelling par activité : même voyage (rail, héros,
// validation-récompense), mais chaque discipline parle sa langue — la
// marche/le tapis/le vélo comptent des kilomètres, le rameur des blocs.
// Côte à côte on reconnaît trois disciplines, une seule application.
type JourneyFlavor = "marche" | "tapis" | "velo" | "rameur";

export type JourneyWording = {
  unit: string;
  counter: (n: number) => string;
  waiting: string;
  validate: string;
  validated: string;
  ctaStart: (n: number) => string;
  ctaPrepare: (n: number) => string;
};

const KM_WORDING: JourneyWording = {
  unit: "Km",
  counter: (n) => `${n} km au compteur`,
  waiting: "Le tapis t'attend — Km 1 à valider",
  validate: "Valider le kilomètre",
  validated: "Kilomètre validé — appuyer pour annuler",
  ctaStart: (n) => `Commencer le Km ${n}`,
  ctaPrepare: (n) => `Préparer le Km ${n}`,
};

const JOURNEY_WORDING: Record<JourneyFlavor, JourneyWording> = {
  marche: KM_WORDING,
  tapis: KM_WORDING,
  // Le vélo raconte une SORTIE — "j'avance dans ma sortie", jamais
  // "je remplis un formulaire".
  velo: {
    ...KM_WORDING,
    counter: (n) => `${n} km dans la sortie`,
    waiting: "La sortie commence — Km 1 à valider",
  },
  // Le rameur raconte des BLOCS (500/750/1000/2000 m…), pas des km.
  rameur: {
    unit: "Bloc",
    counter: (n) => `${n} bloc${n > 1 ? "s" : ""} au compteur`,
    waiting: "Le rameur t'attend — Bloc 1 à lancer",
    validate: "Valider le bloc",
    validated: "Bloc validé — appuyer pour annuler",
    ctaStart: (n) => `Enchaîner le Bloc ${n}`,
    ctaPrepare: (n) => `Préparer le Bloc ${n}`,
  },
};

type KmJourneyProps = {
  instances: ActiveGenericSegment[];
  lastReps: Array<{ metrics: Record<string, number | string> }>;
  knownKeys: string[];
  flavor: JourneyFlavor;
  onUpdateRep: (
    segment: ActiveGenericSegment,
    fields: { metrics?: Record<string, number | string>; completed?: boolean },
  ) => void;
  onDeleteRep: (segment: ActiveGenericSegment) => void;
  onMoveUp: (segment: ActiveGenericSegment) => void;
  onMoveDown: (segment: ActiveGenericSegment) => void;
  onAddKm: () => void;
  addPending: boolean;
};

function KmJourneyBody({
  instances,
  lastReps,
  knownKeys,
  flavor,
  onUpdateRep,
  onDeleteRep,
  onMoveUp,
  onMoveDown,
  onAddKm,
  addPending,
}: KmJourneyProps) {
  // Le kilomètre "focalisé" : par défaut le premier non terminé (le Km en
  // cours) ; taper un Km terminé/à venir le rouvre en héros pour l'éditer.
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const firstOpenIdx = instances.findIndex((s) => !s.completed);
  const doneCount = instances.filter((s) => s.completed).length;
  const allDone = firstOpenIdx === -1;

  const orderedKeys = [...knownKeys].sort(
    (a, b) => (SEGMENT_METRIC_CONFIG[a]?.order ?? 99) - (SEGMENT_METRIC_CONFIG[b]?.order ?? 99),
  );
  // SEGMENT_METRIC_CONFIG est GLOBALE à toutes les disciplines (incline_pct
  // promue primary pour l'identité Marche inclinée, FC volontairement
  // secondary partout) — chaque saveur ajuste donc LOCALEMENT, sans
  // toucher la table :
  // - tapis : FC dans le récit du kilomètre, inclinaison en réglage ;
  // - vélo : vitesse/cadence/puissance/FC en héros, la distance est
  //   portée par le numéro du km, la résistance reste un réglage ;
  // - rameur/marche : identité globale inchangée.
  const promoted =
    flavor === "tapis"
      ? ["heart_rate_bpm"]
      : flavor === "velo"
        ? ["cadence_rpm", "watts", "heart_rate_bpm"]
        : [];
  const demoted = flavor === "tapis" ? ["incline_pct"] : flavor === "velo" ? ["distance_m"] : [];
  const primaryKeys = orderedKeys.filter(
    (k) =>
      !demoted.includes(k) &&
      (promoted.includes(k) || SEGMENT_METRIC_CONFIG[k]?.importance === "primary"),
  );
  const secondaryKeys = orderedKeys.filter((k) => !primaryKeys.includes(k));

  // Le résumé d'un bloc de rameur terminé raconte TOUT le bloc sur une
  // ligne — distance · temps · allure /500 m · watts · cadence (lot V7),
  // même si watts/cadence restent des saisies discrètes dans le héros.
  const summaryKeys =
    flavor === "rameur" ? [...primaryKeys, "watts", "stroke_rate_spm"] : primaryKeys;

  const wording = JOURNEY_WORDING[flavor];

  const summaryFor = (segment: ActiveGenericSegment) =>
    summaryKeys
      .map((k) => {
        const v = segment.metrics[k];
        return typeof v === "number" ? SEGMENT_METRIC_CONFIG[k].format(v) : null;
      })
      .filter((s): s is string => s !== null)
      .join(" · ");

  const handleValidate = (segment: ActiveGenericSegment, index: number) => {
    onUpdateRep(segment, { completed: true });
    setFocusedId(null);
    // La récompense : chaque étape validée fait avancer l'histoire.
    toast.success(`${wording.unit} ${index} terminé 💪`, {
      description: `${wording.counter(doneCount + 1)} — le ${wording.unit} ${index + 1} t'attend.`,
    });
  };

  return (
    <div className="relative">
      {/* Rail de progression — le chemin parcouru relie les kilomètres. */}
      <div
        aria-hidden
        className="absolute bottom-16 left-[13px] top-2 w-[2px] rounded-full bg-white/[0.07]"
      />

      <ol className="flex flex-col gap-1.5">
        {instances.map((segment, i) => {
          const isCurrent = i === firstOpenIdx;
          const isFocused = focusedId ? focusedId === segment.id : isCurrent;

          if (isFocused) {
            return (
              <KmHeroCard
                key={segment.id}
                segment={segment}
                index={i + 1}
                wording={wording}
                dismissable={!isCurrent}
                lastMetrics={lastReps[i]?.metrics ?? null}
                primaryKeys={primaryKeys}
                secondaryKeys={secondaryKeys}
                isFirst={i === 0}
                isLast={i === instances.length - 1}
                onUpdate={(fields) => onUpdateRep(segment, fields)}
                onValidate={() => handleValidate(segment, i + 1)}
                onDelete={() => {
                  setFocusedId(null);
                  onDeleteRep(segment);
                }}
                onMoveUp={() => onMoveUp(segment)}
                onMoveDown={() => onMoveDown(segment)}
                onClose={() => setFocusedId(null)}
              />
            );
          }

          if (segment.completed) {
            const summary = summaryFor(segment);
            return (
              <li
                key={segment.id}
                className="animate-in fade-in slide-in-from-bottom-1 duration-300"
              >
                <button
                  type="button"
                  onClick={() => setFocusedId(segment.id)}
                  className="group/km flex w-full items-center gap-3 rounded-2xl py-2 pl-0.5 pr-2 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <span className="z-[1] flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-success text-success-foreground shadow-[0_0_0_4px_rgba(34,197,94,0.14)] animate-in zoom-in-50 duration-300">
                    <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="text-[13px] font-bold">
                        {wording.unit} {i + 1}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-widest text-success/90">
                        terminé
                      </span>
                    </span>
                    {summary && (
                      <span className="block truncate text-[12px] tabular-nums text-muted-foreground">
                        {summary}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/30 transition-transform group-hover/km:translate-x-0.5" />
                </button>
              </li>
            );
          }

          return (
            <li key={segment.id} className="animate-in fade-in duration-300">
              <button
                type="button"
                onClick={() => setFocusedId(segment.id)}
                className="flex w-full items-center gap-3 rounded-2xl py-2 pl-0.5 pr-2 text-left opacity-55 transition-opacity hover:opacity-100"
              >
                <span className="z-[1] flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-white/20 bg-surface text-[11px] font-bold text-muted-foreground">
                  {i + 1}
                </span>
                <span className="text-[13px] font-semibold text-muted-foreground">
                  {wording.unit} {i + 1} · à venir
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Le prochain kilomètre — CTA principal quand tout est validé
          (l'invitation à continuer), discret sinon. Reprend automatiquement
          les valeurs du kilomètre précédent (voir handleAddRep). */}
      <button
        type="button"
        onClick={onAddKm}
        disabled={addPending}
        className={
          allDone
            ? "mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-primary py-3.5 text-sm font-bold text-primary-foreground shadow-glow transition-transform active:scale-[0.98] disabled:opacity-50"
            : "mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] py-3 text-[13px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary disabled:opacity-50"
        }
      >
        {addPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : allDone ? (
          <>
            {wording.ctaStart(instances.length + 1)}
            <ArrowRight className="h-4 w-4" />
          </>
        ) : (
          <>
            <Plus className="h-4 w-4" />
            {wording.ctaPrepare(instances.length + 1)}
          </>
        )}
      </button>
    </div>
  );
}

// Lot V8 : exportée — l'épreuve HYROX (ActiveGenericSessionView) réutilise
// exactement cette carte héros pour l'atelier en cours ; `title` remplace
// alors "Km N" par le nom du poste, `onOpenStats` garde l'accès à la
// fiche statistiques. Rien ne change pour les voyages kilomètre/bloc.
export function KmHeroCard({
  segment,
  index,
  wording,
  title,
  onOpenStats,
  distanceInMeters,
  dismissable,
  lastMetrics,
  primaryKeys,
  secondaryKeys,
  isFirst,
  isLast,
  onUpdate,
  onValidate,
  onDelete,
  onMoveUp,
  onMoveDown,
  onClose,
}: {
  segment: ActiveGenericSegment;
  index: number;
  wording: JourneyWording;
  title?: string;
  onOpenStats?: () => void;
  /** Lot V8.2 : HYROX parle en MÈTRES (Sled 50 m, SkiErg 1000 m) — la
   *  saisie/l'affichage de distance_m restent bruts quand l'appelant le
   *  demande ; les voyages kilomètre gardent la conversion km. */
  distanceInMeters?: boolean;
  dismissable: boolean;
  lastMetrics: Record<string, number | string> | null;
  primaryKeys: string[];
  secondaryKeys: string[];
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (fields: { metrics?: Record<string, number | string>; completed?: boolean }) => void;
  onValidate: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onClose: () => void;
}) {
  const rawMeters = (key: string) => distanceInMeters === true && key === "distance_m";
  const displayValue = (key: string, value: number | string | undefined | null) => {
    if (!rawMeters(key)) return toDisplayString(key, value);
    return typeof value === "number" ? String(Math.round(value * 100) / 100) : "";
  };
  const unitFor = (key: string) => (rawMeters(key) ? "m" : inputUnit(key));

  const [inputs, setInputs] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const key of [...primaryKeys, ...secondaryKeys]) {
      initial[key] = displayValue(key, segment.metrics[key]);
    }
    return initial;
  });
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    setInputs((prev) => {
      const next = { ...prev };
      for (const key of [...primaryKeys, ...secondaryKeys]) {
        next[key] = displayValue(key, segment.metrics[key]);
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segment.metrics]);

  const commit = (key: string, raw: string) => {
    const stored = rawMeters(key)
      ? (() => {
          const n = parseFloat(raw.replace(",", "."));
          return Number.isNaN(n) ? null : n;
        })()
      : parseMetricInput(key, raw);
    if (stored === null) return;
    onUpdate({ metrics: { ...segment.metrics, [key]: stored } });
  };

  return (
    <li className="relative animate-in fade-in zoom-in-95 duration-300">
      {/* Nœud du rail — pulse tant que le kilomètre est en cours. */}
      <span className="absolute left-0 top-6 z-[1] flex h-[26px] w-[26px] items-center justify-center">
        {!segment.completed && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-25" />
        )}
        <span
          className={`relative flex h-[26px] w-[26px] items-center justify-center rounded-full text-[12px] font-extrabold ${
            segment.completed
              ? "bg-success text-success-foreground"
              : "bg-primary text-primary-foreground shadow-glow"
          }`}
        >
          {segment.completed ? <Check className="h-3.5 w-3.5" strokeWidth={3.5} /> : index}
        </span>
      </span>

      <div className="ml-9 rounded-3xl border border-primary/20 bg-gradient-to-b from-primary/[0.09] to-primary/[0.02] p-4 shadow-[0_10px_36px_-16px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-extrabold tracking-tight">
              {title ?? `${wording.unit} ${index}`}
            </span>
            {segment.completed ? (
              <span className="text-[9px] font-bold uppercase tracking-widest text-success">
                terminé
              </span>
            ) : (
              <span className="text-[9px] font-bold uppercase tracking-widest text-primary">
                en cours
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5 text-muted-foreground/40">
            {onOpenStats && (
              <button
                type="button"
                onClick={onOpenStats}
                aria-label="Statistiques de l'exercice"
                className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:text-foreground"
              >
                <BarChart3 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onMoveUp}
              disabled={isFirst}
              aria-label="Monter"
              className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:text-foreground disabled:opacity-25"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={isLast}
              aria-label="Descendre"
              className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:text-foreground disabled:opacity-25"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDel(true)}
              aria-label={`Supprimer le ${wording.unit} ${index}`}
              className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            {dismissable && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Refermer"
                className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {confirmDel ? (
          <div className="mt-3 rounded-2xl bg-destructive/10 p-3 animate-in fade-in zoom-in-95 duration-150">
            <p className="text-xs font-semibold text-destructive">
              Supprimer le {wording.unit} {index} ?
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDel(false)}
                className="flex-1 rounded-xl border border-border py-1.5 text-xs font-medium"
              >
                Garder
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="flex-1 rounded-xl bg-destructive/20 py-1.5 text-xs font-bold text-destructive"
              >
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Les grands cadrans — une saisie, pas un formulaire. */}
            <div className="mt-3 flex gap-2">
              {primaryKeys.map((key) => (
                <label
                  key={key}
                  className="flex h-[68px] flex-1 flex-col items-center justify-center gap-1 rounded-2xl bg-black/25 ring-1 ring-white/10 transition-all focus-within:bg-primary/10 focus-within:ring-primary/50"
                >
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    value={inputs[key] ?? ""}
                    placeholder={displayValue(key, lastMetrics?.[key]) || "—"}
                    onChange={(e) => setInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                    onBlur={() => commit(key, inputs[key] ?? "")}
                    className="w-full bg-transparent text-center text-[26px] font-extrabold leading-none tabular-nums outline-none placeholder:text-muted-foreground/20"
                  />
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground/55">
                    {metricLabel(key)} · {unitFor(key)}
                  </span>
                </label>
              ))}
            </div>

            {secondaryKeys.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {secondaryKeys.map((key) => (
                  <label
                    key={key}
                    className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70"
                  >
                    {metricLabel(key)}
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={inputs[key] ?? ""}
                      placeholder={displayValue(key, lastMetrics?.[key])}
                      onChange={(e) => setInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                      onBlur={() => commit(key, inputs[key] ?? "")}
                      className="w-14 rounded-lg border border-border bg-surface px-1.5 py-0.5 text-[11px] font-semibold text-foreground outline-none placeholder:text-muted-foreground/30 focus:border-primary"
                    />
                  </label>
                ))}
              </div>
            )}

            {segment.completed ? (
              <button
                type="button"
                onClick={() => onUpdate({ completed: false })}
                className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-success/15 text-[13px] font-bold text-success transition-transform active:scale-[0.98]"
              >
                <Check className="h-4 w-4" strokeWidth={3} />
                {wording.validated}
              </button>
            ) : (
              <button
                type="button"
                onClick={onValidate}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-primary text-sm font-bold text-primary-foreground shadow-glow transition-transform active:scale-[0.98]"
              >
                <Check className="h-5 w-5" strokeWidth={3} />
                {wording.validate}
              </button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
