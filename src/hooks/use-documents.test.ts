// @vitest-environment jsdom
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Une base en mémoire : une seule ligne de document, et ce que l'analyse répond. */
const server = vi.hoisted(() => ({
  row: null as null | Record<string, unknown>,
  deleted: false,
  analysis: null as null | Record<string, unknown>,
  deposited: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => {
  const single = (data: () => unknown) => ({
    select: () => ({ single: async () => ({ data: data(), error: null }) }),
  });
  return {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
      from: () => ({
        insert: (row: object) => {
          server.row = { id: "doc-1", summary: null, ...row };
          return single(() => server.row);
        },
        update: (patch: object) => ({
          eq: () => {
            server.row = { ...server.row, ...patch };
            return single(() => server.row);
          },
        }),
        delete: () => ({
          eq: async () => {
            server.deleted = true;
          },
        }),
      }),
      functions: {
        invoke: async () =>
          server.analysis
            ? { data: server.analysis, error: null }
            : { data: null, error: new Error("500") },
      },
      rpc: async (_name: string, args: unknown) => {
        server.deposited(args);
        return { data: { body: { written: [], skipped: [] } }, error: null };
      },
    },
  };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "sonner";
import {
  AnalysisError,
  useAnalyzeDocument,
  useDeposeDocument,
  wasNeverAnalyzed,
} from "./use-documents";

const ANALYSIS = {
  summary: "Bilan du 2 mars.",
  key_insights: [],
  alerts: [],
  detected_modules: ["body"],
  modules: { body: [{ date: "2026-03-02", weight: 80 }] },
};

let container: HTMLDivElement;
let root: Root;
let depose: ReturnType<typeof useDeposeDocument>;
let analyze: ReturnType<typeof useAnalyzeDocument>;
function Probe() {
  depose = useDeposeDocument();
  analyze = useAnalyzeDocument();
  return null;
}

beforeEach(() => {
  Object.assign(server, { row: null, deleted: false, analysis: null });
  server.deposited.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
  container = document.createElement("div");
  root = createRoot(container);
  act(() =>
    root.render(
      createElement(QueryClientProvider, { client: new QueryClient() }, createElement(Probe)),
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

const PDF = new File(["%PDF"], "bilan.pdf", { type: "application/pdf" });

describe("dépôt d'un document", () => {
  it("une analyse ratée garde le fichier, prêt à être relancé", async () => {
    await act(async () => {
      await expect(depose.mutateAsync(PDF)).rejects.toBeInstanceOf(AnalysisError);
    });
    expect(server.deleted).toBe(false);
    expect(wasNeverAnalyzed(server.row as { summary: string | null })).toBe(true);
    expect(server.deposited).not.toHaveBeenCalled();
  });

  it("relancer lit le même fichier et range ce qu'il contient", async () => {
    server.row = { id: "doc-1", name: "bilan.pdf", storage_path: "u1/bilan.pdf", summary: null };
    server.analysis = ANALYSIS;
    await act(async () => {
      await analyze.mutateAsync({ id: "doc-1", name: "bilan.pdf", storage_path: "u1/bilan.pdf" });
    });
    expect(wasNeverAnalyzed(server.row as { summary: string | null })).toBe(false);
    expect(server.deposited).toHaveBeenCalledWith({
      p_document_id: "doc-1",
      p_modules: { body: ANALYSIS.modules.body },
    });
  });

  it("un scan part en entier vers la base, et le message compte ses chiffres", async () => {
    server.row = { id: "doc-1", name: "scan.pdf", storage_path: "u1/scan.pdf", summary: null };
    const modules = {
      scan: [{ taken_at: "2026-03-02 11:00:00", figures: { waist: 90, neck: 38 }, spots: {} }],
      body: [{ date: "2026-03-02", waist: 90, neck: 38 }],
    };
    server.analysis = { ...ANALYSIS, modules };
    await act(async () => {
      await analyze.mutateAsync({ id: "doc-1", name: "scan.pdf", storage_path: "u1/scan.pdf" });
    });
    expect(server.deposited).toHaveBeenCalledWith({ p_document_id: "doc-1", p_modules: modules });
    expect(vi.mocked(toast.success).mock.lastCall?.[0]).toBe("Scan lu : 2 chiffres rangés");
  });

  it("une relance ratée laisse le document en place", async () => {
    server.row = { id: "doc-1", summary: null };
    await act(async () => {
      await expect(
        analyze.mutateAsync({ id: "doc-1", name: "bilan.pdf", storage_path: "u1/bilan.pdf" }),
      ).rejects.toThrow("Impossible d'analyser ce document");
    });
    expect(server.deleted).toBe(false);
  });
});
