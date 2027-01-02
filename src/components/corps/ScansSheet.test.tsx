// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BodyScan } from "@/lib/fitness/bodyScans";

/** « Mes scans » : trois rapports côte à côte, et chaque chiffre qui se revoit dans son PDF. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const data = vi.hoisted(() => ({
  scans: undefined as unknown,
  pdf: {} as Record<string, unknown>,
  depose: vi.fn(),
  draw: vi.fn(),
}));
vi.mock("@/hooks/useBodyScans", () => ({
  useBodyScans: () => ({ data: data.scans, isLoading: false }),
  useScanPdf: (path: string) => ({ data: `pdf ${path}`, isError: false, ...data.pdf }),
}));
vi.mock("@/hooks/use-documents", () => ({
  useDeposeDocument: () => ({ mutateAsync: data.depose }),
  useDocumentUrl: (path: string) => ({ data: `https://exemple.test/${path}` }),
}));
vi.mock("@/lib/pdf", () => ({ drawPageFrame: data.draw }));

import { ScansSheet } from "./ScansSheet";

const scan = (date: string, figures: BodyScan["figures"]): BodyScan => ({
  id: date,
  takenAt: `${date}T11:00:00`,
  figures,
  spots: {
    waist: [3, 379, 408, 15, 7.5],
    left_thigh: [3, 379, 540, 15, 7.5],
    head_tilt: [2, 164, 388, 15, 7.5],
  },
  storagePath: `u1/${date}.pdf`,
});
const SCANS = [
  scan("2030-06-14", { waist: 92.4, left_thigh: 65.2 }),
  scan("2030-09-01", { waist: 89.3, left_thigh: 66.8, neck: 38.4 }),
  scan("2031-02-05", { waist: 97, left_thigh: 59, head_tilt: -1 }),
];

let container: HTMLDivElement;
let root: Root;
const sheet = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const clean = (value: string | null | undefined) =>
  (value ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
const text = () => clean(sheet().textContent);
const button = (name: string) => {
  const found = [...sheet().querySelectorAll("button")].find((element) =>
    clean(element.getAttribute("aria-label") ?? element.textContent).startsWith(name),
  );
  if (!found) throw new Error(`Bouton « ${name} » introuvable`);
  return found;
};
const click = (name: string) => act(async () => button(name).click());
const proof = () => sheet().querySelector('section[aria-label$="dans le PDF"]');
const cellsOf = (label: string) => {
  const head = [...sheet().querySelectorAll('th[scope="row"]')].find((th) =>
    th.textContent?.startsWith(label),
  )!;
  return [...head.parentElement!.querySelectorAll("td")].map((td) => clean(td.textContent));
};
const show = () => act(async () => root.render(<ScansSheet open onClose={() => {}} />));

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  data.scans = SCANS;
  data.pdf = {};
  data.draw.mockResolvedValue(undefined);
  data.depose.mockResolvedValue({});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Mes scans — le tableau", () => {
  it("une colonne par scan, le dernier à droite ; un chiffre absent reste vide", async () => {
    await show();
    const days = [...sheet().querySelectorAll('th[scope="col"]')].map((th) =>
      clean(th.textContent),
    );
    expect(days).toEqual(["14 juin", "1er sept.", "5 févr."]);
    expect(cellsOf("Taille")).toEqual(["92,4", "89,3", "97"]);
    expect(cellsOf("Cou")).toEqual(["–", "38,4", "–"]);
  });

  it("les trois pages du rapport ont leur onglet", async () => {
    await show();
    await click("Posture 11");
    expect(cellsOf("Tête penchée")).toEqual(["–", "–", "−1"]);
    expect(button("Posture 11").getAttribute("aria-pressed")).toBe("true");
  });

  it("une cuisse en short large se signale, seulement quand il y en a une", async () => {
    await show();
    expect(text()).toContain("short large");
    await click("Posture 11");
    expect(text()).not.toContain("short large");
  });

  it("aucun scan, ou aucune réponse : deux phrases différentes", async () => {
    data.scans = [];
    await show();
    expect(text()).toContain("Ajoute le PDF d'un scan Visbody");
    data.scans = undefined;
    await show();
    expect(text()).toContain("Tes scans ne se chargent pas.");
  });
});

describe("Mes scans — la preuve dans le PDF", () => {
  it("toucher un chiffre montre la ligne du PDF, le retoucher la referme", async () => {
    await show();
    expect(proof()).toBeNull();
    await click("Taille, 5 février : 97 cm");
    expect(clean(proof()!.textContent)).toContain("Taille, 5 février : 97 cm");
    expect(clean(proof()!.textContent)).toContain("Lu page 3 du PDF");
    const [pdf, page, frame] = data.draw.mock.calls[0];
    expect([pdf, page]).toEqual(["pdf u1/2031-02-05.pdf", 3]);
    expect(frame).toMatchObject({ left: 242, width: 240 });
    expect(proof()!.querySelector("a")?.getAttribute("href")).toBe(
      "https://exemple.test/u1/2031-02-05.pdf#page=3",
    );
    await click("Taille, 5 février : 97 cm");
    expect(proof()).toBeNull();
  });

  it("changer d'onglet range la preuve", async () => {
    await show();
    await click("Taille, 5 février");
    await click("Tours 14");
    expect(proof()).toBeNull();
  });

  it("une page qui ne se dessine pas se dit aussi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    data.draw.mockRejectedValue(new Error("page abîmée"));
    await show();
    await click("Taille, 5 février");
    expect(clean(proof()!.textContent)).toContain("Le PDF ne s'ouvre pas.");
  });

  it("un PDF qui ne s'ouvre pas le dit, le chiffre reste lisible", async () => {
    data.pdf = { data: undefined, isError: true };
    await show();
    await click("Taille, 1er septembre");
    expect(clean(proof()!.textContent)).toContain("Le PDF ne s'ouvre pas.");
    expect(clean(proof()!.textContent)).toContain("89,3 cm");
  });
});

describe("Mes scans — ajouter un PDF", () => {
  it("chaque fichier choisi part, même après un échec", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    data.depose.mockRejectedValueOnce(new Error("raté"));
    await show();
    const input = sheet().querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.accept).toBe("application/pdf");
    await act(async () => {
      Object.defineProperty(input, "files", {
        configurable: true,
        value: [new File([""], "juillet.pdf"), new File([""], "aout.pdf")],
      });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(data.depose.mock.calls.map(([file]) => file.name)).toEqual(["juillet.pdf", "aout.pdf"]);
    expect(button("Ajouter un PDF").disabled).toBe(false);
  });
});
