import { useRef, useState, type PointerEvent } from "react";
import { Check, MoreHorizontal, Plus } from "lucide-react";
import { ExercisePicture } from "@/components/fitness/program/ExercisePicture";
import { RestRow } from "@/components/fitness/program/RestRow";
import { SetSheet } from "@/components/fitness/program/SetSheet";
import type { ActiveExercise, ActiveSet } from "@/hooks/use-fitness";
import { useExerciseSets } from "@/hooks/useExerciseSets";
import { restTimer } from "@/hooks/useRestTimer";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { describeSet, setsInOrder } from "@/lib/fitness/pilot";
import { setFigures, type markLine } from "@/lib/fitness/program";
import { identityKey } from "@/lib/fitness/recentExercises";
import type { PastPerformance } from "@/lib/fitness/startingSets";
import { vibrate } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const LONG_PRESS_MS = 450;
/** Au-delà, les séries passent à la ligne : quatre chiffres se lisent de loin, cinq non. */
const PER_ROW = 4;

/**
 * L'exercice déplié : la marque à viser, et une grosse touche par série. La série en or se valide d'un toucher ;
 * les autres, ou un appui long, ouvrent ses chiffres.
 */
export function ProgramCard({
  exercise,
  image,
  last,
  mark,
  proposed,
  currentSetId,
  isLastSet,
  showsHint,
  onValidated,
  onFold,
  onMenu,
  onOpenStats,
}: {
  exercise: ActiveExercise;
  image: string | null;
  /** La dernière fois. */
  last: PastPerformance | null;
  /** `null` tant que l'historique n'est pas lu. */
  mark: ReturnType<typeof markLine> | null;
  /** Les chiffres de chaque série, dans l'ordre : faits, ou proposés (`proposedSets`). */
  proposed: readonly PerformedSet[];
  /** La série à faire ; `null` : cet exercice n'est pas celui en cours. */
  currentSetId: string | null;
  /** La dernière série de la séance : rien ne la suit, donc aucun repos. */
  isLastSet: boolean;
  showsHint: boolean;
  onValidated: () => void;
  /** Replier ; `null` : l'exercice en cours reste ouvert. */
  onFold: (() => void) | null;
  onMenu: () => void;
  onOpenStats: () => void;
}) {
  const { isBusy, write, remove, addOne } = useExerciseSets(exercise, last);
  const [editedId, setEditedId] = useState<string | null>(null);
  const sets = setsInOrder(exercise.exercise_sets);
  const editedIndex = sets.findIndex((set) => set.id === editedId);
  const edited = sets[editedIndex];

  const validate = (set: ActiveSet, values: PerformedSet) => {
    // Une série sans chiffre ne veut rien dire : on le demande, on ne l'invente pas.
    if (values.reps === null || values.weight === null) return setEditedId(set.id);
    write(set, values, true);
    vibrate(50);
    setEditedId(null);
    onValidated();
    if (!isLastSet) restTimer.startForExercise(exercise.id, undefined, identityKey(exercise));
  };

  const title = (
    <>
      <span
        className={cn(
          "block font-card font-extrabold",
          exercise.name.length <= 24 ? "text-[26px]" : "text-[22px]",
          "leading-none",
        )}
      >
        {exercise.name}
      </span>
      <span
        className={cn(
          "mt-1 block min-h-[17px] text-[13px] leading-[17px]",
          mark?.isBeaten ? "text-primary-glow" : "text-[#c3c3cf]",
        )}
      >
        {mark?.text}
      </span>
    </>
  );
  const isWrapped = sets.length > PER_ROW;

  return (
    <article
      aria-label={exercise.name}
      className={cn(
        "rounded-[24px] p-3",
        currentSetId
          ? "bg-[#1c1709] ring-[1.5px] ring-inset ring-primary-bright"
          : "bg-[#17161f] ring-1 ring-inset ring-white/15",
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenStats}
          aria-label={`Voir la fiche : ${exercise.name}`}
          className="shrink-0 rounded-[16px] active:opacity-70"
        >
          <ExercisePicture image={image} className="h-[64px] w-[64px] rounded-[16px]" />
        </button>
        {onFold ? (
          <button type="button" aria-expanded onClick={onFold} className="min-w-0 flex-1 text-left">
            {title}
          </button>
        ) : (
          <h2 className="min-w-0 flex-1">{title}</h2>
        )}
        <button
          type="button"
          aria-label={`Options : ${exercise.name}`}
          onClick={onMenu}
          className="-mr-1 flex h-11 w-10 shrink-0 items-center justify-center self-start rounded-full text-[#c3c3cf] active:bg-white/10"
        >
          <MoreHorizontal aria-hidden className="h-5 w-5" />
        </button>
      </div>

      <div
        className="mt-2.5 grid gap-2"
        style={{
          gridTemplateColumns: isWrapped
            ? `repeat(${PER_ROW}, minmax(0, 1fr))`
            : `repeat(${Math.max(1, sets.length)}, minmax(0, 1fr))${sets.length > 0 ? " 40px" : ""}`,
        }}
      >
        {sets.map((set, index) => (
          <SetTile
            key={set.id}
            number={index + 1}
            values={proposed[index]}
            state={set.completed ? "done" : set.id === currentSetId ? "current" : "next"}
            isSmall={sets.length >= PER_ROW}
            onValidate={() => validate(set, proposed[index])}
            onEdit={() => setEditedId(set.id)}
          />
        ))}
        <button
          type="button"
          aria-label="Ajouter une série"
          disabled={isBusy}
          onClick={() => void addOne()}
          className="flex h-[70px] items-center justify-center gap-2 rounded-[17px] border-[1.5px] border-dashed border-white/20 text-[15px] font-semibold text-[#c3c3cf] active:bg-white/10 disabled:opacity-50"
        >
          <Plus aria-hidden className="h-5 w-5" strokeWidth={2.5} />
          {sets.length === 0 && "Ajouter une série"}
        </button>
      </div>
      {showsHint && (
        <p className="mt-2 text-center text-[12.5px] text-[#c3c3cf]">
          Un toucher : série faite. Un appui long : la changer.
        </p>
      )}
      {currentSetId && <RestRow />}

      {edited && (
        <SetSheet
          key={edited.id}
          number={editedIndex + 1}
          exerciseName={exercise.name}
          set={edited}
          initial={proposed[editedIndex]}
          last={last?.sets[Math.min(editedIndex, last.sets.length - 1)] ?? null}
          onValidate={(values) => validate(edited, values)}
          onSave={(values) => {
            write(edited, values, edited.completed);
            setEditedId(null);
          }}
          onUndo={(values) => {
            write(edited, values, false);
            setEditedId(null);
          }}
          onRemove={() => {
            remove(edited);
            setEditedId(null);
          }}
          onClose={() => setEditedId(null)}
        />
      )}
    </article>
  );
}

/** Une série, grosse comme un pouce. */
function SetTile({
  number,
  values,
  state,
  isSmall,
  onValidate,
  onEdit,
}: {
  number: number;
  values: PerformedSet;
  state: "done" | "current" | "next";
  isSmall: boolean;
  onValidate: () => void;
  onEdit: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasLong = useRef(false);
  const release = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    wasLong.current = false;
    release();
    timer.current = setTimeout(() => {
      wasLong.current = true;
      vibrate(20);
      onEdit();
    }, LONG_PRESS_MS);
  };
  const { main, detail } = setFigures(values);
  const said = describeSet(values) ?? "à noter";
  return (
    <button
      type="button"
      aria-label={
        state === "current"
          ? `Valider la série ${number} : ${said}`
          : `Série ${number}${state === "done" ? ", faite" : ""} : ${said}. Modifier`
      }
      onPointerDown={press}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
      onClick={() => {
        if (wasLong.current) return void (wasLong.current = false);
        if (state === "current") onValidate();
        else onEdit();
      }}
      className={cn(
        "flex h-[70px] min-w-0 select-none flex-col items-center justify-center rounded-[17px] transition-transform active:scale-95",
        state === "done"
          ? "bg-primary-bright/20 text-primary-glow"
          : state === "current"
            ? "bg-primary-bright text-[#191204]"
            : "bg-white/[0.08]",
      )}
      style={{ WebkitTouchCallout: "none" }}
    >
      <span
        className={cn(
          "font-card font-extrabold",
          isSmall || main.length > 5 ? "text-[24px]" : "text-[29px]",
          "leading-[27px]",
        )}
      >
        {main}
      </span>
      <span className="flex items-center gap-1 whitespace-nowrap text-[12.5px] font-bold">
        {state === "done" && <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3.5} />}
        {detail}
      </span>
    </button>
  );
}
