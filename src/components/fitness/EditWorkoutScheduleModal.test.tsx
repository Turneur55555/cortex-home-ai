// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const update = vi.hoisted(() => vi.fn(async (_change: unknown) => undefined));
vi.mock("@/hooks/use-fitness", () => ({
  useUpdateWorkoutSchedule: () => ({ mutateAsync: update, isPending: false }),
}));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => "2026-12-31" }));

import { EditWorkoutScheduleModal } from "./EditWorkoutScheduleModal";

const onClose = vi.fn();
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const open = (minutes: number | null) =>
  act(() =>
    root.render(
      <EditWorkoutScheduleModal
        workoutId="w1"
        currentDate="2026-12-30"
        currentDurationMinutes={minutes}
        onClose={onClose}
      />,
    ),
  );
const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const type = (id: string, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setter.call(field(id), value);
    field(id).dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const submitButton = () =>
  document.body.querySelector<HTMLButtonElement>('button[type="submit"]') as HTMLButtonElement;
const save = () => act(async () => submitButton().click());
const alerts = () =>
  [...document.body.querySelectorAll('[role="alert"]')].map((alert) => alert.textContent);

describe("Corriger la date ou la durée d'une séance finie", () => {
  it("les deux s'enregistrent, et la feuille se referme", async () => {
    open(187);
    type("workout-date", "2026-12-29");
    type("workout-duration", "62");
    await save();
    expect(update).toHaveBeenCalledWith({ id: "w1", date: "2026-12-29", durationMinutes: 62 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("une séance finie n'est jamais à venir, et ne dure pas dix heures : rien n'est écrit", async () => {
    open(62);
    type("workout-date", "2027-01-02");
    expect(alerts()).toEqual(["Une séance finie ne peut pas être à venir."]);
    type("workout-date", "2026-12-30");
    type("workout-duration", "600");
    expect(alerts()).toEqual(["Des minutes entières, de 1 à 240."]);
    type("workout-duration", "");
    expect(alerts()).toEqual(["Indique sa durée."]);
    await save();
    expect(update).not.toHaveBeenCalled();
    expect(submitButton().disabled).toBe(true);
  });

  it("une durée inconnue peut le rester : seule la date se corrige", async () => {
    open(null);
    expect(field("workout-duration").value).toBe("");
    type("workout-date", "2026-12-28");
    await save();
    expect(update).toHaveBeenCalledWith({ id: "w1", date: "2026-12-28", durationMinutes: null });
  });
});
