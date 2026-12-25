// Recalcule ENTIÈREMENT le Rang d'un exercice côté serveur (aucune confiance
// cliente, même partielle — voir migration 20260721130000). Le client
// n'envoie que l'identité de l'exercice ; le serveur reconstruit lui-même
// l'historique complet (exercise_sets/exercises/workouts) + le poids de
// corps (body_tracking), recalcule le Rang avec le moteur partagé avec l'app
// (../_shared/rankEngine.ts), et verse l'XP
// correspondante (une seule fois par exercice et par Titre franchi) via le
// service role. Toujours HTTP 200, même en erreur (voir autres functions).
import {
  adminClient,
  limitPerHour,
  readBody,
  requireUser,
  serve,
  UserError,
} from "../_shared/edge.ts";
import {
  assessRank,
  RANK_KEYS,
  LEVELS_PER_RANK,
  type SessionInput,
} from "../_shared/rankEngine.ts";

const DEFAULT_BODYWEIGHT_KG = 75;

interface ExerciseRow {
  id: string;
  name: string;
  workouts: { date: string };
}

serve("verify-exercise-rank", { crash: "Erreur inattendue.", alwaysOk: true }, async (req) => {
  const { supa, userId } = await requireUser(req);
  const countUse = await limitPerHour(supa, userId, "verify_exercise_rank", 60);

  const body = await readBody(req);
  const exerciseName = typeof body.exercise_name === "string" ? body.exercise_name : null;
  const referenceId =
    typeof body.exercise_reference_id === "string" ? body.exercise_reference_id : null;
  if (!exerciseName && !referenceId) {
    throw new UserError("exercise_name ou exercise_reference_id requis.");
  }

  // ── Historique brut de CET exercice, séances terminées uniquement ──
  const completed = supa
    .from("exercises")
    .select("id, workout_id, exercise_reference_id, name, workouts!inner(id, date, status)")
    .eq("user_id", userId)
    .eq("workouts.status", "completed");
  const { data: exerciseRows, error: exErr } = await (
    referenceId
      ? completed.eq("exercise_reference_id", referenceId)
      : completed.ilike("name", exerciseName!.trim())
  ).returns<ExerciseRow[]>();
  if (exErr) throw new UserError("Lecture de l'historique impossible.", 500, exErr.message);
  if (!exerciseRows?.length) return { granted: [], tierIndex: 0 };

  const { data: setRows, error: setErr } = await supa
    .from("exercise_sets")
    .select("exercise_id, reps, weight")
    .in(
      "exercise_id",
      exerciseRows.map((r) => r.id),
    );
  if (setErr) throw new UserError("Lecture des séries impossible.", 500, setErr.message);

  const setsByExercise = new Map<string, SessionInput["sets"]>();
  for (const { exercise_id, reps, weight } of setRows ?? []) {
    const sets = setsByExercise.get(exercise_id) ?? [];
    sets.push({ reps, weight });
    setsByExercise.set(exercise_id, sets);
  }

  // ── Poids de corps le plus récent connu ──
  const { data: bodyRows } = await supa
    .from("body_tracking")
    .select("weight, date")
    .eq("user_id", userId)
    .not("weight", "is", null)
    .order("date", { ascending: false })
    .limit(1);

  // ── Recalcul ENTIER du Rang, côté serveur ──
  const { confirmedTierIndex } = assessRank(
    exerciseName ?? exerciseRows[0].name,
    exerciseRows.map((r) => ({ date: r.workouts.date, sets: setsByExercise.get(r.id) ?? [] })),
    bodyRows?.[0]?.weight ?? DEFAULT_BODYWEIGHT_KG,
  );
  const rankIndex = Math.floor(confirmedTierIndex / LEVELS_PER_RANK);
  const exerciseKey = referenceId ?? exerciseName!.trim().toLowerCase();

  // ── Versement (service role) : un Titre à la fois, jamais deux fois ──
  const admin = adminClient();
  const granted: string[] = [];
  for (const rankKey of RANK_KEYS.slice(0, rankIndex + 1)) {
    const sourceKey = `exercise_rank_up_${rankKey}`;
    const { data: reward } = await admin
      .from("reward_catalog")
      .select("xp_amount, active")
      .eq("source_key", sourceKey)
      .maybeSingle();
    if (!reward?.active) continue;

    const { error: awardErr } = await admin.rpc("award_character_xp", {
      _user_id: userId,
      _source: sourceKey,
      _amount: reward.xp_amount,
      _workout_id: null,
      _dedup_key: `exercise_rank_up:${exerciseKey}:${rankKey}`,
    });
    if (awardErr) console.error("[verify-exercise-rank] award failed:", awardErr.message);
    else granted.push(rankKey);
  }

  await countUse();
  return { tierIndex: confirmedTierIndex, titre: RANK_KEYS[rankIndex], granted };
});
