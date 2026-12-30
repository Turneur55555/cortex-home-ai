/**
 * LES CONSEILS D'UN EXERCICE, EN PUR.
 *
 * ── Une seule consigne de charge ──
 * La marque à battre est la même partout (la fiche, le Pilote, Progrès) : une répétition de plus à la même charge.
 * Jamais « +2,5 kg » : monter la charge est la décision du joueur (INVARIANTS §3.8).
 *
 * Le reste ne vient que de ce qui est noté : le repos des muscles, le nombre de séries, la fréquence.
 */

import { PLATEAU_SHOWN, plateau } from "../pilot";
import { bestSet, formatKgRepsFr, nextTarget } from "../rpg/playerCard";
import type { SessionLike } from "./comparison";
import type { MuscleContribution, ProgressState, Recommendation } from "./types";

interface RecommendationInput {
  /** De la plus ancienne à la plus récente. */
  sessions: readonly SessionLike[];
  state: ProgressState;
  muscles: readonly MuscleContribution[];
}

/** En dessous, une séance de plus par semaine se propose. */
const FEW_SESSIONS = 6;
const ENOUGH_SETS = 3;

const WHY_THE_MARK: Record<ProgressState, string> = {
  progression: "Tu viens de progresser. Le pas d'après, c'est une répétition de plus.",
  stable: "Une répétition de plus que la dernière fois, sur une seule série.",
  regression:
    "Ta dernière séance était un cran en dessous. Une répétition de plus que la dernière fois, et tu remontes.",
  nouveau: "Une répétition de plus que la première fois, sur une seule série.",
};

/** Triés, le plus important d'abord ; jamais vide. */
export function buildRecommendations({
  sessions,
  state,
  muscles,
}: RecommendationInput): Recommendation[] {
  const recs: Recommendation[] = [];
  const last = sessions[sessions.length - 1];
  const best = last && bestSet(last.sets, { requireCompleted: false });
  if (!last || !best) {
    return [
      {
        priority: 2,
        text: "Trouve ta charge à la première séance.",
        rationale: "L'avis se précise dès que tes séries sont notées.",
      },
    ];
  }

  const tired = muscles.filter(
    ({ role, recovery }) => role === "primary" && recovery === "fatigued",
  );
  if (tired.length > 0) {
    recs.push({
      priority: 1,
      text: "Laisse-lui encore du repos.",
      rationale: `Pas encore remis de la dernière séance : ${tired.map(({ label }) => label.toLowerCase()).join(", ")}.`,
    });
  }

  const streak = plateau([...sessions].reverse());
  const isStuck = streak >= PLATEAU_SHOWN;
  recs.push({
    priority: isStuck ? 1 : 2,
    text: `Vise ${formatKgRepsFr(nextTarget(best))}.`,
    rationale: isStuck
      ? `${streak} séances de suite à ${formatKgRepsFr(best)}. Une répétition de plus, sur une seule série, suffit à en sortir.`
      : WHY_THE_MARK[state],
  });

  const setCount = last.sets.filter(({ reps }) => (reps ?? 0) > 0).length;
  if (setCount < ENOUGH_SETS && tired.length === 0) {
    recs.push({
      priority: 2,
      text: "Ajoute une série.",
      rationale: `Tu en as fait ${setCount === 1 ? "une" : "deux"} la dernière fois. Trois ou quatre, c'est le moyen le plus simple de progresser.`,
    });
  }

  if (
    sessions.length >= 2 &&
    sessions.length < FEW_SESSIONS &&
    tired.length === 0 &&
    state !== "regression"
  ) {
    recs.push({
      priority: 3,
      text: "Fais-le un peu plus souvent.",
      rationale: `${sessions.length} séances en tout, et ses muscles sont reposés : c'est le moment d'installer le geste.`,
    });
  }
  return recs.sort((a, b) => a.priority - b.priority);
}
