// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SanteFacts } from "@/hooks/useSanteFacts";

/** Les formulaires de Corps : ce qu'ils refusent, ce qu'ils annoncent, et ce qu'ils enregistrent. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = "2027-03-31";
const calls = vi.hoisted(() => ({
  createGoal: vi.fn(),
  addMeasure: vi.fn(),
  saveProfile: vi.fn(),
  savePrefs: vi.fn(),
  saveActivity: vi.fn(),
  analyze: vi.fn(),
  savePhotos: vi.fn(),
}));
const mutation = (mutate: (...args: never[]) => unknown) => ({
  mutate,
  mutateAsync: mutate,
  isPending: false,
});
vi.mock("@/lib/dates", async (original) => ({
  ...(await original<typeof import("@/lib/dates")>()),
  localDateYMD: () => TODAY,
}));
vi.mock("@/hooks/usePhysicalGoal", () => ({
  useCreatePhysicalGoal: () => mutation(calls.createGoal),
}));
vi.mock("@/hooks/useBodyTracking", () => ({
  useAddBodyMeasurement: () => mutation(calls.addMeasure),
}));
vi.mock("@/hooks/useMetabolicProfile", () => ({
  useUpsertMetabolicProfile: () => mutation(calls.saveProfile),
}));
vi.mock("@/hooks/useUserPreferences", () => ({
  useUserPreferences: () => ({ update: calls.savePrefs }),
}));
vi.mock("@/hooks/useDailyActivity", () => ({
  useUpsertManualDailyActivity: () => mutation(calls.saveActivity),
}));
vi.mock("@/hooks/useBodyPhotoEstimate", () => ({
  useEstimateBodyFatFromPhotos: () => mutation(calls.analyze),
  useSaveBodyPhotoAnalysis: () => mutation(calls.savePhotos),
}));
vi.mock("@/lib/image", () => ({
  photoToBase64: async (file: File) => ({ b64: file.name, mime: "image/jpeg" }),
}));

import { DailyActivityEntrySheet } from "@/components/fitness/DailyActivityEntrySheet";
import { EstimateBodyFatSheet } from "@/components/fitness/EstimateBodyFatSheet";
import { EstimatePhotoBodyFatSheet } from "@/components/fitness/EstimatePhotoBodyFatSheet";
import { MetabolicProfileSheet } from "@/components/fitness/MetabolicProfileSheet";
import { PhysicalGoalSheet } from "@/components/fitness/PhysicalGoalSheet";
import { NeedsSheet } from "./NeedsSheet";

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const show = (sheet: ReactNode) => act(() => root.render(sheet));
const text = () => (document.body.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
const button = (name: string | RegExp) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((element) => {
    const label = element.getAttribute("aria-label") ?? element.textContent ?? "";
    return typeof name === "string" ? label === name : name.test(label);
  })!;
const click = (name: string | RegExp) => act(async () => button(name).click());
const type = (id: string, value: string) =>
  act(async () => {
    const input = document.getElementById(id) as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const submit = () =>
  act(async () => {
    document.body
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("choisir un objectif", () => {
  const open = () =>
    show(
      <PhysicalGoalSheet
        onClose={onClose}
        currentWeightKg={80}
        selectedBodyComposition={null}
        fatMeasure={{ date: "2027-03-01", weightKg: 80, bodyFatPercent: 20 }}
        defaultGoal="fat_loss"
      />,
    );

  it("annonce la durée et ce que le taux visé pèserait, puis enregistre", async () => {
    open();
    await type("objectif-poids", "72,5");
    await type("objectif-gras", "12");
    expect(text()).toContain("Environ 20 semaines, à −0,4 kg par semaine.");
    expect(text()).toContain(
      "À 12 % de gras, tu pèserais environ 72,7 kg si tu gardes tout ton muscle.",
    );
    await submit();
    expect(calls.createGoal.mock.calls[0][0]).toEqual({
      goal: "fat_loss",
      targetRate: "moderate",
      startedAt: TODAY,
      startingWeightKg: 80,
      startingBodyFatPercent: null,
      startingBodyFatMethod: null,
      startingLeanMassKg: null,
      targetWeightKg: 72.5,
      targetBodyFatPercent: 12,
    });
  });

  it("refuse un poids qui va dans le mauvais sens", async () => {
    open();
    await type("objectif-poids", "85");
    expect(text()).toContain("Pour perdre du gras, vise un poids plus bas que le tien.");
    expect(button("Choisir cet objectif").disabled).toBe(true);
    await submit();
    expect(calls.createGoal).not.toHaveBeenCalled();
  });

  it("le maintien n'a ni poids ni rythme", async () => {
    open();
    await type("objectif-poids", "72");
    await click("Maintien");
    expect(document.getElementById("objectif-poids")).toBeNull();
    expect(text()).toContain("Rester entre 78,8 et 81,2 kg.");
    await submit();
    expect(calls.createGoal.mock.calls[0][0]).toMatchObject({
      goal: "maintenance",
      targetRate: null,
      targetWeightKg: null,
    });
  });
});

describe("la masse grasse au mètre", () => {
  it("se calcule en tapant, s'enregistre avec sa formule", async () => {
    show(<EstimateBodyFatSheet sex="homme" heightCm={180} latestWeightKg={80} onClose={onClose} />);
    expect(button("Enregistrer").disabled).toBe(true);
    await type("metre-waist", "88");
    await type("metre-neck", "40");
    expect(text()).toContain("≈ 16,9 %");
    expect(document.getElementById("metre-hips")).toBeNull();
    await submit();
    expect(calls.addMeasure.mock.calls[0][0]).toEqual({
      date: TODAY,
      weight: 80,
      waist: 88,
      neck: 40,
      hips: null,
      body_fat: 16.9,
      body_fat_method: "measurements",
      body_fat_formula: "navy_v1",
      body_fat_height_cm: 180,
      body_fat_sex: "homme",
    });
  });

  it("un cou plus gros que la taille se signale", async () => {
    show(
      <EstimateBodyFatSheet sex="homme" heightCm={180} latestWeightKg={null} onClose={onClose} />,
    );
    await type("metre-waist", "40");
    await type("metre-neck", "45");
    expect(text()).toContain("Le tour de taille doit dépasser le tour de cou");
    expect(button("Enregistrer").disabled).toBe(true);
  });
});

describe("la masse grasse en photos", () => {
  const pick = (view: string) =>
    act(async () => {
      const label = [...document.body.querySelectorAll("label")].find((element) =>
        element.textContent?.includes(view),
      )!;
      const input = label.querySelector("input")!;
      Object.defineProperty(input, "files", {
        configurable: true,
        value: [new File([""], view, { type: "image/jpeg" })],
      });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  const success = {
    status: "success",
    minPercent: 16,
    maxPercent: 20,
    referencePercent: 18,
    confidence: "low",
    warnings: [],
  };

  it("rien ne part sans la face, le profil et ton accord ; rien n'est gardé sans enregistrer", async () => {
    show(<EstimatePhotoBodyFatSheet latestWeightKg={80} onClose={onClose} />);
    await pick("face");
    expect(button("Analyser mes photos").disabled).toBe(true);
    await pick("profil");
    expect(calls.analyze).not.toHaveBeenCalled();
    calls.analyze.mockImplementationOnce((_photos, { onSuccess }) => onSuccess(success));
    await click("Analyser mes photos");
    expect(calls.analyze.mock.calls[0][0]).toEqual({
      front: { b64: "face", mime: "image/jpeg" },
      side: { b64: "profil", mime: "image/jpeg" },
      back: null,
    });
    expect(text()).toContain("16 à 20 %");
    expect(text()).toContain("12,8 à 16 kg");
    expect(calls.savePhotos).not.toHaveBeenCalled();
    await click("Enregistrer");
    expect(calls.savePhotos.mock.calls[0][0]).toMatchObject({ date: TODAY, weightKg: 80 });
  });

  it("des photos inexploitables : on le dit, sans chiffre", async () => {
    show(<EstimatePhotoBodyFatSheet latestWeightKg={80} onClose={onClose} />);
    await pick("face");
    await pick("profil");
    calls.analyze.mockImplementationOnce((_photos, { onSuccess }) =>
      onSuccess({ ...success, status: "insufficient_quality", warnings: ["Trop sombre."] }),
    );
    await click("Analyser mes photos");
    expect(text()).toContain("Ces photos ne suffisent pas pour une estimation.Trop sombre.");
    expect(text()).not.toContain("%");
    await click("Reprendre les photos");
    expect(button("Analyser mes photos").disabled).toBe(true);
  });
});

describe("mon profil", () => {
  const profile = {
    sex: "homme",
    age: 40,
    heightCm: 180,
    activityLevel: "active",
  } as unknown as SanteFacts["profile"];

  it("la taille ne s'enregistre que si elle change", async () => {
    show(<MetabolicProfileSheet current={profile} onClose={onClose} />);
    await type("profil-age", "41");
    await submit();
    expect(calls.savePrefs).not.toHaveBeenCalled();
    expect(calls.saveProfile).toHaveBeenCalledWith({
      sex: "homme",
      age: 41,
      activityLevel: "active",
    });
    expect(onClose).toHaveBeenCalledOnce();
    await type("profil-taille", "181,5");
    await submit();
    expect(calls.savePrefs).toHaveBeenCalledWith({ height_cm: 181.5 });
  });

  it("dit ce qui manque au lieu d'enregistrer", async () => {
    show(
      <MetabolicProfileSheet
        current={{ ...profile, age: null, heightCm: null }}
        onClose={onClose}
      />,
    );
    await submit();
    expect(text()).toContain("Indique ton âge, en années.");
    await type("profil-age", "40");
    await submit();
    expect(text()).toContain("Indique une taille entre 100 et 250 cm.");
    expect(calls.saveProfile).not.toHaveBeenCalled();
  });
});

describe("le pouls et les pas du jour", () => {
  it("n'enregistre que ce qui est rempli", async () => {
    show(<DailyActivityEntrySheet onClose={onClose} />);
    expect(button("Enregistrer").disabled).toBe(true);
    await type("activite-restingHr", "54");
    await submit();
    expect(calls.saveActivity.mock.calls[0][0]).toEqual({ date: TODAY, restingHr: 54 });
  });

  it("une valeur impossible bloque l'enregistrement", async () => {
    show(<DailyActivityEntrySheet onClose={onClose} />);
    await type("activite-restingHr", "540");
    expect(text()).toContain("Pouls au repos (bpm) : un nombre entier, 250 au maximum.");
    expect(button("Enregistrer").disabled).toBe(true);
  });
});

describe("ce que tu brûles", () => {
  const energy = {
    tdee: { status: "complete", components: { bmr: 1704, neat: 426, eat: 181, tef: 189 } },
    calibration: {
      adaptiveTdeeKcal: 2440,
      appliedCorrectionKcal: -60,
      divergenceSuspected: false,
    },
    observedTdee: {
      observedTdeeKcal: 2300,
      confidence: "medium",
      window: { calendarDays: 21 },
      weight: { measurementCount: 12, weeklyTrendKg: -0.3 },
      nutrition: { coverage: 0.71, averageCalories: 1987.4 },
    },
  } as unknown as SanteFacts["energy"];

  it("de quoi le chiffre est fait, et ce que la balance corrige", () => {
    show(<NeedsSheet energy={energy} onClose={onClose} />);
    expect(text()).toContain("≈ 2 450kcal par jour");
    for (const line of ["1 700", "430", "180", "190", "−60", "≈ 2 300", "71 %", "−0,3 kg"]) {
      expect(text()).toContain(line);
    }
    expect(text()).toContain("L'app ne corrige qu'en partie");
  });

  it("pas assez de données : ce qu'il faut encore, aucun chiffre inventé", () => {
    show(
      <NeedsSheet
        energy={
          {
            ...energy,
            tdee: { status: "incomplete", components: { bmr: null, neat: null, eat: 0, tef: 0 } },
            calibration: {
              adaptiveTdeeKcal: null,
              appliedCorrectionKcal: 0,
              divergenceSuspected: false,
            },
            observedTdee: {
              ...energy.observedTdee,
              observedTdeeKcal: null,
              confidence: null,
              weight: { measurementCount: 3, weeklyTrendKg: null },
              nutrition: { coverage: 0.2, averageCalories: null },
            },
          } as SanteFacts["energy"]
        }
        onClose={onClose}
      />,
    );
    expect(text()).toContain("?kcal par jour");
    expect(text()).toContain("complète « Mon profil » et pèse-toi");
    expect(text()).toContain("3 sur 8");
    expect(text()).toContain("20 % sur 60 %");
    expect(text()).not.toContain("Correction");
  });
});
