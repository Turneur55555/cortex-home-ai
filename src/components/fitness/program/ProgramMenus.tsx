import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  MapPin,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { shortDate } from "@/components/corps/chartAxis";
import { GymSheet } from "@/components/fitness/chronique/GymSheet";
import { SessionGoalBar } from "@/components/fitness/session/SessionGoalBar";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DragSheet } from "@/components/shared/DragSheet";
import { Row, Rows } from "@/components/shared/Rows";
import { useDeleteExercises, type ActiveExercise, type ActiveWorkout } from "@/hooks/use-fitness";
import { useExerciseSets } from "@/hooks/useExerciseSets";
import { useUpsertExercisePhoto } from "@/hooks/useUserExercisePhotos";
import { knownGym } from "@/lib/fitness/gym";
import { formatWeight } from "@/lib/fitness/pilot";
import { hourLabel } from "@/lib/fitness/program";
import type { SessionGoal } from "@/lib/fitness/sessionGoal";
import type { PastPerformance } from "@/lib/fitness/startingSets";

/** « … » de la séance : l'objectif, le catalogue, la salle, les séances passées, annuler. */
export function SessionMenu({
  open,
  workout,
  goal,
  busy,
  onClose,
  onOpenCatalog,
  onOpenHistory,
  onCancel,
}: {
  open: boolean;
  workout: ActiveWorkout;
  goal: SessionGoal | null;
  /** Une clôture est en vol. */
  busy: boolean;
  onClose: () => void;
  onOpenCatalog?: () => void;
  onOpenHistory?: () => void;
  onCancel: () => void;
}) {
  const [gymOpen, setGymOpen] = useState(false);
  const gym = knownGym(workout.gym_location);
  const startedAt = new Date(workout.created_at);
  const minutes = Math.max(0, Math.round((Date.now() - startedAt.getTime()) / 60_000));
  const since = workout.resumed
    ? `Reprise à ${hourLabel(new Date(workout.resumed.at))}, ${minutes} min de séance`
    : `Démarrée à ${hourLabel(startedAt)}, il y a ${minutes} min`;
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <>
      <DragSheet
        open={open}
        title={workout.name}
        subtitle={Number.isNaN(minutes) ? undefined : since}
        onClose={onClose}
      >
        <div className="flex flex-col gap-3 pb-4">
          {goal && <SessionGoalBar goal={goal} />}
          <Rows>
            {onOpenCatalog && (
              <Row
                icon={BookOpen}
                title="Catalogue d'exercices"
                detail="Voir un mouvement, trouver une variante"
                onClick={then(onOpenCatalog)}
              />
            )}
            {onOpenHistory && (
              <Row
                icon={History}
                title="Mes séances passées"
                detail="Celle-ci reste ouverte"
                onClick={then(onOpenHistory)}
              />
            )}
            <Row
              icon={MapPin}
              title={gym ? "Changer la salle" : "Ajouter la salle"}
              detail={gym ?? undefined}
              onClick={then(() => setGymOpen(true))}
            />
            <Row
              icon={XCircle}
              title="Annuler la séance"
              danger
              disabled={busy}
              onClick={then(onCancel)}
            />
          </Rows>
        </div>
      </DragSheet>
      <GymSheet open={gymOpen} workout={workout} onClose={() => setGymOpen(false)} />
    </>
  );
}

/** Ce que le menu d'un exercice a besoin de savoir de lui. */
export interface MenuSubject {
  exercise: ActiveExercise;
  last: PastPerformance | null;
  /** La plus lourde charge connue, en kilos. */
  record: number | null;
  isFirst: boolean;
  isLast: boolean;
}

interface ExerciseGestures {
  onMove: (exercise: ActiveExercise, by: 1 | -1) => void;
  onOpenStats: (exercise: ActiveExercise) => void;
  onClose: () => void;
}

/** « … » d'un exercice de la séance. `subject` vide : le menu est fermé. */
export function ExerciseMenu({
  subject,
  ...gestures
}: ExerciseGestures & { subject: MenuSubject | null }) {
  // La feuille garde son contenu le temps de se refermer.
  const lastSubject = useRef(subject);
  useEffect(() => {
    if (subject) lastSubject.current = subject;
  }, [subject]);
  const shown = subject ?? lastSubject.current;
  return (
    <DragSheet
      open={subject !== null}
      title={shown?.exercise.name ?? ""}
      subtitle={shown?.record ? `Record : ${formatWeight(shown.record)} kg` : undefined}
      onClose={gestures.onClose}
    >
      {shown && <ExerciseActions key={shown.exercise.id} subject={shown} {...gestures} />}
    </DragSheet>
  );
}

function ExerciseActions({
  subject: { exercise, last, isFirst, isLast },
  onMove,
  onOpenStats,
  onClose,
}: ExerciseGestures & { subject: MenuSubject }) {
  const { restoreLast } = useExerciseSets(exercise, last);
  const deleteExercises = useDeleteExercises();
  const photo = useUpsertExercisePhoto();
  const fileRef = useRef<HTMLInputElement>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const then = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <div className="flex flex-col gap-3 pb-4">
      <Rows>
        <Row
          icon={Info}
          title="Voir la fiche"
          detail="Le geste, les muscles, ta progression"
          onClick={then(() => onOpenStats(exercise))}
        />
        {last && (
          <Row
            icon={RotateCcw}
            title="Remettre les charges d'avant"
            detail={`Comme le ${shortDate(last.date)}`}
            onClick={then(() => void restoreLast())}
          />
        )}
        <Row
          icon={Camera}
          title="Changer la photo"
          detail={photo.isPending ? "Envoi…" : undefined}
          onClick={() => fileRef.current?.click()}
        />
      </Rows>
      <Rows>
        {!isFirst && (
          <Row icon={ChevronUp} title="Monter" onClick={then(() => onMove(exercise, -1))} />
        )}
        {!isLast && (
          <Row icon={ChevronDown} title="Descendre" onClick={then(() => onMove(exercise, 1))} />
        )}
        <Row icon={Trash2} title="Enlever l'exercice" danger onClick={() => setIsRemoving(true)} />
      </Rows>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          photo.mutate({ exerciseName: exercise.name, file, exerciseId: exercise.id });
          onClose();
        }}
      />
      {isRemoving && (
        <ConfirmDialog
          title={`Enlever « ${exercise.name} » ?`}
          message="Ses séries partent avec, faites ou non."
          confirmLabel="Enlever"
          onCancel={() => setIsRemoving(false)}
          onConfirm={() => {
            deleteExercises.mutate([exercise.id]);
            onClose();
          }}
        />
      )}
    </div>
  );
}
