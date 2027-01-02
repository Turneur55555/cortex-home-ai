// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** « Mes analyses » : un fichier choisi part aussitôt ; effacer se confirme ; rien ne se perd. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const data = vi.hoisted(() => ({
  docs: undefined as unknown,
  depose: vi.fn(),
  analyze: vi.fn(),
  remove: vi.fn(),
  addWorkout: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    search,
    children,
    ...rest
  }: {
    to: string;
    search?: { ouvre: string };
    children: ReactNode;
  }) => (
    <a href={search ? `${to}?ouvre=${search.ouvre}` : to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/use-documents", async (original) => ({
  ...(await original<typeof import("@/hooks/use-documents")>()),
  useDocuments: () => ({ data: data.docs, isLoading: false }),
  useDeposeDocument: () => ({ mutateAsync: data.depose }),
  useAnalyzeDocument: () => ({ mutate: data.analyze, isPending: false }),
  useDeleteDocument: () => ({ mutate: data.remove, isPending: false }),
  useDocumentUrl: () => ({ data: "https://exemple.test/fichier", isLoading: false }),
}));
vi.mock("@/hooks/use-fitness", () => ({
  useLogDoneWorkout: () => ({ mutate: data.addWorkout, isPending: false, isSuccess: false }),
}));

import { AnalysisError } from "@/hooks/use-documents";
import { AnalysesPage } from "./AnalysesPage";

const doc = (id: string, summary: string | null, body_scans: object[] = []) => ({
  id,
  name: `${id}.pdf`,
  storage_path: `u1/${id}.pdf`,
  created_at: "2027-03-12T10:00:00Z",
  module: "body",
  summary,
  key_insights: ["Tour de taille en baisse"],
  alerts: [],
  body_scans,
});
/** Un rapport du scanner : tout est rangé, seul son poids cède la place à la balance. */
const scanResult = {
  analysis: {
    summary: "Scan du 12 mars 2027, 3 chiffres lus.",
    key_insights: [],
    alerts: [],
    detected_modules: ["body"],
    modules: { scan: [{ taken_at: "2027-03-12", figures: { waist: 90, neck: 38, bmi: 25 } }] },
  },
  report: {
    scan: { written: [{}], skipped: [] },
    body: {
      written: [{ count: 2 }],
      skipped: [{ reason: "Poids lu (80,4 kg) mis de côté : tu as déjà 80 kg ce jour-là." }],
    },
  },
};
const result = {
  analysis: {
    summary: "Un bilan de mars.",
    key_insights: [],
    alerts: [],
    detected_modules: [],
    modules: {
      fitness_journal: [
        {
          name: "Dos",
          date: "2027-03-10",
          duration_minutes: 600,
          exercises: [{ name: "Tirage", sets: 3, reps: 10, weight: 55 }],
        },
      ],
    },
  },
  report: { body: { written: [{}, {}], skipped: [{ reason: "Déjà notée" }] } },
};

let container: HTMLDivElement;
let root: Root;
const text = () => (document.body.textContent ?? "").replace(/[\u00a0\u202f]/g, " ");
const click = (name: string) =>
  act(async () => {
    const found = [...document.body.querySelectorAll<HTMLElement>("button")]
      .filter((element) => (element.textContent ?? "").startsWith(name))
      .at(-1);
    if (!found) throw new Error(`Bouton « ${name} » introuvable`);
    found.click();
  });
const pick = (...names: string[]) =>
  act(async () => {
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: names.map((name) => new File([""], name)),
    });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
const show = () => act(() => root.render(<AnalysesPage />));

beforeEach(() => {
  vi.clearAllMocks();
  data.docs = [doc("mars", "Lu")];
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Mes analyses", () => {
  it("choisir un fichier l'envoie ; ce qui a été rangé s'affiche, et ce qui a été écarté aussi", async () => {
    data.depose.mockResolvedValue(result);
    show();
    await pick("bilan.pdf");
    expect(data.depose).toHaveBeenCalledOnce();
    expect(text()).toContain("Un bilan de mars.");
    expect(text()).toContain("Mesures : 2 lignes ajoutées");
    expect(text()).toContain("Déjà notée");
  });

  it("un scan dit combien de chiffres il donne, où les voir, et que seul son poids attend", async () => {
    data.depose.mockResolvedValue(scanResult);
    show();
    await pick("scan.pdf");
    expect(text()).toContain("Mes scans : 3 chiffres");
    expect(container.querySelector('a[href="/corps?ouvre=scans"]')).not.toBeNull();
    expect(text()).toContain("Mesures : 2 chiffres ajoutés");
    expect(text()).toContain("Poids lu (80,4 kg) mis de côté : tu as déjà 80 kg ce jour-là.");
  });

  it("une séance trouvée dans le fichier ne s'ajoute que si tu le demandes, avec ses vraies séries", async () => {
    data.depose.mockResolvedValue(result);
    show();
    await pick("bilan.pdf");
    expect(data.addWorkout).not.toHaveBeenCalled();
    await click("Ajouter");
    const set = { reps: 10, weight: 55 };
    expect(data.addWorkout.mock.calls[0][0]).toEqual({
      name: "Dos",
      date: "2027-03-10",
      // Dix heures lues dans le fichier : une durée impossible reste inconnue.
      durationMinutes: null,
      notes: undefined,
      exercises: [
        { name: "Tirage", imagePath: null, exerciseReferenceId: null, sets: [set, set, set] },
      ],
    });
  });

  it("un fichier qui échoue n'arrête pas les suivants", async () => {
    data.depose.mockRejectedValueOnce(new AnalysisError("raté")).mockResolvedValueOnce(result);
    show();
    await pick("flou.jpg", "bilan.pdf");
    expect(data.depose).toHaveBeenCalledTimes(2);
    expect(text()).toContain("bilan.pdf");
    expect(text()).toContain("Ajouter un fichier");
  });

  it("une lecture jamais finie se relance sans ouvrir la ligne", async () => {
    data.docs = [doc("aout", null)];
    show();
    expect(text()).toContain("à relancer");
    await click("Relancer la lecture");
    expect(data.analyze.mock.calls[0][0]).toMatchObject({ id: "aout" });
  });

  it("un document déjà lu se relit, et le résultat s'affiche", async () => {
    data.analyze.mockImplementation((_doc, { onSuccess }) => onSuccess(scanResult));
    show();
    await click("mars.pdf");
    await click("Relire");
    expect(data.analyze.mock.calls[0][0]).toMatchObject({ id: "mars" });
    expect(text()).toContain("Scan du 12 mars 2027, 3 chiffres lus.");
  });

  it("supprimer le PDF d'un scan prévient qu'il quitte le tableau", async () => {
    data.docs = [doc("mars", "Lu", [{ id: "s1" }])];
    show();
    await click("mars.pdf");
    await click("Supprimer");
    expect(text()).toContain("son scan quitte « Mes scans »");
  });

  it("supprimer demande confirmation", async () => {
    show();
    await click("mars.pdf");
    expect(text()).toContain("Tour de taille en baisse");
    await click("Supprimer");
    expect(data.remove).not.toHaveBeenCalled();
    expect(text()).toContain("Les chiffres déjà rangés restent.");
    await click("Supprimer");
    expect(data.remove.mock.calls[0][0]).toMatchObject({ id: "mars" });
  });

  it("une liste qui ne se charge pas n'est pas une liste vide", () => {
    data.docs = undefined;
    show();
    expect(text()).toContain("Tes analyses ne se chargent pas.");
  });
});
