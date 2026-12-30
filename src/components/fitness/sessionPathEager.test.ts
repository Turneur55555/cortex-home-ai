import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * GARDE-FOU (INVARIANTS §1.10) — le parcours de séance n'est JAMAIS chargé en différé.
 *
 * Le chargement différé (`components/shared/lazyWithPreload.ts`) allège la page Séances, mais un
 * morceau différé jamais encore chargé est INTROUVABLE si le réseau tombe (la salle). Démarrer,
 * saisir, se reposer, terminer et voir sa récompense doivent donc rester dans le paquet initial.
 */

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf-8");

const SESSION_PATH_FILES = [
  "src/components/fitness/ActiveWorkoutView.tsx",
  "src/components/fitness/pilot/PilotDay.tsx",
  "src/components/fitness/pilot/PilotView.tsx",
  "src/components/fitness/pilot/PilotSet.tsx",
  "src/components/fitness/pilot/PilotRest.tsx",
  "src/components/fitness/pilot/PilotDone.tsx",
  "src/components/fitness/pilot/PilotOverview.tsx",
  "src/components/fitness/pilot/PilotCamera.tsx",
  "src/components/fitness/pilot/PilotSuggestions.tsx",
  "src/components/fitness/pilot/NumberPad.tsx",
  "src/components/fitness/session/OpenCourseCard.tsx",
  "src/components/fitness/session/SessionClosureSheet.tsx",
  "src/components/fitness/program/ProgramView.tsx",
  "src/components/fitness/program/ProgramCard.tsx",
  "src/components/fitness/program/ProgramMenus.tsx",
  "src/components/fitness/program/SetSheet.tsx",
  "src/components/fitness/program/RestRow.tsx",
  "src/components/fitness/session/SessionRewardScreen.tsx",
  "src/components/fitness/session/SessionRecapScreen.tsx",
  "src/components/fitness/StartWorkoutSheet.tsx",
  "src/components/fitness/hand/SessionHand.tsx",
  "src/components/fitness/coach/CoachCards.tsx",
];

/** Composants du parcours que SeancesTab doit importer statiquement. */
const SEANCES_TAB_EAGER = [
  "PilotDay",
  "ActiveWorkoutView",
  "OpenCourseCard",
  "SessionRewardScreen",
  "SessionRecapScreen",
  "SessionHand",
  "CoachCards",
  "RepeatLiveConfirmDialog",
];

describe("Parcours de séance chargé immédiatement (hors connexion à la salle)", () => {
  it.each(SESSION_PATH_FILES)("%s n'utilise aucun import différé", (path) => {
    const source = read(path);
    expect(source).not.toMatch(/lazyWithPreload\(|React\.lazy\(|\blazy\(|import\(/);
  });

  it.each(SEANCES_TAB_EAGER)("SeancesTab importe %s statiquement", (name) => {
    const source = read("src/routes/_authenticated/fitness/SeancesTab.tsx");
    expect(source).toMatch(new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\} from "[^"]+";$`, "m"));
    expect(source).not.toMatch(new RegExp(`import\\([^)]*${name}`));
  });
});
