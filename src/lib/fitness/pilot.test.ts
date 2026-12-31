import { describe, expect, it } from "vitest";
import type { PerformedSet } from "@/lib/fitness/performedSets";
import { heldFor } from "@/lib/fitness/timedSets";
import {
  coachLine,
  describeLoad,
  describeSet,
  describeSets,
  lastDoneStep,
  nextStep,
  proposedSets,
  proposedValues,
  repChoices,
  sessionProgress,
  setChange,
  setProfile,
  stepReps,
  stepWeight,
  whenLabel,
} from "./pilot";

type Row = { reps?: number | null; weight?: number | null; done?: boolean };

const exercise = (id: string, rows: Row[]) => ({
  id,
  name: id,
  exercise_sets: rows.map((row, index) => ({
    id: `${id}-${index + 1}`,
    set_number: index + 1,
    reps: row.reps === undefined ? 10 : row.reps,
    weight: row.weight === undefined ? 80 : row.weight,
    completed: row.done ?? false,
  })),
});
/** La dernière séance de l'exercice. */
const done24 = (sets: PerformedSet[]) => ({
  workoutId: "w",
  sessionName: "Dos",
  date: "2026-12-24",
  createdAt: null,
  exerciseReferenceId: null,
  sets,
});
const done = { done: true };
const todo = {};
const times = (count: number, reps: number, weight: number | null): PerformedSet[] =>
  Array.from({ length: count }, () => ({ reps, weight }));

describe("nextStep — la série suivante", () => {
  it("commence au premier exercice, puis enchaîne ses séries", () => {
    expect(nextStep([exercise("a", [todo, todo]), exercise("b", [todo])])?.set.id).toBe("a-1");
    expect(nextStep([exercise("a", [done, todo]), exercise("b", [todo])], "a")?.set.id).toBe("a-2");
  });

  it("passe à l'exercice suivant quand le précédent est fini", () => {
    const step = nextStep([exercise("a", [done]), exercise("b", [todo, todo])], "a");
    expect(step).toMatchObject({ exerciseIndex: 1, setIndex: 0 });
  });

  it("machine occupée : l'exercice choisi d'abord, le sauté revient à la fin", () => {
    const session = [exercise("a", [done]), exercise("b", [todo]), exercise("c", [todo])];
    expect(nextStep(session, "c")?.set.id).toBe("c-1");
    const after = [exercise("a", [done]), exercise("b", [todo]), exercise("c", [done])];
    expect(nextStep(after, "c")?.set.id).toBe("b-1");
  });

  it("après un rechargement, reprend l'exercice commencé", () => {
    const session = [exercise("a", [todo]), exercise("b", [done, todo]), exercise("c", [todo])];
    expect(nextStep(session)?.set.id).toBe("b-2");
  });

  it("suit le numéro de série, pas l'ordre reçu, et ignore un exercice sans série", () => {
    const shuffled = exercise("a", [done, todo, todo]);
    shuffled.exercise_sets.reverse();
    expect(nextStep([exercise("vide", []), shuffled])?.set.id).toBe("a-2");
  });

  it("tout validé : plus rien à faire", () => {
    expect(nextStep([exercise("a", [done]), exercise("b", [done])], "b")).toBeNull();
    expect(nextStep([])).toBeNull();
  });
});

describe("lastDoneStep et sessionProgress", () => {
  it("retrouve la série dont le repos est en cours", () => {
    expect(lastDoneStep([exercise("a", [done, done, todo])], "a")?.set.id).toBe("a-2");
    expect(lastDoneStep([exercise("a", [todo])], "a")).toBeNull();
    expect(lastDoneStep([exercise("a", [done])], "ailleurs")).toBeNull();
  });

  it("compte les séries de toute la séance", () => {
    expect(sessionProgress([exercise("a", [done, todo]), exercise("b", [done])])).toEqual({
      done: 2,
      total: 3,
    });
  });
});

describe("proposedValues — ce qui est proposé", () => {
  const propose = (rows: Row[], last: PerformedSet[]) =>
    proposedValues(nextStep([exercise("a", rows)])!, last.length > 0 ? [done24(last)] : []);

  it("les valeurs préparées", () => {
    expect(propose([todo, todo], times(3, 10, 80))).toEqual({ reps: 10, weight: 80 });
  });

  it("la charge suit quand elle vient de changer", () => {
    expect(propose([{ ...done, weight: 82.5 }, todo], times(3, 10, 80))).toEqual({
      reps: 10,
      weight: 82.5,
    });
  });

  it("une pyramide reste une pyramide", () => {
    const pyramid = [
      { reps: 12, weight: 60 },
      { reps: 10, weight: 70 },
    ];
    expect(propose([{ ...done, weight: 62.5 }, { weight: 70 }], pyramid)).toEqual({
      reps: 10,
      weight: 70,
    });
  });

  it("une série vide reprend celle qu'on vient de faire", () => {
    expect(
      propose(
        [
          { ...done, weight: 40, reps: 12 },
          { weight: null, reps: null },
        ],
        [],
      ),
    ).toEqual({
      reps: 12,
      weight: 40,
    });
  });

  it("une charge pas notée reprend la dernière connue, le poids du corps reste à 0", () => {
    expect(propose([{ weight: null }], times(2, 10, 0))).toEqual({ reps: 10, weight: 0 });
    const step = nextStep([exercise("a", [{ weight: null, reps: 15 }])])!;
    expect(proposedValues(step, [done24(times(3, 15, null)), done24(times(3, 15, 10))])).toEqual({
      reps: 15,
      weight: 10,
    });
  });
});

describe("proposedSets — toutes les séries d'un coup d'œil", () => {
  it("la charge changée sur la première série suit sur toutes les suivantes", () => {
    const rows = [{ weight: 85, reps: 8, done: true }, { weight: 80 }, { weight: 80 }];
    const past = [done24([{ reps: 10, weight: 80 }])];
    expect(proposedSets(exercise("Tirage", rows), past)).toEqual([
      { reps: 8, weight: 85 },
      { reps: 10, weight: 85 },
      { reps: 10, weight: 85 },
    ]);
  });

  it("une pyramide reste une pyramide, et ce qui est fait ne bouge pas", () => {
    const rows = [{ weight: 60, done: true }, { weight: 70 }, { weight: 80 }];
    const past = [done24([60, 70, 80].map((weight) => ({ reps: 10, weight })))];
    expect(proposedSets(exercise("Tirage", rows), past).map(({ weight }) => weight)).toEqual([
      60, 70, 80,
    ]);
  });
});

describe("setChange — n'écrire que ce qui change", () => {
  it("rien, la charge, l'effort, ou l'unité", () => {
    const set = { reps: 10, weight: 80 };
    expect(setChange(set, set)).toEqual({});
    expect(setChange(set, { reps: 10, weight: 82.5 })).toEqual({ weight: 82.5 });
    expect(setChange(set, { reps: 11, weight: 80 })).toEqual({ reps: 11 });
    expect(setChange(set, { ...heldFor(45), weight: 80 })).toEqual({
      reps: 1,
      duration_seconds: 45,
    });
  });
});

describe("réglages", () => {
  it("la charge avance de 2,5 kg et ne passe jamais sous zéro", () => {
    expect(stepWeight(80, 1)).toBe(82.5);
    expect(stepWeight(6.8, 1)).toBe(9.3);
    expect(stepWeight(null, 1)).toBe(2.5);
    expect(stepWeight(1, -1)).toBe(0);
  });

  it("au moins une répétition", () => {
    expect(stepReps(10, 1)).toBe(11);
    expect(stepReps(1, -1)).toBe(1);
    expect(stepReps(null, 1)).toBe(1);
  });

  it("propose une rep de moins, le prévu, une et deux de plus", () => {
    expect(repChoices(10)).toEqual([9, 10, 11, 12]);
    expect(repChoices(1)).toEqual([1, 2, 3, 4]);
  });
});

describe("coachLine — un seul objectif, tiré de l'historique", () => {
  const line = (draft: PerformedSet, past: PerformedSet[][], today: PerformedSet[] = []) =>
    coachLine({ draft, past: past.map((sets) => ({ sets })), today });
  const same = (count: number, reps: number, weight: number | null) =>
    Array.from({ length: count }, () => times(3, reps, weight));

  it("dit le plateau tel qu'il est, et le plus petit pas", () => {
    expect(line({ reps: 10, weight: 70 }, same(17, 10, 70))).toEqual({
      text: "17 séances à 70 × 10. Vise 11.",
      tone: "goal",
    });
    expect(line({ reps: 10, weight: 27.5 }, same(3, 10, 27.5)).text).toBe(
      "3 séances à 27,5 × 10. Vise 11.",
    );
  });

  it("au poids du corps, parle en répétitions", () => {
    expect(line({ reps: 10, weight: 0 }, same(17, 10, 0)).text).toBe(
      "17 séances à 10 reps. Vise 11.",
    );
  });

  it("une séance sans charge notée ne compte pas : la précédente est la référence", () => {
    // 80 × 10 vaut 1067 points ; sans charge, 10 reps en vaudraient 100, et tout serait un record.
    const past = [times(3, 10, null), times(3, 10, 80)];
    expect(line({ reps: 10, weight: 80 }, past).text).toBe("Vise 11 reps pour faire mieux.");
  });

  it("ne compte que les séances d'affilée", () => {
    const past = [...same(2, 10, 80), ...same(5, 10, 75), ...same(4, 10, 80)];
    expect(line({ reps: 10, weight: 80 }, past).text).toBe("Vise 11 reps pour faire mieux.");
  });

  it("à une autre charge, donne le nombre de reps qui bat la dernière fois", () => {
    // 80 × 10 → 1067 points ; à 75 kg il en faut 13 (1075).
    expect(line({ reps: 10, weight: 75 }, same(5, 10, 80)).text).toBe(
      "Vise 13 reps pour faire mieux.",
    );
  });

  it("annonce une nouvelle marque, puis un record", () => {
    const past = [times(3, 10, 75), times(3, 10, 80)];
    expect(line({ reps: 11, weight: 75 }, past)).toEqual({
      text: "Nouvelle marque si tu la valides.",
      tone: "beaten",
    });
    expect(line({ reps: 11, weight: 80 }, past)).toEqual({
      text: "Record si tu la valides.",
      tone: "beaten",
    });
  });

  it("une fois la marque battue aujourd'hui, ne la redemande pas", () => {
    expect(line({ reps: 10, weight: 80 }, same(5, 10, 80), times(1, 11, 80))).toEqual({
      text: "Déjà mieux que la dernière fois.",
      tone: "beaten",
    });
  });

  it("première fois : aucune cible inventée", () => {
    expect(line({ reps: 10, weight: null }, []).text).toBe("Première fois. Trouve ta charge.");
    expect(line({ reps: 10, weight: 40 }, []).text).toBe("Première fois sur cet exercice.");
    expect(line({ reps: null, weight: null }, []).tone).toBe("hint");
  });

  it("charge trop légère pour rattraper en répétitions : le dire", () => {
    expect(line({ reps: 10, weight: 9.1 }, same(5, 10, 12.5)).text).toBe(
      "Ajoute du poids pour faire mieux.",
    );
  });
});

describe("libellés", () => {
  it("dit quand", () => {
    expect(whenLabel("2026-12-24", "2026-12-28")).toBe("Jeudi");
    expect(whenLabel("2026-12-27", "2026-12-28")).toBe("Hier");
    expect(whenLabel("2026-12-14", "2026-12-28")).toBe("Le 14 décembre");
    expect(whenLabel("2026-12-01", "2026-12-28", "short")).toBe("Le 1er déc.");
    expect(whenLabel("2026-12-28", "2026-12-28")).toBe("Plus tôt aujourd'hui");
  });

  it("dit une série, un groupe de séries, une charge", () => {
    expect(describeSet({ reps: 10, weight: 27.5 })).toBe("27,5 kg × 10");
    expect(describeSet({ reps: 10, weight: 0 })).toBe("10 au poids du corps");
    expect(describeSet({ reps: 15, weight: null })).toBe("15 reps");
    expect(describeSet({ reps: null, weight: 80 })).toBeNull();
    expect(describeSets(times(3, 10, 80))).toBe("3 × 10");
    expect(describeSets([{ reps: 12 }, { reps: 8 }])).toBe("2 × 8 à 12");
    expect(describeSets([{ reps: null }])).toBe("1 série");
    expect(describeLoad(times(3, 10, 80))).toBe("80 kg");
    expect(describeLoad([{ weight: 55 }, { weight: 65 }])).toBe("55 à 65 kg");
    expect(describeLoad([{ weight: 0 }, { weight: 0 }])).toBe("corps");
    expect(describeLoad([{ weight: null }])).toBeNull();
  });
});

describe("setProfile — la silhouette de la séance", () => {
  it("une barre par série, à l'échelle de la plus lourde, le corps compté pour son poids", () => {
    const profile = setProfile(
      [{ sets: times(2, 10, 80) }, { sets: times(1, 10, 0) }, { sets: times(1, 10, 5) }],
      72,
    );
    expect(profile).toEqual([[1, 1], [0.9], [0.16]]);
  });

  it("une charge pas notée est la barre la plus basse, pas le poids du corps", () => {
    expect(setProfile([{ sets: times(1, 10, 80) }, { sets: times(1, 15, null) }], 72)).toEqual([
      [1],
      [0.16],
    ]);
  });

  it("aucune charge connue : une silhouette plate, jamais une division par zéro", () => {
    expect(setProfile([{ sets: [{ weight: null }] }], 0)).toEqual([[0.16]]);
    expect(setProfile([], 73)).toEqual([]);
  });
});

describe("un exercice au temps", () => {
  const held = (count: number, seconds: number, weight: number | null): PerformedSet[] =>
    Array.from({ length: count }, () => ({ ...heldFor(seconds), weight }));
  const coach = (
    draft: PerformedSet,
    past: PerformedSet[][],
    today: PerformedSet[] = [],
    timed?: boolean,
  ) => coachLine({ draft, past: past.map((sets) => ({ sets })), today, timed }).text;

  it("se dit en minutes et en secondes", () => {
    expect(describeSet({ ...heldFor(60), weight: 24 })).toBe("24 kg × 1 min");
    expect(describeSet({ ...heldFor(45), weight: 0 })).toBe("45 s au poids du corps");
    expect(describeSet({ ...heldFor(45), weight: null })).toBe("45 s");
    expect(describeSets(held(3, 60, 24))).toBe("3 × 1 min");
    expect(describeSets([...held(1, 45, 20), ...held(1, 60, 20)])).toBe("2 × 45 s à 1 min");
  });

  it("vise cinq secondes de plus", () => {
    expect(coach(held(1, 60, 24)[0], [held(3, 60, 24)])).toBe("Vise 1 min 05 pour faire mieux.");
    const stuck = [held(3, 60, 24), held(3, 60, 24), held(3, 60, 24)];
    expect(coach(held(1, 60, 24)[0], stuck)).toBe("3 séances à 24 × 1 min. Vise 1 min 05.");
    expect(coach(held(1, 65, 24)[0], stuck)).toBe("Record si tu la valides.");
    // Plus lourd, il faut tenir un peu moins longtemps pour faire mieux.
    expect(coach(held(1, 40, 26)[0], [held(3, 60, 24)])).toBe("Vise 50 s pour faire mieux.");
  });

  it("ne compare jamais des secondes à des répétitions", () => {
    expect(coach(held(1, 60, 24)[0], [times(3, 10, 25)])).toBe("Première fois au temps.");
    expect(coach({ reps: 10, weight: 25 }, [held(3, 60, 24)])).toBe(
      "Première fois sur cet exercice.",
    );
    expect(coach({ reps: null, weight: 20 }, [], [], true)).toBe(
      "Démarre : le chrono compte pour toi.",
    );
  });

  it("passé au temps sur une série, il y reste sur les suivantes", () => {
    const chaise = exercise("chaise", [{ reps: 10, weight: 20, done: true }, { weight: 20 }]);
    Object.assign(chaise.exercise_sets[0], heldFor(45));
    const step = nextStep([chaise])!;
    expect(proposedValues(step, [])).toStrictEqual({ ...heldFor(45), weight: 20 });
  });
});
