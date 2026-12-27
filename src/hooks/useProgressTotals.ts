import { useMemo } from "react";
import { useTrainingHistory } from "@/hooks/use-fitness";
import { buildProgress, sessionsSinceStart } from "@/lib/fitness/progress";

/** Séances et records depuis le départ, comme en tête de Progrès. `null` tant qu'il n'y a rien à dire. */
export function useProgressTotals(): { sessions: number; records: number } | null {
  const { data } = useTrainingHistory();
  return useMemo(() => {
    if (!data) return null;
    const { sessions, records } = buildProgress(sessionsSinceStart(data));
    return sessions > 0 ? { sessions, records } : null;
  }, [data]);
}
