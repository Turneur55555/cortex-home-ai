/**
 * G28 — LE TEXTE DE CE QU'ON PARTAGE : TITRE, PHRASE, NOM DE FICHIER. EN PUR.
 *
 * Logique PURE (zéro React, zéro DOM). Chaque moment partageable signe de la même façon : le nom du
 * produit vient de `lib/brand.ts`, jamais écrit en dur — c'est ce qui garantit qu'aucune carte ne
 * circule sous une autre graphie que les autres.
 *
 * Que des faits : chaque chiffre est lu dans ce qui est partagé, et une valeur nulle n'est jamais
 * affichée (« 0 kg » ne dit rien d'une semaine sans charge).
 */

import { BRAND_NAME } from "@/lib/brand";
import { describeSeconds } from "@/lib/fitness/timedSets";
import { formatKg } from "@/lib/fitness/todayCard";

interface ShareCopy {
  /** Titre de la feuille de partage native. */
  title: string;
  /** Phrase qui accompagne l'image. */
  text: string;
  /** Nom du fichier PNG (partage natif ou téléchargement). */
  filename: string;
}

const plural = (count: number, one: string, many: string): string =>
  `${count} ${count > 1 ? many : one}`;

/** Une séance (`lib/fitness/sessionShare.ts`). */
export function sessionShareCopy(session: {
  name: string;
  date: string;
  sets: number;
  volumeKg: number;
}): ShareCopy {
  const parts = [plural(session.sets, "série", "séries")];
  if (session.volumeKg > 0) parts.push(`${formatKg(session.volumeKg)} kg`);
  return {
    title: `${session.name} — ${BRAND_NAME}`,
    text: `${session.name} : ${parts.join(" · ")} 💪`,
    filename: `${BRAND_NAME.toLowerCase()}-seance-${session.date}.png`,
  };
}

/** Bilan d'une semaine (F26). */
export function weekShareCopy(report: {
  weekStart: string;
  weekNumber: number;
  sessions: number;
  sets: number;
  volumeKg: number;
}): ShareCopy {
  const parts = [
    plural(report.sessions, "séance", "séances"),
    plural(report.sets, "série", "séries"),
  ];
  if (report.volumeKg > 0) parts.push(`${formatKg(report.volumeKg)} kg`);
  return {
    title: `Ma semaine ${report.weekNumber} — ${BRAND_NAME}`,
    text: parts.join(" · "),
    filename: `${BRAND_NAME.toLowerCase()}-semaine-${report.weekStart}.png`,
  };
}

/** Record d'un exercice. */
export function recordShareCopy(input: {
  exerciseName: string;
  weight: number;
  reps: number;
  /** Le temps tenu, pour un exercice au temps. */
  seconds?: number;
}): ShareCopy {
  const kg = input.weight.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  const mark = `${kg} kg × ${input.seconds ? describeSeconds(input.seconds) : input.reps}`;
  return {
    title: `Record battu — ${BRAND_NAME}`,
    text: `${input.exerciseName} : ${mark} 💪`,
    filename: `${BRAND_NAME.toLowerCase()}-record.png`,
  };
}
