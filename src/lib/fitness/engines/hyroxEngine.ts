// Discipline « HYROX » : neuf postes (charges, distances, tours), et les blocs que Sensei ajoute à une
// séance de musculation hybride. Les charges et distances sont des repères d'ENTRAÎNEMENT par niveau,
// pas les charges officielles de compétition.
import {
  baseSummaryStats,
  genericFormatLiveSegment,
  segmentsFromMetadata,
} from "./sessionViewHelpers";
import type { DisciplineEngine, SessionSegment } from "./types";

type Level = "débutant" | "intermédiaire" | "avancé";

export const STATION_IDS = [
  "Running",
  "SkiErg",
  "Rameur",
  "Sled Push",
  "Sled Pull",
  "Farmer Carry",
  "Sandbag Lunges",
  "Burpee Broad Jump",
  "Wall Balls",
] as const;

const OBJECTIVE_LABEL: Record<string, string> = {
  simulation_complete: "Simulation HYROX complète",
  specific: "Travail spécifique sur un poste",
  grip: "Séance orientée préhension",
  endurance: "Séance orientée endurance",
  power: "Séance orientée puissance",
  recovery: "Séance orientée récupération",
  competition_prep: "Préparation à une compétition",
};

const SKI_ERG_DISTANCE_M: Record<Level, number> = {
  débutant: 600,
  intermédiaire: 800,
  avancé: 1000,
};
const SLED_PUSH_LOAD_KG: Record<Level, number> = { débutant: 40, intermédiaire: 80, avancé: 120 };

/** Bloc course simple ajouté à une séance de musculation (« + Cardio / course »). */
export function buildCardioRunSegment(distanceM = 1000): SessionSegment[] {
  return [
    {
      label: "Running",
      stats: [{ label: "Distance", value: `${distanceM} m` }],
      metrics: { distance_m: distanceM },
    },
  ];
}

/** Blocs ajoutés à une séance de musculation (« + Préparation HYROX ») : 500 m de course et deux postes
 *  représentatifs. Volontairement modeste : un complément à la force, pas une simulation. */
export function buildHyroxPrepSegments(level: Level): SessionSegment[] {
  const skiDistance = SKI_ERG_DISTANCE_M[level];
  const sledLoad = SLED_PUSH_LOAD_KG[level];
  return [
    ...buildCardioRunSegment(500),
    {
      label: "SkiErg",
      stats: [{ label: "Distance", value: `${skiDistance} m` }],
      metrics: { distance_m: skiDistance },
    },
    {
      label: "Sled Push",
      stats: [
        { label: "Charge", value: `${sledLoad} kg` },
        { label: "Distance", value: "50 m" },
      ],
      metrics: { charge_kg: sledLoad, distance_m: 50 },
    },
  ];
}

export const HyroxWorkoutEngine: DisciplineEngine = {
  id: "hyrox",
  label: "HYROX",
  icon: "Flame",
  accentClassName: "text-red-400",

  toSessionView(record) {
    const raw = record.metadata?.objective;
    const objective = typeof raw === "string" ? raw : "simulation_complete";
    return {
      title: record.name,
      summaryStats: baseSummaryStats(record, [
        { label: "Type de séance", value: OBJECTIVE_LABEL[objective] ?? objective },
      ]),
      segments: segmentsFromMetadata(record),
      notes: record.notes,
    };
  },

  // Lot V4 (2026-07-16) — MODÈLE MÉTIER DE LA RÉPÉTITION par poste :
  // un Sled Push se décrit par charge + distance poussée, des Burpees
  // par un nombre, des Wall Balls par charge + répétitions... Motifs sur
  // le libellé (pas l'enum STATION_IDS seul) pour couvrir aussi les
  // exercices tapés librement au picker pendant une séance HYROX.
  repMetricKeysFor(exerciseLabel) {
    const label = exerciseLabel.toLowerCase();
    // Modèles validés par Nathan (lots V4.1, V8, V8.3 — les 9 cadrans de
    // Hero Card) : chaque poste est immédiatement reconnaissable par ses
    // cadrans — grands = clés "primary" de SEGMENT_METRIC_CONFIG, petits
    // = "secondary" (watts/cadence/FC). Sled Push/Pull, Farmer Carry,
    // Sandbag Lunges = distance (m) + charge + temps ; Wall Balls =
    // répétitions + charge + temps ; Burpees = répétitions + temps ;
    // SkiErg = distance/temps/allure /500 m (+ watts, FC) ; RowErg =
    // idem + cadence ; Running = distance + allure (+ FC).
    if (/sled|farmer|sandbag|lunge|carry/.test(label))
      return ["charge_kg", "distance_m", "duration_s"];
    // Répétitions AVANT charge : à ordre SEGMENT_METRIC_CONFIG égal,
    // l'ordre du modèle décide des cadrans ("100 reps · 9 kg · 4:51").
    if (/wall ?ball/.test(label)) return ["reps", "charge_kg", "duration_s"];
    if (/burpee/.test(label)) return ["reps", "duration_s"];
    if (/rameur|row/.test(label))
      return [
        "distance_m",
        "duration_s",
        "pace_per_500m",
        "watts",
        "stroke_rate_spm",
        "heart_rate_bpm",
      ];
    if (/ski ?erg/.test(label))
      return ["distance_m", "duration_s", "pace_per_500m", "watts", "heart_rate_bpm"];
    if (/running|course|run/.test(label))
      return ["distance_m", "pace_min_per_km", "heart_rate_bpm"];
    return ["reps", "charge_kg"];
  },
  formatLiveSegment: genericFormatLiveSegment,
};
