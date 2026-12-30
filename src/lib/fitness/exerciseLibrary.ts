/**
 * LA BIBLIOTHÈQUE D'EXERCICES, vue par son nom : l'animation, les muscles, le temps.
 *
 * Logique PURE, sans réseau : à la salle, l'image et les muscles d'un exercice se trouvent même
 * hors connexion. La liste est dans `exerciseLibrary.data.ts`.
 */

import { SUPABASE_URL } from "@/config/supabase-project";
import { normalize } from "./exerciseCatalog";
import { LIBRARY, PRACTISED } from "./exerciseLibrary.data";
import type { MuscleId } from "./muscleMapping";

/** Sa licence demande de citer l'auteur là où l'animation se regarde. */
export const LIBRARY_CREDIT = "Open Exercises Dataset, Laurent Wu, CC BY 4.0";

const IMAGES = `${SUPABASE_URL}/storage/v1/object/public/exercise-catalog`;

const MUSCLES: Record<string, MuscleId> = {
  p: "pectoraux",
  d: "dos",
  e: "epaules",
  b: "biceps",
  t: "triceps",
  a: "abdos",
  o: "obliques",
  q: "quadriceps",
  i: "ischio",
  f: "fessiers",
  m: "mollets",
  z: "trapeze",
  v: "avant-bras",
  l: "lombaires",
};

interface LibraryEntry {
  image: string;
  /** `null` : déjà fait avant la bibliothèque, les règles de l'app répondent pour lui. */
  work: { primary: MuscleId[]; secondary: MuscleId[]; timed: boolean } | null;
}

const muscles = (letters = "") => [...letters].map((letter) => MUSCLES[letter]);

function parse(line: string): [name: string, entry: LibraryEntry] {
  const [name, image, codes] = line.split("|");
  if (!codes) return [normalize(name), { image, work: null }];
  const [primary, secondary] = codes.replace("*", "").split(".");
  return [
    normalize(name),
    {
      image,
      work: {
        primary: muscles(primary),
        secondary: muscles(secondary),
        timed: codes.endsWith("*"),
      },
    },
  ];
}

let entries: Map<string, LibraryEntry> | null = null;

function entryOf(name: string | null | undefined): LibraryEntry | undefined {
  // Lue au premier besoin : l'ouverture de l'app n'attend pas 1 200 lignes.
  entries ??= new Map([LIBRARY, PRACTISED].flatMap((list) => list.trim().split("\n")).map(parse));
  return name ? entries.get(normalize(name)) : undefined;
}

/** Ce qu'un exercice de la bibliothèque fait travailler, et s'il se compte au temps. */
export function libraryWork(name: string) {
  return entryOf(name)?.work ?? null;
}

/** L'animation du mouvement, ou `null` si la bibliothèque ne le montre pas. */
export function exerciseAnimation(name: string | null | undefined): string | null {
  const entry = entryOf(name);
  return entry ? `${IMAGES}/animations/${entry.image}.webp` : null;
}

/** L'image d'un exercice dans une liste : la vignette de son animation, sinon la photo du joueur. */
export function exerciseThumbnail(
  name: string | null | undefined,
  photo?: string | null,
): string | null {
  const entry = entryOf(name);
  return entry ? `${IMAGES}/thumbnails/${entry.image}.webp` : (photo ?? null);
}

/** L'image d'une carte de la collection : trait clair, muscle or, fond transparent. */
export function exerciseGoldImage(name: string): string | null {
  const entry = entryOf(name);
  return entry ? `${IMAGES}/gold/${entry.image}.webp` : null;
}
