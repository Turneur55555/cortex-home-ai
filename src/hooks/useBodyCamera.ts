import { useEffect, useRef, useState } from "react";
import { loadPoseDetector, type PoseDetector } from "@/lib/camera/poseDetector";

export interface BodyCamera {
  /** L'image, dès que le joueur a accepté la caméra. */
  stream: MediaStream | null;
  /** Le détecteur, une fois chargé : quelques secondes la première fois. */
  detector: PoseDetector | null;
}

const OFF: BodyCamera = { stream: null, detector: null };

/** Frontale : le joueur se voit et lit le compte de loin. Jamais le micro. */
const CAPTURE: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
};

/** Sans caméra accessible, rien ne la propose. */
export const canFilm = () =>
  typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

function refusal(error: unknown): string {
  // Après un refus, iOS peut ne plus poser la question tant que l'app n'a pas redémarré.
  return error instanceof DOMException && error.name === "NotAllowedError"
    ? "Caméra refusée. Ferme et rouvre Icortex, puis accepte la caméra."
    : "La caméra ne répond pas. Réessaie.";
}

/**
 * La caméra et son détecteur, allumés tant que `wanted` est vrai et jamais autrement : tout chemin
 * qui le rend faux (exercice changé, séance finie, écran quitté) éteint la caméra pour de bon.
 * `onOff` : elle n'a pas pu s'allumer ou vient de s'éteindre, avec la raison à dire s'il y en a une.
 */
export function useBodyCamera(wanted: boolean, onOff: (reason: string | null) => void): BodyCamera {
  const [camera, setCamera] = useState(OFF);
  const off = useRef(onOff);
  off.current = onOff;

  useEffect(() => {
    if (!wanted) return;
    let isCurrent = true;
    // Une seule raison, la première : refusée hors connexion, elle n'en donne pas deux.
    const turnOff = (reason: string | null) => {
      if (!isCurrent) return;
      isCurrent = false;
      off.current(reason);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") turnOff(null);
    };

    const opening = navigator.mediaDevices.getUserMedia(CAPTURE);
    opening.then(
      (stream) => {
        if (!isCurrent) return;
        setCamera((known) => ({ ...known, stream }));
        for (const track of stream.getTracks()) {
          track.addEventListener("ended", () => turnOff("La caméra s'est éteinte."));
        }
        document.addEventListener("visibilitychange", onVisibilityChange);
      },
      (error: unknown) => turnOff(refusal(error)),
    );
    const loading = loadPoseDetector();
    loading.then(
      (detector) => isCurrent && setCamera((known) => ({ ...known, detector })),
      () => turnOff("La caméra a besoin de réseau la première fois."),
    );

    return () => {
      isCurrent = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      setCamera(OFF);
      // Même si elles arrivent après coup : une caméra acceptée trop tard ne reste pas allumée.
      opening.then(
        (stream) => stream.getTracks().forEach((track) => track.stop()),
        () => undefined,
      );
      loading.then(
        (detector) => detector.close(),
        () => undefined,
      );
    };
  }, [wanted]);

  return camera;
}
