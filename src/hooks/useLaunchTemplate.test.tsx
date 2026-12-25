// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";

/** Toucher une séance sauvegardée : la musculation démarre, un cours s'enregistre. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  start: vi.fn(),
  logCourse: vi.fn(),
  deleteWorkout: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: h.toast } }));
vi.mock("@/hooks/use-fitness", () => ({ useDeleteWorkout: () => ({ mutate: h.deleteWorkout }) }));
vi.mock("@/hooks/useWorkoutTemplates", () => ({
  useStartWorkoutFromSavedTemplate: () => ({ mutateAsync: h.start, isPending: false }),
  useLogCourseFromTemplate: () => ({ mutateAsync: h.logCourse, isPending: false }),
}));

import { useLaunchTemplate } from "./useLaunchTemplate";
import type { WorkoutTemplateRow } from "./useWorkoutTemplates";

const template = (course_key: string | null) =>
  ({ id: "t", name: "Lagree", course_key }) as WorkoutTemplateRow;

function launcher() {
  let api!: ReturnType<typeof useLaunchTemplate>;
  const Probe = () => {
    api = useLaunchTemplate();
    return null;
  };
  act(() => createRoot(document.createElement("div")).render(<Probe />));
  return api;
}

beforeEach(() => {
  h.start.mockReset().mockResolvedValue(undefined);
  h.logCourse.mockReset().mockResolvedValue({ workoutId: "w-cours" });
  h.deleteWorkout.mockReset();
  h.toast.mockReset();
});

describe("useLaunchTemplate", () => {
  it("une séance de musculation démarre, sans message : l'écran de séance arrive", async () => {
    expect(await launcher().launch(template(null))).toBe(true);
    expect(h.start).toHaveBeenCalledTimes(1);
    expect(h.logCourse).not.toHaveBeenCalled();
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("un cours s'enregistre, et « Annuler » l'efface", async () => {
    expect(await launcher().launch(template("lagree"))).toBe(true);
    expect(h.start).not.toHaveBeenCalled();
    const [message, options] = h.toast.mock.calls[0];
    expect(message).toContain("enregistré");
    options.action.onClick();
    expect(h.deleteWorkout).toHaveBeenCalledExactlyOnceWith("w-cours");
  });

  it("un échec se dit par `false` (la mutation a déjà affiché son erreur)", async () => {
    h.start.mockRejectedValueOnce(new Error("hors ligne"));
    expect(await launcher().launch(template(null))).toBe(false);
    expect(h.toast).not.toHaveBeenCalled();
  });
});
