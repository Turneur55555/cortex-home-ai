// Authentification "admin" pour les actions interactives de la bibliothèque
// d'exercices (fusion manuelle, archivage, restauration, suppression — voir
// docs/architecture/exercises-dataset-integration.md §14). Distincte du
// pattern CRON_SECRET/service_role utilisé par les jobs batch
// (import-exercises-dataset, restore-exercises-dataset-import) : ces actions
// sont déclenchées depuis l'interface d'administration par un utilisateur
// Cortex authentifié, pas par un appel serveur-à-serveur.
//
// Limite assumée et documentée (voir aussi exercise-central-architecture.md
// §12 et exercises-dataset-integration.md §12/§4/§15) : Cortex n'a aujourd'hui
// aucun système de rôle. Le gate ci-dessous vérifie que l'utilisateur
// authentifié (JWT Supabase Auth standard, pas un secret partagé) a l'email
// autorisé — suffisant pour une application à propriétaire unique, à
// remplacer par un vrai système de rôles si Cortex accueille un jour
// plusieurs comptes avec des droits différents.
//
// L'email est en dur par défaut (DEFAULT_ADMIN_EMAIL) plutôt que lu
// uniquement depuis un secret Supabase : l'objectif explicite de Nathan
// (2026-07-31) est un merge sur `main` sans AUCUNE étape manuelle post-merge
// — poser un secret `ADMIN_EMAIL` sur le dashboard Supabase en serait une.
// Le secret `ADMIN_EMAIL`, s'il est posé plus tard, reste prioritaire (permet
// de changer l'email sans redéployer de code).
import { requireUser, UserError } from "./edge.ts";

const DEFAULT_ADMIN_EMAIL = "Turneur555@gmail.com";

/** Refuse tout appelant dont le compte n'est pas celui de l'administrateur. Ne fait aucune écriture. */
export async function requireAdminUser(req: Request): Promise<void> {
  const { email } = await requireUser(req);
  const adminEmail = Deno.env.get("ADMIN_EMAIL") ?? DEFAULT_ADMIN_EMAIL;
  if (email.toLowerCase() !== adminEmail.toLowerCase()) {
    throw new UserError("Accès réservé à l'administration Cortex.", 403);
  }
}

/** La requête porte-t-elle le secret des jobs (CRON_SECRET) ou la clé service_role ? */
export function hasServiceSecret(req: Request): boolean {
  const provided = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  return [Deno.env.get("CRON_SECRET"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")].some(
    (secret) => !!secret && provided === secret,
  );
}

/**
 * Jobs déclenchables par un secret de service ou, depuis l'interface d'administration, par
 * l'administrateur connecté.
 */
export async function requireAdminOrCron(req: Request): Promise<void> {
  if (!hasServiceSecret(req)) await requireAdminUser(req);
}
