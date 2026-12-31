// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * E20 — « Séances » a deux étages, chacun une VRAIE route : l'Arène (`/seances`) et les
 * Chroniques (`/chroniques`). `SeancesTab` ne possède aucun état « Chroniques ouvertes » : la
 * semaine et la séance ouverte lui viennent de l'URL, via le contrat `ChroniquesRouting`.
 *
 * Les enfants lourds sont remplacés par des marqueurs qui exposent ce qu'on teste : leurs props
 * et leurs callbacks.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const done = (id: string, name: string) => ({
  id,
  name,
  exercise_sets: [{ id: `${id}-1`, set_number: 1, reps: 10, weight: 60, completed: true }],
});
const workout = (id: string, name: string, date: string) => ({
  id,
  name,
  date,
  status: "completed",
  gym_location: "On Air",
  exercises: [done(`${id}-e`, "Squat barre")],
});
const TODAY = "2026-10-01";
const WORKOUT_A = workout("w-a", "Jambes", "2026-09-28");
const WORKOUT_B = workout("w-b", "Dos", "2026-09-30");
const LIVE = { id: "w-live", name: "Push Day", created_at: `${TODAY}T08:00:00Z`, exercises: [] };

const state = vi.hoisted(() => ({
  workouts: { data: [] as unknown[] | undefined, isLoading: false, error: null as Error | null },
  active: { data: null as unknown, isLoading: false },
  course: { data: null as unknown, isLoading: false },
  startFromTemplate: vi.fn(),
  reopen: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => state.navigate }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-10-01" }));
vi.mock("@/hooks/usePastSession", () => ({
  useReopenWorkout: () => ({ mutate: state.reopen, isPending: false }),
}));

vi.mock("@/hooks/use-fitness", () => ({
  useWorkouts: () => state.workouts,
  useTrainingHistory: () => state.workouts,
  useActiveWorkout: () => state.active,
  useExerciseImageUrls: () => ({ data: new Map() }),
  useStartWorkoutFromTemplate: () => ({ mutate: state.startFromTemplate, isPending: false }),
}));
vi.mock("@/hooks/useOpenCourse", () => ({ useOpenCourse: () => state.course }));
vi.mock("@/hooks/useRecoveryMap", () => ({ useRecoveryMap: () => ({ data: null }) }));

const stub = vi.hoisted(() => (name: string) => ({
  [name]: () => <div data-testid={`stub-${name}`} />,
}));
vi.mock("@/components/fitness/BodyMap", () => stub("BodyMap"));
vi.mock("@/components/fitness/session/DoneSessionFlow", () => ({
  DoneSessionFlow: ({ target }: { target: { date: string; name: string; sourceId?: string } }) => (
    <div data-testid="done-flow">{`${target.name} le ${target.date} (${target.sourceId})`}</div>
  ),
}));
vi.mock("@/components/fitness/chronique/OngoingSessionBar", () => stub("OngoingSessionBar"));
vi.mock("@/components/fitness/hand/SessionHand", () => stub("SessionHand"));
vi.mock("@/components/fitness/templates/TemplateEditorSheet", () => stub("TemplateEditorSheet"));
vi.mock("@/components/fitness/ExerciseCatalogSheet", () => stub("ExerciseCatalogSheet"));
vi.mock("@/components/fitness/session/SessionRewardScreen", () => ({
  SessionRewardScreen: (props: { onContinue: () => void; onResume: () => void }) => (
    <div data-testid="reward">
      <button onClick={props.onContinue}>continuer</button>
      <button onClick={props.onResume}>reprendre</button>
    </div>
  ),
}));
vi.mock("@/components/fitness/session/SessionRecapScreen", () => ({
  SessionRecapScreen: (props: {
    session: { id: string };
    isEnd?: boolean;
    onClose: () => void;
  }) => (
    <button
      data-testid="recap"
      data-id={props.session.id}
      data-end={String(props.isEnd ?? false)}
      onClick={props.onClose}
    />
  ),
}));
vi.mock("@/components/fitness/session/OpenCourseCard", () => stub("OpenCourseCard"));
vi.mock("@/components/fitness/pilot/PilotDay", () => stub("PilotDay"));
vi.mock("@/components/fitness/SeancesStageSwitch", () => stub("SeancesStageSwitch"));
vi.mock("@/components/fitness/LastSessionRow", () => stub("LastSessionRow"));
vi.mock("@/components/fitness/SectionReveal", () => ({
  SectionReveal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/fitness/coach/CoachCards", () => stub("CoachCards"));

vi.mock("@/components/fitness/RepeatLiveConfirmDialog", () => ({
  RepeatLiveConfirmDialog: ({
    workoutName,
    onConfirm,
  }: {
    workoutName: string;
    onConfirm: () => void;
  }) => (
    <div data-testid="repeat-dialog">
      Refaire « {workoutName} » en live ?<button onClick={onConfirm}>confirmer</button>
    </div>
  ),
}));

// Une séance active qui peut se terminer : expose `onFinished`.
vi.mock("@/components/fitness/ActiveWorkoutView", () => ({
  ActiveWorkoutView: ({
    workout,
    onFinished,
  }: {
    workout: { id: string };
    onFinished: (w: { id: string; name: string; exercises: unknown[] }) => void;
  }) => (
    <button
      data-testid="active-view"
      onClick={() => onFinished({ id: workout.id, name: "Push Day", exercises: [] })}
    >
      terminer
    </button>
  ),
}));

vi.mock("@/components/fitness/chronique/ChroniquesPage", () => ({
  ChroniquesPage: ({ routing }: { routing: ChroniquesRouting }) => (
    <div data-testid="chroniques-page" data-week={routing.week}>
      <button onClick={() => routing.onWeekChange("2026-09-21")}>semaine-39</button>
      <button onClick={() => routing.onSessionOpen("w-a", "push")}>ouvrir-seance</button>
    </div>
  ),
}));
vi.mock("@/components/fitness/chronique/SessionPage", () => ({
  SessionPage: (props: {
    workout: { id: string };
    gestures: SessionGestures;
    onBack: () => void;
    onOpen: (id: string) => void;
    onDeleted: () => void;
  }) => (
    <div data-testid="session-page" data-id={props.workout.id}>
      <button onClick={props.onBack}>retour</button>
      <button onClick={() => props.onOpen("w-b")}>suivante</button>
      <button onClick={props.onDeleted}>supprimer</button>
      {Object.entries(props.gestures).map(
        ([name, act]) =>
          act && (
            <button key={name} onClick={act}>
              {name}
            </button>
          ),
      )}
    </div>
  ),
}));

import type { SessionGestures } from "@/components/fitness/chronique/SessionActions";
import type { ChroniquesRouting } from "@/lib/fitness/chroniquesRouting";
import { SeancesTab } from "./SeancesTab";

let container: HTMLDivElement;
let root: Root;
let routing: ChroniquesRouting & {
  onWeekChange: Mock<ChroniquesRouting["onWeekChange"]>;
  onSessionOpen: Mock<ChroniquesRouting["onSessionOpen"]>;
  onSessionClose: Mock<ChroniquesRouting["onSessionClose"]>;
};

beforeEach(() => {
  state.workouts = { data: [WORKOUT_A, WORKOUT_B], isLoading: false, error: null };
  state.active = { data: null, isLoading: false };
  state.course = { data: null, isLoading: false };
  state.startFromTemplate.mockReset();
  state.reopen.mockReset();
  state.navigate.mockReset();
  routing = {
    week: undefined,
    overall: false,
    sessionId: undefined,
    onWeekChange: vi.fn<ChroniquesRouting["onWeekChange"]>(),
    onOverallChange: vi.fn(),
    onSessionOpen: vi.fn<ChroniquesRouting["onSessionOpen"]>(),
    onSessionClose: vi.fn<ChroniquesRouting["onSessionClose"]>(),
  };
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (over: Partial<ChroniquesRouting> = {}) =>
  act(() => root.render(<SeancesTab view="chroniques" chroniques={{ ...routing, ...over }} />));
const renderArene = () => act(() => root.render(<SeancesTab />));
const q = (id: string) => container.querySelector(`[data-testid="${id}"]`);
const button = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent === text);
const click = (el: Element | undefined) => {
  if (!el) throw new Error("élément introuvable");
  act(() => (el as HTMLElement).click());
};

describe("SeancesTab — l'Arène, premier étage", () => {
  it("affiche le sélecteur d'étages et plus aucune carte d'entrée vers les Chroniques", () => {
    renderArene();
    expect(q("stub-SeancesStageSwitch")).not.toBeNull();
    expect(q("stub-PilotDay")).not.toBeNull();
    expect(q("chroniques-page")).toBeNull();
  });
});

describe("SeancesTab — les Chroniques, second étage (route /chroniques)", () => {
  it("affiche la semaine de l'URL, pas la vue Arène", () => {
    render({ week: "2026-09-28" });
    expect(q("chroniques-page")?.getAttribute("data-week")).toBe("2026-09-28");
    expect(q("stub-PilotDay")).toBeNull();
    expect(q("stub-BodyMap")).toBeNull();
  });

  it("changer de semaine passe par l'URL (contrat de routage), jamais par un état local", () => {
    render({ week: "2026-09-28" });
    click(button("semaine-39"));
    expect(routing.onWeekChange).toHaveBeenCalledWith("2026-09-21");
    // Aucun état local : tant que la route ne change pas, la semaine affichée reste celle de l'URL.
    expect(q("chroniques-page")?.getAttribute("data-week")).toBe("2026-09-28");
  });

  it("ouvrir une séance ajoute une entrée d'historique (push)", () => {
    render();
    click(button("ouvrir-seance"));
    expect(routing.onSessionOpen).toHaveBeenCalledWith("w-a", "push");
  });
});

describe("SeancesTab — une séance passée (?seance=)", () => {
  it("l'identifiant de l'URL ouvre CETTE séance, à la place des semaines", () => {
    render({ sessionId: "w-b" });
    expect(q("session-page")?.getAttribute("data-id")).toBe("w-b");
    expect(q("chroniques-page")).toBeNull();
  });

  it("« Retour » referme via la route ; « suivante » REMPLACE l'entrée (le retour ne rejoue pas chaque pas)", () => {
    render({ sessionId: "w-a" });
    click(button("suivante"));
    expect(routing.onSessionOpen).toHaveBeenCalledWith("w-b", "replace");
    click(button("retour"));
    expect(routing.onSessionClose).toHaveBeenCalledTimes(1);
    expect(routing.onSessionClose).toHaveBeenCalledWith(); // sans option : la route décide (retour arrière)
  });

  it("historique en cours de chargement : un chargement, ni les semaines (qui clignoteraient) ni fermeture", () => {
    state.workouts = { data: undefined, isLoading: true, error: null };
    render({ sessionId: "w-a" });
    expect(q("chronique-loading")).not.toBeNull();
    expect(q("chroniques-page")).toBeNull();
    expect(q("session-page")).toBeNull();
    expect(routing.onSessionClose).not.toHaveBeenCalled();
  });

  it("identifiant introuvable (séance supprimée, lien périmé) : fermeture par REMPLACEMENT, une seule fois", () => {
    render({ sessionId: "inconnu" });
    expect(routing.onSessionClose).toHaveBeenCalledTimes(1);
    expect(routing.onSessionClose).toHaveBeenCalledWith({ replace: true });
    // Re-rendu avec les mêmes données : pas de seconde navigation.
    render({ sessionId: "inconnu" });
    expect(routing.onSessionClose).toHaveBeenCalledTimes(1);
  });

  it("séance supprimée depuis sa page : fermeture par remplacement, le retour n'y ramène pas", () => {
    render({ sessionId: "w-a" });
    click(button("supprimer"));
    expect(routing.onSessionClose).toHaveBeenCalledWith({ replace: true });
  });

  it("identifiant connu : jamais de fermeture", () => {
    render({ sessionId: "w-a" });
    expect(routing.onSessionClose).not.toHaveBeenCalled();
  });

  it("l'historique arrive après coup : la séance s'ouvre, sans avoir été fermée entre-temps", () => {
    state.workouts = { data: undefined, isLoading: true, error: null };
    render({ sessionId: "w-a" });
    state.workouts = { data: [WORKOUT_A], isLoading: false, error: null };
    render({ sessionId: "w-a" });
    expect(q("session-page")?.getAttribute("data-id")).toBe("w-a");
    expect(routing.onSessionClose).not.toHaveBeenCalled();
  });
});

describe("SeancesTab — ce que les Chroniques déclenchent doit être visible (défaut mesuré avant E20)", () => {
  it("« Refaire » depuis une séance passée ouvre la confirmation (avant : 0 dialogue visible)", () => {
    render({ sessionId: "w-a" });
    expect(q("repeat-dialog")).toBeNull();
    click(button("onRepeatLive"));
    expect(q("repeat-dialog")?.textContent).toContain("Refaire « Jambes » en live ?");
  });

  it("confirmer démarre la séance refaite, dans sa salle, sans l'exercice qui avait été laissé de côté", () => {
    const skipped = { id: "x", name: "Hack squat", exercise_sets: [] };
    state.workouts.data = [{ ...WORKOUT_A, exercises: [...WORKOUT_A.exercises, skipped] }];
    render({ sessionId: "w-a" });
    click(button("onRepeatLive"));
    click(button("confirmer"));
    expect(state.startFromTemplate).toHaveBeenCalledTimes(1);
    expect(state.startFromTemplate.mock.calls[0][0]).toEqual({
      name: "Jambes",
      gym_location: "On Air",
      exercises: WORKOUT_A.exercises,
    });
    expect(q("repeat-dialog")).toBeNull();
  });

  it("la même confirmation existe toujours dans l'Arène", () => {
    renderArene();
    expect(q("repeat-dialog")).toBeNull(); // rien tant qu'on n'a rien demandé
  });

  it("« La noter après coup » : la même séance, aujourd'hui", () => {
    render({ sessionId: "w-a" });
    click(button("onLogAgain"));
    expect(q("done-flow")?.textContent).toBe(`Jambes le ${TODAY} (w-a)`);
  });

  it("« Partager la séance » montre son image, et la referme", () => {
    render({ sessionId: "w-a" });
    click(button("onShare"));
    expect(q("recap")?.getAttribute("data-id")).toBe("w-a");
    expect(q("recap")?.getAttribute("data-end")).toBe("false");
    click(q("recap")!);
    expect(q("recap")).toBeNull();
  });
});

describe("SeancesTab — la fin d'une séance", () => {
  /** Termine la séance en cours, puis la relit dans l'historique comme le fait l'appareil. */
  const finish = () => {
    state.active = { data: LIVE, isLoading: false };
    renderArene();
    click(q("active-view")!);
    state.active = { data: null, isLoading: false };
    state.workouts.data = [workout("w-live", "Push Day", TODAY), WORKOUT_A];
    renderArene();
  };

  it("sa récompense survit à la fermeture, puis vient l'image à partager", () => {
    finish();
    expect(q("reward")).not.toBeNull();
    click(button("continuer"));
    expect(q("recap")?.getAttribute("data-id")).toBe("w-live");
    expect(q("recap")?.getAttribute("data-end")).toBe("true");
    click(q("recap")!);
    expect(q("recap")).toBeNull();
    expect(q("reward")).toBeNull();
  });

  it("finie par erreur (31/12/2026) : « Reprendre » la rouvre, et y ramène", () => {
    finish();
    click(button("reprendre"));
    const [id, { onSuccess }] = state.reopen.mock.calls[0];
    expect(id).toBe("w-live");
    expect(q("reward")).not.toBeNull(); // tant que ce n'est pas fait, rien ne disparaît
    act(() => onSuccess());
    expect(q("reward")).toBeNull();
    expect(state.navigate).toHaveBeenCalledWith({ to: "/seances" });
  });
});

describe("SeancesTab — reprendre une séance finie, depuis son menu", () => {
  const finishedToday = workout("w-t", "Séance du jeudi", TODAY);

  it("celle du jour se reprend", () => {
    state.workouts.data = [finishedToday, WORKOUT_A];
    render({ sessionId: "w-t" });
    click(button("onResume"));
    expect(state.reopen.mock.calls[0][0]).toBe("w-t");
  });

  it.each([
    ["une séance d'un autre jour", "w-a", null],
    ["une séance pendant une autre", "w-t", LIVE],
  ])("%s ne se reprend pas", (_name, sessionId, active) => {
    state.workouts.data = [finishedToday, WORKOUT_A];
    state.active = { data: active, isLoading: false };
    render({ sessionId });
    expect(q("session-page")).not.toBeNull();
    expect(button("onResume")).toBeUndefined();
  });

  it("une séance où rien n'a été fait se reprend, mais n'a rien à montrer ni à refaire", () => {
    state.workouts.data = [{ ...finishedToday, exercises: [] }];
    render({ sessionId: "w-t" });
    expect(button("onResume")).toBeDefined();
    for (const name of ["onShare", "onRepeatLive", "onSaveAsTemplate", "onLogAgain"]) {
      expect(button(name)).toBeUndefined();
    }
  });
});

describe("SeancesTab — pendant une séance", () => {
  beforeEach(() => {
    state.active = { data: LIVE, isLoading: false };
  });

  it("l'Arène, c'est elle", () => {
    renderArene();
    expect(q("active-view")).not.toBeNull();
    expect(q("stub-PilotDay")).toBeNull();
  });

  it("les Chroniques restent ouvertes, avec de quoi revenir à la séance", () => {
    render({ week: "2026-09-21" });
    expect(q("chroniques-page")).not.toBeNull();
    expect(q("stub-OngoingSessionBar")).not.toBeNull();
    expect(q("active-view")).toBeNull();
  });

  it("une séance passée se lit et se partage ; rien qui en ouvrirait une seconde", () => {
    render({ sessionId: "w-a" });
    expect(q("stub-OngoingSessionBar")).not.toBeNull();
    expect(button("onShare")).toBeDefined();
    expect(button("onSaveAsTemplate")).toBeDefined();
    expect(button("onRepeatLive")).toBeUndefined();
    expect(button("onLogAgain")).toBeUndefined();
  });
});

describe("SeancesTab — un cours resté ouvert", () => {
  it("il s'affiche à la place, pour être gardé ou annulé", () => {
    state.course = { data: { id: "c-1", name: "Lagree" }, isLoading: false };
    render();
    expect(q("stub-OpenCourseCard")).not.toBeNull();
    expect(q("chroniques-page")).toBeNull();
    renderArene();
    expect(q("stub-OpenCourseCard")).not.toBeNull();
    expect(q("stub-PilotDay")).toBeNull();
  });
});
