// De quel aliment s'agit-il ? — zéro React, zéro réseau.
//
// Le journal porte des noms de base de données : « Beverages, MONSTER energy drink, low carb »,
// « Harissa (sauce au piment), préemballée ». Pour montrer un repas d'un coup d'œil, il en faut deux
// choses : la FAMILLE, qui désigne le dessin (`components/fitness/meals/FoodItem.tsx`), et un NOM COURT.
//
// Une famille inconnue n'est pas une erreur : l'aliment garde son nom, avec une assiette neutre.

import { plainFoodName } from "./habits";

export const FOOD_FAMILIES = [
  "autre",
  "avocat",
  "baies",
  "banane",
  "beurre-cacahuete",
  "cacahuetes",
  "cafe",
  "canette",
  "carotte",
  "cereales",
  "cerises",
  "chocolat",
  "chou-rouge",
  "dessert",
  "edamame",
  "fraise",
  "framboises",
  "fromage-blanc",
  "kiwi",
  "lait",
  "oeuf",
  "pain",
  "patate-douce",
  "piment",
  "poisson",
  "poulet",
  "proteine",
  "raisin",
  "riz",
  "salade",
  "saumon",
  "viande",
  "yaourt",
] as const;

export type FoodFamily = (typeof FOOD_FAMILIES)[number];

/**
 * Famille, nom court (tel qu'il s'écrit au milieu d'une phrase), motif sur le nom sans accents ni
 * majuscules (`plainFoodName`).
 *
 * L'ORDRE COMPTE, la première règle qui correspond gagne : « saumon, riz et petits pois » est du
 * saumon, « yaourt à la fraise » un yaourt. `\b` devant « oeuf » n'est pas un détail : sans lui, le
 * bœuf devient un œuf.
 */
const RULES: ReadonlyArray<readonly [FoodFamily, string, RegExp]> = [
  ["autre", "huile", /^huile\b/],

  // Boissons et poudres
  ["cafe", "café au lait", /\bcafe au lait|\blatte\b|\bcappuccino/],
  ["cafe", "café", /\bcafe\b|\bespresso/],
  ["cafe", "thé", /^the\b/],
  ["canette", "Monster", /\bmonster\b/],
  ["canette", "boisson énergisante", /\benergy drink|\benergisante|\bred ?bull/],
  ["canette", "soda", /\bsoda\b|\bcoca\b/],
  ["proteine", "whey", /\bwhey\b/],
  ["proteine", "caséine", /\bcasein/],
  ["proteine", "protéine en poudre", /\bproteines? en poudre|\bprotein powder/],
  ["lait", "boisson végétale", /\bboisson\b.*\b(amande|avoine|soja|riz|coco|noisette)/],
  ["lait", "lait", /^lait\b/],

  // Viandes, poissons, œufs : c'est d'eux que viennent les protéines, ils passent devant le reste
  ["poulet", "cordon bleu", /\bcordon bleu/],
  ["poulet", "kebab", /\bkebab\b.*\b(poulet|dinde|volaille)/],
  ["poulet", "poulet", /\bpoulet|\bchicken|\bvolaille/],
  ["poulet", "dinde", /\bdinde/],
  ["viande", "kebab", /\bkebab/],
  ["viande", "steak", /\bsteak/],
  ["viande", "bœuf", /\bboeuf/],
  ["viande", "foie gras", /\bfoie gras/],
  ["viande", "jambon", /\bjambon/],
  ["viande", "viande", /\bviande|\bveau\b|\bagneau|\bporc\b|\bcanard/],
  ["saumon", "saumon", /\bsaumon/],
  ["riz", "riz", /^riz\b/],
  ["poisson", "thon", /\bthon\b/],
  ["poisson", "sushi", /\bsushi|\bmaki/],
  ["poisson", "anchois", /\banchois/],
  ["poisson", "crevettes", /\bcrevette/],
  ["poisson", "poisson", /\bpoisson|\bcabillaud|\bcolin\b|\bsurimi|\bsardine|\bmaquereau/],
  ["oeuf", "œufs", /\boeufs?\b|\beggs?\b(?! noodles?)|\bomelette/],

  // Tartinables, céréales, oléagineux
  ["beurre-cacahuete", "peanut butter", /\bpeanut butter|\bbeurre de caca/],
  ["beurre-cacahuete", "pâte à tartiner", /\bpate a tartiner|\bnutella/],
  ["cereales", "crispies", /\bcrispies/],
  ["cereales", "céréales", /\bcereale|\bgranola|\bmuesli|\bavoine|\bporridge/],
  ["cacahuetes", "cacahuètes", /\bcacahuete|\bcacahouete|\bpeanut/],
  ["cacahuetes", "amandes", /\bamande/],
  ["cacahuetes", "noix", /\bnoix\b(?! de coco)|\bpistache|\bnoisette/],

  // Laitages et desserts
  ["fromage-blanc", "fromage blanc", /\bfromage blanc/],
  ["fromage-blanc", "petit suisse", /\bpetits?[ -]suisses?/],
  ["fromage-blanc", "cottage", /\bcottage/],
  ["fromage-blanc", "skyr", /\bskyr/],
  ["yaourt", "yaourt", /\byaourt|\byog/],
  ["yaourt", "Hipro", /\bhipro/],
  ["dessert", "fine vanille", /\bfine vanille/],
  ["dessert", "glace", /\bglaces?\b|\bsorbet/],
  ["dessert", "crème dessert", /\bcreme dessert|\bdanette|\bmousse\b/],
  ["pain", "pain", /\bpains?\b/],
  ["chocolat", "chocolat", /^chocolat|\bchocolat (noir|blanc|au lait)/],

  // Piments, légumes, accompagnements
  ["piment", "harissa", /\bharissa/],
  ["piment", "sriracha", /\bsriracha/],
  ["piment", "piment", /\bpiment/],
  ["carotte", "carottes", /\bcarotte/],
  ["patate-douce", "patate douce", /\bpatates? douces?/],
  ["patate-douce", "pommes de terre", /\bpommes? de terre|\bfrites\b/],
  ["edamame", "edamame", /\bedamame/],
  ["edamame", "petits pois", /\bpetits pois/],
  ["edamame", "haricots verts", /\bharicots? verts?/],
  ["chou-rouge", "chou rouge", /\bchou rouge/],
  ["salade", "salade", /\bsalade(?! de fruits)|\blaitue/],
  ["salade", "roquette", /\broquette/],
  ["salade", "épinards", /\bepinard/],
  ["salade", "chou", /\bchou (blanc|vert|kale|chinois)/],
  ["avocat", "avocat", /\bavocat|\bguacamole/],

  // Fruits — « banane mûre » avant les mûres, « tomates cerises » jamais une cerise
  ["banane", "banane", /\bbanane/],
  ["kiwi", "kiwi", /\bkiwi/],
  ["baies", "myrtilles", /\bmyrtille/],
  ["raisin", "raisin", /\braisin/],
  ["baies", "mûres", /^mures?\b/],
  ["fraise", "fraises", /\bfraise/],
  ["framboises", "framboises", /\bframboise/],
  ["cerises", "cerises", /^cerises?\b/],

  ["riz", "riz", /\briz\b/],
];

/** « Blanc de poulet cru (origine France), barquette » → « blanc de poulet ». */
function shortFoodName(name: string): string {
  const short = name
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .replace(/\s+\d+\s*%/g, " ")
    .replace(/\s+(crue?s?|cuite?s?)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return short.toLocaleLowerCase("fr-FR").replace(/oeuf/g, "œuf");
}

export const capitalizeFood = (name: string) =>
  name.charAt(0).toLocaleUpperCase("fr-FR") + name.slice(1);

/** La famille d'un aliment et son nom court, sans majuscule (sauf une marque : « Monster »). */
export function recognizeFood(name: string | null | undefined): {
  family: FoodFamily;
  label: string;
} {
  const plain = plainFoodName(name);
  const rule = RULES.find(([, , pattern]) => pattern.test(plain));
  if (rule) return { family: rule[0], label: rule[1] };
  return { family: "autre", label: shortFoodName(name ?? "") || "aliment" };
}
