import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chromiumPdf, FAKE_TAKEN_AT, fakeScanPdf } from "../_shared/fakeScan.ts";
import { readSentPdf, receivePdf } from "./receive.ts";

/** Une base en mémoire : les documents, les scans connus, et ce que le dépôt répond. */
const base = {
  documents: [] as Array<Record<string, unknown>>,
  scans: [] as Array<{ document_id: string; taken_at: string }>,
  files: [] as string[],
  sentThisHour: 0,
  report: {} as unknown,
  depositError: null as null | Error,
  deposited: vi.fn(),
};
const db = {
  storage: {
    from: () => ({
      upload: async (path: string) => {
        base.files.push(path);
        return { error: null };
      },
    }),
  },
  from: (table: string) =>
    table === "body_scans"
      ? {
          select: () => ({
            eq: () => ({
              eq: (_column: string, takenAt: string) => ({
                maybeSingle: async () => ({
                  data: base.scans.find((scan) => scan.taken_at === takenAt) ?? null,
                  error: null,
                }),
              }),
            }),
          }),
        }
      : {
          select: () => ({
            eq: () => ({ gte: async () => ({ count: base.sentThisHour, error: null }) }),
          }),
          insert: (row: object) => ({
            select: () => ({
              single: async () => {
                const id = `doc-${base.documents.length + 1}`;
                base.documents.push({ id, summary: null, ...row });
                return { data: { id }, error: null };
              },
            }),
          }),
          update: (patch: object) => ({
            eq: async (_column: string, id: string) => {
              const row = base.documents.find((document) => document.id === id);
              Object.assign(row ?? {}, patch);
              return { error: null };
            },
          }),
        },
  rpc: async (_name: string, args: unknown) => {
    base.deposited(args);
    return { data: base.report, error: base.depositError };
  },
} as unknown as SupabaseClient;

const stored = { written: [{}], skipped: [] };
beforeEach(() => {
  base.deposited.mockClear();
  Object.assign(base, {
    documents: [],
    scans: [],
    files: [],
    sentThisHour: 0,
    report: { scan: stored, body: stored },
    depositError: null,
  });
});

const post = (body: BodyInit, headers?: HeadersInit) =>
  new Request("https://exemple.test/receive-scan/cle", { method: "POST", body, headers });
const send = (bytes: Uint8Array<ArrayBuffer>, name: string | null = null) =>
  receivePdf(db, "u1", { bytes, name });

describe("readSentPdf — ce que le raccourci envoie", () => {
  const pdf = fakeScanPdf();

  it("le corps de la requête, ou le fichier d'un formulaire", async () => {
    const raw = await readSentPdf(post(pdf, { "Content-Type": "application/pdf" }));
    expect(raw.name).toBeNull();
    expect(raw.bytes).toEqual(pdf);

    const form = new FormData();
    form.append("note", "du club");
    form.append("fichier", new File([pdf], "scan.pdf"));
    const sent = await readSentPdf(post(form));
    expect(sent.name).toBe("scan.pdf");
    expect(sent.bytes).toEqual(pdf);
  });

  it("sans PDF, la phrase dit quoi régler dans le raccourci", async () => {
    await expect(readSentPdf(post("https://club.test/rapport"))).rejects.toThrow("« Fichier »");
    await expect(readSentPdf(post(new FormData()))).rejects.toThrow("Aucun PDF reçu");
  });

  it("un fichier énorme s'arrête avant d'être lu", async () => {
    const req = post(pdf, { "Content-Length": "99000000" });
    await expect(readSentPdf(req)).rejects.toThrow("15 Mo");
  });
});

describe("receivePdf", () => {
  it("range un scan et dit ce qu'il en a fait", async () => {
    base.report = {
      scan: stored,
      body: { written: [{}], skipped: [{ reason: "Poids lu (80,1 kg) mis de côté." }] },
    };
    expect(await send(fakeScanPdf())).toBe(
      "Scan du 4 mai 2030 : 53 chiffres rangés. Poids lu (80,1 kg) mis de côté.",
    );
    expect(base.files).toHaveLength(1);
    expect(base.files[0]).toMatch(/^u1\/\d+-Scan_du_4_mai_2030\.pdf$/);
    expect(base.documents).toMatchObject([
      { name: "Scan du 4 mai 2030.pdf", module: "body", key_insights: [], alerts: [] },
    ]);
    expect(base.documents[0].summary).toContain("53 chiffres lus");
    expect(base.deposited.mock.calls[0][0]).toMatchObject({
      p_document_id: "doc-1",
      p_modules: { scan: [{ taken_at: FAKE_TAKEN_AT }], body: [{ date: "2030-05-04" }] },
    });
  });

  it("le même scan partagé deux fois ne garde qu'un fichier", async () => {
    base.scans = [{ document_id: "doc-7", taken_at: FAKE_TAKEN_AT }];
    expect(await send(fakeScanPdf())).toContain("déjà rangés");
    expect(base.files).toEqual([]);
    expect(base.deposited.mock.calls[0][0]).toMatchObject({ p_document_id: "doc-7" });
  });

  it("un autre PDF n'est pas perdu : il attend dans l'app, à lire", async () => {
    const message = await send(chromiumPdf([[[40, 100, "Facture"]]]), "Facture.pdf");
    expect(message).toContain("« Mes analyses »");
    expect(base.documents).toMatchObject([{ name: "Facture.pdf", summary: null }]);
    expect(base.deposited).not.toHaveBeenCalled();
  });

  it("un rangement raté laisse le document à relancer", async () => {
    base.depositError = new Error("panne");
    await expect(send(fakeScanPdf())).rejects.toThrow("panne");
    expect(base.documents).toMatchObject([{ summary: null }]);

    base.depositError = null;
    base.report = { scan: { written: [], skipped: [{ reason: "refus" }] }, body: stored };
    await expect(send(fakeScanPdf())).rejects.toThrow("refus");
    expect(base.documents).toMatchObject([{ summary: null }, { summary: null }]);
  });

  it("une adresse qui s'emballe s'arrête", async () => {
    base.sentThisHour = 30;
    await expect(send(fakeScanPdf())).rejects.toThrow("Réessaie plus tard");
    expect(base.files).toEqual([]);
  });
});
