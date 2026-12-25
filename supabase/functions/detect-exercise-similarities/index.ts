// Calcule des suggestions de similarité entre exercices Cortex existants
// (voir docs/architecture/exercises-dataset-integration.md §14). Job batch
// (auth CRON_SECRET/service role ou administrateur connecté, comme
// import-exercises-dataset) — jamais déclenché par un utilisateur final,
// jamais automatique dans son EFFET : il ne fait qu'alimenter
// `exercise_similarity_pairs` en status 'suggested', une liste que
// l'interface d'administration présente pour une décision manuelle. Aucune
// fusion n'est jamais appliquée ici.
//
// Réutilise `scoreExercisePair` (voir `_shared/exerciseDatasetMatching.ts`)
// — même moteur à 5 signaux que l'import dataset, aucune logique dupliquée.
import {
  scoreExercisePair,
  type ExistingExerciseForMatch,
} from "../_shared/exerciseDatasetMatching.ts";
import { requireAdminOrCron } from "../_shared/adminAuth.ts";
import { adminClient, readBody, serve } from "../_shared/edge.ts";

const DEFAULT_MIN_SCORE = 0.5;
const DISCIPLINE = "muscu";

serve("detect-exercise-similarities", {}, async (req) => {
  await requireAdminOrCron(req);

  const body = await readBody(req);
  const dryRun = body.dry_run !== false;
  const minScore = typeof body.min_score === "number" ? body.min_score : DEFAULT_MIN_SCORE;
  const supa = adminClient();

  const { data: rows, error: rowsErr } = await supa
    .from("exercise_reference")
    .select("id, name, category, aliases, config")
    .eq("discipline_id", DISCIPLINE)
    .eq("is_active", true);
  if (rowsErr) throw rowsErr;
  const exercises = (rows ?? []) as ExistingExerciseForMatch[];

  const pairs: Array<{
    exercise_id_a: string;
    exercise_id_b: string;
    score: number;
    reasons: string[];
  }> = [];
  for (let i = 0; i < exercises.length; i++) {
    for (let j = i + 1; j < exercises.length; j++) {
      const result = scoreExercisePair(exercises[i], exercises[j]);
      if (result.score >= minScore) {
        const [a, b] = [exercises[i].id, exercises[j].id].sort();
        pairs.push({
          exercise_id_a: a,
          exercise_id_b: b,
          score: result.score,
          reasons: result.reasons,
        });
      }
    }
  }

  const summary = {
    exercisesAnalyzed: exercises.length,
    pairsFound: pairs.length,
    dryRun,
    written: 0,
    skippedAlreadyDecided: 0,
    errors: [] as string[],
  };

  if (!dryRun && pairs.length > 0) {
    // Ne jamais réécrire une paire déjà tranchée manuellement (dismissed/merged) —
    // seule une paire encore 'suggested' peut être recalculée.
    const { data: decided, error: decidedErr } = await supa
      .from("exercise_similarity_pairs")
      .select("exercise_id_a, exercise_id_b")
      .neq("status", "suggested");
    if (decidedErr) throw decidedErr;
    const decidedKeys = new Set(
      (decided ?? []).map((d) => `${d.exercise_id_a}:${d.exercise_id_b}`),
    );

    const toWrite = pairs
      .filter((p) => !decidedKeys.has(`${p.exercise_id_a}:${p.exercise_id_b}`))
      .map((p) => ({ ...p, status: "suggested", computed_at: new Date().toISOString() }));
    summary.skippedAlreadyDecided = pairs.length - toWrite.length;

    const CHUNK = 500;
    for (let i = 0; i < toWrite.length; i += CHUNK) {
      const chunk = toWrite.slice(i, i + CHUNK);
      const { error: upsertErr } = await supa
        .from("exercise_similarity_pairs")
        .upsert(chunk, { onConflict: "exercise_id_a,exercise_id_b", ignoreDuplicates: false });
      if (upsertErr) summary.errors.push(upsertErr.message);
      else summary.written += chunk.length;
    }
  }

  return summary;
});
