import { useMemo, useState } from "react";
import { DoneSessionSheet } from "@/components/fitness/session/DoneSessionSheet";
import { SessionRecapScreen } from "@/components/fitness/session/SessionRecapScreen";
import { SessionRewardScreen } from "@/components/fitness/session/SessionRewardScreen";
import { useTrainingHistory } from "@/hooks/use-fitness";
import { countRecords } from "@/lib/fitness/chronicles";
import type { DoneSessionTarget } from "@/lib/fitness/doneSession";

/**
 * Noter une séance après coup, de bout en bout, depuis l'Accueil, Séances ou une séance passée : la feuille de
 * confirmation, puis l'écran de récompense et l'image à partager — LES MÊMES qu'à la clôture d'une séance en
 * direct (`SeancesTab`). Une séance saisie après coup méritait jusqu'ici un simple toast : c'était le cas de six
 * séances sur sept.
 */
export function DoneSessionFlow({
  target,
  onClose,
}: {
  target: DoneSessionTarget;
  onClose: () => void;
}) {
  const [loggedId, setLoggedId] = useState<string | null>(null);
  const [recapOpen, setRecapOpen] = useState(false);
  // Tout l'historique : sur les soixante dernières séances, un vieux record passerait pour neuf.
  const { data: workouts } = useTrainingHistory();
  const records = useMemo(
    () => (loggedId ? countRecords(workouts ?? [], loggedId) : 0),
    [workouts, loggedId],
  );
  const session = workouts?.find(({ id }) => id === loggedId);

  if (!loggedId) {
    return (
      <DoneSessionSheet
        target={target}
        onClose={onClose}
        onLogged={({ workoutId }) => setLoggedId(workoutId)}
      />
    );
  }
  if (recapOpen && session) return <SessionRecapScreen isEnd session={session} onClose={onClose} />;
  return (
    <SessionRewardScreen
      workoutId={loggedId}
      recordCount={records}
      onContinue={() => setRecapOpen(true)}
    />
  );
}
