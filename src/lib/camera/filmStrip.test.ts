// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startFilmStrip } from "./filmStrip";

/** Une photo est l'instant de la vidéo où elle a été prise ; un dessin, ses photos par emplacement. */
const video = { videoWidth: 720, videoHeight: 960, moment: "" };
const WIDTH = 360;
const drawings = new Map<HTMLCanvasElement, string[]>();
const photosOf = (canvas: HTMLCanvasElement) => {
  const photos = drawings.get(canvas) ?? [];
  drawings.set(canvas, photos);
  return photos;
};

beforeEach(() => {
  drawings.clear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return {
      drawImage: (source: typeof video | HTMLCanvasElement, ...numbers: number[]) => {
        if (source instanceof HTMLCanvasElement) {
          photosOf(this)[numbers[4] / WIDTH] = photosOf(source)[numbers[0] / WIDTH];
        } else photosOf(this)[numbers[0] / WIDTH] = source.moment;
      },
    } as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return `${this.width}x${this.height} ${photosOf(this).join(" ")}`;
  });
});
afterEach(() => vi.restoreAllMocks());

/** Filme à 15 images par seconde ; `rep` compte une répétition à la fin du geste. */
function start() {
  const film = startFilmStrip(video as unknown as HTMLVideoElement);
  let now = 0;
  let reps = 0;
  return {
    film,
    play(name: string, seconds: number, { rep = false } = {}) {
      for (let t = 0; t < seconds * 1000; t += 67) {
        now += 67;
        video.moment = `${name}@${(t / 1000).toFixed(1)}`;
        film.follow(reps, now);
      }
      if (rep) film.follow((reps += 1), now);
    },
  };
}

describe("filmStrip — ce que voit l'IA quand on lui demande l'exercice", () => {
  it("quatre moments de la dernière répétition, dans l'ordre", () => {
    const { film, play } = start();
    play("installation", 6);
    play("un", 3, { rep: true });
    play("deux", 3, { rep: true });
    const [size, ...moments] = film.toDataUrl().split(" ");
    expect(size).toBe("1440x480");
    expect(moments.map((m) => m.split("@")[0])).toEqual(["deux", "deux", "deux", "deux"]);
    const times = moments.map((m) => Number(m.split("@")[1]));
    expect(times[0]).toBeLessThan(0.4);
    expect(times[3]).toBeGreaterThan(1.8);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it("marcher vers l'iPhone n'efface pas le mouvement filmé", () => {
    const { film, play } = start();
    play("série", 3, { rep: true });
    play("marche", 10);
    expect(film.toDataUrl()).not.toContain("marche");
  });

  it("rien ne s'est répété : l'image de maintenant, la machine au moins", () => {
    const { film, play } = start();
    play("assis", 4);
    video.moment = "maintenant";
    expect(film.toDataUrl()).toBe("360x480 maintenant");
  });

  it("deux dessins pour toute une série, et leur mémoire est rendue", () => {
    const { film, play } = start();
    for (let rep = 0; rep < 12; rep += 1) play("série", 3, { rep: true });
    expect(drawings.size).toBe(2);
    film.close();
    expect([...drawings.keys()].map((canvas) => canvas.width)).toEqual([0, 0]);
  });
});
