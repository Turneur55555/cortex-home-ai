import type { BookStatus, SagaKind } from "./types";

/** Les mots de chaque catégorie : on lit un tome, on voit une saison, on finit un jeu. */
interface KindWords {
  /** Le nom de la catégorie, au singulier et sur un bouton. */
  label: string;
  /** Une étape : « tome », « saison ». */
  step: string;
  steps: string;
  /** « le tome », « la saison ». */
  theStep: string;
  status: Record<BookStatus, string>;
  /** « 2 tomes lus », « 1 saison vue ». */
  done: { one: string; many: string };
  creator: string;
  /** L'unité de `pages`. */
  length: { label: string; one: string; many: string } | null;
  search: string;
}

export const KIND_WORDS: Record<SagaKind, KindWords> = {
  book: {
    label: "Livre",
    step: "tome",
    steps: "tomes",
    theStep: "le tome",
    status: { to_read: "À lire", reading: "En cours", read: "Lu" },
    done: { one: "lu", many: "lus" },
    creator: "Auteur",
    length: { label: "Pages", one: "page", many: "pages" },
    search: "Titre, saga, manga, ISBN…",
  },
  show: {
    label: "Série",
    step: "saison",
    steps: "saisons",
    theStep: "la saison",
    status: { to_read: "À voir", reading: "En cours", read: "Vue" },
    done: { one: "vue", many: "vues" },
    creator: "Diffusion",
    length: { label: "Épisodes", one: "épisode", many: "épisodes" },
    search: "Le titre d'origine marche le mieux",
  },
  movie: {
    label: "Film",
    step: "film",
    steps: "films",
    theStep: "le film",
    status: { to_read: "À voir", reading: "En cours", read: "Vu" },
    done: { one: "vu", many: "vus" },
    creator: "Réalisation",
    length: { label: "Minutes", one: "minute", many: "minutes" },
    search: "Un film ou une saga",
  },
  game: {
    label: "Jeu",
    step: "jeu",
    steps: "jeux",
    theStep: "le jeu",
    status: { to_read: "À jouer", reading: "En cours", read: "Fini" },
    done: { one: "fini", many: "finis" },
    creator: "Studio",
    length: null,
    search: "Un jeu ou une saga",
  },
};

const count = (n: number, one: string, many: string) =>
  `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;

/** « 736 pages », « 8 épisodes », « 2 h 06 ». */
export function describeLength(kind: SagaKind, length: number | null): string | null {
  const words = KIND_WORDS[kind].length;
  if (!length || !words) return null;
  if (kind !== "movie") return count(length, words.one, words.many);
  const minutes = String(length % 60).padStart(2, "0");
  return length < 60 ? `${length} min` : `${Math.floor(length / 60)} h ${minutes}`;
}

export const formatNumber = (volume: number): string => String(volume).replace(".", ",");
