import { describe, expect, it } from "vitest";
import { buildCourseMetadata, COURSES } from "./courses";
import { courseWeek } from "./courseWeek";

const lagree = buildCourseMetadata(COURSES.lagree);
const w = (date: string, extra: Record<string, unknown> = {}) => ({
  date,
  status: "completed",
  metadata: lagree,
  ...extra,
});

describe("courseWeek — les cours de la semaine", () => {
  it("compte les cours terminés et dit quel jour ils ont eu lieu", () => {
    const week = courseWeek([w("2026-11-05"), w("2026-11-03")], "2026-11-08");
    expect(week.doneCount).toBe(2);
    expect(Object.fromEntries(week.byDate)).toEqual({
      "2026-11-03": "Lagree",
      "2026-11-05": "Lagree",
    });
  });

  it("deux cours le même jour comptent pour deux", () => {
    const week = courseWeek([w("2026-11-05"), w("2026-11-05")], "2026-11-05");
    expect([week.doneCount, week.byDate.size]).toEqual([2, 1]);
  });

  it("ignore la musculation, les séances actives et les autres semaines", () => {
    const week = courseWeek(
      [
        w("2026-11-04", { metadata: {} }),
        w("2026-11-05", { status: "active" }),
        w("2026-11-01"),
        w("2026-11-09"),
      ],
      "2026-11-05",
    );
    expect([week.doneCount, week.byDate.size]).toEqual([0, 0]);
  });
});
