import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { JOINTS, type Body, type Joint, type Side } from "./body";
import { movementOf } from "./movements";
import { watchSet, type SetView, type SetWatcher } from "./repCounter";

const FRAME_MS = 67;
const HIDDEN = { x: 0, y: 0, seen: 0 };
const EVERYWHERE = { seen: 1, x: 0.5, size: 0.25 };

/** Un bonhomme de profil : `elbow`, l'angle du coude ; `arm`, celui du bras avec le buste. */
function figure(
  { elbow, arm = 20 }: { elbow: number; arm?: number },
  { x, size, seen }: Partial<typeof EVERYWHERE> = {},
): Body {
  const place = { ...EVERYWHERE, ...(x && { x }), ...(size && { size }) };
  const towards = (from: { x: number; y: number }, degrees: number, length: number) => {
    const angle = (degrees * Math.PI) / 180;
    return { x: from.x + Math.sin(angle) * length, y: from.y + Math.cos(angle) * length, seen: 1 };
  };
  const shoulder = { x: place.x, y: 0.3, seen: 1 };
  const elbowAt = towards(shoulder, arm, place.size * 0.6);
  const side: Record<Joint, typeof shoulder> = {
    shoulder,
    elbow: elbowAt,
    wrist: towards(elbowAt, arm + 180 - elbow, place.size * 0.5),
    hip: { x: place.x, y: 0.3 + place.size, seen: 1 },
    knee: { x: place.x, y: 0.3 + place.size * 1.8, seen: 1 },
    ankle: { x: place.x, y: 0.3 + place.size * 2.6, seen: 1 },
  };
  const hidden = Object.fromEntries(JOINTS.map((joint) => [joint, HIDDEN]));
  return { left: side, right: seen === 0 ? (hidden as typeof side) : side };
}

/** Une horloge et un compteur : `play` déroule un mouvement, image par image. */
function film(watcher: SetWatcher) {
  let time = 0;
  let view: SetView | null = null;
  const shown: number[] = [];
  return {
    play(seconds: number, pose: (t: number) => Body | null) {
      for (let t = 0; t < seconds * 1000 && !view?.finished; t += FRAME_MS) {
        time += FRAME_MS;
        view = watcher.see(pose(t / 1000), time);
        shown.push(view.reps);
      }
      return view!;
    },
    shown,
  };
}

const REP_SECONDS = 3;
const REST = figure({ elbow: 165 });
/** Un tirage : bras tendu, coude plié à 65 degrés, bras tendu. */
const pull = (t: number, place?: Parameters<typeof figure>[1]) =>
  figure({ elbow: 115 + 50 * Math.cos((2 * Math.PI * t) / REP_SECONDS) }, place);

const ROW = movementOf("Tirage horizontal assis poitrine")!.follow;

describe("watchSet — compter une série", () => {
  it("dix tirages, dix répétitions, une de plus à la fois", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => REST);
    expect(set.play(10 * REP_SECONDS, pull).reps).toBe(10);
    // Le premier geste ne s'affiche pas encore : une répétition seule pourrait être l'installation.
    expect([...new Set(set.shown)]).toEqual([0, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("le repos annonce la fin, puis termine la série avec le bon compte", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => REST);
    set.play(10 * REP_SECONDS, pull);
    const announced = set.play(6, () => REST);
    expect(announced.finished).toBe(false);
    expect(announced.endsIn).toBeGreaterThan(0);
    const ended = set.play(10, () => REST);
    expect(ended).toMatchObject({ finished: true, reps: 10 });
  });

  it("souffler deux secondes entre deux répétitions ne termine rien", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => REST);
    set.play(8 * REP_SECONDS, pull);
    set.play(2, () => REST);
    expect(set.play(2 * REP_SECONDS, pull)).toMatchObject({ finished: false, reps: 10 });
  });

  it("arrêtée bien avant ce qui était prévu, elle attend que le joueur la valide", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => REST);
    set.play(4 * REP_SECONDS, pull);
    expect(set.play(30, () => REST)).toMatchObject({ finished: false, endsIn: null, reps: 4 });
  });

  it("sans fin prévue, elle recompte après une longue pause au lieu de se figer", () => {
    const set = film(watchSet(ROW, Infinity));
    set.play(2, () => REST);
    set.play(5 * REP_SECONDS, pull);
    expect(set.play(20, () => REST)).toMatchObject({ finished: false, reps: 5 });
    expect(set.play(3 * REP_SECONDS, pull).reps).toBe(3);
  });

  it("un bras caché par la machine ne change pas le compte", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => figure({ elbow: 165 }, { seen: 0 }));
    expect(set.play(10 * REP_SECONDS, (t) => pull(t, { seen: 0 })).reps).toBe(10);
  });

  it("trembler, ou un point qui saute, ne compte pas", () => {
    const set = film(watchSet(ROW, 10));
    let image = 0;
    const view = set.play(20, () => {
      image += 1;
      const jump = image % 25 === 0 ? -90 : 0;
      return figure({ elbow: 160 + 6 * Math.sin(image) + jump });
    });
    expect(view.reps).toBe(0);
  });

  it("un geste isolé n'affiche rien : s'asseoir, saisir la barre", () => {
    const set = film(watchSet(ROW, 10));
    set.play(2, () => REST);
    set.play(REP_SECONDS, pull);
    set.play(12, () => REST);
    expect(new Set(set.shown)).toEqual(new Set([0]));
  });

  it("marcher jusqu'à l'iPhone après la série n'ajoute aucune répétition", () => {
    const set = film(watchSet(ROW, 12));
    set.play(2, () => REST);
    set.play(10 * REP_SECONDS, pull);
    set.play(1, () => REST);
    // Les bras balancent, le corps grandit à l'image.
    const view = set.play(3, (t) => {
      const swing = Math.sin((2 * Math.PI * t) / 1.2);
      return figure({ elbow: 145 + 20 * swing, arm: 25 * swing }, { size: 0.25 / (1 - t * 0.27) });
    });
    expect(view.reps).toBe(10);
  });

  it("personne devant la caméra : elle le dit, et ne compte rien", () => {
    const set = film(watchSet(ROW, 10));
    expect(set.play(5, () => null)).toMatchObject({ visible: false, reps: 0 });
    expect(set.play(1, () => REST).visible).toBe(true);
  });
});

describe("watchSet — de vraies séries filmées", () => {
  const { sets, aspect } = JSON.parse(
    readFileSync(resolve(process.cwd(), "src/lib/fitness/camera/filmedSets.fixture.json"), "utf-8"),
  ) as {
    aspect: number;
    sets: Array<{ exercise: string; reps: number; points: string[]; frames: number[][] }>;
  };

  it.each(sets.map((set) => [set.exercise, set] as const))(
    "%s : le compte de la vidéo, installation et fin comprises",
    (name, { points, frames, reps }) => {
      const watcher = watchSet(movementOf(name)!.follow, reps);
      let view: SetView | null = null;
      for (const [time, ...values] of frames) {
        const unseen = () => Object.fromEntries(JOINTS.map((j) => [j, HIDDEN])) as Body[Side];
        const body: Body = { left: unseen(), right: unseen() };
        points.forEach((point, index) => {
          const [side, joint] = point.split(".") as [Side, Joint];
          const [x, y, seen] = values.slice(index * 3, index * 3 + 3);
          body[side][joint] = { x: (x / 1000) * aspect, y: y / 1000, seen: seen / 10 };
        });
        view = watcher.see(values.length > 0 ? body : null, time);
      }
      expect(view?.reps).toBe(reps);
    },
  );
});
