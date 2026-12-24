// Discipline « Cardio » : Marche inclinée, Escalier, Vélo, Elliptique, Assault Bike, Rameur.
import {
  baseSummaryStats,
  genericFormatLiveSegment,
  segmentsFromMetadata,
} from "./sessionViewHelpers";
import type { DisciplineEngine } from "./types";

export const ACTIVITIES = [
  "Marche inclinée",
  "Escalier",
  "Vélo",
  "Elliptique",
  "Assault Bike",
  "Rameur",
] as const;

// ── Lot V4 (2026-07-16) — MODÈLE MÉTIER DE LA RÉPÉTITION par activité ──
// "Une répétition de Tapis/Marche inclinée = 1 km (vitesse, inclinaison)",
// "une répétition de Rameur = 1 bloc (distance, temps, allure /500 m,
// watts, cadence, FC)"... Le composant de carte reste 100% partagé : c'est
// CETTE table qui rend chaque activité spécifique. Correspondance par
// motif sur le libellé (pas par enum) pour couvrir aussi les exercices
// tapés librement au picker ("Tapis de course", "Rameur 2000m"...).
const REP_MODELS: Array<{ pattern: RegExp; keys: string[] }> = [
  {
    pattern: /rameur|rowing|row\b/i,
    keys: [
      "distance_m",
      "duration_s",
      "pace_per_500m",
      "watts",
      "stroke_rate_spm",
      "heart_rate_bpm",
    ],
  },
  // Lot V6 (Tapis de course) : le tapis N'EST PAS une marche inclinée.
  // Même unité métier (le kilomètre) mais identités distinctes — sur
  // tapis, vitesse/allure/FC racontent le kilomètre et l'inclinaison
  // n'est qu'un réglage occasionnel ; sur marche inclinée, l'inclinaison
  // EST l'exercice. `/marche/` testé d'abord : "Marche sur tapis" reste
  // une marche.
  { pattern: /marche/i, keys: ["speed_kmh", "incline_pct", "heart_rate_bpm"] },
  {
    pattern: /tapis|treadmill/i,
    keys: ["speed_kmh", "pace_min_per_km", "heart_rate_bpm", "incline_pct"],
  },
  { pattern: /assault/i, keys: ["distance_m", "watts", "calories_estimate", "heart_rate_bpm"] },
  // Lot V7 (Vélo — la sortie) : chaque répétition = UN KILOMÈTRE de la
  // sortie (le numéro du km porte la distance, distance_m devient
  // redondante). Vitesse/cadence/puissance/FC racontent le kilomètre, la
  // résistance reste un réglage. Testé APRÈS /assault/ : l'Assault Bike
  // garde son modèle propre.
  {
    pattern: /v[ée]lo|bike|cycl/i,
    keys: ["speed_kmh", "cadence_rpm", "watts", "heart_rate_bpm", "resistance"],
  },
  { pattern: /escalier|stair/i, keys: ["escalier_level", "duration_min", "heart_rate_bpm"] },
  { pattern: /elliptique/i, keys: ["distance_m", "resistance", "heart_rate_bpm"] },
];

function repMetricKeysFor(exerciseLabel: string): string[] {
  const model = REP_MODELS.find((m) => m.pattern.test(exerciseLabel));
  return model ? model.keys : ["distance_m", "duration_min"];
}

export const CardioWorkoutEngine: DisciplineEngine = {
  id: "cardio",
  label: "Cardio",
  icon: "HeartPulse",
  accentClassName: "text-pink-400",

  toSessionView(record) {
    const activity = record.metadata?.activity;
    return {
      title: record.name,
      summaryStats: baseSummaryStats(record, [
        { label: "Activité", value: typeof activity === "string" ? activity : "Cardio" },
      ]),
      segments: segmentsFromMetadata(record),
      notes: record.notes,
    };
  },

  formatLiveSegment: genericFormatLiveSegment,
  repMetricKeysFor,
};
