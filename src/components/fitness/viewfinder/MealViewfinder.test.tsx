// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Recognized } from "@/hooks/useMealRecognition";
import { seenFromAi, seenFromProduct } from "@/lib/nutrition/viewfinder";

/**
 * Le viseur assemblé : ce qui est reconnu (code-barres, photo, étiquette, voix, texte) rejoint une seule liste, et
 * « Noter » écrit exactement cette liste.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  camera: { state: "live", lamp: null as boolean | null },
  onCode: null as ((code: string) => void) | null,
  wanted: false,
  onHeard: (_: string) => {},
  onDeaf: () => {},
  listen: vi.fn(),
  readPhoto: vi.fn(),
  readText: vi.fn(),
  readCode: vi.fn(),
  codeInPhoto: vi.fn(),
  createProduct: vi.fn(),
}));
vi.mock("@/hooks/useViewfinderCamera", () => ({
  useViewfinderCamera: (wanted: boolean, onCode: typeof h.onCode) => {
    h.wanted = wanted;
    h.onCode = onCode;
    return {
      ...h.camera,
      state: wanted ? h.camera.state : "off",
      videoRef: { current: {} },
      toggleLamp: vi.fn(),
    };
  },
}));
vi.mock("@/hooks/useDictation", () => ({
  useDictation: (onHeard: typeof h.onHeard, onDeaf: typeof h.onDeaf, startsNow: boolean) => {
    Object.assign(h, { onHeard, onDeaf });
    return { listening: startsNow && false, text: "", start: h.listen, stop: vi.fn() };
  },
}));
vi.mock("@/hooks/useMealRecognition", () => ({
  useMealRecognition: () => ({
    readPhoto: h.readPhoto,
    readText: h.readText,
    readCode: h.readCode,
  }),
}));
vi.mock("@/lib/camera/frame", () => ({
  visibleFrame: () => ({}),
  smallCopy: () => ({}),
  toPhoto: async () => new Blob(["photo"], { type: "image/jpeg" }),
}));
vi.mock("@/lib/camera/productCode", () => ({ readProductCode: h.codeInPhoto }));
vi.mock("@/lib/image", () => ({
  loadImage: async () => ({ naturalWidth: 1080, naturalHeight: 1920 }),
}));
vi.mock("@/hooks/useCreateCustomFoodWithBarcode", () => ({
  useCreateCustomFoodWithBarcode: () => ({ mutateAsync: h.createProduct, isPending: false }),
}));
vi.mock("@/hooks/use-saved-meals", () => ({
  useCreateSavedMeal: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateSavedMeal: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { MealViewfinder } from "./MealViewfinder";

const TOFU = { name: "Tofu", grams: 100, calories: 170, proteins: 14, carbs: 3, fats: 11 };
const RIZ = { name: "Riz blanc, cuit", grams: 150, calories: 195, proteins: 4, carbs: 42, fats: 0 };
const answer = (patch: Partial<Recognized> = {}): Recognized => ({
  foods: [],
  label: null,
  meal: null,
  confidence: null,
  ...patch,
});
const skyr = (code: string) =>
  seenFromProduct({ name: "Skyr", calories: 57, proteins: 10, carbs: 4, fats: 0.2 }, code);

let root: Root;
const onNote = vi.fn();
const onClose = vi.fn();
type Props = Parameters<typeof MealViewfinder>[0];
const open = (props: Partial<Props> = {}) =>
  act(async () =>
    root.render(
      <MealViewfinder
        initialMeal="diner"
        left={{ calories: 800, proteins: 60 }}
        pending={false}
        onNote={onNote}
        onClose={onClose}
        {...props}
      />,
    ),
  );
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) =>
    (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name),
  );
const tap = (name: string) =>
  act(async () => {
    const target = button(name);
    if (!target) throw new Error(`Pas de bouton « ${name} »`);
    target.click();
  });
const type = (label: string, value: string) =>
  act(async () => {
    const field = [...document.querySelectorAll("input")].find(
      (input) =>
        input.getAttribute("aria-label") === label ||
        input.closest("div")?.querySelector("label")?.textContent === label,
    );
    if (!field) throw new Error(`Pas de champ « ${label} »`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
const see = (code: string) => act(async () => h.onCode?.(code));
const text = () => document.body.textContent ?? "";
const LINE = "Précise ton plat, ou écris ton repas";

beforeEach(() => {
  h.camera = { state: "live", lamp: null };
  h.codeInPhoto.mockResolvedValue(null);
  h.createProduct.mockResolvedValue({});
  h.readCode.mockImplementation(async (code: string) => skyr(code));
  URL.createObjectURL = () => "blob:photo";
  URL.revokeObjectURL = () => {};
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("un code-barres passe devant la caméra", () => {
  it("le produit s'ajoute tout seul, une seule fois tant qu'il reste devant", async () => {
    await open();
    await see("3017620422003");
    await see("3017620422003");
    expect(h.readCode).toHaveBeenCalledTimes(1);
    expect(text()).toContain("1 aliment. Touche un poids");
    // Repassé plus tard, il est déjà dans la liste.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60_000 });
    await see("3017620422003");
    expect(h.readCode).toHaveBeenCalledTimes(1);

    await tap("Noter");
    expect(onNote).toHaveBeenCalledExactlyOnceWith("diner", [
      expect.objectContaining({
        name: "Skyr",
        consumed_quantity: 100,
        calories: 57,
        entry_source: "barcode",
      }),
    ]);
  });

  it("inconnu : son étiquette le remplit, il est enregistré pour les prochains scans", async () => {
    h.readCode.mockResolvedValue(null);
    h.readPhoto.mockResolvedValue(
      answer({
        label: {
          name: null,
          brand: null,
          serving_grams: 30,
          kcal100: 400,
          proteins100: 20,
          carbs100: 50,
          fats100: 10,
        },
      }),
    );
    await open();
    await see("96385074");
    expect(text()).toContain("Produit inconnu.");
    // La caméra ne lit plus de code tant que celui-ci attend son étiquette.
    expect(h.onCode).toBeNull();
    await tap("Prendre la photo");
    expect(text()).toContain("Nouveau produit");
    await tap("Ajouter");
    expect(h.createProduct).not.toHaveBeenCalled();
    await type("Nom", "Barre du placard");
    await tap("Ajouter");
    expect(h.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ barcode: "96385074", name: "Barre du placard", calories: 400 }),
    );
    await tap("Noter");
    expect(onNote.mock.lastCall?.[1]).toEqual([
      expect.objectContaining({
        name: "Barre du placard",
        consumed_quantity: 30,
        calories: 120,
        entry_source: "barcode",
      }),
    ]);
  });
});

describe("une photo", () => {
  const photo = answer({
    foods: seenFromAi(
      [
        { ...TOFU, x: 500, y: 500 },
        { ...RIZ, x: 200, y: 700 },
      ],
      "ai_photo",
    ),
    confidence: 0.84,
    meal: "dejeuner",
  });

  it("chaque aliment se corrige, et le repas ouvert l'emporte sur celui que l'IA devine", async () => {
    h.readPhoto.mockResolvedValue(photo);
    await open();
    await type(LINE, "bol de tofu");
    await tap("Prendre la photo");
    expect(h.readPhoto).toHaveBeenCalledWith(expect.any(Blob), "bol de tofu");
    expect(text()).toContain("2 aliments, pesés à l'œil. Touche pour corriger.");
    expect(text()).toContain("365 kcal, il manquera 42 g");

    await tap("Quantité : Tofu");
    expect(text()).toContain("Estimé par l'IA, à vérifier");
    await type("Poids en grammes", "200");
    await tap("C'est bon");
    expect(text()).toContain("535 kcal");
    await tap("Quantité : Riz");
    await tap("Enlever");
    await tap("Noter");
    expect(onNote).toHaveBeenCalledExactlyOnceWith("diner", [
      expect.objectContaining({ name: "Tofu", calories: 340, entry_source: "ai_photo" }),
    ]);
  });

  it("quand l'IA hésite, elle le dit au lieu d'un pourcentage", async () => {
    h.readPhoto.mockResolvedValue({ ...photo, confidence: 0.5 });
    await open();
    await tap("Prendre la photo");
    expect(text()).toContain("2 aliments, mais je ne suis pas sûr de moi. Vérifie.");
    expect(text()).not.toContain("%");
  });

  it("le nom et les valeurs corrigés sont ceux du poids affiché", async () => {
    h.readPhoto.mockResolvedValue(photo);
    await open();
    await tap("Prendre la photo");
    await tap("Quantité : Riz");
    await tap("Nom et valeurs");
    await type("Nom", "Riz complet");
    await type("Calories (kcal)", "180");
    await tap("C'est bon");
    await tap("Noter");
    expect(onNote.mock.lastCall?.[1][1]).toMatchObject({
      name: "Riz complet",
      consumed_quantity: 150,
      calories: 180,
      base_calories: 120,
    });
  });

  it("d'un code-barres : le produit, sans déranger l'IA", async () => {
    h.codeInPhoto.mockResolvedValueOnce(null).mockResolvedValueOnce("3017620422003");
    await open();
    await tap("Prendre la photo");
    expect(h.readPhoto).not.toHaveBeenCalled();
    expect(text()).toContain("1 aliment");
  });

  it("échouée : la raison s'affiche, et « Réessayer » refait la même demande", async () => {
    h.readPhoto.mockRejectedValueOnce(new Error("Limite atteinte (20 par heure)."));
    h.readPhoto.mockResolvedValueOnce(photo);
    await open();
    await tap("Prendre la photo");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Limite atteinte");
    await tap("Réessayer");
    expect(text()).toContain("2 aliments");
  });

  it("une autre photo s'ajoute à la première", async () => {
    h.readPhoto.mockResolvedValue(photo);
    await open();
    await tap("Prendre la photo");
    await tap("Autre photo");
    expect(h.readPhoto).toHaveBeenCalledTimes(1);
    h.readPhoto.mockResolvedValue(answer({ foods: seenFromAi([TOFU], "ai_photo") }));
    await tap("Prendre la photo");
    expect(text()).toContain("3 aliments");
  });

  it("caméra refusée : le bouton ouvre l'appareil photo du téléphone", async () => {
    h.camera.state = "refused";
    await open();
    const native = document.querySelector<HTMLInputElement>('input[capture="environment"]')!;
    const click = vi.spyOn(native, "click");
    await tap("Prendre une photo");
    expect(click).toHaveBeenCalledTimes(1);
    h.readPhoto.mockResolvedValue(photo);
    await act(async () => {
      Object.defineProperty(native, "files", { value: [new File(["x"], "plat.jpg")] });
      native.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(text()).toContain("2 aliments");
  });
});

describe("dicter ou écrire", () => {
  it("on est venu parler : la caméra reste éteinte, et le repas dit l'emporte sur l'heure", async () => {
    h.readText.mockResolvedValue(
      answer({ foods: seenFromAi([RIZ], "ai_voice"), meal: "petit-dej" }),
    );
    await open({ initialMeal: null, startWith: "voice" });
    expect(h.wanted).toBe(false);
    await act(async () => h.onHeard("ce matin, du riz"));
    await tap("Noter");
    expect(onNote).toHaveBeenCalledExactlyOnceWith("petit-dej", [
      expect.objectContaining({ name: "Riz blanc, cuit", entry_source: "ai_voice" }),
    ]);
  });

  it("ce qu'on dit s'ajoute à ce qu'on a scanné", async () => {
    h.readText.mockResolvedValue(answer({ foods: seenFromAi([RIZ], "ai_voice") }));
    await open();
    await see("3017620422003");
    await act(async () => h.onHeard("et du riz"));
    expect(text()).toContain("2 aliments");
  });

  it("la ligne du bas lit un repas, ou un code-barres tapé", async () => {
    h.readText.mockResolvedValue(answer({ foods: seenFromAi([TOFU], "ai_voice") }));
    await open();
    await type(LINE, "3 017620 422003");
    await tap("Envoyer");
    expect(h.readCode).toHaveBeenCalledWith("3017620422003");
    expect(h.readText).not.toHaveBeenCalled();
  });

  it("sans micro : elle le dit, et on écrit", async () => {
    await open({ startWith: "voice" });
    await act(async () => h.onDeaf());
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("clavier");
    h.readText.mockResolvedValue(answer({ foods: seenFromAi([TOFU], "ai_voice") }));
    await type(LINE, "100 g de tofu");
    await tap("Envoyer");
    expect(h.readText).toHaveBeenCalledWith("100 g de tofu");
    expect(text()).toContain("1 aliment");
  });
});

it("une réponse arrivée après la fermeture ne fait rien", async () => {
  let reply = (_: Recognized) => {};
  h.readPhoto.mockReturnValue(new Promise<Recognized>((resolve) => (reply = resolve)));
  await open();
  await tap("Prendre la photo");
  expect(text()).toContain("Je regarde ta photo…");
  await tap("Fermer");
  expect(onClose).toHaveBeenCalledTimes(1);
  await act(async () => root.unmount());
  await act(async () => reply(answer({ foods: seenFromAi([TOFU], "ai_photo") })));
  root = createRoot(document.createElement("div"));
  expect(onNote).not.toHaveBeenCalled();
});
