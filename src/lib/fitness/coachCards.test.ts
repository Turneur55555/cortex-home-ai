import { describe, expect, it } from "vitest";
import {
  coachCards,
  composedCard,
  dealCards,
  describeContents,
  restUntil,
  type CoachTemplate,
  type CoachWorkout,
} from "./coachCards";
import { computeRecovery } from "./recovery";
import { emptyWeeklyPlan, type PlanDay } from "./weeklyPlan";

// Un mercredi, inventé comme tout le reste.
const NOW = new Date("2026-10-14T18:00:00");

type Row = [name: string, sets: number, weight: number | null];
const template = (id: string, name: string, rows: Row[], course?: string): CoachTemplate => ({
  id,
  name,
  course_key: course ?? null,
  exercises: rows.map(([exercise, sets, weight], position) => ({
    name: exercise,
    position,
    exercise_reference_id: null,
    planned_sets: Array.from({ length: sets }, () => ({ reps: 10, weight })),
  })),
});
const DOS = template("dos", "Dos", [
  ["Rowing barre", 4, 60],
  ["Tirage vertical poignée large", 4, 55],
]);
const PECS = template("pecs", "Pecs", [
  ["Développé couché barre", 5, 70],
  ["Pec deck machine", 4, 40],
]);
const EPAULES = template("epaules", "Épaules", [["Shoulder press", 6, 30]]);
const LAGREE = template("lagree", "Lagree", [], "lagree");

const done = (date: string, name: string, rows: Row[], more: object = {}): CoachWorkout => ({
  id: `${name}-${date}`,
  date,
  name,
  status: "completed",
  discipline: "muscu",
  duration_minutes: 40,
  exercises: rows.map(([exercise, sets, weight], position) => ({
    name: exercise,
    position,
    exercise_sets: Array.from({ length: sets }, () => ({ reps: 8, weight, completed: true })),
  })),
  ...more,
});
const PECS_DONE: Row[] = [["Développé couché barre", 5, 70]];
const DOS_DONE: Row[] = [["Rowing barre", 6, 60]];
const EPAULES_DONE: Row[] = [["Shoulder press", 6, 30]];

const planned = (dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7, templateId: string): PlanDay => ({
  dayOfWeek,
  kind: "template",
  templateId,
});
const cardsOf = (
  workouts: CoachWorkout[],
  plan: Record<number, PlanDay> = {},
  templates = [DOS, PECS, EPAULES, LAGREE],
) =>
  coachCards({
    templates,
    workouts,
    recovery: computeRecovery(
      workouts.map(({ date, exercises }) => ({
        date,
        exercises: (exercises ?? []).map(({ name }) => ({ name: name ?? "" })),
      })),
      NOW,
    ),
    plan: { ...emptyWeeklyPlan(), ...plan },
    now: NOW,
  });
const named = (cards: ReturnType<typeof cardsOf>, name: string) =>
  cards.find((card) => card.name === name)!;

/** Trois séances par famille en deux mois : aucune n'est délaissée. */
const ROUTINE = [
  done("2026-10-13", "Épaules", EPAULES_DONE),
  done("2026-10-12", "Dos", DOS_DONE),
  done("2026-10-06", "Pecs", PECS_DONE),
  ...["2026-09-22", "2026-09-15"].flatMap((date) => [
    done(date, "Épaules", EPAULES_DONE),
    done(date, "Dos", DOS_DONE),
    done(date, "Pecs", PECS_DONE),
  ]),
];

describe("coachCards — l'ordre", () => {
  it("les muscles prêts d'abord, ceux qui récupèrent ensuite, et le coach dit jusqu'à quand", () => {
    const cards = cardsOf(ROUTINE).filter(({ template: saved }) => saved);
    expect(cards.map(({ name, reason, isResting }) => [name, reason, isResting])).toEqual([
      ["Pecs", "8 jours de repos", false],
      ["Dos", "Prêt demain", true],
      ["Épaules", "Prêtes vendredi", true],
    ]);
    expect(cards.map(({ advice }) => advice)).toEqual([
      "Tes pectoraux dorment depuis le 6. Tes épaules ont travaillé hier, laisse-les jusqu'à vendredi.",
      "Ton dos a travaillé lundi. Attends demain, ou vas-y doucement.",
      "Tes épaules ont travaillé hier. Attends vendredi, ou vas-y doucement.",
    ]);
  });

  it("la séance du jour passe devant, même quand la récupération n'est pas finie", () => {
    const [first] = cardsOf(ROUTINE, { 3: planned(3, "epaules") });
    expect(first).toMatchObject({
      name: "Épaules",
      reason: "Prévue aujourd'hui",
      isResting: false,
    });
    expect(first.advice).toBe(
      "C'est ta séance du mercredi. Ton dos a travaillé lundi, laisse-le jusqu'à demain.",
    );
  });

  it("une fois la séance du jour faite, elle ne revient plus en tête", () => {
    const workouts = [done("2026-10-14", "Épaules", EPAULES_DONE), ...ROUTINE];
    const cards = cardsOf(workouts, { 3: planned(3, "epaules") });
    expect(cards[0].name).not.toBe("Épaules");
    expect(named(cards, "Épaules").reason).toBe("Prêtes samedi");
  });

  it("une séance n'est prête que si tous les muscles qu'elle travaille le sont", () => {
    const rows: Row[] = [
      ["Curl biceps barre", 4, 30],
      ["Pushdown triceps", 3, 25],
    ];
    const workouts = [
      // Un seul exercice de triceps, le jour même, dans une séance de pectoraux.
      done("2026-10-14", "Pecs", [...PECS_DONE, ["Pushdown triceps", 1, 25]]),
      done("2026-10-10", "Bras", rows),
    ];
    const bras = named(cardsOf(workouts, {}, [template("bras", "Bras", rows), DOS]), "Bras");
    expect(bras).toMatchObject({ reason: "Prêts vendredi", isResting: true });
    expect(bras.advice).toBe(
      "Tes bras ont travaillé aujourd'hui. Attends vendredi, ou vas-y doucement.",
    );
  });

  it("ce que le plan garde pour demain passe après une autre séance prête", () => {
    const jambes = template("jambes", "Jambes", [["Leg press", 6, 90]]);
    const cards = cardsOf(ROUTINE, { 4: planned(4, "pecs") }, [PECS, jambes, DOS, EPAULES]);
    expect(cards.map(({ name }) => name).indexOf("Jambes")).toBeLessThan(
      cards.map(({ name }) => name).indexOf("Pecs"),
    );
    expect(named(cards, "Pecs")).toMatchObject({
      reason: "Prévus demain",
      advice: "Tes pectoraux dorment depuis le 6. Mais ton plan les garde pour demain.",
    });
  });

  it("un jour « muscles » du plan met la famille en tête", () => {
    const [first] = cardsOf(ROUTINE, { 3: { dayOfWeek: 3, kind: "muscles", groups: ["dos"] } });
    expect(first).toMatchObject({ family: "dos", reason: "Prévue aujourd'hui" });
  });

  it("une famille délaissée se compte en musculation, pas en repos", () => {
    const jambes = template("jambes", "Jambes", [["Leg press", 6, 90]]);
    const squat: Row[] = [["Leg press", 4, 90]];
    const once = cardsOf([...ROUTINE, done("2026-09-02", "Jambes", squat)], {}, [PECS, jambes]);
    expect(named(once, "Jambes")).toMatchObject({ reason: "1 fois en 2 mois" });
    expect(named(once, "Jambes").advice).toMatch(
      /^Côté musculation, tes jambes n'ont travaillé qu'une fois en 2 mois\./,
    );
    const never = cardsOf([...ROUTINE, done("2026-05-05", "Jambes", squat)], {}, [PECS, jambes]);
    expect(named(never, "Jambes").reason).toBe("Rien en 2 mois");
    expect(named(never, "Jambes").advice).toMatch(/dorment depuis le 5 mai\./);
  });
});

describe("coachCards — les séances", () => {
  it("une séance faite sous son nom devient une carte, aux charges de la dernière fois", () => {
    const workouts = [
      done("2026-10-05", "Jambes du parc", [["Leg press", 3, 100]], { gym_location: "On Air" }),
      done("2026-09-28", "Jambes du parc", [["Leg press", 3, 120]]),
    ];
    const card = named(cardsOf(workouts), "Jambes du parc");
    expect(card).toMatchObject({ template: null, gym: "On Air", family: "jambes", minutes: 40 });
    // Jamais une charge montée d'office (INVARIANTS §3.8).
    expect(card.exercises[0].sets).toEqual(Array(3).fill({ reps: 8, weight: 100 }));
  });

  it("ni le nom donné par l'app, ni un peu de tout, ni un cours, ni une vieille séance", () => {
    const mixed: Row[] = [
      ["Leg press", 3, 90],
      ["Rowing barre", 3, 60],
      ["Shoulder press", 3, 30],
    ];
    const names = cardsOf([
      done("2026-10-05", "Séance du Samedi matin", [["Leg press", 6, 90]]),
      done("2026-10-04", "Circuit", mixed),
      done("2026-06-04", "Vieille séance de jambes", [["Leg press", 6, 90]]),
    ]).map(({ name }) => name);
    expect(names).toEqual(expect.arrayContaining(["Dos", "Pecs", "Épaules"]));
    for (const refused of [
      "Séance du Samedi matin",
      "Circuit",
      "Vieille séance de jambes",
      "Lagree",
    ])
      expect(names).not.toContain(refused);
  });

  it("une famille sans séance reçoit ses exercices de base, sans charge inventée", () => {
    const card = named(cardsOf([done("2026-10-05", "Pecs", PECS_DONE)]), "Abdos");
    expect(card.exercises.map(({ name, sets }) => [name, sets.length, sets[0]])).toEqual([
      ["Crunch assis poulie", 3, { reps: 12, weight: null }],
      ["Relevé de genoux suspendu", 3, { reps: 12, weight: 0 }],
      ["Pallof press poulie", 3, { reps: 12, weight: null }],
      ["Planche", 3, { reps: 1, duration_seconds: 30, weight: 0 }],
    ]);
    expect(card.reason).toBe("À découvrir");
    expect(describeContents(card)).toBe("4 exercices, 12 séries");
  });

  it("sans aucun historique, chaque famille a quand même sa carte", () => {
    const cards = cardsOf([], {}, []);
    expect(cards.map(({ name }) => name).sort()).toEqual(
      ["Abdos", "Bras", "Dos", "Jambes", "Pectoraux", "Épaules"].sort(),
    );
    // Chaque exercice de base travaille bien la famille de sa carte.
    for (const { family, exercises } of cards) {
      const [own] = cardsOf([], {}, [
        template(
          family,
          family,
          exercises.map(({ name, sets }): Row => [name, sets.length, null]),
        ),
      ]).filter(({ template: saved }) => saved);
      expect(own.family).toBe(family);
    }
  });

  it("la durée est celle de ses séances, sinon son rythme : 40 min pour 5 à 6 séries", () => {
    const cards = cardsOf(ROUTINE);
    expect(named(cards, "Pecs").minutes).toBe(40);
    expect(named(cards, "Abdos").minutes).toBeGreaterThanOrEqual(80);
  });
});

describe("dealCards — trois par trois", () => {
  const card = (key: string, family: "dos" | "pecs" | "bras" | "jambes") => ({ key, family });

  it("jamais deux fois la même famille, toutes les cartes passent, et il y en a toujours trois", () => {
    const cards = [
      card("a", "pecs"),
      card("b", "pecs"),
      card("c", "dos"),
      card("d", "dos"),
      card("e", "bras"),
      card("f", "dos"),
      card("g", "jambes"),
    ];
    const deals = dealCards(cards);
    expect(deals[0].map(({ key }) => key)).toEqual(["a", "c", "e"]);
    for (const deal of deals) {
      expect(deal).toHaveLength(3);
      expect(new Set(deal.map(({ family }) => family)).size).toBe(3);
    }
    expect(new Set(deals.flat().map(({ key }) => key)).size).toBe(cards.length);
  });

  it("rien à donner : aucune donne", () => {
    expect(dealCards([])).toEqual([]);
  });
});

describe("restUntil", () => {
  const recovery = computeRecovery(
    [{ date: "2026-10-13", exercises: [{ name: "Shoulder press" }] }],
    NOW,
  );
  it("le jour où tous ces muscles seront prêts, ou rien", () => {
    expect(restUntil(["epaules"], recovery, NOW)).toBe("vendredi");
    expect(restUntil(["epaules", "pectoraux"], recovery, NOW)).toBe("vendredi");
    expect(restUntil(["triceps"], recovery, NOW)).toBe("demain");
    expect(restUntil(["dos"], recovery, NOW)).toBeNull();
  });
});

describe("composedCard — la séance composée à la demande", () => {
  const compose = (exercises: Parameters<typeof composedCard>[0]["exercises"]) =>
    composedCard({
      name: "Poussée courte",
      exercises,
      advice: "",
      notes: null,
      gym: "On Air",
      workouts: ROUTINE,
      now: NOW,
    });

  it("les charges sont celles de la dernière fois, jamais celles du serveur (INVARIANTS §3.8)", () => {
    const { exercises, family, gym } = compose([
      { name: "Développé couché barre", sets: 3, reps: 5, weight: 140 },
      { name: "Pec deck machine", sets: 2, reps: 12, weight: 45 },
      { name: "Pompes", sets: 2, reps: 15, weight: 0 },
      { name: "Planche", sets: 1, reps: 45 },
    ]);
    expect(exercises.map(({ name, sets }) => [name, sets])).toEqual([
      ["Développé couché barre", Array(3).fill({ reps: 8, weight: 70 })],
      ["Pec deck machine", Array(2).fill({ reps: 12, weight: null })],
      ["Pompes", Array(2).fill({ reps: 15, weight: 0 })],
      ["Planche", [{ reps: 1, duration_seconds: 45, weight: 0 }]],
    ]);
    expect([family, gym]).toEqual(["pecs", "On Air"]);
  });

  it("un exercice proposé deux fois n'entre qu'une fois", () => {
    expect(
      compose([
        { name: "Pompes", sets: 2, reps: 15 },
        { name: "pompes", sets: 3, reps: 10 },
      ]).exercises,
    ).toHaveLength(1);
  });
});
