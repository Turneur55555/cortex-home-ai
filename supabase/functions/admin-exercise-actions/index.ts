// Actions manuelles de la bibliothèque d'exercices — fusion, annulation de
// fusion, archivage, restauration, suppression (voir
// docs/architecture/exercises-dataset-integration.md §14). Appelée depuis
// l'interface d'administration par un utilisateur Cortex authentifié
// (voir `_shared/adminAuth.ts`) — jamais automatique, jamais par un job batch.
//
// Chaque action délègue toute la logique transactionnelle à une fonction
// Postgres SECURITY DEFINER (voir migration
// 20260731120000_exercise_library_admin.sql) : cette edge function ne fait
// que vérifier l'identité de l'appelant puis relayer l'appel via un client
// service_role — aucune logique de fusion/suppression n'est dupliquée ici.
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAdminUser } from "../_shared/adminAuth.ts";
import { adminClient, readBody, serve, UserError } from "../_shared/edge.ts";

type Body = Record<string, unknown>;

function required(body: Body, field: string): string {
  const value = body[field];
  if (typeof value !== "string" || !value) throw new UserError(`${field} requis`);
  return value;
}

/** Résultat d'une requête, ou l'erreur de la base telle quelle (elle s'affiche dans l'administration). */
async function run<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>) {
  const { data, error } = await query;
  if (error) throw new UserError(error.message);
  return data;
}

const ACTIONS: Record<string, (supa: SupabaseClient, body: Body) => Promise<unknown>> = {
  async merge(supa, body) {
    const p_keep_id = required(body, "keep_id");
    const p_archive_id = required(body, "archive_id");
    const mergeLogId = await run(
      supa.rpc("merge_exercise_references", { p_keep_id, p_archive_id }).single(),
    );
    return { mergeLogId };
  },

  async undo_merge(supa, body) {
    await run(supa.rpc("undo_exercise_merge", { p_merge_log_id: required(body, "merge_log_id") }));
    return { undone: true };
  },

  async archive(supa, body) {
    await run(supa.rpc("archive_exercise_reference", { p_id: required(body, "id") }));
    return { archived: true };
  },

  async restore(supa, body) {
    await run(supa.rpc("restore_exercise_reference", { p_id: required(body, "id") }));
    return { restored: true };
  },

  async delete(supa, body) {
    const deleted = await run(
      supa.rpc("delete_exercise_reference_if_unused", { p_id: required(body, "id") }).single(),
    );
    if (deleted) return { deleted: true };
    return {
      deleted: false,
      reason:
        "Cet exercice est encore référencé (séances, segments, photos, ou fusion) — propose une fusion plutôt qu'une suppression.",
    };
  },

  async dismiss_pair(supa, body) {
    await run(
      supa
        .from("exercise_similarity_pairs")
        .update({ status: "dismissed" })
        .eq("id", required(body, "pair_id")),
    );
    return { dismissed: true };
  },

  // Lecture seule — nombre de séances distinctes et d'utilisations
  // totales par exercice. Passe par le service_role car `exercises` est
  // protégé par une RLS "propriétaire uniquement" (voir docs/architecture/
  // exercises-dataset-integration.md §14) : depuis le client, seule la
  // personne connectée verrait ses propres séances, jamais l'usage réel
  // agrégé de tout Cortex. (La provenance "Fusionné" ne passe plus par
  // ici : `exercise_reference.merged_at` — colonne lisible par tous — la
  // porte directement, voir `deriveExerciseOrigin`.)
  async usage_stats(supa, body) {
    const ids = Array.isArray(body.ids) ? (body.ids as string[]) : [];
    if (ids.length === 0) return { stats: {} };

    const rows = await run(
      supa
        .from("exercises")
        .select("exercise_reference_id, workout_id")
        .in("exercise_reference_id", ids),
    );
    const stats = Object.fromEntries(
      ids.map((id) => {
        const uses = (rows ?? []).filter((row) => row.exercise_reference_id === id);
        const sessions = new Set(uses.map((row) => row.workout_id));
        return [id, { sessionCount: sessions.size, totalUses: uses.length }];
      }),
    );
    return { stats };
  },

  // Lectures protégées (MAJ-07) — `exercise_similarity_pairs` et
  // `exercise_merge_log` n'ont que des policies RLS `service_role`
  // (voir migration 20260731120000_exercise_library_admin.sql) : un
  // SELECT direct depuis le client authentifié renvoie [] sans erreur,
  // jamais un refus explicite. Ces deux actions passent par le même
  // client service_role que les écritures ci-dessus, derrière le même
  // `requireAdminUser` — les policies restent inchangées, aucune
  // table n'est ouverte au rôle `authenticated`.
  async list_similarity_pairs(supa, body) {
    const pairs = await run(
      supa
        .from("exercise_similarity_pairs")
        .select(
          "*, exerciseA:exercise_id_a(id, name, category), exerciseB:exercise_id_b(id, name, category)",
        )
        .eq("status", body.status ?? "suggested")
        .order("score", { ascending: false })
        .limit(200),
    );
    return { pairs: pairs ?? [] };
  },

  async list_merge_log(supa) {
    const log = await run(
      supa
        .from("exercise_merge_log")
        .select(
          "id, kept_exercise_id, archived_exercise_id, performed_at, undone_at, kept:kept_exercise_id(name), archived:archived_exercise_id(name)",
        )
        .order("performed_at", { ascending: false })
        .limit(100),
    );
    return { log: log ?? [] };
  },
};

serve("admin-exercise-actions", {}, async (req) => {
  await requireAdminUser(req);
  const body = await readBody(req);
  const action = Object.hasOwn(ACTIONS, String(body.action)) && ACTIONS[String(body.action)];
  if (!action) throw new UserError(`action inconnue (${Object.keys(ACTIONS).join("|")})`);
  return action(adminClient(), body);
});
