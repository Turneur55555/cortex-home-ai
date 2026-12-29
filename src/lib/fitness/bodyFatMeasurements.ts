// Pure domain logic for l'ESTIMATION du Body Fat à partir des
// mensurations — Phase 6B de la refonte Santé nutritionnelle. No React,
// no Supabase, no UI tokens.
//
// Formule retenue : U.S. Navy Circumference Method (Hodgdon, J.A., &
// Beckett, M.B., 1984, Naval Health Research Center, San Diego —
// "Prediction of Percent Body Fat for U.S. Navy Men from Body
// Circumferences and Height", Report No. 84-11 ; et le rapport équivalent
// pour les femmes, Report No. 84-29). Formule codifiée depuis dans les
// standards d'évaluation de composition corporelle de l'armée américaine
// (AR 600-9). Choisie plutôt qu'une formule de blog fitness : origine
// publiée, largement recoupée, coefficients stables et documentés.
//
// ⚠️ UNITÉS : ces coefficients (1.0324, 0.19077, 0.15456 ; 1.29579, 0.35004,
// 0.22100) prédisent la DENSITÉ du corps à partir de CENTIMÈTRES ; Siri
// (495 / densité − 450) la convertit en pourcentage. Jusqu'au 29/12/2026 l'app
// convertissait d'abord en pouces : le résultat sortait 6 points trop bas chez
// un homme, 20 chez une femme. Les tests comparent maintenant au calcul officiel
// du ministère américain de la Défense, qui, lui, est écrit en pouces
// (Hodgdon & Friedl, NHRC 99-2B). Erreur type annoncée : 3,5 points.
//
// PRINCIPE (§ brief Phase 6B) : ceci est une ESTIMATION, pas une mesure
// exacte — jamais une précision artificielle (arrondie à 1 décimale, pas
// "15.438271 %"). La méthode reste toujours visible (`method:
// "measurements"`, `formula: "navy_v1"`), avec la confiance du système
// centralisé Phase 6A (`lib/fitness/bodyComposition.ts`) — jamais un
// second système de confiance dupliqué.

import type { BiologicalSex } from "./metabolism";
import {
  getBodyFatConfidence,
  isValidBodyFatPercent,
  type ConfidenceLevel,
} from "./bodyComposition";

/**
 * Identifiant STABLE de la formule utilisée — distinct de `body_fat_
 * method` ("measurements", la CATÉGORIE). Permet de savoir un jour
 * précisément comment une estimation historique a été produite si une
 * seconde formule est ajoutée plus tard (§8 du brief).
 */
type BodyFatFormula = "navy_v1";

// ---------------------------------------------------------------------
// Validation — bornes techniques larges, jamais un diagnostic médical.
// ---------------------------------------------------------------------

function isValidPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export interface NavyMeasurementsInput {
  sex: BiologicalSex | null;
  heightCm: number | null;
  waistCm: number | null;
  neckCm: number | null;
  /** Requis uniquement pour `sex === "femme"` — ignoré pour "homme". */
  hipCm: number | null;
}

type BodyFatEstimationStatus = "ok" | "missing_data" | "invalid_measurements";

interface BodyFatEstimationResult {
  status: BodyFatEstimationStatus;
  /** Arrondi à 1 décimale — `null` si `status !== "ok"`, jamais NaN. */
  bodyFatPercent: number | null;
  method: "measurements";
  formula: BodyFatFormula;
  /** Confiance du mapping centralisé Phase 6A (`BODY_FAT_METHOD_CONFIDENCE.measurements`) — jamais un second système. */
  confidence: ConfidenceLevel | null;
  /** Explications lisibles (donnée manquante, géométrie invalide, hors plage plausible) — jamais un simple NaN silencieux. */
  warnings: string[];
}

function result(
  status: BodyFatEstimationStatus,
  bodyFatPercent: number | null,
  warnings: string[],
): BodyFatEstimationResult {
  return {
    status,
    bodyFatPercent,
    method: "measurements",
    formula: "navy_v1",
    confidence: status === "ok" ? getBodyFatConfidence("measurements") : null,
    warnings,
  };
}

/**
 * Estimation du Body Fat via la méthode U.S. Navy (mensurations). Fonction
 * pure et déterministe — ne modifie rien, ne connaît pas Supabase.
 */
export function estimateBodyFatFromMeasurements(
  input: NavyMeasurementsInput,
): BodyFatEstimationResult {
  const warnings: string[] = [];

  if (input.sex == null) {
    return result("missing_data", null, ["Sexe biologique manquant."]);
  }
  const sex = input.sex;

  const missing: string[] = [];
  if (!isValidPositiveFinite(input.heightCm)) missing.push("Taille");
  if (!isValidPositiveFinite(input.waistCm)) missing.push("Tour de taille");
  if (!isValidPositiveFinite(input.neckCm)) missing.push("Tour de cou");
  if (sex === "femme" && !isValidPositiveFinite(input.hipCm)) missing.push("Tour de hanches");
  if (missing.length > 0) {
    return result("missing_data", null, [`Données manquantes : ${missing.join(", ")}.`]);
  }

  const heightCm = input.heightCm as number;
  const waistCm = input.waistCm as number;
  const neckCm = input.neckCm as number;
  const hipCm = input.hipCm; // peut être null pour "homme", validé ci-dessus pour "femme"

  // §10 du brief : la formule utilise log10 d'une DIFFÉRENCE — cette
  // différence doit être strictement positive, sinon log10 est indéfini
  // (négatif ou zéro). Retourner un statut explicite, jamais NaN.
  const geometryHomme = waistCm - neckCm;
  const geometryFemme = sex === "femme" ? waistCm + (hipCm as number) - neckCm : null;
  if (sex === "homme" && geometryHomme <= 0) {
    return result("invalid_measurements", null, [
      "Le tour de taille doit dépasser le tour de cou : vérifie tes mesures.",
    ]);
  }
  if (sex === "femme" && geometryFemme != null && geometryFemme <= 0) {
    return result("invalid_measurements", null, [
      "Taille et hanches doivent dépasser le tour de cou : vérifie tes mesures.",
    ]);
  }

  const density =
    sex === "homme"
      ? 1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)
      : 1.29579 -
        0.35004 * Math.log10(waistCm + (hipCm as number) - neckCm) +
        0.221 * Math.log10(heightCm);
  const bodyFatPercent = 495 / density - 450;

  if (!Number.isFinite(bodyFatPercent)) {
    return result("invalid_measurements", null, [
      "Calcul impossible avec ces mesures : vérifie-les.",
    ]);
  }

  // §12 du brief : arrondi centralisé, jamais de précision artificielle.
  const rounded = Math.round(bodyFatPercent * 10) / 10;

  if (!isValidBodyFatPercent(rounded)) {
    return result("invalid_measurements", null, [
      `${String(rounded).replace(".", ",")} %, ce n'est pas plausible : vérifie tes mesures.`,
    ]);
  }

  return result("ok", rounded, warnings);
}
