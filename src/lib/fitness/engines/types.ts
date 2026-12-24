// ============================================================
// Contrats du module Séances.
//
// - `DisciplineEngine` : identité visuelle et affichage d'une discipline (historique, blocs d'une
//   séance hybride, segments en direct). Ajouter une discipline = un fichier + une ligne dans
//   `registry.ts`, jamais un `switch(discipline)` dans l'UI.
// - Sensei^IA génère uniquement des séances de Musculation (`strengthEngine.ts`), avec ou sans blocs
//   course / HYROX : c'est l'unique point d'entrée d'une nouvelle séance depuis le 06/08/2026.
//
// Frontière Rang/Maîtrise : seule la musculation écrit dans `exercises` / `exercise_sets`. Le contenu
// des autres disciplines vit dans `workouts.metadata` et `workout_segments`, jamais lus par le Rang.
// ============================================================

/** Identifiants stables des disciplines. */
export type DisciplineId = "muscu" | "hyrox" | "course" | "cardio" | "guided" | "autre";

// ---- Dialogue Sensei ----

export type SenseiAnswerValue = string | number | boolean | string[] | undefined;

/** Réponses accumulées par le dialogue, indexées par `SenseiQuestionSpec.id`. */
export type SenseiAnswers = Record<string, SenseiAnswerValue>;

export interface SenseiQuestionSpec {
  /** Clé dans SenseiAnswers. */
  id: string;
  prompt: string;
  type: "single-choice" | "multi-choice" | "number";
  options?: Array<{ value: string; label: string }>;
  defaultValue?: SenseiAnswerValue;
}

// ---- Résultat de génération ----

interface WorkoutTemplateExercise {
  name: string;
  sets: string;
  reps: string;
  weight: string;
  image_path: string | null;
}

/** Séance générée ou recopiée, relue dans WorkoutSheet avant enregistrement. */
export interface WorkoutTemplate {
  name: string;
  exercises: WorkoutTemplateExercise[];
  /** Blocs course / HYROX d'une séance hybride. */
  segments?: SessionSegment[];
  notes?: string;
  /** Explication des choix de Sensei, toujours tirée de données réelles, jamais un texte d'IA. */
  explanation?: string[];
}

/** Séance générique : une ligne `workouts` hors musculation, avant sauvegarde ou relue en base. */
export interface WorkoutRecordDraft {
  discipline: DisciplineId;
  name: string;
  duration_minutes: number;
  notes?: string;
  gym_location?: string;
  /** Données propres à la discipline. Jamais lu par le moteur de Rang. */
  metadata?: Record<string, unknown>;
}

// ---- Affichage générique d'une séance ----

/** Une statistique affichable : "Distance" / "5.2 km" — unités et mise en forme déjà décidées. */
export interface SessionStat {
  label: string;
  value: string;
}

/** Un bloc de la séance : une station HYROX, un fractionné, l'activité unique en cardio... */
export interface SessionSegment {
  label: string;
  stats: SessionStat[];
  /** Miroir numérique brut de `stats`, lu par l'historique et les records par exercice. */
  metrics?: Record<string, number>;
  /** Identité de l'exercice (`exercise_reference`), absente des séances antérieures au câblage. */
  exerciseId?: string | null;
}

/** Valeur d'une métrique de segment live (distance, allure, effort...). */
type LiveSegmentMetricValue = number | string;

/** Segment éditable posé au démarrage d'une séance active. */
export interface LiveSegmentSeed {
  label: string;
  metrics: Record<string, LiveSegmentMetricValue>;
}

/** Ligne de `workout_segments` à reformater à la clôture de la séance. */
export interface LiveSegmentRow {
  label: string;
  metrics: Record<string, LiveSegmentMetricValue>;
  completed: boolean;
}

export interface SessionView {
  title: string;
  /** Stats mises en avant en haut de carte (durée, type de séance...). */
  summaryStats: SessionStat[];
  segments: SessionSegment[];
  notes?: string;
}

// ---- Moteurs de discipline ----

export interface DisciplineEngine {
  id: DisciplineId;
  label: string;
  /** Nom d'icône Lucide, résolu par `DisciplineIcon` (zéro import React dans /lib). */
  icon: string;
  /** Classe Tailwind d'accent, appliquée telle quelle par l'UI. */
  accentClassName: string;
  /** Carte d'historique générique. Absent pour la musculation, affichée par WorkoutCard. */
  toSessionView?(record: WorkoutRecordDraft): SessionView;
  /** Reformate un segment live en SessionSegment, pour `workouts.metadata.segments` à la clôture. */
  formatLiveSegment?(segment: LiveSegmentRow): SessionSegment;
  /** Clés de métriques (SEGMENT_METRIC_CONFIG) que la carte de saisie propose pour une répétition de
   *  cet exercice, même encore vide. Absent : seulement les clés déjà saisies. */
  repMetricKeysFor?(exerciseLabel: string): string[];
}
