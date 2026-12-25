// Coefficient de difficulté d'un exercice, déduit de son nom (1.0 = isolation, 2.0 = soulevé de terre).

import { normalize } from "./exerciseCatalog";

interface DifficultyRule {
  pattern: RegExp;
  coef: number;
}

const DIFFICULTY_RULES: DifficultyRule[] = [
  { pattern: /soulev(e|é) de terre|deadlift/, coef: 2.0 },
  { pattern: /\bsquat\b|hack squat|front squat|goblet/, coef: 1.8 },
  { pattern: /d(e|é)velopp(e|é) couch(e|é)|bench press/, coef: 1.6 },
  { pattern: /d(e|é)velopp(e|é) militaire|overhead press|d(e|é)velopp(e|é) nuque/, coef: 1.6 },
  { pattern: /traction|pull ?up|chin ?up/, coef: 1.6 },
  { pattern: /\bdips?\b/, coef: 1.5 },
  { pattern: /rowing|d(e|é)velopp(e|é)|presse|fentes?|lunge|clean|snatch|thruster/, coef: 1.4 },
  { pattern: /machine convergente|smith/, coef: 1.2 },
  { pattern: /\bmachine\b|guid(e|é)/, coef: 1.1 },
  {
    pattern:
      /curl|extension|(e|é)cart(e|é)|(e|é)l(e|é)vation|kickback|pull ?over|shrug|crunch|leg raise/,
    coef: 1.0,
  },
];

export function exerciseDifficulty(name: string): number {
  const n = normalize(name);
  for (const rule of DIFFICULTY_RULES) {
    if (rule.pattern.test(n)) return rule.coef;
  }
  return 1.2;
}
