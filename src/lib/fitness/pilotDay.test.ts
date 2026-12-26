import { describe, expect, it } from "vitest";
import type { SourceWorkout } from "@/lib/fitness/doneSession";
import { buildWeekView, emptyWeeklyPlan, type WeeklyPlan } from "@/lib/fitness/weeklyPlan";
import { describePilotDay, type PilotTemplate } from "./pilotDay";

// Semaine du lundi 21 au dimanche 27 décembre 2026.
const MONDAY = "2026-12-21";
const THURSDAY = "2026-12-24";
const FRIDAY = "2026-12-25";

const sets = (count: number, reps: number, weight: number) =>
  Array.from({ length: count }, () => ({ reps, weight }));

const DOS: PilotTemplate = {
  id: "tpl-dos",
  name: "Dos",
  course_key: null,
  exercises: [
    { id: "x2", name: "Face pull", position: 1, planned_sets: sets(2, 10, 27.5) },
    { id: "x1", name: "Tirage horizontal", position: 0, planned_sets: sets(3, 10, 80) },
  ],
  segments: [],
};
const LAGREE: PilotTemplate = {
  ...DOS,
  id: "tpl-lagree",
  name: "Lagree",
  course_key: "lagree",
  exercises: [],
};

const PLAN: WeeklyPlan = {
  ...emptyWeeklyPlan(),
  1: { dayOfWeek: 1, kind: "template", templateId: DOS.id },
  2: { dayOfWeek: 2, kind: "muscles", groups: ["epaules"] },
  3: { dayOfWeek: 3, kind: "template", templateId: LAGREE.id },
  4: { dayOfWeek: 4, kind: "template", templateId: null },
  5: { dayOfWeek: 5, kind: "rest" },
  6: { dayOfWeek: 6, kind: "rest" },
};

function workout(date: string, extra: Partial<SourceWorkout> = {}): SourceWorkout {
  return {
    id: `w-${date}`,
    date,
    name: "Dos",
    status: "completed",
    discipline: "muscu",
    created_at: `${date}T17:00:00Z`,
    duration_minutes: 58,
    exercises: [
      {
        name: "Tirage horizontal",
        position: 0,
        exercise_sets: sets(3, 11, 80).map((s, i) => ({
          ...s,
          set_number: i + 1,
          completed: true,
        })),
      },
    ],
    ...extra,
  };
}

function show(
  date: string,
  today: string,
  workouts: SourceWorkout[] = [],
  { plan = PLAN, templates = [DOS, LAGREE] as PilotTemplate[] | null } = {},
) {
  const week = buildWeekView(plan, workouts, today);
  return describePilotDay({
    day: week.find((d) => d.date === date)!,
    today,
    week,
    hasPlan: Object.values(plan).some((d) => d !== null),
    templates: templates ?? undefined,
    workouts,
  });
}

describe("describePilotDay — la séance prévue", () => {
  it("aujourd'hui : chaque exercice dans l'ordre, « Commencer », et « Déjà faite ? »", () => {
    const view = show(MONDAY, MONDAY);
    expect(view).toMatchObject({ title: "Dos", detail: "5 séries", isDue: true, preview: null });
    expect(view?.rows.map((r) => [r.name, r.sets.length])).toEqual([
      ["Tirage horizontal", 3],
      ["Face pull", 2],
    ]);
    expect(view?.primary).toEqual({
      label: "Commencer",
      action: { type: "start", templateId: "tpl-dos" },
    });
    expect(view?.secondary?.action).toEqual({
      type: "log-done",
      target: { date: MONDAY, name: "Dos", templateId: "tpl-dos" },
    });
  });

  it("dit la durée déjà vécue, jamais celle d'une autre séance ni une saisie express", () => {
    expect(show(MONDAY, MONDAY, [workout("2026-12-17")])?.detail).toBe(
      "5 séries, environ 1 h comme jeudi dernier",
    );
    expect(show(MONDAY, MONDAY, [workout("2026-12-10")])?.detail).toBe(
      "5 séries, environ 1 h comme le 10 décembre",
    );
    const other = workout("2026-12-17", { name: "Pectoraux" });
    const express = workout("2026-12-17", { duration_minutes: 1 });
    expect(show(MONDAY, MONDAY, [other, express])?.detail).toBe("5 séries");
  });

  it("un jour passé : la rattraper, ou la faire maintenant", () => {
    const view = show(MONDAY, FRIDAY);
    expect(view?.primary?.label).toBe("La faire aujourd'hui");
    expect(view?.secondary?.action).toMatchObject({ target: { date: MONDAY } });
    expect(view?.isDue).toBe(false);
  });

  it("un jour à venir : la faire en avance, mais pas « déjà faite »", () => {
    const view = show(THURSDAY, MONDAY, [], {
      plan: { ...PLAN, 4: { dayOfWeek: 4, kind: "template", templateId: DOS.id } },
    });
    expect(view?.primary?.label).toBe("La faire aujourd'hui");
    expect(view?.secondary).toBeNull();
  });

  it("des muscles seulement, ou une séance supprimée : en choisir une", () => {
    expect(show("2026-12-22", "2026-12-22")).toMatchObject({
      title: "Épaules",
      primary: { action: { type: "choose" } },
    });
    expect(show(THURSDAY, THURSDAY)).toMatchObject({
      title: "Séance supprimée",
      primary: { action: { type: "choose" } },
    });
  });

  it("une séance avec un bloc : le bloc a sa ligne, sans fausses séries", () => {
    const hybrid = { ...DOS, segments: [{ id: "s1", label: "Rameur", position: 2 }] };
    const view = show(MONDAY, MONDAY, [], { templates: [hybrid] });
    expect(view?.detail).toBe("5 séries, 1 bloc");
    expect(view?.rows.at(-1)).toEqual({ key: "s1", name: "Rameur", sets: [] });
  });
});

describe("describePilotDay — les marques", () => {
  const same = ["2026-12-10", "2026-12-14", "2026-12-17"].map((date) => {
    const w = workout(date);
    const [exercise] = w.exercises!;
    const exercise_sets = exercise.exercise_sets!.map((s) => ({ ...s, reps: 10 }));
    return { ...w, exercises: [{ ...exercise, exercise_sets }] };
  });

  it("l'exercice bloqué est proposé, avant la séance et sur l'aperçu d'un jour de repos", () => {
    const [mark] = show(MONDAY, MONDAY, same)!.marks;
    expect(mark).toMatchObject({ key: "x1", weight: 80, fromReps: 10, toReps: 11, streak: 3 });
    expect(show(FRIDAY, FRIDAY, same)).toBeTruthy();
  });

  it("une séance faite n'en montre pas", () => {
    expect(show(THURSDAY, FRIDAY, [...same, workout(THURSDAY)])!.marks).toEqual([]);
  });
});

describe("describePilotDay — le jour est fait", () => {
  it("montre ce qui a été fait, et mène à la séance", () => {
    const view = show(THURSDAY, FRIDAY, [workout(THURSDAY)]);
    expect(view).toMatchObject({
      title: "Dos",
      detail: "Faite, 3 séries, 58 min",
      primary: { label: "Revoir", action: { type: "review", workoutId: `w-${THURSDAY}` } },
      secondary: null,
    });
    expect(view?.rows).toEqual([
      { key: "Tirage horizontal", name: "Tirage horizontal", sets: sets(3, 11, 80) },
    ]);
  });

  it("deux séances le même jour : la dernière, et le dire", () => {
    const early = workout(THURSDAY, { id: "tot", created_at: `${THURSDAY}T08:00:00Z` });
    const view = show(THURSDAY, FRIDAY, [early, workout(THURSDAY, { duration_minutes: 1 })]);
    expect(view?.detail).toBe("Faite, 3 séries, 2 séances ce jour-là");
    expect(view?.primary?.action).toEqual({ type: "review", workoutId: `w-${THURSDAY}` });
  });

  it("un cours : « J'y étais » le jour même, puis fait", () => {
    const wednesday = "2026-12-23";
    expect(show(wednesday, wednesday)).toMatchObject({
      title: "Lagree",
      detail: "Cours de 50 min",
      primary: { action: { type: "log-course", templateId: "tpl-lagree" } },
    });
    expect(show(wednesday, FRIDAY)?.primary).toBeNull();
    const course = workout(wednesday, { name: "Lagree", discipline: "guided", exercises: [] });
    expect(show(wednesday, wednesday, [course])?.primary?.action.type).toBe("review");
  });
});

describe("describePilotDay — repos, jour libre, semaine vide", () => {
  it("repos aujourd'hui : la prochaine séance est prête, sans bouton doré", () => {
    const view = show(FRIDAY, FRIDAY);
    expect(view).toMatchObject({
      title: "Repos",
      detail: "Prochaine séance lundi",
      preview: "Dos",
      isDue: false,
      primary: { label: "La faire aujourd'hui", action: { type: "start", templateId: "tpl-dos" } },
    });
    expect(view?.rows).toHaveLength(2);
  });

  it("un autre jour de repos : une phrase, aucun bouton", () => {
    expect(show("2026-12-26", FRIDAY)).toMatchObject({
      title: "Repos",
      detail: "Prochaine séance lundi, Dos",
      rows: [],
      primary: null,
    });
  });

  it("un jour hors du plan est « libre » ; la veille d'une séance, elle est « demain »", () => {
    const sunday = "2026-12-27";
    expect(show(sunday, sunday)).toMatchObject({
      title: "Libre",
      detail: "Prochaine séance demain",
    });
  });

  it("aucun plan : une invitation, et la porte habituelle", () => {
    expect(show(MONDAY, MONDAY, [], { plan: emptyWeeklyPlan() })).toMatchObject({
      title: "Ta semaine est vide",
      primary: { action: { type: "plan" } },
      secondary: { action: { type: "choose" } },
    });
  });

  it("modèles ou séances pas encore lus : rien, jamais « supprimée »", () => {
    expect(show(MONDAY, MONDAY, [], { templates: null })).toBeNull();
  });
});
