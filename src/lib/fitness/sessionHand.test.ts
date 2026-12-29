import { describe, expect, it } from "vitest";
import { bodyOfPlanDay, bodyOfTemplate, buildHand } from "./sessionHand";
import { courseWeek } from "./courseWeek";
import { buildWeekView, emptyWeeklyPlan, type PlanDay } from "./weeklyPlan";

const template = (id: string, name: string, exercises: [string, number][], course?: string) => ({
  id,
  name,
  course_key: course ?? null,
  exercises: exercises.map(([exercise, default_sets]) => ({ name: exercise, default_sets })),
});
const DOS = template("dos", "Dos", [
  ["Rowing barre", 4],
  ["Tirage vertical poignée large", 4],
  ["Curl barre", 2],
]);
const PECS = template("pecs", "Pecs", [
  ["Développé couché barre", 5],
  ["Pompes", 3],
]);
const JAMBES = template("jambes", "Jambes", [
  ["Squat barre", 5],
  ["Leg extension", 4],
]);
const LAGREE = template("lagree", "Lagree", [], "lagree");
const workout = (name: string, date: string, duration_minutes: number, metadata = {}) => ({
  id: `${name}-${date}`,
  name,
  date,
  status: "completed",
  discipline: "muscu",
  duration_minutes,
  metadata,
});

// Mercredi 30/09/2026.
const TODAY = "2026-09-30";
function handOf(plan: Record<number, PlanDay>, workouts: ReturnType<typeof workout>[]) {
  const week = buildWeekView({ ...emptyWeeklyPlan(), ...plan }, workouts, TODAY);
  return buildHand({
    templates: [DOS, PECS, JAMBES, LAGREE],
    workouts,
    week,
    today: TODAY,
    courses: courseWeek(workouts, TODAY),
  });
}
const planned = (dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7, templateId: string): PlanDay => ({
  dayOfWeek,
  kind: "template",
  templateId,
});

describe("ta main", () => {
  it("la prochaine d'abord, puis les faites, puis le cours ; le reste n'a jamais été joué", () => {
    const { hand, neverPlayed } = handOf({ 1: planned(1, "dos"), 4: planned(4, "pecs") }, [
      workout("Dos", "2026-09-28", 41),
      workout("Dos", "2026-09-21", 600),
      workout("Lagree", "2026-09-29", 50, { course: "lagree" }),
    ]);
    expect(hand.map((c) => [c.template.id, c.when, c.detail, c.isNext])).toEqual([
      ["pecs", "demain", null, true],
      ["dos", "faite", "40 min", false],
      ["lagree", null, "1 sur 2 cette semaine", false],
    ]);
    expect(hand[1].figure).toEqual({ value: 10, unit: "séries" });
    expect(neverPlayed.map((c) => c.template.id)).toEqual(["jambes"]);
  });

  it("une séance prévue aujourd'hui, ou en fin de semaine, le dit", () => {
    const { hand } = handOf({ 3: planned(3, "dos"), 6: planned(6, "jambes") }, []);
    expect(hand.map((c) => c.when)).toEqual(["aujourd'hui", "samedi", null]);
  });
});

describe("le corps d'une séance", () => {
  it("se montre du côté et à la hauteur où elle travaille", () => {
    const dos = bodyOfTemplate(DOS);
    expect([dos.view, dos.crop, dos.heat.get("dos")]).toEqual(["posterior", "upper", 4]);
    expect(dos.heat.get("biceps")).toBeLessThan(4);
    expect(bodyOfTemplate(PECS)).toMatchObject({ view: "anterior", crop: "upper" });
    expect(bodyOfTemplate(JAMBES)).toMatchObject({ view: "anterior", crop: "lower" });
  });

  it("d'un jour : ses muscles choisis, sa séance, ou rien", () => {
    const muscles: PlanDay = { dayOfWeek: 2, kind: "muscles", groups: ["epaules"] };
    expect([...bodyOfPlanDay(muscles, [])!.heat]).toEqual([["epaules", 4]]);
    expect(bodyOfPlanDay(planned(1, "pecs"), [PECS])?.heat.get("pectoraux")).toBe(4);
    expect(bodyOfPlanDay(planned(1, "efface"), [PECS])).toBeNull();
    expect(bodyOfPlanDay({ dayOfWeek: 1, kind: "rest" }, [])).toBeNull();
    expect(bodyOfPlanDay(null, [])).toBeNull();
  });
});
