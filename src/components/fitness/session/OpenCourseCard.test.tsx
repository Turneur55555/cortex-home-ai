// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calls = vi.hoisted(() => ({ keep: vi.fn(), cancel: vi.fn() }));
vi.mock("@/hooks/useOpenCourse", () => ({
  useCloseOpenCourse: () => ({ mutate: calls.keep, isPending: false }),
}));
vi.mock("@/hooks/use-fitness", () => ({
  useCancelWorkout: () => ({ mutate: calls.cancel, isPending: false }),
}));

import type { OpenCourse } from "@/hooks/useOpenCourse";
import { OpenCourseCard } from "./OpenCourseCard";

let container: HTMLDivElement;
let root: Root;
const course = { id: "c1", name: "Lagree", courseMinutes: 50 } as OpenCourse;

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<OpenCourseCard course={course} />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const click = (label: string) => {
  const found = [...document.body.querySelectorAll("button")].filter(
    (button) => button.textContent === label,
  );
  act(() => found.at(-1)!.click());
};

describe("OpenCourseCard — un cours resté ouvert", () => {
  it("se garde, avec sa durée", () => {
    click("Garder, 50 min");
    expect(calls.keep).toHaveBeenCalledWith(course);
  });

  it("ne s'annule qu'après confirmation", () => {
    click("Annuler");
    expect(calls.cancel).not.toHaveBeenCalled();
    click("Annuler le cours");
    expect(calls.cancel).toHaveBeenCalledWith("c1");
  });
});
