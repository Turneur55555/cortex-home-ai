/**
 * LE DÉTECTEUR DE POSTURE : une image de la caméra, les points du corps.
 *
 * MediaPipe (Google, licence Apache-2.0) calcule sur l'iPhone : aucune image ne part. Programme et
 * modèle sont servis par Icortex, jamais par un tiers : 15 Mo chargés au premier usage de la
 * caméra, puis gardés hors connexion par le Service Worker.
 *
 * ⚠️ Version figée à 0.10.21. À partir de la 1.0, la bibliothèque envoie des statistiques d'usage à
 * Google, sans réglage pour le couper (constaté le 26/12/2026).
 */

import modelAssetPath from "@/assets/pose/pose_landmarker_lite.task?url";
import { bodyFromLandmarks, type Body } from "@/lib/fitness/camera/body";
// Par leur chemin : le paquet n'ouvre pas ces fichiers à l'import par son nom.
import wasmLoaderPath from "../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url";
import wasmBinaryPath from "../../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url";

export interface PoseDetector {
  /** Le corps sur l'image affichée, ou `null` si personne n'est vu. `time` croissant, en ms. */
  detect: (video: HTMLVideoElement, time: number) => Body | null;
  close: () => void;
}

export async function loadPoseDetector(): Promise<PoseDetector> {
  const { PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const landmarker = await PoseLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath, delegate: "CPU" }, runningMode: "VIDEO", numPoses: 1 },
  );
  return {
    detect(video, time) {
      const [landmarks] = landmarker.detectForVideo(video, time).landmarks;
      return landmarks ? bodyFromLandmarks(landmarks, video.videoWidth / video.videoHeight) : null;
    },
    close: () => landmarker.close(),
  };
}
