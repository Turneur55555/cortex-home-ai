// Restauration exacte d'un run réel de import-exercises-dataset (voir
// docs/architecture/exercises-dataset-integration.md §12 et migration
// 20260729120000_exercises_dataset_import_snapshot.sql).
//
// N'appelle que la fonction Postgres `restore_exercise_reference_import`
// (SECURITY DEFINER) via RPC — toute la logique de restauration vit en base,
// dans une transaction unique, pour éviter tout état intermédiaire
// incohérent. Cette edge function ne fait que vérifier l'authentification et
// relayer l'appel.
//
// Effet : supprime les lignes `exercise_reference` créées par le run
// (aucune casse de FK — voir commentaire de la migration) et restaure l'état
// exact (row_data) des lignes enrichies par ce run. Ne touche jamais une
// ligne qui n'a pas été journalisée par CE run_id précis.
import { hasServiceSecret } from "../_shared/adminAuth.ts";
import { adminClient, readBody, serve, UserError } from "../_shared/edge.ts";

serve("restore-exercises-dataset-import", {}, async (req) => {
  if (!hasServiceSecret(req)) throw new UserError("Unauthorized", 401);

  const { run_id: runId } = await readBody(req);
  if (!runId) throw new UserError("run_id requis");

  const { data, error } = await adminClient()
    .rpc("restore_exercise_reference_import", { p_run_id: runId })
    .single();
  if (error) throw error;
  return { runId, ...(data as Record<string, unknown>) };
});
