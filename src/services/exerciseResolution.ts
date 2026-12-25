// ============================================================
// ExerciseResolutionService — Phase 3 (restructuration exercice-central,
// voir ICORTEX_Architecture_Cible_Exercice_2026-07-11.md section 6).
//
// Résout un libellé texte (généré par un moteur, ou saisi librement par
// l'utilisateur) vers un `exercise_id` stable dans `exercise_reference`,
// un exercice inconnu étant rangé dans le catalogue personnel (voir resolveExerciseId).
//
// Étape 2 (double écriture) : ce service est appelé EN PLUS du chemin
// d'écriture par libellé existant — aucun chemin de LECTURE ne change
// encore (voir memory cortex-phase3-progress-2026-07). exercise_id reste
// nullable partout ; une erreur de résolution ne doit jamais bloquer
// l'écriture principale (voir `tryResolveExerciseId`).
//
// Étape 3 — règle de normalisation anti-doublon de casse : avant de créer
// une nouvelle référence, on cherche d'abord une référence existante dans
// la même discipline dont le nom est identique À LA CASSE PRÈS (ex.
// "squat" doit retrouver "Squat", pas créer une seconde ligne). Si elle
// existe, elle est réutilisée telle quelle (jamais renommée).
// Cette même règle est appliquée par le script de backfill historique
// (supabase/scripts/phase3_step3_backfill_historique.sql) — voir
// docs/phase3-backfill-log.md pour le détail et la justification.
//
// Étape 4 (sous-étape) — canonicalisation vers l'exercice de base : un
// moteur de discipline peut générer plusieurs occurrences d'UN SEUL
// exercice avec des libellés d'affichage distincts par contexte
// (numéro de répétition, de série, etc.) — ex. "Fractionné 1/8" /
// "Fractionné 2/8", ou "Farmer Carry série 1" / "Farmer Carry série 2".
// Le libellé AFFICHÉ (stocké tel quel sur exercises.name /
// workout_segments.label pour chaque occurrence) peut contenir cette
// information de contexte ; la RÉSOLUTION, elle, doit toujours porter sur
// le libellé canonique de l'exercice de base, pour que toutes les
// occurrences d'un même exercice partagent un seul exercise_id — c'est le
// principe "un exercice = une identité" (voir
// cortex-exercice-referentiel-principes). Cette canonicalisation est
// centralisée ici (canonicalizeExerciseLabel), pas dans les moteurs de
// discipline, afin qu'elle s'applique automatiquement à toute discipline
// future générant ce type de variantes, sans logique dispersée.
// ============================================================

import { catalogGroupOf } from "@/lib/fitness/muscleMapping";
import { supabase } from "@/integrations/supabase/client";
import type { DisciplineId } from "@/lib/fitness/engines/types";
import { getIsOnline } from "@/lib/offline/networkStatus";

/**
 * Échappe les caractères spéciaux d'un motif ILIKE (`%`, `_`, `\`) afin que
 * `value` soit comparé comme une chaîne exacte (insensible à la casse),
 * jamais interprété comme un motif à jokers.
 */
function escapeForIlike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

/**
 * Suffixes de contexte reconnus, retirés un par un (dans cet ordre, en
 * boucle) pour remonter au libellé canonique de l'exercice de base. Chaque
 * motif est ancré en fin de chaîne (`$`) pour ne jamais toucher le début
 * ou le milieu d'un nom d'exercice légitime.
 *
 * Liste volontairement explicite et documentée plutôt qu'une règle
 * générique "retirer tout nombre final" (trop risquée : un nom d'exercice
 * pourrait légitimement se terminer par un nombre). Ajouter ici toute
 * nouvelle variante d'affichage rencontrée (nouvelle discipline, nouveau
 * moteur) plutôt que de dupliquer une logique de normalisation ailleurs.
 */
const CONTEXT_SUFFIX_PATTERNS: RegExp[] = [
  // "Fractionné 1/8", "Sprint 3 / 10", "(1/8)"
  /\s*\(?\d+\s*\/\s*\d+\)?\s*$/,
  // "Farmer Carry série 1", "... serie 2", "... set 3", "... tour 4",
  // "... rep 5" / "répétition 6" (accents optionnels, singulier/pluriel)
  /\s+(?:s[ée]ries?|sets?|tours?|reps?|r[ée]p[ée]titions?)\.?\s*n?°?\s*\d+\s*$/i,
  // "Exercice #3"
  /\s*#\s*\d+\s*$/,
];

/**
 * Réduit un libellé d'affichage à l'exercice de base qu'il représente, en
 * retirant tout suffixe de contexte reconnu (répétition, série, etc.).
 * Boucle sur les motifs jusqu'à stabilisation pour gérer les suffixes
 * composés (ex. "Sprint 1/8 - série 2"). Ne renvoie jamais une chaîne vide
 * : si le retrait des suffixes épuiserait le libellé, la version trimée
 * d'origine est conservée (filet de sécurité).
 */
export function canonicalizeExerciseLabel(rawLabel: string): string {
  const original = rawLabel.trim();
  let current = original;
  let changed = true;
  while (changed) {
    changed = false;
    for (const pattern of CONTEXT_SUFFIX_PATTERNS) {
      const next = current.replace(pattern, "").trim();
      if (next !== current) {
        current = next;
        changed = true;
      }
    }
  }
  return current || original;
}

/**
 * `exercise_reference.id` correspondant à `label` pour `discipline`, ou `null` si le catalogue commun ne
 * le connaît pas.
 *
 * Le catalogue commun est en LECTURE SEULE pour l'app depuis le 29/08/2026 (CTX-06) : y créer une ligne
 * est toujours refusé par la base. Un exercice inconnu est donc rangé dans le catalogue PERSONNEL
 * (`user_exercise_reference`) et garde son nom pour identité (`identityKey`).
 */
export async function resolveExerciseId(
  discipline: DisciplineId,
  label: string,
): Promise<string | null> {
  const name = canonicalizeExerciseLabel(label.trim());
  if (!name) return null;

  const { data: existing, error } = await supabase
    .from("exercise_reference")
    .select("id")
    .eq("discipline_id", discipline)
    .ilike("name", escapeForIlike(name))
    .maybeSingle();
  if (error) throw error;
  if (existing?.id) return existing.id;

  await savePersonalExercise(discipline, name);
  return null;
}

/** Range un exercice inconnu du catalogue commun dans celui de l'utilisateur ; déjà rangé, rien ne change. */
async function savePersonalExercise(discipline: DisciplineId, name: string): Promise<void> {
  const { data: known, error: lookupError } = await supabase
    .from("user_exercise_reference")
    .select("id")
    .eq("discipline_id", discipline)
    .ilike("name", escapeForIlike(name))
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (known) return;
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return;
  const { error } = await supabase.from("user_exercise_reference").insert({
    user_id: userId,
    discipline_id: discipline,
    name,
    category: discipline === "muscu" ? catalogGroupOf(name) : null,
  });
  // 23505 : un autre appel vient de le créer, c'est ce qu'on voulait.
  if (error && error.code !== "23505") throw error;
}

/** Au-delà, l'écriture part sans l'identité : on ne fait pas attendre quelqu'un devant sa barre. */
const RESOLUTION_TIMEOUT_MS = 2_500;

/**
 * Comme `resolveExerciseId`, sans jamais bloquer l'écriture principale : `null` en cas d'échec,
 * hors connexion, ou si la réponse tarde. Une lecture qui échoue est rejouée par le client Supabase
 * (1, 2 puis 4 s) : hors connexion, « Commencer » attendait 8 secondes (mesuré le 25/12/2026).
 */
export async function tryResolveExerciseId(
  discipline: DisciplineId,
  label: string,
): Promise<string | null> {
  if (!getIsOnline()) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLate = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), RESOLUTION_TIMEOUT_MS);
  });
  try {
    return await Promise.race([resolveExerciseId(discipline, label), tooLate]);
  } catch (e) {
    console.error(
      `[Phase3] resolveExerciseId(${discipline}) a échoué pour "${label}" — écriture principale non bloquée`,
      e,
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Identités d'une liste d'exercices, dans l'ordre reçu ; un même libellé n'est résolu qu'une fois. */
export function resolveExerciseIds(
  items: ReadonlyArray<{ discipline: DisciplineId; label: string }>,
): Promise<Array<string | null>> {
  const pending = new Map<string, Promise<string | null>>();
  return Promise.all(
    items.map(({ discipline, label }) => {
      const key = `${discipline}/${label}`;
      const id = pending.get(key) ?? tryResolveExerciseId(discipline, label);
      pending.set(key, id);
      return id;
    }),
  );
}
