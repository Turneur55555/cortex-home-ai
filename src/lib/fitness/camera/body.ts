/**
 * LE CORPS VU PAR LA CAMÉRA : DES POINTS AUX MESURES, EN PUR.
 *
 * Logique PURE (zéro React, zéro caméra, zéro réseau, zéro couleur).
 *
 * Le détecteur de posture place 33 points sur le corps, image par image. Douze suffisent à suivre
 * un exercice de musculation : épaules, coudes, poignets, hanches, genoux, chevilles. On en tire
 * des mesures qui ne dépendent ni de la taille du joueur ni de sa distance : des angles, et des
 * longueurs comptées en « bustes » (la distance épaules-hanches).
 */

export type Side = "left" | "right";
export type Joint = "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle";

/** `x` et `y` en hauteurs d'image (origine en haut à gauche) ; `seen` : certitude de 0 à 1. */
export interface BodyPoint {
  x: number;
  y: number;
  seen: number;
}

export type Body = Record<Side, Record<Joint, BodyPoint>>;

/** Un point tel que le rend le détecteur : `x` et `y` en fraction de la largeur et de la hauteur. */
export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

/** Numéros des points dans le modèle de posture (BlazePose, 33 points). */
const LANDMARK_INDEX: Record<Side, Record<Joint, number>> = {
  left: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  right: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
};

export const SIDES: readonly Side[] = ["left", "right"];
export const JOINTS: readonly Joint[] = ["shoulder", "elbow", "wrist", "hip", "knee", "ankle"];

/** `aspect` : largeur de l'image divisée par sa hauteur ; sans lui, les angles seraient faux. */
export function bodyFromLandmarks(landmarks: readonly Landmark[], aspect: number): Body {
  const side = (name: Side) =>
    Object.fromEntries(
      JOINTS.map((joint) => {
        const point = landmarks[LANDMARK_INDEX[name][joint]];
        return [joint, { x: point.x * aspect, y: point.y, seen: point.visibility ?? 0 }];
      }),
    ) as Record<Joint, BodyPoint>;
  return { left: side("left"), right: side("right") };
}

// ── Géométrie ───────────────────────────────────────────────────────────

const distance = (a: BodyPoint, b: BodyPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/** L'angle au sommet `b`, en degrés : 180 = membre tendu. */
function angleAt(a: BodyPoint, b: BodyPoint, c: BodyPoint): number {
  const ab = Math.atan2(a.y - b.y, a.x - b.x);
  const cb = Math.atan2(c.y - b.y, c.x - b.x);
  const turn = Math.abs(ab - cb) % (2 * Math.PI);
  return (Math.min(turn, 2 * Math.PI - turn) * 180) / Math.PI;
}

const middle = (a: BodyPoint, b: BodyPoint): BodyPoint => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  seen: Math.min(a.seen, b.seen),
});

export const shouldersOf = (body: Body) => middle(body.left.shoulder, body.right.shoulder);
const hipsOf = (body: Body) => middle(body.left.hip, body.right.hip);

/** Longueur du buste à l'écran : l'unité de toutes les longueurs. */
export const trunkLength = (body: Body) => distance(shouldersOf(body), hipsOf(body));

// ── Mesures ─────────────────────────────────────────────────────────────

/**
 * Ce qu'on suit d'un mouvement. Angles en degrés : `elbow`, `arm` (bras écarté du buste), `hip`,
 * `knee`. Longueurs en bustes : `hand` (hauteur de la main au-dessus de l'épaule), `reach`
 * (distance main-épaule), `spread` (écart entre les mains), `rise` (hauteur des hanches au-dessus
 * des chevilles).
 */
export type Measure = "elbow" | "arm" | "hand" | "reach" | "hip" | "knee" | "rise" | "spread";

interface Reading {
  value: number;
  /** Certitude du moins sûr des points utilisés. */
  seen: number;
}

/** `trunk` : longueur de référence du buste (stable, pas celle de cette image). */
export function readMeasure(body: Body, side: Side, measure: Measure, trunk: number): Reading {
  const { shoulder, elbow, wrist, hip, knee, ankle } = body[side];
  const sure = (...points: BodyPoint[]) => Math.min(...points.map((p) => p.seen));
  switch (measure) {
    case "elbow":
      return { value: angleAt(shoulder, elbow, wrist), seen: sure(shoulder, elbow, wrist) };
    case "arm":
      return { value: angleAt(hip, shoulder, elbow), seen: sure(hip, shoulder, elbow) };
    case "hand":
      return { value: (shoulder.y - wrist.y) / trunk, seen: sure(shoulder, wrist) };
    case "reach":
      return { value: distance(shoulder, wrist) / trunk, seen: sure(shoulder, wrist) };
    case "hip":
      return { value: angleAt(shoulder, hip, knee), seen: sure(shoulder, hip, knee) };
    case "knee":
      return { value: angleAt(hip, knee, ankle), seen: sure(hip, knee, ankle) };
    case "rise":
      return { value: (ankle.y - hip.y) / trunk, seen: sure(hip, ankle) };
    case "spread": {
      const [left, right] = [body.left.wrist, body.right.wrist];
      return { value: distance(left, right) / trunk, seen: sure(left, right) };
    }
  }
}
