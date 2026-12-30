import { useEffect, useMemo, useRef } from "react";
import { useWorkouts } from "@/hooks/use-fitness";
import { useWorkoutTemplates } from "@/hooks/useWorkoutTemplates";
import {
  resolveSessionGoal,
  type SessionGoal,
  type SessionGoalInput,
} from "@/lib/fitness/sessionGoal";
import { summarizeTemplate } from "@/lib/fitness/weeklyPlan";
import { vibrate } from "@/lib/haptics";

/**
 * Double impact bref, une seule fois, au moment où la dernière séance du même nom est battue.
 * DISTINCT du buzz unique de 50 ms qu'émet déjà la validation d'une série, qui précède de quelques
 * millisecondes : un simple « 40 ms » se confondrait avec lui.
 */
const BEATEN_VIBRATION_PATTERN = [30, 70, 30];

/**
 * L'objectif de la séance en cours (`lib/fitness/sessionGoal.ts`), et sa vibration quand il est battu.
 * `null` sans référence (première fois, séance libre) : on n'invente jamais une cible.
 */
export function useSessionGoal(
  name: string,
  exercises: SessionGoalInput["exercises"],
): SessionGoal | null {
  const { data: history } = useWorkouts();
  const { data: templates } = useWorkoutTemplates();
  const goal = useMemo(
    () =>
      resolveSessionGoal({
        name,
        exercises,
        history: history ?? [],
        templates: (templates ?? []).map(summarizeTemplate),
      }),
    [name, exercises, history, templates],
  );

  // À la TRANSITION « pas encore battu » → « battu », jamais au montage : rouvrir une séance déjà
  // dépassée ne doit pas vibrer.
  const wasBeaten = useRef<boolean | null>(null);
  const beaten = goal?.beaten ?? null;
  useEffect(() => {
    if (wasBeaten.current === false && beaten === true) vibrate(BEATEN_VIBRATION_PATTERN);
    wasBeaten.current = beaten;
  }, [beaten]);

  return goal;
}
