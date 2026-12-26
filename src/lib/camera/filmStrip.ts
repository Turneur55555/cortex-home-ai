/**
 * UNE RÉPÉTITION EN QUATRE IMAGES : ce que voit l'IA pour reconnaître un exercice.
 *
 * Une seule image fixe ne dit pas si on tire ou si on pousse. On garde donc quatre moments de la
 * dernière répétition. Ils restent en mémoire, le temps de la série ; ils ne partent que si le
 * joueur demande quel est l'exercice.
 *
 * Deux dessins en tout, réutilisés : iOS plafonne la mémoire des dessins et tarde à la rendre.
 */

const HEIGHT = 480;
const MOMENTS = 4;
/** Le rouleau : une photo toutes les 300 ms, cinq secondes en arrière. */
const EVERY_MS = 300;
const ROLL = 16;

export interface FilmStrip {
  /** À chaque image lue, avec le nombre de répétitions vues jusque-là. */
  follow: (reps: number, now: number) => void;
  /** JPEG. Rien ne s'est encore répété : l'image de maintenant. */
  toDataUrl: () => string;
  /** Rend la mémoire. */
  close: () => void;
}

export function startFilmStrip(video: HTMLVideoElement): FilmStrip {
  const width = Math.round((HEIGHT * video.videoWidth) / video.videoHeight);
  const newDrawing = (photos: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = width * photos;
    canvas.height = HEIGHT;
    return canvas;
  };
  const copy = (from: CanvasImageSource, fromX: number, to: HTMLCanvasElement, toX: number) => {
    const size = [width, HEIGHT] as const;
    if (from === video) to.getContext("2d")?.drawImage(from, toX, 0, ...size);
    else to.getContext("2d")?.drawImage(from, fromX, 0, ...size, toX, 0, ...size);
  };

  const roll = newDrawing(ROLL);
  const strip = newDrawing(MOMENTS);
  // Photos prises depuis la dernière répétition gardée. Marcher vers l'iPhone n'en fait pas une.
  let taken = 0;
  let takenAt = -Infinity;
  let reps = 0;
  let hasMovement = false;
  return {
    follow(seen, now) {
      if (now - takenAt >= EVERY_MS) {
        copy(video, 0, roll, (taken % ROLL) * width);
        taken += 1;
        takenAt = now;
      }
      if (seen > reps && taken >= MOMENTS) {
        const first = Math.max(0, taken - ROLL);
        for (let moment = 0; moment < MOMENTS; moment += 1) {
          const photo = first + Math.floor((moment * (taken - first)) / MOMENTS);
          copy(roll, (photo % ROLL) * width, strip, moment * width);
        }
        taken = 0;
        hasMovement = true;
      }
      reps = seen;
    },
    toDataUrl() {
      if (hasMovement) return strip.toDataURL("image/jpeg", 0.82);
      const now = newDrawing(1);
      copy(video, 0, now, 0);
      return now.toDataURL("image/jpeg", 0.82);
    },
    close() {
      roll.width = 0;
      strip.width = 0;
    },
  };
}
