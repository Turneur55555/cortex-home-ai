import { useState } from "react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { MAIN_BUTTON, NOTE_CARD, SOFT_BUTTON, SOFT_TEXT } from "@/components/shared/noteStyles";
import { useCancelWorkout } from "@/hooks/use-fitness";
import { useCloseOpenCourse, type OpenCourse } from "@/hooks/useOpenCourse";

/** Un cours resté ouvert (`useOpenCourse`) : il se garde ou s'annule, et la place se libère. */
export function OpenCourseCard({ course }: { course: OpenCourse }) {
  const keep = useCloseOpenCourse();
  const cancel = useCancelWorkout();
  const [confirming, setConfirming] = useState(false);
  const busy = keep.isPending || cancel.isPending;
  return (
    <section aria-label="Cours resté ouvert" className={NOTE_CARD}>
      <h1 className="font-card text-[44px] font-extrabold leading-[0.95]">{course.name}</h1>
      <p className={`mt-1.5 ${SOFT_TEXT}`}>
        Son enregistrement s'est arrêté en route. Garde-le ou annule-le : tu pourras ensuite lancer
        une séance.
      </p>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => keep.mutate(course)}
          className={`${MAIN_BUTTON} flex-1`}
        >
          {course.courseMinutes ? `Garder, ${course.courseMinutes} min` : "Garder"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setConfirming(true)}
          className={SOFT_BUTTON}
        >
          Annuler
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title={`Annuler « ${course.name} » ?`}
          message="Il ne comptera pas dans ta semaine."
          cancelLabel="Retour"
          confirmLabel="Annuler le cours"
          pending={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            cancel.mutate(course.id);
          }}
        />
      )}
    </section>
  );
}
