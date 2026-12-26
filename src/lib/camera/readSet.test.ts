import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const film = vi.hoisted(() => ({ follow: vi.fn(), toDataUrl: vi.fn(), close: vi.fn() }));
const startFilmStrip = vi.hoisted(() => vi.fn());
vi.mock("@/lib/camera/filmStrip", () => ({ startFilmStrip }));

import { JOINTS, type Body } from "@/lib/fitness/camera/body";
import { movementOf } from "@/lib/fitness/camera/movements";
import { readSet, type SetReading } from "./readSet";

/** Un bonhomme immobile : ici, seul compte ce que la lecture fait des images. */
const point = { x: 0.5, y: 0.5, seen: 1 };
const side = Object.fromEntries(JOINTS.map((joint) => [joint, point])) as Body["left"];
const SOMEONE: Body = { left: side, right: side };

let nextFrame: FrameRequestCallback | null;
let now: number;
/** Fait passer le temps à la cadence de l'écran. */
const pass = (ms: number, every: number) => {
  for (const end = now + ms; now < end && nextFrame; ) {
    now += every;
    const frame = nextFrame;
    nextFrame = null;
    frame(now);
  }
};

function start(detect: () => Body | null, video = { readyState: 4, HAVE_CURRENT_DATA: 2 }) {
  const readings: SetReading[] = [];
  const onGiveUp = vi.fn();
  const onBody = vi.fn();
  const reader = readSet({
    video: video as HTMLVideoElement,
    detector: { detect, close: () => undefined },
    movement: movementOf("Tirage horizontal assis poitrine")!,
    planned: 10,
    onBody,
    onReading: (reading) => readings.push(reading),
    onGiveUp,
  });
  return { reader, readings, onGiveUp, onBody };
}

beforeEach(() => {
  vi.clearAllMocks();
  startFilmStrip.mockReturnValue(film);
  now = 0;
  nextFrame = null;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    nextFrame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    nextFrame = null;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("readSet — lire une série à la caméra", () => {
  it("lit environ 15 images par seconde, et ne prévient l'écran que si quelque chose change", () => {
    const { onBody, readings } = start(() => SOMEONE);
    pass(10_000, 16);
    expect(onBody.mock.calls.length).toBeGreaterThan(140);
    expect(onBody.mock.calls.length).toBeLessThan(165);
    expect(readings).toEqual([{ reps: 0, visible: true, secondsLeft: null, finished: false }]);
  });

  it("rien n'est lu tant que la vidéo n'a pas d'image : elle ne connaît pas encore sa taille", () => {
    const video = { readyState: 0, HAVE_CURRENT_DATA: 2 };
    const { onBody } = start(() => SOMEONE, video);
    pass(1_000, 33);
    expect(onBody).not.toHaveBeenCalled();
    expect(startFilmStrip).not.toHaveBeenCalled();
    video.readyState = 4;
    pass(1_000, 33);
    expect(onBody).toHaveBeenCalled();
    expect(startFilmStrip).toHaveBeenCalledTimes(1);
  });

  it("un corps perdu un instant reste là ; perdu plus d'une seconde, elle le dit", () => {
    let seen = true;
    const { readings } = start(() => (seen ? SOMEONE : null));
    pass(2_000, 33);
    seen = false;
    pass(800, 33);
    expect(readings.at(-1)?.visible).toBe(true);
    pass(500, 33);
    expect(readings.at(-1)?.visible).toBe(false);
  });

  it("sous 7 images par seconde, elle s'arrête au lieu de mal compter", () => {
    const { onGiveUp } = start(() => SOMEONE);
    pass(20_000, 200);
    expect(onGiveUp).toHaveBeenCalledExactlyOnceWith("L'iPhone est trop lent pour bien compter.");
  });

  it("à 10 images par seconde, ou après un arrêt isolé, elle continue", () => {
    const { onGiveUp } = start(() => SOMEONE);
    pass(20_000, 100);
    pass(5_000, 5_000);
    pass(20_000, 100);
    expect(onGiveUp).not.toHaveBeenCalled();
  });

  it("personne pendant trois minutes : elle s'éteint", () => {
    const { onGiveUp } = start(() => null);
    pass(170_000, 100);
    expect(onGiveUp).not.toHaveBeenCalled();
    pass(20_000, 100);
    expect(onGiveUp).toHaveBeenCalledExactlyOnceWith(
      "Personne devant la caméra : je l'ai éteinte.",
    );
  });

  it("le détecteur tombe en panne : la séance continue sans lui", () => {
    const { onGiveUp } = start(() => {
      throw new Error("WebGL perdu");
    });
    pass(1_000, 33);
    expect(onGiveUp).toHaveBeenCalledExactlyOnceWith("La caméra s'est arrêtée. Réessaie.");
  });

  it("arrêtée, elle ne lit plus rien", () => {
    const { reader, onBody } = start(() => SOMEONE);
    pass(1_000, 33);
    const read = onBody.mock.calls.length;
    reader.stop();
    pass(1_000, 33);
    expect(onBody.mock.calls.length).toBe(read);
    expect(film.close).toHaveBeenCalledTimes(1);
  });
});
