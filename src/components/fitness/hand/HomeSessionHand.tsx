import { useNavigate } from "@tanstack/react-router";
import { SessionHand } from "@/components/fitness/hand/SessionHand";

/** « Mes séances » ouverte depuis l'Accueil : une séance lancée, ou le Coach, continue sur Séances. */
export function HomeSessionHand({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <SessionHand
      onClose={onClose}
      onStarted={() => void navigate({ to: "/seances" })}
      onCoach={() => void navigate({ to: "/seances", search: { demarrer: "coach" } })}
    />
  );
}
