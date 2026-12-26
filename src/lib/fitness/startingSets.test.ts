import { describe, expect, it } from "vitest";
import type { SourceWorkout } from "@/lib/fitness/doneSession";
import { heldFor } from "@/lib/fitness/timedSets";
import {
  indexExerciseHistory,
  livingTemplateExercise,
  pastPerformances,
  startingSets,
  type TemplateExerciseLike,
} from "./startingSets";

type Row = [reps: number, weight: number | null];

let sequence = 0;
/** Une séance terminée : `{ "Exercice": [[reps, charge], …] }`. */
function session(
  date: string,
  name: string,
  exercises: Record<string, Row[]>,
  overrides: Partial<SourceWorkout> = {},
): SourceWorkout {
  sequence += 1;
  return {
    id: `w-${sequence}`,
    name,
    date,
    status: "completed",
    discipline: "muscu",
    created_at: `${date}T08:00:00Z`,
    exercises: Object.entries(exercises).map(([exercise, rows], position) => ({
      name: exercise,
      position,
      exercise_sets: rows.map(([reps, weight], index) => ({
        set_number: index + 1,
        reps,
        weight,
        completed: true,
      })),
    })),
    ...overrides,
  };
}

const template = (
  name: string,
  [sets, reps, weight]: [number | null, number | null, number | null],
  created_at = "2026-12-05T20:20:39Z",
): TemplateExerciseLike => ({
  name,
  default_sets: sets,
  default_reps: reps,
  default_weight: weight,
  created_at,
});

const start = (
  exercise: TemplateExerciseLike,
  sessionName: string,
  workouts: readonly SourceWorkout[],
) =>
  startingSets({
    exercise,
    template: exercise,
    sessionName,
    history: indexExerciseHistory(workouts),
  });

const sets = (count: number, reps: number | null, weight: number | null) =>
  Array.from({ length: count }, () => ({ reps, weight }));

describe("startingSets — la dernière fois, jamais le modèle figé", () => {
  it("reprend 80 kg faits jeudi, pas les 75 kg du modèle (défaut mesuré le 25/12/2026)", () => {
    const workouts = [
      session("2026-12-14", "Dos + Avant-bras", {
        "Tirage horizontal": [
          [10, 75],
          [10, 75],
          [10, 75],
        ],
      }),
      session("2026-12-24", "Dos + Avant-bras", {
        "Tirage horizontal": [
          [10, 80],
          [10, 80],
          [10, 80],
        ],
      }),
    ];
    expect(start(template("Tirage horizontal", [3, 10, 75]), "Dos + Avant-bras", workouts)).toEqual(
      sets(3, 10, 80),
    );
  });

  it("prend la charge dans une séance d'un AUTRE nom si elle est plus récente", () => {
    const workouts = [
      session("2026-12-14", "Dos + Avant-bras", {
        "Tirage horizontal": [
          [10, 75],
          [10, 75],
        ],
      }),
      session("2026-12-17", "Dos", {
        "Tirage horizontal": [
          [10, 80],
          [10, 80],
          [10, 80],
          [10, 80],
        ],
      }),
    ];
    // Deux séries (celles de CETTE séance), à la charge du 17.
    expect(start(template("Tirage horizontal", [3, 10, 75]), "Dos + Avant-bras", workouts)).toEqual(
      sets(2, 10, 80),
    );
  });

  it("trois séries d'épaule faites valent mieux que la seule série du modèle", () => {
    const workouts = [
      session("2026-12-22", "Épaule", {
        "Shoulder press": [
          [10, 60],
          [10, 60],
          [10, 60],
        ],
      }),
    ];
    expect(
      start(template("Shoulder press", [1, 10, 60], "2026-07-23T15:32:30Z"), "Épaule", workouts),
    ).toEqual(sets(3, 10, 60));
  });

  it("un exercice sauté la dernière fois revient avec sa séance d'avant", () => {
    const workouts = [
      session("2026-12-14", "Dos + Avant-bras", {
        "Curl inversé": [
          [12, 10],
          [12, 10],
          [12, 10],
        ],
      }),
      session("2026-12-24", "Dos + Avant-bras", { "Tirage horizontal": [[10, 80]] }),
    ];
    expect(start(template("Curl inversé", [3, 12, 10]), "Dos + Avant-bras", workouts)).toEqual(
      sets(3, 12, 10),
    );
  });

  it("garde chaque série : charges et répétitions différentes d'une série à l'autre", () => {
    const workouts = [
      session("2026-12-23", "Pectoraux", {
        "Chest incliné": [
          [12, 55],
          [10, 60],
          [8, 65],
        ],
      }),
    ];
    expect(start(template("Chest incliné", [3, 10, 60]), "Pectoraux", workouts)).toEqual([
      { reps: 12, weight: 55 },
      { reps: 10, weight: 60 },
      { reps: 8, weight: 65 },
    ]);
  });

  it("une baisse faite la dernière fois reste la référence : rien n'est tiré vers le haut", () => {
    const workouts = [
      session("2026-12-10", "Pectoraux", { "Chest press": [[10, 70]] }),
      session("2026-12-16", "Pectoraux", { "Chest press": [[10, 60]] }),
    ];
    expect(start(template("Chest press", [1, 10, 70]), "Pectoraux", workouts)).toEqual(
      sets(1, 10, 60),
    );
  });
});

describe("startingSets — une charge pas notée n'est pas une charge nulle", () => {
  const wrist = {
    "Curl poignet": [
      [15, null],
      [15, null],
      [15, null],
    ] as Row[],
  };

  it("exercice déjà chargé : la dernière charge connue revient (cas réel des 23 et 24/12)", () => {
    const workouts = [
      session("2026-12-14", "Dos + Avant-bras", {
        "Curl poignet": [
          [15, 10],
          [15, 10],
        ],
      }),
      session("2026-12-23", "Pectoraux", wrist),
      session("2026-12-24", "Dos + Avant-bras", wrist),
    ];
    expect(start(template("Curl poignet", [3, 15, null]), "Dos + Avant-bras", workouts)).toEqual(
      sets(3, 15, 10),
    );
    expect(
      pastPerformances(indexExerciseHistory(workouts), { name: "Curl poignet" })[0].sets,
    ).toEqual(sets(3, 15, null));
  });

  it("jamais chargé, ni en séance ni dans le modèle : au poids du corps", () => {
    const workouts = [
      session("2026-12-24", "Dos", {
        Traction: [
          [10, null],
          [10, null],
        ],
      }),
    ];
    expect(start(template("Traction", [2, 10, null]), "Dos", workouts)).toEqual(sets(2, 10, 0));
  });

  it("jamais noté en séance, mais réglé dans le modèle : la charge du modèle", () => {
    const workouts = [session("2026-12-24", "Dos + Avant-bras", wrist)];
    expect(start(template("Curl poignet", [3, 15, 10]), "Dos + Avant-bras", workouts)).toEqual(
      sets(3, 15, 10),
    );
  });
});

describe("startingSets — quand le modèle parle", () => {
  it("un modèle réglé APRÈS la dernière séance gagne, sur les séries comme sur la charge", () => {
    const workouts = [
      session("2026-12-20", "Dos", {
        "Face pull": [
          [10, 27.5],
          [10, 27.5],
        ],
      }),
    ];
    const edited = template("Face pull", [4, 12, 30], "2026-12-21T10:20:54Z");
    expect(start(edited, "Dos", workouts)).toEqual(sets(4, 12, 30));
  });

  it("un modèle réglé juste AVANT la séance ne gagne pas sur ce qui a été fait ensuite", () => {
    const workouts = [
      session(
        "2026-12-21",
        "Dos",
        { "Face pull": [[10, 32.5]] },
        { created_at: "2026-12-21T10:21:10Z" },
      ),
    ];
    const edited = template("Face pull", [3, 10, 30], "2026-12-21T10:20:54Z");
    expect(start(edited, "Dos", workouts)).toEqual(sets(1, 10, 32.5));
  });

  it("séance jamais faite sous ce nom : séries du modèle, charge de la dernière fois", () => {
    const workouts = [
      session("2026-12-24", "Dos", {
        "Tirage vertical": [
          [10, 70],
          [10, 70],
        ],
      }),
    ];
    expect(
      start(
        template("Tirage vertical", [4, 8, 60], "2026-12-08T22:44:17Z"),
        "J1 – Tirage",
        workouts,
      ),
    ).toEqual(sets(4, 10, 70));
  });

  it("aucun historique : les valeurs du modèle, telles quelles", () => {
    expect(start(template("Hack squat", [4, 10, 100]), "Jambes", [])).toEqual(sets(4, 10, 100));
  });

  it("un modèle sans valeurs et sans historique donne une série vide, jamais une charge inventée", () => {
    expect(start(template("Hack squat", [null, null, null]), "Jambes", [])).toEqual(
      sets(1, null, null),
    );
  });
});

describe("startingSets — cas limites", () => {
  it("au poids du corps : 0, pas « inconnu »", () => {
    const workouts = [
      session("2026-12-24", "Dos", {
        Tractions: [
          [10, null],
          [9, null],
        ],
      }),
    ];
    expect(start(template("Tractions", [2, 10, null]), "Dos", workouts)).toEqual([
      { reps: 10, weight: 0 },
      { reps: 9, weight: 0 },
    ]);
  });

  it("ignore une séance en cours, un cours encadré et une série non cochée", () => {
    const open = session("2026-12-25", "Dos", { "Face pull": [[10, 99]] }, { status: "active" });
    const course = session(
      "2026-12-25",
      "Dos",
      { "Face pull": [[10, 98]] },
      { discipline: "guided" },
    );
    const done = session("2026-12-24", "Dos", { "Face pull": [[10, 27.5]] });
    const [exercise] = done.exercises ?? [];
    const partly = {
      ...done,
      exercises: [
        {
          ...exercise,
          exercise_sets: [
            { set_number: 1, reps: 10, weight: 27.5, completed: true },
            { set_number: 2, reps: 10, weight: 50, completed: false },
          ],
        },
      ],
    };
    expect(start(template("Face pull", [3, 10, 20]), "Dos", [open, course, partly])).toEqual(
      sets(1, 10, 27.5),
    );
  });

  it("retrouve par le nom un exercice de modèle sans référence", () => {
    const workout = session("2026-12-22", "Épaule", { "Élévation frontale épaule": [[10, 6.8]] });
    const withReference = {
      ...workout,
      exercises: (workout.exercises ?? []).map((e) => ({ ...e, exercise_reference_id: "ref-1" })),
    };
    expect(
      start(template("elevation frontale epaule", [1, 10, 5]), "Épaule", [withReference]),
    ).toEqual(sets(1, 10, 6.8));
  });

  it("deux lignes du même exercice dans une séance s'additionnent", () => {
    const workout = session("2026-12-22", "Bras", { Curl: [[10, 15]] });
    const split = {
      ...workout,
      exercises: [...(workout.exercises ?? []), ...(workout.exercises ?? [])],
    };
    expect(start(template("Curl", [1, 10, 10]), "Bras", [split])).toEqual(sets(2, 10, 15));
  });

  it("exercice ajouté en cours de séance : la dernière fois, sinon rien", () => {
    const history = indexExerciseHistory([
      session("2026-12-24", "Dos", {
        "Pull over": [
          [10, 37.5],
          [10, 37.5],
        ],
      }),
    ]);
    const add = (name: string) =>
      startingSets({ exercise: { name }, sessionName: "Séance libre", history });
    expect(add("Pull over")).toEqual(sets(2, 10, 37.5));
    expect(add("Jamais fait")).toEqual([]);
  });
});

describe("livingTemplateExercise — le modèle montre ce qui démarrera", () => {
  it("met à jour séries, répétitions et charge affichées, et garde le reste", () => {
    const history = indexExerciseHistory([
      session("2026-12-23", "Pectoraux", {
        "Chest incliné": [
          [12, 55],
          [8, 65],
          [10, 65],
        ],
      }),
    ]);
    const living = livingTemplateExercise(
      { ...template("Chest incliné", [2, 10, 60]), notes: "Banc à 30°" },
      "Pectoraux",
      history,
    );
    expect(living).toMatchObject({
      default_sets: 3,
      default_reps: 10,
      default_weight: 65,
      notes: "Banc à 30°",
    });
    expect(living.planned_sets).toHaveLength(3);
  });

  it("sans historique, le modèle reste tel quel", () => {
    const row = template("Hack squat", [4, 10, 100]);
    expect(livingTemplateExercise(row, "Jambes", indexExerciseHistory([]))).toMatchObject(row);
  });

  it("retrouve l'identité de l'exercice dans l'historique : rien à demander au serveur", () => {
    const [workout] = [session("2026-12-24", "Dos", { "Face pull": [[10, 27.5]] })];
    workout.exercises![0].exercise_reference_id = "ref-face-pull";
    const history = indexExerciseHistory([workout]);
    const living = livingTemplateExercise(template("Face pull", [2, 10, 25]), "Dos", history);
    expect(living.exercise_reference_id).toBe("ref-face-pull");
    const unknown = livingTemplateExercise(template("Hack squat", [3, 10, 100]), "Dos", history);
    expect(unknown.exercise_reference_id).toBeNull();
  });
});

describe("un exercice au temps", () => {
  const carry = session("2026-12-26", "Samedi", {
    "Farmer’s Carry": [
      [1, 24],
      [1, 24],
    ],
  });
  for (const set of carry.exercises![0].exercise_sets!) Object.assign(set, heldFor(60));
  const minute = { ...heldFor(60), weight: 24 };

  it("repart du temps de la dernière fois", () => {
    const planned = template("Farmer’s Carry", [2, 10, 25]);
    expect(start(planned, "Samedi", [carry])).toStrictEqual([minute, minute]);
    expect(livingTemplateExercise(planned, "Samedi", indexExerciseHistory([carry]))).toMatchObject({
      default_reps: 1,
      default_weight: 24,
      default_duration_seconds: 60,
    });
  });

  it("réglé depuis dans le modèle : son temps, ou ses répétitions", () => {
    const later = "2026-12-27T08:00:00Z";
    const timed = {
      ...template("Farmer’s Carry", [2, 1, 24], later),
      default_duration_seconds: 75,
    };
    const reps = template("Farmer’s Carry", [2, 12, 24], later);
    const longer = { ...heldFor(75), weight: 24 };
    expect(start(timed, "Samedi", [carry])).toStrictEqual([longer, longer]);
    expect(start(reps, "Samedi", [carry])).toStrictEqual(sets(2, 12, 24));
  });
});
