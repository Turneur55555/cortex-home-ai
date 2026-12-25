// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * Record pendant la séance — branchement de `lib/fitness/sessionRecord.ts` dans l'écran de séance : le
 * toast part quand la série est validée, une seule fois, jamais à la reprise d'une séance.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  workouts: [] as unknown[],
  toastSuccess: vi.fn(),
}));

const emptyQuery = vi.hoisted(() => () => ({ data: undefined }));
const emptyMutation = vi.hoisted(() => () => ({
  mutate: () => undefined,
  mutateAsync: async () => undefined,
  isPending: false,
}));

vi.mock("@/hooks/use-fitness", () => ({
  useFinishWorkout: emptyMutation,
  useCancelWorkout: emptyMutation,
  useAddExerciseToActiveWorkout: emptyMutation,
  useReorderActiveExercises: emptyMutation,
  useExerciseImageUrls: emptyQuery,
  useWorkouts: () => ({ data: h.workouts }),
  useClosureDurationPreview: () => ({ data: 30 }),
}));
vi.mock("@/hooks/useGenericActiveSession", () => ({
  HYBRID_BLOCKS_KEY: ["fitness", "hybrid_blocks"],
  useActiveWorkoutSegments: emptyQuery,
  useAddGenericSegment: emptyMutation,
}));
vi.mock("@/hooks/useLastExerciseSession", () => ({ useLastExerciseSessions: () => new Map() }));
vi.mock("@/hooks/useUserExercisePhotos", () => ({
  useUserExercisePhotos: emptyQuery,
  resolveCustomExerciseMuscles: async () => undefined,
}));
vi.mock("@/hooks/useExerciseCatalogEntry", () => ({ useExerciseMediaForExercises: emptyQuery }));
vi.mock("@/hooks/useBodyTracking", () => ({ useBodyweightKg: () => 80 }));
// La vue en liste : le Pilote s'efface.
vi.mock("./pilot/PilotView", async () => {
  const { useEffect } = await import("react");
  return {
    PilotView: ({ onReduce }: { onReduce: () => void }) => {
      useEffect(onReduce, [onReduce]);
      return null;
    },
  };
});
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u-live" } }) }));
vi.mock("sonner", () => ({ toast: { success: h.toastSuccess, error: vi.fn() } }));
vi.mock("./exerciseCard/ActiveExerciseCard", () => ({
  ActiveExerciseCard: () => null,
}));
vi.mock("./ExercisePickerSheet", () => ({ ExercisePickerSheet: () => null }));
vi.mock("./ExerciseSheet", () => ({ ExerciseSheet: () => null }));
vi.mock("./session/SegmentAnalysisSheet", () => ({ SegmentAnalysisSheet: () => null }));
vi.mock("./session/SessionGoalBar", () => ({ SessionGoalBar: () => null }));

import { ActiveWorkoutView } from "./ActiveWorkoutView";
import type { ActiveWorkout } from "@/hooks/use-fitness";

/** Chest press à 40 kg × 10, une fois par semaine. */
const HISTORY = ["2026-10-02", "2026-10-09", "2026-10-16", "2026-10-23"].map((date, i) => ({
  id: `past-${i}`,
  date,
  status: "completed",
  exercises: [
    {
      name: "Chest press",
      exercise_reference_id: null,
      // Colonnes résumé (écrites à la clôture) : c'est d'elles que le record d'avant est lu.
      sets: 2,
      reps: 10,
      weight: 40,
      exercise_sets: [
        { reps: 10, weight: 40, completed: true },
        { reps: 10, weight: 40, completed: true },
      ],
    },
  ],
}));

function workoutWith(
  sets: Array<{ id: string; reps: number; weight: number; completed: boolean }>,
) {
  return {
    id: "active",
    name: "Pectoraux",
    gym_location: "Salle",
    created_at: new Date().toISOString(),
    exercises: [
      {
        id: "e-1",
        name: "Chest press",
        image_path: null,
        sets: null,
        reps: null,
        weight: null,
        exercise_reference_id: null,
        exercise_sets: sets.map((s, i) => ({ ...s, set_number: i + 1 })),
      },
    ],
  } as unknown as ActiveWorkout;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  h.workouts = HISTORY;
  h.toastSuccess.mockClear();
  localStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(workout: ActiveWorkout) {
  act(() => {
    root.render(<ActiveWorkoutView workout={workout} onFinished={() => undefined} />);
  });
}

const DONE_40 = { id: "s1", reps: 10, weight: 40, completed: true };

describe("ActiveWorkoutView — le record pendant la séance", () => {
  it("une série validée au-delà du record : un toast, une seule fois", () => {
    render(workoutWith([DONE_40]));
    expect(h.toastSuccess).not.toHaveBeenCalled();
    const better = workoutWith([DONE_40, { id: "s2", reps: 10, weight: 42.5, completed: true }]);
    render(better);
    render(better);
    expect(h.toastSuccess).toHaveBeenCalledTimes(1);
    expect(h.toastSuccess.mock.calls[0]?.[0]).toBe("Nouveau record · Chest press");
    expect(h.toastSuccess.mock.calls[0]?.[1]).toMatchObject({ description: "42,5 kg" });
  });

  it("reprise d'une séance où le record est déjà tombé : aucun toast au chargement", () => {
    render(workoutWith([DONE_40, { id: "s2", reps: 10, weight: 50, completed: true }]));
    expect(h.toastSuccess).not.toHaveBeenCalled();
  });

  it("série saisie mais non cochée : rien", () => {
    render(workoutWith([DONE_40]));
    render(workoutWith([DONE_40, { id: "s2", reps: 10, weight: 60, completed: false }]));
    expect(h.toastSuccess).not.toHaveBeenCalled();
  });
});
