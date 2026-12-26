import { useEffect, useRef, useState } from "react";
import { CameraOff, ScanSearch } from "lucide-react";
import type { BodyCamera } from "@/hooks/useBodyCamera";
import { restTimer } from "@/hooks/useRestTimer";
import { readSet, type SetReader, type SetReading } from "@/lib/camera/readSet";
import type { Body, BodyPoint } from "@/lib/fitness/camera/body";
import type { Movement } from "@/lib/fitness/camera/movements";
import { playRepTick, playSetChime } from "@/lib/pwa/restChime";
import { cn } from "@/lib/utils";

/**
 * La série vue par la caméra : l'iPhone est posé à deux ou trois mètres, le compte se lit de là.
 * Le repos part tout seul quand la série s'arrête. Aucune image n'est enregistrée ni envoyée.
 */
export function PilotCamera({
  camera,
  movement,
  name,
  subtitle,
  planned,
  onEnd,
  onTurnOff,
  onIdentify,
}: {
  camera: BodyCamera;
  movement: Movement;
  name: string;
  subtitle: string;
  /** Les répétitions prévues. */
  planned: number | null;
  /** La série est finie, avec le compte ; `null` : rien de compté, ce qui était prévu fait foi. */
  onEnd: (reps: number | null) => void;
  onTurnOff: (reason: string | null) => void;
  /** Ce n'est pas l'exercice prévu : le mouvement filmé, en une image. */
  onIdentify: (strip: string) => void;
}) {
  const { stream, detector } = camera;
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const reader = useRef<SetReader | null>(null);
  // `null` : la caméra s'allume, ou le détecteur se charge.
  const [reading, setReading] = useState<SetReading | null>(null);
  const reps = reading?.reps ?? 0;

  // Pendant le repos cet écran n'est plus là : la caméra ne rend plus d'image.
  useEffect(() => {
    const screen = video.current;
    if (!stream || !screen) return;
    const setEnabled = (enabled: boolean) => {
      for (const track of stream.getVideoTracks()) track.enabled = enabled;
    };
    setEnabled(true);
    screen.srcObject = stream;
    screen.play().catch(() => undefined);
    return () => {
      setEnabled(false);
      screen.srcObject = null;
    };
  }, [stream]);

  const onReading = (next: SetReading) => {
    setReading(next);
    const { soundEnabled } = restTimer.getSettings();
    if (soundEnabled && next.reps > reps) playRepTick(next.reps === planned);
    if (!next.finished) return;
    if (soundEnabled) playSetChime();
    onEnd(next.reps);
  };
  const latest = useRef({ planned, onReading, onTurnOff });
  latest.current = { planned, onReading, onTurnOff };

  useEffect(() => {
    if (!stream || !detector || !video.current) return;
    const screen = video.current;
    const started = readSet({
      video: screen,
      detector,
      movement,
      planned: latest.current.planned,
      onBody: (body) => overlay.current && drawBody(overlay.current, screen, body),
      onReading: (next) => latest.current.onReading(next),
      onGiveUp: (reason) => latest.current.onTurnOff(reason),
    });
    reader.current = started;
    return () => started.stop();
  }, [stream, detector, movement]);

  return (
    <div className="relative h-full">
      {/* L'image du joueur, comme dans un miroir, puis le fondu qui rend les textes lisibles. */}
      <div className="absolute inset-x-0 top-0 aspect-[3/4] overflow-hidden bg-white/[0.04]">
        <div className="absolute inset-0 -scale-x-100">
          <video ref={video} autoPlay muted playsInline className="h-full w-full object-cover" />
          <canvas
            ref={overlay}
            className="absolute inset-0 h-full w-full object-cover text-primary-glow"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-background/85 via-transparent via-40% to-background" />
      </div>

      <div
        className="relative flex h-full flex-col px-5"
        style={{
          paddingTop: "max(1rem, env(safe-area-inset-top))",
          paddingBottom: "max(1.375rem, env(safe-area-inset-bottom))",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-balance font-card text-[30px] font-extrabold leading-[1.05] tracking-[-0.3px]">
              {name}
            </h1>
            <p className="mt-1 text-[16px] font-semibold text-foreground/80">{subtitle}</p>
          </div>
          <button type="button" onClick={() => onTurnOff(null)} className={cn(PILL, "shrink-0")}>
            <CameraOff aria-hidden className="h-[18px] w-[18px]" />
            Couper
          </button>
        </div>

        <div role="status" className="mt-auto flex flex-col items-center text-center">
          {reps > 0 && (
            <p
              className={cn(
                "font-card text-[clamp(200px,34dvh,300px)] font-extrabold leading-[0.82] tracking-[-0.02em]",
                planned !== null && reps >= planned ? "text-primary-glow" : "text-foreground",
              )}
            >
              {reps}
            </p>
          )}
          <p className="mt-3 min-h-[42px] text-balance font-card text-[38px] font-extrabold leading-[1.1]">
            {!reading
              ? "Je me prépare"
              : reading.secondsLeft !== null
                ? `Série finie dans ${reading.secondsLeft}`
                : !reading.visible
                  ? "Je ne te vois pas"
                  : reps === 0
                    ? "Vas-y, je compte"
                    : planned !== null && `sur ${planned}`}
          </p>
          {reps === 0 && (
            <p className="mt-1.5 text-balance text-[17px] leading-[23px] text-muted-foreground">
              Pose l'iPhone debout, à 2 ou 3 mètres, et mets-toi{" "}
              {movement.from === "side" ? "de profil" : "de face"}. Aucune image n'est enregistrée
              ni envoyée.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => reader.current && onIdentify(reader.current.strip())}
          disabled={!reading}
          className={cn(PILL, "mx-auto mt-5 disabled:invisible")}
        >
          <ScanSearch aria-hidden className="h-[18px] w-[18px]" />
          Un autre exercice ?
        </button>
        <button
          type="button"
          onClick={() => onEnd(reps > 0 ? reps : null)}
          className="mt-3.5 h-[clamp(68px,9.5dvh,84px)] shrink-0 rounded-[30px] bg-primary-bright font-card text-[34px] font-extrabold text-background active:scale-[0.98]"
        >
          Série faite
        </button>
      </div>
    </div>
  );
}

const PILL =
  "flex h-11 items-center gap-2 rounded-2xl bg-background px-3.5 text-[15px] font-semibold ring-1 ring-inset ring-white/10 active:scale-95";

type Bone = [from: BodyPoint, to: BodyPoint];

const limbsOf = ({ shoulder, elbow, wrist, hip, knee, ankle }: Body["left"]): Bone[] => [
  [shoulder, elbow],
  [elbow, wrist],
  [shoulder, hip],
  [hip, knee],
  [knee, ankle],
];

/** Le squelette du joueur, posé sur l'image : il montre que la caméra le suit. */
function drawBody(canvas: HTMLCanvasElement, video: HTMLVideoElement, body: Body | null) {
  const { videoWidth: width, videoHeight: height } = video;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  if (!body) return;
  ctx.strokeStyle = getComputedStyle(canvas).color;
  ctx.lineWidth = height / 130;
  ctx.lineCap = "round";
  const { left, right } = body;
  const bones: Bone[] = [
    [left.shoulder, right.shoulder],
    [left.hip, right.hip],
    ...limbsOf(left),
    ...limbsOf(right),
  ];
  for (const [from, to] of bones) {
    if (Math.min(from.seen, to.seen) < 0.5) continue;
    ctx.beginPath();
    ctx.moveTo(from.x * height, from.y * height);
    ctx.lineTo(to.x * height, to.y * height);
    ctx.stroke();
  }
}
