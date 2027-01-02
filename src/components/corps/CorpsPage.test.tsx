// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SanteFacts } from "@/hooks/useSanteFacts";
import { addDaysYMD } from "@/lib/dates";
import type { CorpsDoor } from "@/lib/fitness/corpsSearch";

/**
 * « Sur la balance » : ce que la page montre, ce qu'elle tait quand elle ne sait pas, et ce que chaque
 * toucher ouvre ou enregistre. Les calculs ont leurs tests (`bodyBoard`, `sevenDays`, `checkIn`).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = "2027-03-31";
const day = (ago: number) => addDaysYMD(TODAY, -ago);

const data = vi.hoisted(() => ({
  rows: undefined as unknown,
  facts: {} as unknown,
  pastMeals: undefined as unknown,
  sessions: undefined as unknown,
  supplements: undefined as unknown,
  intakes: undefined as unknown,
  documents: [] as unknown,
  analyses: [] as unknown,
  addMeasure: vi.fn(),
  deleteMeasure: vi.fn(),
  deletePhotos: vi.fn(),
  setIntake: vi.fn(),
  updateSupplement: vi.fn(),
  createSupplement: vi.fn(),
  updateTargets: vi.fn(),
}));
const mutation = (mutate = vi.fn()) => ({ mutate, mutateAsync: mutate, isPending: false });

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useLocalToday", () => ({ useLocalToday: () => TODAY }));
vi.mock("@/hooks/useSyncAttentionIndicator", () => ({ useSyncAttentionIndicator: () => null }));
vi.mock("@/lib/offline/syncQueueSummary", () => ({ describeSyncAttention: () => null }));
vi.mock("@/hooks/useSanteFacts", () => ({ useSanteFacts: () => data.facts }));
vi.mock("@/hooks/useBodyTracking", () => ({
  useBodyMeasurements: () => ({ data: data.rows }),
  useAddBodyMeasurement: () => mutation(data.addMeasure),
  useDeleteBodyMeasurement: () => mutation(data.deleteMeasure),
}));
vi.mock("@/hooks/use-fitness", () => ({
  useTrainingHistory: () => ({ data: data.sessions }),
  useAddBodyMeasurement: () => mutation(data.addMeasure),
  useUpdateBodyMeasurement: () => mutation(),
}));
vi.mock("@/hooks/useNutritionData", () => ({
  useNutritionRange: () => ({ data: data.pastMeals }),
  useNutrition: () => ({ data: [] }),
}));
vi.mock("@/hooks/useNutritionDayClosures", () => ({ useClosedNutritionDates: () => new Set() }));
vi.mock("@/hooks/use-supplements", () => ({
  useAllSupplements: () => ({ data: data.supplements }),
  useSupplementIntakes: () => ({ data: data.intakes }),
  useSetIntake: () => mutation(data.setIntake),
  useUpdateSupplement: () => mutation(data.updateSupplement),
  useCreateSupplement: () => mutation(data.createSupplement),
  useDeleteSupplement: () => mutation(),
}));
vi.mock("@/hooks/use-documents", () => ({
  useDocuments: () => ({ data: data.documents }),
  wasNeverAnalyzed: ({ summary }: { summary: string | null }) => summary === null,
}));
vi.mock("@/hooks/usePhysicalGoal", () => ({
  useUpdatePhysicalGoalTargets: () => mutation(data.updateTargets),
}));
vi.mock("@/hooks/useBodyPhotoEstimate", () => ({
  useBodyPhotoAnalyses: () => ({ data: data.analyses }),
  useDeleteBodyPhotoAnalysis: () => mutation(data.deletePhotos),
}));
// Ces feuilles ont leurs propres données ; ici, seul compte ce qui les ouvre.
vi.mock("@/components/corps/GoalSheet", () => ({
  GoalSheet: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <button type="button" data-testid="objectif" onClick={onClose}>
        Fermer l'objectif
      </button>
    ) : null,
}));
vi.mock("@/components/corps/ScansSheet", () => ({
  ScansSheet: ({ open }: { open: boolean }) => (open ? <div data-testid="scans" /> : null),
}));
vi.mock("@/components/corps/MealJournalSheet", () => ({ MealJournalSheet: () => null }));
vi.mock("@/components/corps/CompositionSheet", () => ({ CompositionSheet: () => null }));
vi.mock("@/components/fitness/MetabolicProfileSheet", () => ({
  MetabolicProfileSheet: () => <div data-testid="profil" />,
}));

import { CorpsPage } from "./CorpsPage";

const measure = (date: string, values: Record<string, number | string>) => ({
  id: `m-${date}`,
  date,
  created_at: `${date}T07:00:00Z`,
  weight: null,
  body_fat: null,
  body_fat_method: null,
  source_document_id: null,
  notes: null,
  ...values,
});
/** Deux séances de mesures, et des pesées tout au long des huit dernières semaines. */
const ROWS = [
  measure(day(300), { weight: 90 }),
  measure(day(120), { weight: 78 }),
  measure(day(80), { chest: 100, waist: 92, hips: 98, left_arm: 34, right_arm: 34 }),
  ...[50, 49, 48].map((ago) => measure(day(ago), { weight: 80 })),
  measure(day(20), {
    chest: 101,
    waist: 90.4,
    hips: 98,
    left_arm: 35,
    right_arm: 35,
    weight: 80.6,
    body_fat: 20,
    body_fat_method: "bioimpedance",
  }),
  ...[2, 1, 0].map((ago) => measure(day(ago), { weight: 81 })),
].reverse();

const LOADED = {
  goal: false,
  goals: false,
  body: false,
  profile: false,
  nutrition: false,
  range: false,
  workouts: false,
  activity: false,
  todayActivity: false,
};
const FACTS = {
  loading: LOADED,
  physicalGoal: {
    id: "g1",
    startedAt: day(50),
    targetWeightKg: 65,
    targetBodyFatPercent: null,
    bodyFatProjection: { projectedWeightAtTargetBFKg: null },
  },
  energy: { bmr: 1704, calibration: { adaptiveTdeeKcal: 2420 }, tdee: { totalKcal: 2420 } },
  calories: { goal: 1900 },
  macros: { current: { proteins: 150, carbs: 180, fats: 60 } },
  profile: { sex: "homme", incomplete: false },
  activity: {
    latest: { date: day(3), restingHr: { value: 52 } },
    week: { sessionCount: 3, caloriesBurned: 900 },
    recovery: { status: "insufficient_data" },
  },
};
const SUPPLEMENTS = [
  { id: "s1", name: "Créatine", dosage: "3", unit: "G", notes: null, is_active: true },
  { id: "s2", name: "Zinc", dosage: null, unit: null, notes: null, is_active: false },
];
/** Deux repas principaux : la journée compte comme notée en entier. */
const fullDay = (date: string, proteins: number) => [
  { date, meal: "dejeuner", calories: 900, proteins },
  { date, meal: "diner", calories: 900, proteins },
];

let container: HTMLDivElement;
let root: Root;
const onDoorClosed = vi.fn();
const clean = (text: string | null | undefined) =>
  (text ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
const text = () => clean(document.body.textContent);
const show = (door?: CorpsDoor) =>
  act(() => root.render(<CorpsPage door={door} onDoorClosed={onDoorClosed} />));
const nameOf = (element: Element) =>
  clean(element.getAttribute("aria-label") ?? element.textContent);
const button = (name: string | RegExp) => {
  const found = [...document.body.querySelectorAll<HTMLElement>("button")].find((element) =>
    typeof name === "string" ? nameOf(element) === name : name.test(nameOf(element)),
  );
  if (!found) throw new Error(`Bouton « ${name} » introuvable`);
  return found;
};
const click = (name: string | RegExp) => act(async () => button(name).click());
const type = (selector: string, value: string) =>
  act(async () => {
    const input = document.body.querySelector<HTMLInputElement>(selector)!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const submit = (selector: string) =>
  act(async () => {
    document.body
      .querySelector<HTMLInputElement>(selector)!
      .form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
/** « Séance » → « 2 jours sur 7 » ; vide quand la source ne se lit pas. */
const habit = (name: string) => {
  const label = [...container.querySelectorAll("#habitudes a, #habitudes button")].find((element) =>
    clean(element.textContent).startsWith(name),
  )!;
  return clean(label.parentElement!.lastElementChild!.textContent);
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  Object.assign(data, {
    rows: ROWS,
    facts: FACTS as unknown as SanteFacts,
    pastMeals: [...fullDay(day(1), 80), ...fullDay(day(2), 40)],
    sessions: [
      { status: "completed", date: day(0) },
      { status: "completed", date: day(1) },
      { status: "completed", date: day(1) },
      { status: "active", date: day(3) },
    ],
    supplements: SUPPLEMENTS,
    intakes: [{ supplement_id: "s1", date: day(1) }],
    documents: [{ summary: null }, { summary: "Lu" }],
    analyses: [],
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Corps — ce que la page montre", () => {
  it("le corps, chaque tour à sa place avec son écart, le poids sous les pieds", () => {
    show();
    expect(text()).toContain("Mesures du 11 mars, écarts depuis janvier");
    expect(nameOf(button(/taille/))).toBe("90,4 cmtaille−1,6");
    expect(nameOf(button(/poitrine/))).toBe("101 cmpoitrine+1");
    // Les deux bras se valent : un seul suffit, sans préciser le côté.
    expect(nameOf(button(/bras/))).toBe("35 cmbras+1");
    expect(nameOf(button(/cuisse droite/))).toBe("?cuisse droite");
    expect(nameOf(button(/^Poids/))).toBe("Poids : 81 kg, aujourd'hui");
    expect(nameOf(button(/pouls/))).toBe("52 bpmpouls, 28 mars");
  });

  it("toucher le corps ouvre les scans, toucher une mesure ouvre son historique", async () => {
    show();
    await click("Mes scans");
    expect(document.querySelector('[data-testid="scans"]')).not.toBeNull();
    await click(/taille/);
    expect(document.querySelector('[data-testid="scans"]')).toBeNull();
    expect(document.querySelector('[role="dialog"]')?.getAttribute("aria-label")).toBe("Taille");
  });

  it("l'année : le chemin fait, et ce qui a été repris depuis le creux", () => {
    show();
    expect(text()).toContain("−9 kgdepuis juin");
    expect(text()).toContain("+3 kgrepris depuis décembre");
  });

  it("l'énergie : visé, brûlé, et ce que la balance en dit", () => {
    show();
    const energy = clean(container.querySelector('[aria-labelledby="ton-energie"]')?.textContent);
    expect(energy).toContain("Tu vises1 900 kcal par jour");
    expect(energy).toContain("Tu brûles≈ 2 400 kcal par jour");
    // 1 kg de plus en sept semaines : environ 150 kcal par jour au-dessus de la dépense.
    expect(energy).toContain("Ta balance dit que tu manges≈ 2 550 kcal par jour");
    expect(energy).toContain("L'écart est dans les jours non notés");
  });

  it("les sept derniers jours : un jour par case, une séance en cours ne compte pas", () => {
    show();
    expect(habit("Séance")).toBe("2 jours sur 7");
    expect(habit("Repas notés")).toBe("2 jours sur 7");
    expect(habit("150 g de protéines")).toBe("1 jour sur 7");
    expect(habit("Pesée")).toBe("3 jours sur 7");
    expect(habit("Créatine, 3 g")).toBe("1 jour sur 7");
    expect(text()).toContain("1 à relancer");
  });
});

describe("Corps — quand on ne sait pas, on ne l'invente pas", () => {
  it("tant que les séances et les repas ne sont pas lus : aucun compte, aucune dépense", () => {
    data.sessions = undefined;
    data.pastMeals = undefined;
    data.facts = { ...FACTS, loading: { ...LOADED, workouts: true } };
    show();
    expect(habit("Séance")).toBe("");
    expect(habit("Repas notés")).toBe("");
    expect(habit("Pesée")).toBe("3 jours sur 7");
    expect(text()).not.toContain("Tu brûles");
  });

  it("les mesures ne se chargent pas : la page le dit, elle n'affiche pas un corps vide", () => {
    data.rows = undefined;
    show();
    expect(text()).toContain("Tes mesures ne se chargent pas. Vérifie ta connexion.");
    expect(text()).not.toContain("Me peser");
    expect(habit("Pesée")).toBe("");
  });

  it("un compte neuf : des invitations, pas de zéros", async () => {
    data.rows = [];
    data.supplements = [];
    data.facts = {
      ...FACTS,
      physicalGoal: null,
      energy: { bmr: null, calibration: { adaptiveTdeeKcal: null }, tdee: { totalKcal: null } },
      calories: { goal: null },
      macros: { current: { proteins: null, carbs: null, fats: null } },
      profile: { sex: null, incomplete: true },
      activity: { ...FACTS.activity, latest: null },
    };
    show();
    expect(text()).toContain("Sors ton mètre");
    expect(text()).toContain("Me peser");
    expect(text()).toContain("Deux pesées suffisent pour tracer ta courbe.");
    expect(text()).toContain("Il manque ton âge ou ton sexe");
    expect(text()).not.toContain("de protéines");
    await click("Choisir mes calories");
    expect(document.querySelector('[data-testid="objectif"]')).not.toBeNull();
    await click("Fermer l'objectif");
    await click("Compléter");
    expect(document.querySelector('[data-testid="profil"]')).not.toBeNull();
  });
});

describe("Corps — toucher pour noter", () => {
  it("un tour s'ouvre sur sa courbe ; la valeur part à la date choisie", async () => {
    show();
    await click(/taille/);
    expect(text()).toContain("90,4 cm le 11 mars");
    await type("#mesure-waist", "900");
    await submit("#mesure-waist");
    expect(text()).toContain("Indique une valeur entre 30 et 250 cm.");
    expect(data.addMeasure).not.toHaveBeenCalled();
    await type("#mesure-waist", "89,5");
    await submit("#mesure-waist");
    expect(data.addMeasure.mock.calls[0][0]).toEqual({ date: TODAY, waist: 89.5 });
  });

  it("une prise de complément oubliée se coche après coup, une prise en trop se retire", async () => {
    show();
    await click("Créatine, lundi");
    expect(data.setIntake).toHaveBeenLastCalledWith({
      supplement_id: "s1",
      date: day(2),
      taken: true,
    });
    await click("Créatine, mardi");
    expect(data.setIntake).toHaveBeenLastCalledWith({
      supplement_id: "s1",
      date: day(1),
      taken: false,
    });
  });

  it("un complément en pause reprend d'un toucher ; un nouveau s'ajoute", async () => {
    show();
    await click("Zinc");
    expect(data.updateSupplement).toHaveBeenCalledWith({ id: "s2", patch: { is_active: true } });
    await click("Ajouter un complément");
    await type("#complement-nom", "  Oméga 3 ");
    await submit("#complement-nom");
    expect(data.createSupplement.mock.calls[0][0]).toEqual({
      name: "Oméga 3",
      dosage: null,
      unit: null,
      notes: null,
    });
  });

  it("effacer une mesure se confirme ; celle tirée de photos efface aussi ses photos", async () => {
    show("mesures");
    await click(/^Effacer la mesure du mer\. 31 mars/);
    expect(data.deleteMeasure).not.toHaveBeenCalled();
    await click("Effacer");
    expect(data.deleteMeasure).toHaveBeenCalledWith(`m-${TODAY}`);

    data.analyses = [
      { bodyTrackingId: `m-${day(1)}`, frontPath: "f", sidePath: "s", backPath: null },
    ];
    show("mesures");
    await click(/^Effacer la mesure du mar\. 30 mars/);
    await click("Effacer");
    expect(data.deletePhotos).toHaveBeenCalledWith({
      bodyTrackingId: `m-${day(1)}`,
      paths: ["f", "s"],
    });
  });
});

describe("Corps — un objectif hors d'atteinte", () => {
  it("dit pourquoi, et propose trois poids tenables", async () => {
    show();
    // 80,6 kg à 20 % : 64,5 kg hors gras. À 65 kg, il en resterait 500 g.
    expect(text()).toContain("65 kg, un objectif à revoir");
    expect(text()).toContain("Avec ton muscle de mars, il ne te resterait que 500 g de gras.");
    await click("Revoir");
    await click(/^Athlétique/);
    expect(data.updateTargets.mock.calls[0][0]).toEqual({
      id: "g1",
      targetWeightKg: 73.5,
      targetBodyFatPercent: null,
    });
  });

  it("gardé en connaissance de cause, il ne revient plus pour ce poids-là", async () => {
    show();
    await click("Revoir");
    await click("Garder 65 kg");
    expect(text()).not.toContain("un objectif à revoir");
    act(() => root.unmount());
    root = createRoot(container);
    show();
    expect(text()).not.toContain("un objectif à revoir");
  });
});

describe("Corps — les liens", () => {
  it("`?ouvre=objectif` ouvre la feuille, la fermer rend l'adresse simple", async () => {
    show("objectif");
    await click("Fermer l'objectif");
    expect(onDoorClosed).toHaveBeenCalledOnce();
  });

  it("`?ouvre=scans` ouvre les scans", () => {
    show("scans");
    expect(document.querySelector('[data-testid="scans"]')).not.toBeNull();
  });

  it("`?ouvre=complements` mène à « Tes 7 derniers jours », sans rien ouvrir", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    show("complements");
    expect(scroll.mock.contexts[0]).toBe(document.getElementById("habitudes"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
