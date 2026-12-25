import { toast } from "sonner";
import { useDeleteWorkout } from "@/hooks/use-fitness";
import {
  useLogCourseFromTemplate,
  useStartWorkoutFromSavedTemplate,
  type WorkoutTemplateRow,
} from "@/hooks/useWorkoutTemplates";
import { courseOfTemplate } from "@/lib/fitness/courses";

/**
 * Toucher une séance sauvegardée. Une séance de musculation démarre ; un cours (Lagree) n'ouvre
 * rien, il s'enregistre tel quel, avec « Annuler » si le toucher était involontaire.
 * `launch` échoue sans bruit : chaque mutation affiche déjà son erreur.
 */
export function useLaunchTemplate() {
  const start = useStartWorkoutFromSavedTemplate();
  const logCourse = useLogCourseFromTemplate();
  const deleteWorkout = useDeleteWorkout();

  const launch = async (template: WorkoutTemplateRow): Promise<boolean> => {
    const course = courseOfTemplate(template);
    try {
      if (!course) {
        await start.mutateAsync(template);
        return true;
      }
      const { workoutId } = await logCourse.mutateAsync(template);
      toast.success(`${course.name} enregistré · ${course.durationMinutes} min`, {
        action: { label: "Annuler", onClick: () => deleteWorkout.mutate(workoutId) },
      });
      return true;
    } catch {
      return false;
    }
  };

  return { launch, isPending: start.isPending || logCourse.isPending };
}
