import { useEffect, useRef, useState } from "react";
import { smallCopy } from "@/lib/camera/frame";
import { readProductCode } from "@/lib/camera/productCode";

export type CameraState = "off" | "opening" | "live" | "refused";

/** Au dos, assez fine pour lire un code-barres. Jamais le micro. */
const CAPTURE: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
};
const LOOK_EVERY_MS = 220;
const CODE_IMAGE_SIDE = 960;

type Lamp = MediaTrackCapabilities & { torch?: boolean };

/**
 * La caméra du viseur, allumée tant que `wanted` est vrai. Dans une autre app, elle s'éteint ; au retour, elle
 * se rallume. `onCode` : un code-barres passe devant elle, lu deux fois de suite pour ne pas en inventer un.
 */
export function useViewfinderCamera(wanted: boolean, onCode: ((code: string) => void) | null) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [state, setState] = useState<CameraState>("off");
  /** `null` : cet appareil n'a pas de lampe, ou ne la prête pas. */
  const [lamp, setLamp] = useState<boolean | null>(null);
  const heard = useRef(onCode);
  heard.current = onCode;

  useEffect(() => {
    if (!wanted) return;
    let turn = 0;
    let stream: MediaStream | null = null;

    const release = (opened: MediaStream) => opened.getTracks().forEach((t) => t.stop());
    const close = () => {
      turn += 1;
      if (stream) release(stream);
      stream = null;
      track.current = null;
      setLamp(null);
    };
    const open = async () => {
      close();
      const mine = turn;
      setState("opening");
      try {
        const opened = await navigator.mediaDevices.getUserMedia(CAPTURE);
        // Acceptée trop tard, l'écran déjà quitté : elle ne reste pas allumée.
        if (mine !== turn) return release(opened);
        stream = opened;
        const video = videoRef.current;
        if (video) {
          video.srcObject = opened;
          await video.play().catch(() => undefined);
        }
        if (mine !== turn) return;
        track.current = opened.getVideoTracks()[0] ?? null;
        const can = track.current?.getCapabilities?.() as Lamp | undefined;
        setLamp(can?.torch ? false : null);
        setState("live");
      } catch {
        if (mine === turn) setState("refused");
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void open();
      else {
        close();
        setState("off");
      }
    };

    void open();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      close();
      setState("off");
    };
  }, [wanted]);

  const isLooking = state === "live" && onCode != null;
  useEffect(() => {
    if (!isLooking) return;
    let alive = true;
    let timer: number | undefined;
    let last: string | null = null;
    let looks = 0;
    const look = async () => {
      const video = videoRef.current;
      if (video && video.readyState >= 2 && video.videoWidth > 0) {
        looks += 1;
        const image = smallCopy(video, CODE_IMAGE_SIDE, looks % 3 === 0);
        const code = await readProductCode(image).catch(() => null);
        if (!alive) return;
        if (code && code === last) heard.current?.(code);
        last = code ?? last;
      }
      timer = window.setTimeout(() => void look(), LOOK_EVERY_MS);
    };
    void look();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [isLooking]);

  const toggleLamp = async () => {
    const on = !lamp;
    const torch = { torch: on } as MediaTrackConstraintSet;
    await track.current?.applyConstraints({ advanced: [torch] }).then(
      () => setLamp(on),
      () => setLamp(null),
    );
  };

  return { videoRef, state, lamp, toggleLamp };
}
