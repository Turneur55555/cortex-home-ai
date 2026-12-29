// Pure domain logic for la COMPOSITION CORPORELLE — Phase 6A de la refonte
// Santé nutritionnelle. No React, no Supabase, no UI tokens.
//
// Fondation : Poids → Body Fat → masse grasse/masse maigre → historique →
// tendance. Principe fondamental (brief Phase 6A) : Cortex ne présente
// JAMAIS toutes les estimations de Body Fat comme ayant la même précision
// — la PROVENANCE (méthode) est une donnée de premier ordre, jamais
// perdue après calcul.
//
// Persistance : `body_tracking` (déjà la table "mesure corporelle datée"
// avant cette phase — voir migration 20260809090000) — `body_fat_method`
// stocké, mais la CONFIANCE n'est jamais stockée : c'est ce mapping
// centralisé (`BODY_FAT_METHOD_CONFIDENCE`) qui fait foi, pour rester
// ajustable sans migration si la stratégie de confiance évolue (§8 du
// brief).
//
// `weight`/`body_fat` de `body_tracking` sont sur la MÊME ligne (même
// date) — c'est déjà le "snapshot" requis par §12/§13 du brief : aucune
// colonne `weight_kg_at_measurement` dédiée nécessaire. `fatMassKg`/
// `leanMassKg` sont CALCULÉS À LA LECTURE (§14 : préférer ne pas stocker
// une valeur dérivée simple), jamais persistés.
//
// IMPORTANT (§11 du brief) : `leanMassKg` n'est PAS `muscleMassKg`. La
// masse maigre comprend l'eau, les os, les organes, etc. — ne jamais
// labelliser "Masse musculaire" dans l'UI à partir de ce calcul.

// ---------------------------------------------------------------------
// Méthodes de mesure du Body Fat
// ---------------------------------------------------------------------

export type BodyFatMethod = "manual" | "dexa" | "bioimpedance" | "measurements" | "photo_estimate";

export const BODY_FAT_METHODS: readonly BodyFatMethod[] = [
  "manual",
  "dexa",
  "bioimpedance",
  "measurements",
  "photo_estimate",
] as const;

/** Méthodes réellement saisissables via l'UI en Phase 6A (§4 du brief — measurements/photo_estimate restent préparées, sans moteur actif). */
export const BODY_FAT_DIRECT_ENTRY_METHODS: readonly BodyFatMethod[] = [
  "manual",
  "dexa",
  "bioimpedance",
] as const;

export const BODY_FAT_METHOD_LABELS: Record<BodyFatMethod, string> = {
  manual: "À la main",
  dexa: "DEXA",
  bioimpedance: "Balance",
  measurements: "Mètre",
  photo_estimate: "Photos",
};

export type ConfidenceLevel = "high" | "medium" | "low";

export const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  high: "Confiance élevée",
  medium: "Confiance moyenne",
  low: "Estimation indicative",
};

/**
 * Signification documentée (§7 du brief) :
 *  - high   → mesure considérée plus robuste dans Cortex.
 *  - medium → estimation exploitable mais sensible aux conditions.
 *  - low    → estimation indicative.
 *
 * Mapping à auditer scientifiquement si la stratégie évolue (§8) :
 *  - dexa → high : méthode de référence en littérature, mais PAS présentée
 *    comme une vérité absolue pour autant (aucune méthode ne l'est ici).
 *  - bioimpedance → medium : sensible à l'hydratation/l'heure de la
 *    mesure — jamais présentée comme parfaitement exacte.
 *  - measurements → medium : dépend de la formule utilisée (Phase 6B).
 *  - photo_estimate → low : estimation visuelle par nature indicative.
 *  - manual → low PAR DÉFAUT : Cortex ne connaît PAS la provenance réelle
 *    du chiffre saisi par l'utilisateur — ne jamais lui attribuer
 *    artificiellement une confiance élevée (§8 du brief, explicite).
 */
export const BODY_FAT_METHOD_CONFIDENCE: Record<BodyFatMethod, ConfidenceLevel> = {
  dexa: "high",
  bioimpedance: "medium",
  measurements: "medium",
  photo_estimate: "low",
  manual: "low",
};

/** `method` peut être `null` (mesure historique sans provenance connue) — confiance la plus prudente, jamais devinée. */
export function getBodyFatConfidence(method: BodyFatMethod | null | undefined): ConfidenceLevel {
  if (method == null) return "low";
  return BODY_FAT_METHOD_CONFIDENCE[method];
}

// ---------------------------------------------------------------------
// Validation — bornes centralisées, synchronisées avec les CHECK de
// `body_tracking` (migration 20260809090000) : ne jamais dupliquer une
// définition contradictoire (§15/§16 du brief).
// ---------------------------------------------------------------------

const BODY_FAT_VALID_RANGE = { MIN: 1, MAX: 70 } as const;

export function isValidBodyFatPercent(value: number | null | undefined): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= BODY_FAT_VALID_RANGE.MIN &&
    value <= BODY_FAT_VALID_RANGE.MAX
  );
}

function isValidPositiveWeight(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isKnownBodyFatMethod(value: string | null | undefined): value is BodyFatMethod {
  return value != null && (BODY_FAT_METHODS as readonly string[]).includes(value);
}

/**
 * Détermine la méthode à PERSISTER pour une saisie Body Fat (Phase 10 §1) —
 * ne renvoie jamais `null` tant qu'un pourcentage Body Fat est fourni.
 * `selectedMethod` vient de la puce optionnelle choisie par l'utilisateur
 * dans l'UI (`CorpsTab.tsx`/`BodyHistorySheet.tsx`) : si l'utilisateur n'en
 * choisit aucune, on retombe sur `'manual'` — PAS `null` — car `'manual'`
 * porte déjà la sémantique exacte « Cortex ne connaît pas la provenance
 * réelle du chiffre » (confiance "low" par construction, voir
 * `BODY_FAT_METHOD_CONFIDENCE`). Ne jamais inventer une méthode précise
 * (dexa/bioimpedance/measurements/photo_estimate) faute de mieux.
 */
export function resolveBodyFatMethod(
  selectedMethod: BodyFatMethod | null,
  hasBodyFatValue: boolean,
): BodyFatMethod | null {
  if (!hasBodyFatValue) return null;
  return selectedMethod ?? "manual";
}

const SOURCE_WORDS: Record<BodyFatMethod, string> = {
  manual: "notée à la main",
  dexa: "mesurée en DEXA",
  bioimpedance: "lue sur ta balance",
  measurements: "calculée au mètre",
  photo_estimate: "estimée en photos",
};

/**
 * D'où vient une masse grasse, en toutes lettres. Un chiffre extrait d'un document le dit, sans jamais
 * nommer un appareil : le document ne le précise pas. `null` : provenance inconnue.
 */
export function describeBodyFatSource(row: {
  body_fat_method: string | null;
  source_document_id: string | null;
}): string | null {
  if (row.source_document_id !== null) return "lue dans une analyse";
  return isKnownBodyFatMethod(row.body_fat_method) ? SOURCE_WORDS[row.body_fat_method] : null;
}

// ---------------------------------------------------------------------
// Masse grasse / masse maigre — fonctions pures, jamais dans un composant.
// ---------------------------------------------------------------------

/** `null` si `weightKg`/`bodyFatPercent` indisponibles ou invalides — jamais une valeur fabriquée (§33 du brief). */
export function computeFatMass(
  weightKg: number | null | undefined,
  bodyFatPercent: number | null | undefined,
): number | null {
  if (!isValidPositiveWeight(weightKg) || !isValidBodyFatPercent(bodyFatPercent)) return null;
  return Math.round(((weightKg * bodyFatPercent) / 100) * 10) / 10;
}

/** `leanMassKg = weightKg - fatMassKg`. N'est PAS une masse musculaire (§11 du brief) — comprend eau/os/organes/muscle. */
export function computeLeanMass(
  weightKg: number | null | undefined,
  bodyFatPercent: number | null | undefined,
): number | null {
  const fatMass = computeFatMass(weightKg, bodyFatPercent);
  if (fatMass == null || !isValidPositiveWeight(weightKg)) return null;
  return Math.round((weightKg - fatMass) * 10) / 10;
}
