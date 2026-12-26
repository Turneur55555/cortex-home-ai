/**
 * CE QUE LA CAMÉRA PEUT COMPTER, EXERCICE PAR EXERCICE : LA RÈGLE, EN PUR.
 *
 * Logique PURE (zéro React, zéro caméra, zéro réseau, zéro couleur).
 *
 * Un exercice se range dans un mouvement d'après son nom : quelles articulations suivre, de quel
 * côté est l'effort, et d'où filmer. `null` : la caméra ne sait pas le compter (poignets, gainage,
 * mollets, étirements…), et l'écran ne la propose pas. Mieux vaut ne rien proposer que mal compter.
 */

import type { Measure } from "@/lib/fitness/camera/body";
import type { Follow, Turn } from "@/lib/fitness/camera/repCounter";

/** D'où le mouvement se voit le mieux. */
export type CameraSide = "front" | "side";

export interface Movement {
  follow: Follow[];
  from: CameraSide;
}

const follow = (moves: Partial<Record<Measure, Turn>>): Follow[] =>
  (Object.entries(moves) as Array<[Measure, Turn]>).map(([measure, turn]) => ({ measure, turn }));

const move = (from: CameraSide, moves: Partial<Record<Measure, Turn>>): Movement => ({
  from,
  follow: follow(moves),
});

const PULL_DOWN = move("side", { elbow: "low", hand: "low", arm: "low" });
const ROW = move("side", { elbow: "low", reach: "low", arm: "low" });
/** Les coudes restent hauts : l'angle du bras ne dit rien. */
const FACE_PULL = move("side", { elbow: "low", reach: "low" });
const FLY = move("front", { spread: "low" });
/** Poulie haute : les mains descendent en se rejoignant ; poulie basse : elles montent. */
const FLY_DOWN = move("front", { spread: "low", hand: "low", arm: "low" });
const FLY_UP = move("front", { spread: "low", hand: "high" });
const PRESS = move("side", { elbow: "high", reach: "high" });
/** À la barre ou aux haltères, on part bras tendus : le milieu de la répétition est en bas. */
const BENCH = move("side", { elbow: "low", reach: "low" });
const SHOULDER_PRESS = move("front", { elbow: "high", hand: "high", arm: "high" });
const RAISE = move("front", { arm: "high", hand: "high" });
const FRONT_RAISE = move("side", { arm: "high", hand: "high" });
const CURL = move("side", { elbow: "low", hand: "high", reach: "low" });
const PUSH_DOWN = move("side", { elbow: "high", hand: "low", reach: "high" });
/** À la poulie, on part bras pliés. À l'haltère ou à la barre, on part bras tendus. */
const OVERHEAD_CABLE = move("side", { elbow: "high", reach: "high" });
const OVERHEAD_WEIGHT = move("side", { elbow: "low", hand: "low" });
const SQUAT = move("side", { knee: "low", hip: "low", rise: "low" });
/** Les jambes alternent : l'angle des hanches compterait une répétition sur deux. */
const LUNGE = move("side", { knee: "low", rise: "low" });

/** Sans savoir quel est l'exercice : tout ce qui bouge. Compte moins juste, voit que ça se répète. */
export const ANY_MOVE: readonly Follow[] = follow({
  elbow: "low",
  arm: "low",
  hand: "low",
  reach: "low",
  spread: "low",
  hip: "low",
  knee: "low",
  rise: "low",
});

/** La première règle qui répond l'emporte : le plus précis d'abord. Noms sans accents. */
const RULES: ReadonlyArray<[pattern: RegExp, movement: Movement | null]> = [
  // Trop petit, immobile, ou pas une série de répétitions.
  [/poignet|wrist|avant.?bras|forearm|finger|doigt/, null],
  [/isometr|gainage|planche|plank|^chaise|\bhold\b|farmer|carry|marche|walk/, null],
  [/mollet|calf|shrug|haussement|cou\b|neck|twist|woodchop|abducteur|adducteur/, null],
  [/etirement|stretch|echauffement|retour au calme|mobilit|activation|flow|\(ex\b/, null],

  // Jambes, avant « curl », « extension » et « presse ».
  [/leg.?curl|ischio|hamstring|nordic/, move("side", { knee: "low" })],
  [/leg.?ext|extension.*(jambe|genou|quadri)/, move("side", { knee: "high" })],
  [/leg.?press|presse.*(cuisse|jambe)|presse a|hack/, move("side", { knee: "low", hip: "low" })],
  [/fente|lunge|bulgare|step.?up/, LUNGE],
  [/squat|thruster|wall.?ball/, SQUAT],
  [/hip.?thrust|pont|bridge|fessier/, move("side", { hip: "high" })],
  [/roumain|romanian|jambes? tendues?|good.?morning/, move("side", { hip: "low" })],
  [/souleve|deadlift|extension (du )?dos|back.?ext|hyperext/, move("side", { hip: "high" })],
  [/releve.*(jambe|genou)|(leg|knee).?raise/, move("side", { hip: "low" })],
  [/crunch|sit.?up|releve de buste/, move("side", { hip: "low" })],

  // Épaules, avant « tirage » et « écarté ».
  [/rotation interne/, move("front", { spread: "low", reach: "low", hand: "low" })],
  [/rotation externe|rotation.*epaule/, move("front", { spread: "high", reach: "high" })],
  [/rotation/, null],
  [
    /(reverse|inverse|revers|arriere).*(fly|butterfly|ecarte|pec)|oiseau|rear.?delt.*(fly|raise)/,
    RAISE,
  ],
  [/face.?pull|rear.?delt|arriere delt/, FACE_PULL],
  [/elevation.*frontal|front.?raise/, FRONT_RAISE],
  [/elevation|lateral.?raise|y.?raise/, RAISE],
  [/(developpe|press).*(militaire|epaule|nuque)|shoulder.?press|overhead.?press/, SHOULDER_PRESS],
  [/push.?press|arnold|military/, SHOULDER_PRESS],

  // Dos.
  [/pull.?over|straight.?arm|bras tendus/, move("side", { arm: "low", hand: "low" })],
  [/tirage (horizontal|assis|bas)|rowing|\brow\b/, ROW],
  [/tirage|traction|pull.?(down|up)|chin.?up/, PULL_DOWN],

  // Pectoraux.
  [/(ecarte|\bfly).*(haute|high)/, FLY_DOWN],
  [/(ecarte|\bfly).*(basse|low)/, FLY_UP],
  [/ecarte|\bfly|butterfly|cross.?over|pec.?deck|vis.a.vis/, FLY],
  [/dips?\b/, move("side", { elbow: "low", reach: "low", hand: "high" })],
  [/pompe|push.?up/, move("side", { elbow: "low" })],
  [/(developpe|bench).*(barre|haltere|barbell|dumbbell)|developpe couche$/, BENCH],
  [/chest|developpe|\bpress\b|presse|serratus/, PRESS],

  // Bras.
  [/(triceps|extension).*(poulie|cable|corde).*(tete|nuque|overhead|dos a)/, OVERHEAD_CABLE],
  [/(triceps|extension).*(tete|nuque|overhead)|au front|skull/, OVERHEAD_WEIGHT],
  [/push.?down|kick.?back|triceps|extension.*(poulie|corde|cable)/, PUSH_DOWN],
  [/curl|biceps/, CURL],
];

const plain = (name: string) =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Comment la caméra suit cet exercice, ou `null` si elle ne sait pas le compter. */
export function movementOf(exerciseName: string): Movement | null {
  const name = plain(exerciseName);
  return RULES.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}
