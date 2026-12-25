// Rapport hebdomadaire : chiffres de la semaine (séances, nutrition, corps), note sur 100 et analyse
// rédigée par l'IA — ou par un texte type si elle ne répond pas. Enregistré dans `weekly_reports`.
import { postGemini, toolArguments } from "../_shared/ai.ts";
import { requireUser, serve, UserError } from "../_shared/edge.ts";

interface ExerciseRow {
  name: string | null;
  sets: number | null;
  reps: number | null;
  weight: number | null;
  exercise_sets: Array<{ reps: number | null; weight: number | null }> | null;
}
interface WorkoutRow {
  duration_minutes: number | null;
  exercises: ExerciseRow[] | null;
}
interface Macros {
  calories: number | null;
  proteins: number | null;
  carbs: number | null;
  fats: number | null;
}
type BodyRow = Record<string, number | null>;

const MEASUREMENTS = [
  "chest",
  "waist",
  "hips",
  "left_arm",
  "right_arm",
  "left_thigh",
  "right_thigh",
];

const sum = <T>(items: readonly T[], value: (item: T) => number | null | undefined): number =>
  items.reduce((total, item) => total + (value(item) ?? 0), 0);

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Lundi et dimanche de la semaine demandée, ou de la semaine en cours. */
function weekBounds(start: unknown): { weekStart: string; weekEnd: string } {
  let monday: Date;
  if (typeof start === "string" && start) {
    monday = new Date(`${start}T00:00:00Z`);
  } else {
    monday = new Date();
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  }
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  return {
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  };
}

/** Tonnage d'un exercice : ses séries détaillées, sinon les totaux des anciennes séances. */
function exerciseVolume({ exercise_sets, sets, reps, weight }: ExerciseRow): number {
  if (exercise_sets?.length) {
    return sum(exercise_sets, (s) => {
      const volume = Math.max(0, Number(s.reps)) * Math.max(0, Number(s.weight));
      return Number.isFinite(volume) ? volume : 0;
    });
  }
  return Math.max(0, sets ?? 0) * Math.max(0, reps ?? 0) * Math.max(0, weight ?? 0);
}

function fitnessMetrics(workouts: WorkoutRow[]) {
  const exercises = workouts.flatMap((w) => w.exercises ?? []);
  const byName = new Map<string, { sets: number; reps: number; count: number }>();
  for (const ex of exercises) {
    const name = ex.name ?? "Inconnu";
    const total = byName.get(name) ?? { sets: 0, reps: 0, count: 0 };
    const detailed = ex.exercise_sets ?? [];
    total.sets += detailed.length || (ex.sets ?? 0);
    total.reps += detailed.length
      ? Math.round(sum(detailed, (s) => Number(s.reps) || 0) / detailed.length)
      : (ex.reps ?? 0);
    total.count += 1;
    byName.set(name, total);
  }
  return {
    sessions: workouts.length,
    minutes: sum(workouts, (w) => w.duration_minutes),
    volume: sum(exercises, exerciseVolume),
    topExercises: [...byName]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 5)
      .map(([name, t]) => ({ name, sets: t.sets, reps: Math.round(t.reps / t.count) })),
  };
}

function nutritionMetrics(logs: Array<Macros & { date: string }>, goals: Macros | null) {
  const byDay = new Map<string, Record<keyof Macros, number>>();
  for (const log of logs) {
    const day = byDay.get(log.date) ?? { calories: 0, proteins: 0, carbs: 0, fats: 0 };
    for (const key of Object.keys(day) as Array<keyof Macros>) day[key] += log[key] ?? 0;
    byDay.set(log.date, day);
  }
  const days = [...byDay.values()];
  const average = (key: keyof Macros) =>
    days.length ? Math.round(sum(days, (d) => d[key]) / days.length) : 0;
  const percent = (value: number, goal: number) =>
    goal > 0 ? Math.round((value / goal) * 100) : 0;

  const calories = average("calories");
  const proteins = average("proteins");
  const goalCalories = goals?.calories ?? 2000;
  const goalProteins = goals?.proteins ?? 150;
  const caloriesPct = percent(calories, goalCalories);
  const proteinsPct = percent(proteins, goalProteins);
  const datesByCalories = [...byDay]
    .sort((a, b) => b[1].calories - a[1].calories)
    .map(([date]) => date);
  return {
    calories,
    proteins,
    carbs: average("carbs"),
    fats: average("fats"),
    goalCalories,
    goalProteins,
    caloriesPct,
    proteinsPct,
    goalsPct: Math.round((caloriesPct + proteinsPct) / 2),
    bestDays: datesByCalories.slice(0, 2),
    worstDays: datesByCalories.slice(-2),
  };
}

function bodyMetrics(entries: BodyRow[]) {
  const first = entries[0] ?? {};
  const last = entries[entries.length - 1] ?? {};
  const change = (field: string): number | null =>
    first[field] != null && last[field] != null ? round2(last[field] - first[field]) : null;

  const delta = change("weight");
  let progress = "Aucune donnée de poids cette semaine";
  if (delta === 0) progress = "Poids stable cette semaine";
  else if (delta !== null) {
    progress = `${delta < 0 ? "Perte" : "Prise"} de ${Math.abs(delta)} kg cette semaine`;
  }
  return {
    weight_start: first.weight ?? null,
    weight_end: last.weight ?? null,
    weight_delta: delta,
    measurements_evolution: Object.fromEntries(
      MEASUREMENTS.map((field) => [field, change(field)]).filter(([, value]) => value !== null),
    ),
    physical_progress_estimate: progress,
  };
}

type Fitness = ReturnType<typeof fitnessMetrics>;
type Nutrition = ReturnType<typeof nutritionMetrics>;

/** Note de la semaine sur 100 : 35 pour la fréquence, 40 pour la nutrition, 25 pour l'engagement. */
function weekScore({ sessions, volume }: Fitness, nutrition: Nutrition) {
  const calorieProximity =
    nutrition.goalCalories > 0 ? Math.max(0, 100 - Math.abs(100 - nutrition.caloriesPct)) : 0;
  const frequence = Math.min(sessions / 4, 1) * 35;
  const alimentation =
    ((calorieProximity * 0.4 + Math.min(nutrition.proteinsPct, 100) * 0.6) / 100) * 40;
  const engagement = volume > 0 ? 25 : sessions > 0 ? 12 : 0;

  const score = Math.max(0, Math.min(100, Math.round(frequence + alimentation + engagement)));
  const grade = score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "E";
  return {
    score,
    grade,
    breakdown: {
      frequence: Math.round(frequence),
      nutrition: Math.round(alimentation),
      engagement,
    },
  };
}

interface Analysis {
  strengths: string[];
  weaknesses: string[];
  risks: string[];
  recommendations: string[];
}

const strings = (description: string) => ({
  type: "array",
  items: { type: "string" },
  description,
});

const ANALYSIS_TOOL = {
  type: "function",
  function: {
    name: "save_analysis",
    description: "Sauvegarder l'analyse hebdomadaire structurée",
    parameters: {
      type: "object",
      properties: {
        strengths: strings("3 points forts de la semaine"),
        weaknesses: strings("3 axes d'amélioration"),
        risks: strings("Risques détectés (surmenage, carences, etc.)"),
        recommendations: strings("3 à 5 recommandations pour la semaine suivante"),
      },
      required: ["strengths", "weaknesses", "risks", "recommendations"],
      additionalProperties: false,
    },
  },
};

/** Analyse par l'IA ; `null` si elle ne répond pas (le rapport se fait alors sans elle). */
async function aiAnalysis(prompt: string): Promise<Analysis | null> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return null;
  try {
    for (const model of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
      for (const retryAfterMs of [700, 1400, null]) {
        const res = await postGemini(apiKey, {
          model,
          messages: [{ role: "user", content: prompt }],
          tool: ANALYSIS_TOOL,
          timeoutMs: 30_000,
        });
        if (res.ok) {
          const analysis = toolArguments((await res.json())?.choices?.[0]?.message ?? {});
          if (analysis) return analysis as unknown as Analysis;
          break; // réponse sans analyse : modèle suivant
        }
        const detail = (await res.text()).slice(0, 300);
        if (res.status !== 503 && res.status !== 429) {
          console.error("[generate-weekly-report] AI error:", res.status, detail);
          return null;
        }
        // Surcharge ou quota : on réessaie un peu plus tard, puis avec le modèle suivant.
        if (retryAfterMs === null) break;
        await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
      }
    }
  } catch (e) {
    console.error("[generate-weekly-report] AI error:", e);
  }
  return null;
}

function defaultAnalysis({ sessions, volume }: Fitness, nutrition: Nutrition): Analysis {
  const { calories, proteins, goalCalories, goalProteins } = nutrition;
  const enoughSessions = sessions >= 3;
  const enoughProteins = proteins >= goalProteins * 0.8;
  return {
    strengths: [
      enoughSessions
        ? `${sessions} séances réalisées — bonne régularité`
        : "Activité physique maintenue cette semaine",
      enoughProteins ? "Apports protéiques corrects" : "Effort de suivi nutritionnel noté",
      volume > 0
        ? `Volume d'entraînement: ${Math.round(volume)} kg au total`
        : "Présence à l'entraînement",
    ],
    weaknesses: [
      enoughSessions
        ? "Certains groupes musculaires peuvent être négligés"
        : "Fréquence d'entraînement insuffisante (objectif: 3+ séances/semaine)",
      calories < goalCalories * 0.8
        ? "Apports caloriques en dessous de l'objectif"
        : "Nutrition encore perfectible",
      "Suivi de la récupération et du sommeil à améliorer",
    ],
    risks: [
      sessions > 6 && "Risque de surmenage — prévoir au moins un jour de repos complet",
      proteins < goalProteins * 0.6 &&
        "Apports protéiques insuffisants pour une bonne récupération musculaire",
    ].filter((risk) => risk !== false),
    recommendations: [
      enoughSessions
        ? "Maintenir la fréquence d'entraînement actuelle"
        : "Viser 3 à 4 séances d'entraînement la semaine prochaine",
      "Prioriser les exercices polyarticulaires (squat, développé couché, soulevé de terre)",
      enoughProteins
        ? "Maintenir les apports protéiques actuels"
        : `Augmenter les protéines à ${goalProteins}g/jour`,
      "Optimiser le sommeil pour maximiser la récupération musculaire",
    ],
  };
}

serve("generate-weekly-report", { crash: "Erreur interne" }, async (req) => {
  const { supa, userId } = await requireUser(req);
  const body = await req.json().catch(() => null);
  const { weekStart, weekEnd } = weekBounds(body?.week_start);

  const ofWeek = (table: string, columns: string) =>
    supa
      .from(table)
      .select(columns)
      .eq("user_id", userId)
      .gte("date", weekStart)
      .lte("date", weekEnd);
  const [workouts, logs, measurements, goals] = await Promise.all([
    ofWeek(
      "workouts",
      "id, name, date, duration_minutes, exercises(name, sets, reps, weight, exercise_sets(reps, weight))",
    ).returns<WorkoutRow[]>(),
    ofWeek("nutrition", "date, calories, proteins, carbs, fats").returns<
      Array<Macros & { date: string }>
    >(),
    ofWeek("body_tracking", `date, weight, body_fat, muscle_mass, ${MEASUREMENTS.join(", ")}`)
      .order("date", { ascending: true })
      .returns<BodyRow[]>(),
    supa
      .from("nutrition_goals")
      .select("calories, proteins, carbs, fats")
      .eq("user_id", userId)
      .maybeSingle<Macros>(),
  ]);

  const fitness = fitnessMetrics(workouts.data ?? []);
  const nutrition = nutritionMetrics(logs.data ?? [], goals.data);
  const bodyData = bodyMetrics(measurements.data ?? []);
  const { score, grade, breakdown } = weekScore(fitness, nutrition);
  const { sessions, minutes, topExercises } = fitness;
  const volume = Math.round(fitness.volume);
  const exerciseNames = topExercises.map((e) => e.name);

  const analysis =
    sessions + (logs.data?.length ?? 0) > 0
      ? await aiAnalysis(`Analyse ces données fitness hebdomadaires et génère une analyse en FRANÇAIS.
- Séances d'entraînement: ${sessions}, durée totale: ${minutes} min
- Volume total: ${volume} kg
- Exercices principaux: ${exerciseNames.join(", ") || "aucun"}
- Calories moyennes/jour: ${nutrition.calories} (objectif: ${nutrition.goalCalories})
- Protéines moyennes/jour: ${nutrition.proteins}g (objectif: ${nutrition.goalProteins}g)
- Respect des objectifs nutritionnels: ${nutrition.goalsPct}%
- Évolution du poids: ${bodyData.physical_progress_estimate}
- Note globale de la semaine: ${score}/100 (grade ${grade})`)
      : null;

  const averages = {
    avg_calories: nutrition.calories,
    avg_proteins: nutrition.proteins,
    goals_respect_pct: nutrition.goalsPct,
  };
  const { data: report, error } = await supa
    .from("weekly_reports")
    .upsert(
      {
        user_id: userId,
        week_start: weekStart,
        week_end: weekEnd,
        summary: {
          ...averages,
          sessions_count: sessions,
          total_training_time: minutes,
          weekly_frequency: sessions,
          current_weight: bodyData.weight_end,
          weight_evolution: bodyData.weight_delta,
          week_score: score,
          week_grade: grade,
          score_breakdown: breakdown,
        },
        fitness_data: {
          top_exercises: topExercises,
          total_volume: volume,
          charge_progression: [],
          personal_records: [],
          recovery_analysis: `${sessions} séance${sessions !== 1 ? "s" : ""} cette semaine`,
          most_worked_muscles: exerciseNames.slice(0, 3),
          neglected_muscles: [],
        },
        nutrition_data: {
          ...averages,
          avg_carbs: nutrition.carbs,
          avg_fats: nutrition.fats,
          best_days: nutrition.bestDays,
          worst_days: nutrition.worstDays,
        },
        body_data: bodyData,
        ai_analysis: analysis?.strengths?.length ? analysis : defaultAnalysis(fitness, nutrition),
        status: "ready",
      },
      { onConflict: "user_id,week_start" },
    )
    .select()
    .single();
  if (error) throw new UserError("Erreur lors de la sauvegarde du rapport", 500, error);
  return report;
});
