import { useState } from "react";
import { Sheet, Field, SubmitButton } from "@/components/shared/FormComponents";
import { useWorkouts } from "@/hooks/use-fitness";
import { useUserExercisePhotos } from "@/hooks/useUserExercisePhotos";
import {
  useCreateWorkoutTemplate,
  useUpdateWorkoutTemplate,
  type TemplateExerciseInput,
  type WorkoutTemplateRow,
} from "@/hooks/useWorkoutTemplates";
import { exerciseThumbnail } from "@/lib/fitness/exerciseLibrary";
import { computeRecentExercises, identityKey } from "@/lib/fitness/recentExercises";
import { parseSetFieldInput } from "@/lib/fitness/sets";
import { heldFor, heldSeconds } from "@/lib/fitness/timedSets";
import { computeSupersetGroups, type TemplateSeedExercise } from "@/lib/fitness/workoutTemplates";
import { AddExerciseButton } from "../exerciseCard/ExerciseCardPrimitives";
import { ExercisePickerSheet, type PickedExercise } from "../ExercisePickerSheet";
import {
  emptyTemplateExercise,
  TemplateExerciseCard,
  type EditableTemplateExercise,
} from "./TemplateExerciseCard";
import {
  TemplateIcon,
  TEMPLATE_ICON_NAMES,
  TEMPLATE_COLOR_NAMES,
  templateColorHex,
} from "./templateVisuals";

const secondsField = (exercise: { default_duration_seconds?: number | null }): string | null => {
  const seconds = heldSeconds({ duration_seconds: exercise.default_duration_seconds });
  return seconds === null ? null : String(seconds);
};

/** Les répétitions, ou le temps, tels que le modèle les enregistre. */
function defaultEffort({ default_reps, default_seconds }: EditableTemplateExercise) {
  if (default_seconds !== null) {
    const seconds = parseSetFieldInput("duration_seconds", default_seconds);
    if (seconds.kind === "value" && seconds.value > 0) {
      const { reps, duration_seconds } = heldFor(seconds.value);
      return { default_reps: reps, default_duration_seconds: duration_seconds };
    }
    return { default_reps: null, default_duration_seconds: null };
  }
  return {
    default_reps: default_reps.trim() === "" ? null : Math.round(Number(default_reps)),
    default_duration_seconds: null,
  };
}

function toEditable({ exercises }: WorkoutTemplateRow): EditableTemplateExercise[] {
  return exercises.map((exercise, i) => ({
    key: crypto.randomUUID(),
    name: exercise.name,
    supersetWithPrevious:
      exercise.superset_group != null &&
      exercise.superset_group === exercises[i - 1]?.superset_group,
    default_sets: exercise.default_sets != null ? String(exercise.default_sets) : "",
    default_reps: exercise.default_reps != null ? String(exercise.default_reps) : "",
    default_weight: exercise.default_weight != null ? String(exercise.default_weight) : "",
    default_seconds: secondsField(exercise),
    notes: exercise.notes ?? "",
  }));
}

/** Pré-remplissage depuis une séance PASSÉE (« Enregistrer comme séance
 *  sauvegardée » dans l'historique) — reste en mode création (`template`
 *  n'est jamais fourni ici), seules les valeurs de départ changent. */
function toEditableFromSeed(seed: TemplateSeedExercise[]): EditableTemplateExercise[] {
  return seed.map((e) => ({
    key: crypto.randomUUID(),
    name: e.name,
    supersetWithPrevious: false,
    default_sets: e.default_sets != null ? String(e.default_sets) : "3",
    default_reps: e.default_reps != null ? String(e.default_reps) : "10",
    default_weight: e.default_weight != null ? String(e.default_weight) : "",
    default_seconds: secondsField(e),
    notes: e.notes ?? "",
  }));
}

export function TemplateEditorSheet({
  template,
  seedName,
  seedExercises,
  onClose,
}: {
  /** undefined = création, sinon édition du modèle fourni. */
  template?: WorkoutTemplateRow;
  /** Pré-remplissage optionnel depuis une séance passée — ignoré si
   *  `template` est fourni (édition). Le flux reste une CRÉATION : un
   *  nouveau modèle est créé, la séance d'origine n'est pas modifiée. */
  seedName?: string;
  seedExercises?: TemplateSeedExercise[];
  onClose: () => void;
}) {
  const create = useCreateWorkoutTemplate();
  const update = useUpdateWorkoutTemplate();

  // Mêmes sources que le picker en séance active (ActiveWorkoutView) — un
  // modèle réutilise exactement le même sélecteur d'exercices, avec les
  // mêmes suggestions issues de l'historique réel.
  const { data: allWorkouts } = useWorkouts();
  const recentExercises = computeRecentExercises(allWorkouts);
  const { data: userPhotos } = useUserExercisePhotos();

  const [name, setName] = useState(template?.name ?? seedName ?? "");
  const [icon, setIcon] = useState(template?.icon ?? "Dumbbell");
  const [color, setColor] = useState(template?.color ?? "primary");
  const [items, setItems] = useState<EditableTemplateExercise[]>(() => {
    if (template) return toEditable(template);
    if (seedExercises && seedExercises.length > 0) return toEditableFromSeed(seedExercises);
    return [];
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const isPending = create.isPending || update.isPending;

  const updateExercise = (key: string, patch: Partial<EditableTemplateExercise>) => {
    setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };

  const removeItem = (key: string) => {
    setItems((rows) => rows.filter((r) => r.key !== key));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    setItems((rows) => {
      const target = index + direction;
      if (target < 0 || target >= rows.length) return rows;
      const next = [...rows];
      [next[index], next[target]] = [next[target], next[index]];
      // Le lien "superset avec le précédent" ne veut plus dire la même chose
      // après un déplacement — on le remet à zéro pour ne pas lier deux
      // exercices sans rapport par accident.
      next[index] = { ...next[index], supersetWithPrevious: false };
      next[target] = { ...next[target], supersetWithPrevious: false };
      return next;
    });
  };

  const handlePickExercise = (picked: PickedExercise) => {
    setPickerOpen(false);
    setItems((rows) => [
      ...rows,
      emptyTemplateExercise({
        name: picked.name,
        sets: picked.sets,
        reps: picked.reps,
        weight: picked.weight,
        seconds: picked.seconds,
      }),
    ]);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows = items.filter((r) => r.name.trim().length > 0);
    if (!name.trim() || rows.length === 0) return;

    const groups = computeSupersetGroups(rows);
    const exercises: TemplateExerciseInput[] = rows.map((r, i) => ({
      name: r.name.trim(),
      superset_group: groups[i],
      default_sets: r.default_sets.trim() === "" ? null : Math.round(Number(r.default_sets)),
      ...defaultEffort(r),
      default_weight: r.default_weight.trim() === "" ? null : Number(r.default_weight),
      notes: r.notes.trim() === "" ? null : r.notes.trim(),
    }));

    if (template) {
      await update.mutateAsync({ id: template.id, name, icon, color, exercises });
    } else {
      await create.mutateAsync({ name, icon, color, exercises });
    }
    onClose();
  };

  return (
    <>
      <Sheet title={template ? "Modifier le modèle" : "Nouveau modèle"} onClose={onClose}>
        <form className="space-y-4" onSubmit={submit}>
          <Field
            label="Nom du modèle"
            value={name}
            onChange={setName}
            placeholder="Dos, Pectoraux, Jambes…"
            required
          />

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Icône
            </p>
            <div className="grid grid-cols-6 gap-2">
              {TEMPLATE_ICON_NAMES.map((name_) => (
                <button
                  key={name_}
                  type="button"
                  onClick={() => setIcon(name_)}
                  aria-label={name_}
                  className={`flex h-11 items-center justify-center rounded-xl border transition-colors ${
                    icon === name_
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-surface text-muted-foreground"
                  }`}
                >
                  <TemplateIcon icon={name_} className="h-5 w-5" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Couleur
            </p>
            <div className="flex flex-wrap gap-2">
              {TEMPLATE_COLOR_NAMES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={c}
                  className={`h-9 w-9 rounded-full border-2 transition-transform ${
                    color === c ? "scale-110 border-foreground" : "border-transparent"
                  }`}
                  style={{ backgroundColor: templateColorHex(c) }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Exercices
            </p>

            {items.length === 0 ? (
              <div className="mb-3 rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
                <p className="text-sm font-medium text-muted-foreground">
                  Aucun exercice — ajoutez-en un ci-dessous
                </p>
              </div>
            ) : (
              <div className="mb-3 flex flex-col gap-3">
                {items.map((row, i) => {
                  // Étape 4.5 : un exercice de modèle n'a pas de FK vers
                  // exercise_reference (structure du modèle = nom/notes/
                  // superset uniquement) — filet de compatibilité par nom
                  // uniquement ici, comportement inchangé.
                  const image = exerciseThumbnail(
                    row.name,
                    userPhotos?.get(identityKey({ name: row.name })),
                  );
                  return (
                    <TemplateExerciseCard
                      key={row.key}
                      row={row}
                      isFirst={i === 0}
                      isLast={i === items.length - 1}
                      imageUrl={image}
                      onChange={(patch) => updateExercise(row.key, patch)}
                      onDelete={() => removeItem(row.key)}
                      onMoveUp={() => moveItem(i, -1)}
                      onMoveDown={() => moveItem(i, 1)}
                    />
                  );
                })}
              </div>
            )}

            <AddExerciseButton onClick={() => setPickerOpen(true)} />
          </div>

          <SubmitButton pending={isPending}>
            {template ? "Enregistrer les modifications" : "Créer le modèle"}
          </SubmitButton>
        </form>
      </Sheet>

      {pickerOpen && (
        <ExercisePickerSheet
          recentExercises={recentExercises}
          onSelect={handlePickExercise}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </>
  );
}
