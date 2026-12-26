import { describe, expect, it } from "vitest";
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
    expect(playerGroupFor("Shoulder press", "Épaules")).toBe("epaules");
  });
});

describe("farm et paliers", () => {
  it("chaque série remplit la jauge, jauge pleine = +1", () => {
    const b = builder();
    b.muscu("2026-12-01", "Épaule", [["Shoulder press", three(60, 10)]]);
    b.muscu("2026-12-08", "Épaule", [["Shoulder press", three(60, 10)]]);
    const card = buildPlayerCard(b.input());
    // 6 séries : 40 → 41 coûte 4, il reste 2 sur 5 (41 → 42).
    expect(card.stats.epaules.value).toBe(BASE_STAT + 1);
    expect(card.stats.epaules.gauge).toBe(2);
    expect(card.stats.epaules.need).toBe(gaugeNeed(41));
    expect(card.stats.pec.value).toBe(BASE_STAT);
  });

  it("au palier, seules les marques battues font monter", () => {
    const b = builder();
    // Assez de séries pour atteindre 50 sans jamais progresser.
    for (let i = 0; i < 12; i++) {
      b.muscu(`2026-10-${String(i + 1).padStart(2, "0")}`, "Épaule", [
        ["Shoulder press", [...three(60, 10), ...three(60, 10)]],
      ]);
    }
    let card = buildPlayerCard(b.input());
    expect(card.stats.epaules.value).toBe(50);
    expect(card.stats.epaules.locked).toBe(true);
    expect(card.nextUps.find((n) => n.group === "epaules")).toMatchObject({
      kind: "beat",
      exerciseName: "Shoulder press",
      target: { weight: 60, reps: 11, points: 820 },
    });
    // Une séance recopiée de plus : rien ne bouge.
    b.muscu("2026-11-01", "Épaule", [["Shoulder press", three(60, 10)]]);
    expect(buildPlayerCard(b.input()).stats.epaules.value).toBe(50);
    // Une rep de plus : le palier cède.
    b.muscu("2026-11-08", "Épaule", [
      [
        "Shoulder press",
        [
          [60, 11],
          [60, 10],
          [60, 10],
        ],
      ],
    ]);
    card = buildPlayerCard(b.input());
    expect(card.stats.epaules.value).toBeGreaterThan(50);
    expect(card.stats.epaules.locked).toBe(false);
  });

  it("un cours remplit ses zones mais ne perce jamais un palier", () => {
    const b = builder();
    for (let i = 0; i < 20; i++)
      b.course(`2026-11-${String(i + 1).padStart(2, "0")}`, ["abdos", "fessiers"]);
    const card = buildPlayerCard(b.input());
    expect(card.stats.abdos.value).toBe(50);
    expect(card.stats.abdos.locked).toBe(true);
    expect(card.stats.jambes.value).toBe(50);
    expect(card.nextUps.find((n) => n.group === "abdos")?.kind).toBe("unmeasured");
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
    const card = buildPlayerCard(b.input());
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
    expect(card.stalled).toMatchObject({
      exerciseName: "Tirage vertical",
      count: 4,
      best: { weight: 70, reps: 10 },
      target: { weight: 70, reps: 11 },
    });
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
    expect(card.stats.jambes.value).toBe(42); // 10 points : 4 (40→41) + 5 (41→42)
    expect(card.stats.abdos.value).toBe(42);
  });
});
