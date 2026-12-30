import { describe, expect, it } from "vitest";
import { addDaysYMD } from "@/lib/dates";
import { heldFor } from "@/lib/fitness/timedSets";
import {
  BASE_STAT,
  bestSet,
  buildFight,
  buildPlayerCard,
  gaugeNeed,
  liveDuel,
  nextTarget,
  playerGroupFor,
  setPoints,
  statChangesForWorkout,
  type PlayerCardInput,
  type PlayerExercise,
  type PlayerSet,
  type PlayerWorkout,
} from "./playerCard";

const TODAY = "2026-12-15";

/** Fabrique une séance de muscu : [nom d'exercice, [[charge, reps], …]]. */
function builder() {
  const workouts: PlayerWorkout[] = [];
  const exercises: PlayerExercise[] = [];
  const sets: PlayerSet[] = [];
  let n = 0;
  const api = {
    muscu(
      date: string,
      name: string,
      exs: Array<[string, Array<[number, number]>]>,
      status = "completed",
    ) {
      const id = `w${++n}`;
      workouts.push({
        id,
        date,
        status,
        name,
        discipline: "muscu",
        created_at: `${date}T10:00:0${n % 10}Z`,
      });
      exs.forEach(([exName, rows], i) => {
        const exId = `${id}-e${i}`;
        exercises.push({ id: exId, workout_id: id, name: exName, position: i });
        rows.forEach(([weight, reps], k) =>
          sets.push({ exercise_id: exId, set_number: k + 1, weight, reps, completed: true }),
        );
      });
      return id;
    },
    course(date: string, zones: string[]) {
      const id = `w${++n}`;
      workouts.push({
        id,
        date,
        status: "completed",
        name: "Lagree",
        discipline: "guided",
        duration_minutes: 50,
        metadata: { course: "lagree", muscleZones: zones },
      });
      return id;
    },
    input(): PlayerCardInput {
      return { workouts, exercises, sets, categoryByReferenceId: new Map(), todayDate: TODAY };
    },
  };
  return api;
}

const three = (w: number, r: number): Array<[number, number]> => [
  [w, r],
  [w, r],
  [w, r],
];

describe("points", () => {
  it("1RM estimé × 10, au poids du corps reps × 10", () => {
    expect(setPoints(60, 10)).toBe(800);
    expect(setPoints(60, 11)).toBe(820);
    expect(setPoints(0, 10)).toBe(100);
    expect(setPoints(null, 8)).toBe(80);
    expect(setPoints(60, 0)).toBeNull();
  });

  it("la meilleure série ignore les séries non validées", () => {
    const best = bestSet([
      { weight: 80, reps: 10, completed: false },
      { weight: 60, reps: 10, completed: true },
    ]);
    expect(best).toEqual({ points: 800, weight: 60, reps: 10 });
  });

  it("la marque à battre = même charge, une rep de plus", () => {
    expect(nextTarget({ points: 800, weight: 60, reps: 10 })).toEqual({
      points: 820,
      weight: 60,
      reps: 11,
    });
  });
});

describe("groupes", () => {
  it("reconnaît les abdos par la catégorie ou le nom", () => {
    expect(playerGroupFor("Crunch poulie", null)).toBe("abdos");
    expect(playerGroupFor("Wheel rollout", "Abdominaux")).toBe("abdos");
    expect(playerGroupFor("Relevé de jambes suspendu", null)).toBe("abdos");
    // Un étirement cite un muscle, mais ne le renforce pas.
    expect(playerGroupFor("Étirement des ischio-jambiers assis", "Étirements")).toBeNull();
    expect(playerGroupFor("Shoulder press", "Épaules")).toBe("epaules");
  });

  it("Farmer's Carry et chaise comptent, alors qu'aucune catégorie ne les range", () => {
    expect(playerGroupFor("Farmer’s Carry", "Polyarticulaire")).toBe("bras");
    expect(playerGroupFor("Chaise", null)).toBe("jambes");
    expect(playerGroupFor("Chaise romaine", null)).toBe("abdos");
  });
});

describe("jauge et paliers", () => {
  const six = (w: number, r: number) => [...three(w, r), ...three(w, r)];
  /** `count` séances d'épaule à partir du 02/03/2026, `every` jours d'écart. */
  const shoulders = (
    b: ReturnType<typeof builder>,
    count: number,
    every: number,
    weight: (i: number) => number,
  ) => {
    for (let i = 0; i < count; i++)
      b.muscu(addDaysYMD("2026-03-02", i * every), "Épaule", [
        ["Shoulder press", six(weight(i), 10)],
      ]);
  };

  it("chaque série remplit la jauge, jauge pleine = +1", () => {
    const b = builder();
    b.muscu("2026-12-01", "Épaule", [["Shoulder press", three(60, 10)]]);
    b.muscu("2026-12-08", "Épaule", [["Shoulder press", three(60, 10)]]);
    const { epaules, pec } = buildPlayerCard(b.input()).stats;
    expect(epaules.value).toBe(BASE_STAT + 1);
    expect(epaules.gauge).toBeCloseTo(6 - gaugeNeed(BASE_STAT));
    expect(epaules.need).toBe(gaugeNeed(41));
    expect(pec.value).toBe(BASE_STAT);
  });

  it("une marque battue vaut une jauge pleine", () => {
    const same = builder();
    same.muscu("2026-12-01", "Épaule", [["Shoulder press", six(60, 10)]]);
    same.muscu("2026-12-08", "Épaule", [["Shoulder press", six(60, 10)]]);
    const better = builder();
    better.muscu("2026-12-01", "Épaule", [["Shoulder press", six(60, 10)]]);
    better.muscu("2026-12-08", "Épaule", [["Shoulder press", six(60, 11)]]);
    expect(buildPlayerCard(better.input()).stats.epaules.value).toBe(
      buildPlayerCard(same.input()).stats.epaules.value + 1,
    );
  });

  it("les séances recopiées s'arrêtent à 60, le travail attend en réserve puis tombe d'un coup", () => {
    const b = builder();
    shoulders(b, 60, 3, () => 60);
    const before = buildPlayerCard(b.input()).stats.epaules;
    expect(before).toMatchObject({ value: 60, locked: true, reserve: 3 });
    expect(before.palier).toMatchObject({ at: 60, marks: 0, marksNeeded: 1 });
    // Une rep de plus : le palier passe, la réserve (3) et la marque (1) tombent ensemble.
    const id = b.muscu("2026-11-08", "Épaule", [["Shoulder press", [[60, 11]]]]);
    const after = buildPlayerCard(b.input()).stats.epaules;
    expect(after).toMatchObject({ value: 64, locked: false, reserve: 0 });
    expect(after.palier?.at).toBe(70);
    expect(statChangesForWorkout(b.input(), id)[0]).toMatchObject({
      before: 60,
      after: 64,
      broke: true,
    });
  });

  it("les marques ne suffisent pas : il faut aussi les semaines", () => {
    const b = builder();
    // Une marque battue par jour pendant 28 jours : 4 ou 5 semaines seulement.
    shoulders(b, 28, 1, (i) => 40 + i);
    const { epaules } = buildPlayerCard(b.input()).stats;
    expect(epaules).toMatchObject({ value: 60, locked: true });
    expect(epaules.palier).toMatchObject({ at: 60, weeks: 4, weeksNeeded: 6 });
  });

  it("le Lagree seul mène à 80, jamais au-delà", () => {
    const b = builder();
    for (let i = 0; i < 280; i++) b.course(addDaysYMD("2026-02-02", i), ["abdos", "fessiers"]);
    const { abdos, jambes } = buildPlayerCard(b.input()).stats;
    expect(abdos).toMatchObject({ value: 80, locked: true });
    expect(abdos.palier).toMatchObject({ marks: 3, marksNeeded: 8 });
    expect(jambes.value).toBe(80);
  });

  it("une stat ne baisse jamais, même après une longue pause", () => {
    const b = builder();
    shoulders(b, 20, 3, () => 60);
    const { value, value30 } = buildPlayerCard(b.input()).stats.epaules;
    expect(value).toBe(value30);
  });

  it("rien d'antérieur au 01/02/2026", () => {
    const b = builder();
    b.muscu("2026-01-10", "Épaule", [["Shoulder press", three(60, 10)]]);
    expect(buildPlayerCard(b.input()).startDate).toBeNull();
  });
});

describe("combat contre le fantôme", () => {
  it("nul quand tout est identique, la série de nuls s'allonge", () => {
    const b = builder();
    b.muscu("2026-12-01", "Épaule", [
      ["Shoulder press", three(60, 10)],
      ["Élévations latérales", three(5, 10)],
    ]);
    b.muscu("2026-12-08", "Épaule", [
      ["Shoulder press", three(60, 10)],
      ["Élévations latérales", three(5, 10)],
    ]);
    const id = b.muscu("2026-12-15", "Épaule", [
      ["Shoulder press", three(60, 10)],
      ["Élévations latérales", three(5, 10)],
    ]);
    const fight = buildFight(b.input(), id)!;
    expect(fight.result).toBe("N");
    expect(fight.draws).toBe(2);
    expect(fight.drawStreak).toBe(2);
    expect(fight.ghostDate).toBe("2026-12-08");
  });

  it("un round gagné suffit, une séance pas encore close compte quand même", () => {
    const b = builder();
    b.muscu("2026-12-08", "Épaule", [
      ["Shoulder press", three(60, 10)],
      ["Élévations latérales", three(5, 10)],
    ]);
    const id = b.muscu(
      "2026-12-15",
      "Épaule",
      [
        ["Shoulder press", [[60, 11]]],
        ["Élévations latérales", three(5, 10)],
      ],
      "active",
    );
    const fight = buildFight(b.input(), id)!;
    expect(fight.result).toBe("V");
    expect(fight.rounds[0]).toMatchObject({
      result: "win",
      me: { points: 820 },
      ghost: { points: 800 },
    });
  });

  it("pas de fantôme au premier passage d'un nom", () => {
    const b = builder();
    const id = b.muscu("2026-12-15", "Jambes", [["Leg extension", three(20, 10)]]);
    expect(buildFight(b.input(), id)).toBeNull();
  });

  it("palmarès et changements de stats de la séance", () => {
    const b = builder();
    b.muscu("2026-12-01", "Épaule", [["Shoulder press", three(60, 10)]]);
    const id = b.muscu("2026-12-08", "Épaule", [["Shoulder press", three(62.5, 10)]]);
    const changes = statChangesForWorkout(b.input(), id);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ group: "epaules", before: 40, after: 41 });
  });
});

describe("rapport de l'entraîneur", () => {
  it("signale les séances recopiées", () => {
    const b = builder();
    for (const d of ["2026-11-24", "2026-12-01", "2026-12-08", "2026-12-15"]) {
      b.muscu(d, "Épaule", [["Shoulder press", three(60, 10)]]);
    }
    const card = buildPlayerCard(b.input());
    expect(card.report.some((r) => r.title === "Épaule à l'identique 4 fois de suite.")).toBe(true);
  });
});

describe("l'exercice qui stagne", () => {
  it("se compte exercice par exercice, même si la séance change autour", () => {
    const b = builder();
    ["2026-11-24", "2026-12-01", "2026-12-08", "2026-12-15"].forEach((d, i) => {
      b.muscu(d, "Dos", [
        ["Tirage vertical", three(70, 10)],
        ["Face pull", three(20 + i, 10)],
      ]);
    });
    const card = buildPlayerCard(b.input());
    expect(card.report.some((r) => r.title.includes("à l'identique"))).toBe(false);
    expect(card.stalled[0]).toMatchObject({
      exerciseName: "Tirage vertical",
      count: 4,
      best: { weight: 70, reps: 10 },
      target: { weight: 70, reps: 11 },
    });
  });

  it("tous ceux qui stagnent, le plus long blocage d'abord, chacun avec sa marque à viser", () => {
    const b = builder();
    ["2026-11-24", "2026-12-01", "2026-12-08", "2026-12-15"].forEach((d, i) => {
      b.muscu(d, "Haut du corps", [
        ["Tirage vertical", three(70, 10)],
        ["Dips", three(i === 0 ? 5 : 0, 10)],
        ["Suspension passive à la barre", three(0, 1)],
        ["Face pull", three(20 + i, 10)],
      ]);
    });
    const { stalled } = buildPlayerCard(b.input());
    expect(stalled.map(({ exerciseName, count }) => [exerciseName, count])).toEqual([
      ["Tirage vertical", 4],
      ["Dips", 3],
    ]);
    // Au poids du corps : une répétition de plus, jamais « 0 kg ».
    expect(stalled[1]).toMatchObject({
      best: { weight: null, reps: 10 },
      target: { weight: null, reps: 11 },
    });
  });

  it("une charge notée par erreur une seule fois ne fait pas stagner les suivantes", () => {
    const b = builder();
    ["2026-11-17", "2026-11-24", "2026-12-01", "2026-12-08", "2026-12-15"].forEach((d, i) => {
      const [weight, reps] = i === 1 ? [25, 10] : i === 4 ? [5, 11] : [5, 10];
      b.muscu(d, "Épaule", [["Élévations latérales", three(weight, reps)]]);
    });
    expect(buildPlayerCard(b.input()).stalled).toEqual([]);
  });

  it("un exercice laissé de côté depuis un mois ne se débloque plus : il est oublié", () => {
    const b = builder();
    for (const d of ["2026-10-01", "2026-10-08", "2026-10-15"]) {
      b.muscu(d, "Dos", [["Tirage vertical", three(70, 10)]]);
    }
    expect(buildPlayerCard(b.input()).stalled).toEqual([]);
  });
});

describe("duel en direct", () => {
  it("compare la séance en cours à la dernière fois", () => {
    const duel = liveDuel([{ weight: 60, reps: 11, completed: true }], [{ weight: 60, reps: 10 }])!;
    expect(duel.result).toBe("win");
    expect(duel.target).toMatchObject({ reps: 11, points: 820 });
    expect(liveDuel([], [{ weight: 60, reps: 10 }])!.result).toBeNull();
    expect(liveDuel([], [])).toBeNull();
  });
});

describe("cours sans zones", () => {
  it("un ancien Lagree sans zones compte pour jambes et abdos", () => {
    const input: PlayerCardInput = {
      workouts: [
        {
          id: "c1",
          date: "2026-07-10",
          status: "completed",
          name: "Pilates Lagree",
          discipline: "guided",
          duration_minutes: 45,
        },
      ],
      exercises: [],
      sets: [],
      categoryByReferenceId: new Map(),
      todayDate: TODAY,
    };
    const card = buildPlayerCard(input);
    expect(card.stats.jambes.value).toBe(41); // 10 séries : 5,6 (40→41) + 5 (41→42)
    expect(card.stats.abdos.value).toBe(41);
  });
});

describe("exercices au temps", () => {
  /** Une planche lestée par semaine, tenue tant de secondes (`null` : comptée en répétitions). */
  const planks = (seconds: Array<number | null>, weight = 10) => {
    const b = builder();
    seconds.forEach((held, week) => {
      b.muscu(addDaysYMD("2026-11-02", week * 7), "Tronc", [["Planche", three(weight, 1)]]);
      for (const set of b.input().sets.slice(-3)) Object.assign(set, held ? heldFor(held) : {});
    });
    return b.input();
  };
  const abdos = (input: PlayerCardInput) => buildPlayerCard(input).stats.abdos;

  it("les secondes font les points : plus long, ou plus lourd, vaut plus", () => {
    const minute = setPoints(24, 1, 60)!;
    expect(minute).toBe(432);
    expect(setPoints(24, 1, 65)!).toBeGreaterThan(minute);
    expect(setPoints(26, 1, 60)!).toBeGreaterThan(minute);
    expect(setPoints(null, 1, 45)).toBe(180);
    expect(nextTarget(bestSet([{ ...heldFor(60), weight: 24, completed: true }])!)).toMatchObject({
      ...heldFor(65),
      weight: 24,
    });
  });

  it("chaque série remplit la jauge, tenir plus longtemps est une marque", () => {
    const same = abdos(planks([45, 45]));
    expect(same.gauge + (same.value - BASE_STAT) * gaugeNeed(BASE_STAT)).toBeCloseTo(6);
    expect(same.palier?.marks).toBe(0);
    expect(abdos(planks([45, 50])).palier?.marks).toBe(1);
  });

  it("passer des répétitions au temps n'est pas une marque battue", () => {
    expect(abdos(planks([null, 60])).palier?.marks).toBe(0);
    const input = planks([null, 60]);
    expect(buildFight(input, "w2")).toBeNull();
    expect(
      liveDuel([{ ...heldFor(60), weight: 10, completed: true }], [{ reps: 10, weight: 10 }]),
    ).toBeNull();
  });

  it("le conseil de Progrès parle de répétitions : un exercice au temps n'y entre pas", () => {
    expect(buildPlayerCard(planks([null, null, null, null, null, null])).stalled[0].count).toBe(6);
    expect(buildPlayerCard(planks([45, 45, 45, 45, 45, 45])).stalled).toEqual([]);
  });
});
