/**
 * LIRE UNE SÉRIE À LA CAMÉRA : image après image, le compte.
 *
 * Fait le lien entre la vidéo, le détecteur de posture et la règle de comptage
 * (`lib/fitness/camera/repCounter.ts`). Tout se passe sur l'iPhone.
 */

import { startFilmStrip, type FilmStrip } from "@/lib/camera/filmStrip";
import type { PoseDetector } from "@/lib/camera/poseDetector";
import type { Body } from "@/lib/fitness/camera/body";
import { ANY_MOVE, type Movement } from "@/lib/fitness/camera/movements";
import { watchSet } from "@/lib/fitness/camera/repCounter";

/** 15 images par seconde : aussi juste que 30 (mesuré), pour deux fois moins de calcul. */
const FRAME_MS = 62;
/** Sous 7 images par seconde, le compte devient faux (mesuré) : on le dit, on ne devine pas. */
const TOO_SLOW_MS = 140;
/** Le démarrage du détecteur est toujours lent : il ne compte pas dans la cadence. */
const WARM_UP_FRAMES = 6;
/** Un corps perdu un instant n'est pas un corps parti. */
const LOST_MS = 1000;
const ABSENT_MS = 3 * 60_000;

/** Ce que l'écran montre. */
export interface SetReading {
  reps: number;
  visible: boolean;
  /** Avant de tenir la série pour finie ; `null` tant qu'elle peut continuer. */
  secondsLeft: number | null;
  finished: boolean;
}

export interface SetReader {
  /** Le mouvement filmé, en une image (`filmStrip.ts`). */
  strip: () => string;
  stop: () => void;
}

export function readSet({
  video,
  detector,
  movement,
  planned,
  onBody,
  onReading,
  onGiveUp,
}: {
  video: HTMLVideoElement;
  detector: PoseDetector;
  movement: Movement;
  planned: number | null;
  /** À chaque image lue. */
  onBody: (body: Body | null) => void;
  /** Dès la première image, puis quand ce que l'écran montre a changé. */
  onReading: (reading: SetReading) => void;
  /** La caméra ne sert plus à rien, et pourquoi. */
  onGiveUp: (reason: string) => void;
}): SetReader {
  const counter = watchSet(movement.follow, planned);
  // L'exercice filmé n'est peut-être pas celui qui est prévu : un second regard, sans a priori, qui
  // ne tient jamais la série pour finie.
  const anyMove = watchSet(ANY_MOVE, Infinity);
  let film: FilmStrip | null = null;
  let reading: SetReading | null = null;
  let request = 0;
  let frames = 0;
  let readAt = 0;
  let seenAt = -Infinity;
  let presentAt: number | null = null;
  let pace = FRAME_MS;

  const giveUp = (reason: string) => {
    cancelAnimationFrame(request);
    onGiveUp(reason);
  };

  const look = (now: number) => {
    request = requestAnimationFrame(look);
    if (now - readAt < FRAME_MS || video.readyState < video.HAVE_CURRENT_DATA) return;
    frames += 1;
    // Un arrêt isolé (alerte d'iOS) ne fait pas un iPhone lent : chaque écart est borné.
    if (frames > WARM_UP_FRAMES) pace += (Math.min(now - readAt, 400) - pace) * 0.05;
    readAt = now;
    if (pace > TOO_SLOW_MS) return giveUp("L'iPhone est trop lent pour bien compter.");

    let body: Body | null;
    try {
      body = detector.detect(video, now);
    } catch {
      return giveUp("La caméra s'est arrêtée. Réessaie.");
    }
    onBody(body);
    // À la première image seulement : avant, la vidéo ne connaît pas sa taille.
    film ??= startFilmStrip(video);
    film.follow(anyMove.see(body, now).reps, now);
    const { reps, visible, endsIn, finished } = counter.see(body, now);
    if (visible) seenAt = now;
    if (body || presentAt === null) presentAt = now;
    if (now - presentAt > ABSENT_MS) return giveUp("Personne devant la caméra : je l'ai éteinte.");

    const next: SetReading = {
      reps,
      visible: now - seenAt < LOST_MS,
      secondsLeft: endsIn === null ? null : Math.ceil(endsIn / 1000),
      finished,
    };
    const isSame = (Object.keys(next) as Array<keyof SetReading>).every(
      (key) => next[key] === reading?.[key],
    );
    if (isSame) return;
    reading = next;
    onReading(next);
  };

  request = requestAnimationFrame(look);
  return {
    strip: () => film?.toDataUrl() ?? "",
    stop() {
      cancelAnimationFrame(request);
      film?.close();
    },
  };
}
