import { useUserMutation } from "@/hooks/useUserMutation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FunctionsFetchError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { shrinkPhoto } from "@/lib/image";

// Classifications possibles pour un document. Toutes ne mènent pas à une
// écriture en base : "habits"/"menager" n'ont aucune table métier (modules
// retirés en juillet 2026, volontairement non recréés — voir
// docs/architecture/documents-deposit-pipeline.md), "pharmacie" générique
// (analyses, comptes-rendus) reste archivée sans forcer un schéma inadapté.
export type DocModule =
  | "alimentation"
  | "pharmacie"
  | "habits"
  | "menager"
  | "nutrition"
  | "fitness"
  | "body"
  | "documents";

export const MODULE_LABELS: Record<DocModule, string> = {
  alimentation: "Alimentation",
  pharmacie: "Santé / Pharmacie",
  habits: "Vêtements",
  menager: "Ménager",
  nutrition: "Nutrition",
  fitness: "Séances",
  body: "Mesures corporelles",
  documents: "Document générique",
};

export type FitnessJournalEntry = {
  date?: string;
  name: string;
  duration_minutes?: number;
  exercises?: Array<{ name: string; sets?: number; reps?: number; weight?: number }>;
  notes?: string;
};

// Réponse de l'edge function analyze-pdf — pure analyse, n'écrit jamais en base.
type AnalysisResult = {
  summary: string;
  key_insights: string[];
  alerts: string[];
  detected_modules: DocModule[];
  modules: {
    /** Un rapport du scanner corporel, lu chiffre par chiffre, sans IA. */
    scan?: Array<{ taken_at: string; figures: Record<string, number>; spots: object }>;
    body?: Array<Record<string, unknown>>;
    nutrition?: Array<Record<string, unknown>>;
    supplements?: Array<Record<string, unknown>>;
    fitness_template?: Array<Record<string, unknown>>;
    fitness_journal?: FitnessJournalEntry[];
    documents?: Array<Record<string, unknown>>;
  };
};

// Réponse du RPC transactionnel deposit_document_analysis.
type ModuleDepositReport = {
  written: Array<Record<string, unknown>>;
  skipped: Array<Record<string, unknown>>;
};
const DEPOSIT_MODULES = ["scan", "body", "nutrition", "supplements", "fitness_template"] as const;
type DepositReport = Partial<Record<(typeof DEPOSIT_MODULES)[number], ModuleDepositReport>>;

export type DepositResult = {
  analysis: AnalysisResult;
  report: DepositReport;
};

/** Combien de chiffres un rapport du scanner a donnés ; 0 pour un autre document. */
export const scanFigureCount = ({ modules }: AnalysisResult) =>
  Object.keys(modules?.scan?.[0]?.figures ?? {}).length;

/** Le fichier est déposé, mais son analyse a échoué : il reste dans la liste, prêt à être relancé. */
export class AnalysisError extends Error {}

/** Déposé, mais l'analyse n'est jamais allée au bout (échec, réseau coupé, application fermée). */
export const wasNeverAnalyzed = (doc: Pick<Tables<"documents">, "summary">) => doc.summary === null;

/** Un document, et le scan qu'il a donné à « Mes scans » s'il en est un. */
export type StoredDocument = Tables<"documents"> & { body_scans: Array<{ id: string }> };

export function useDocuments() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: async (): Promise<StoredDocument[]> => {
      const { data, error } = await supabase
        .from("documents")
        .select("*, body_scans(id)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/**
 * Le lien vers le fichier d'origine, préparé AVANT le toucher : Safari bloque un onglet ouvert après
 * une attente réseau. Signé pour une heure (le bucket est privé), relu avant qu'il n'expire.
 */
export function useDocumentUrl(storagePath: string) {
  return useQuery({
    queryKey: ["documents", "url", storagePath],
    staleTime: 45 * 60_000,
    refetchInterval: 45 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("pdf-documents")
        .createSignedUrl(storagePath, 60 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif)$/i;

function isImageFile(file: File): boolean {
  if (ACCEPTED_IMAGE_TYPES.has(file.type)) return true;
  // iOS Safari peut rapporter un type MIME vide pour HEIC — fallback extension.
  return IMAGE_NAME.test(file.name);
}

// HEIC/HEIF non réduits : les navigateurs ne savent pas les dessiner sur un canvas ; la fonction
// serveur les gère nativement via leurs premiers octets.
const isHeic = (file: File) =>
  /\.(heic|heif)$/i.test(file.name) || /^image\/hei[cf]$/.test(file.type);

/** Fait échouer une étape réseau restée sans réponse, avec un message qui la nomme. */
async function withTimeout<T>(work: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Timeout: l'étape "${label}" n'a pas répondu après ${ms / 1000}s.`)),
      ms,
    );
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

type Step = <T>(name: string, seconds: number, work: PromiseLike<T>) => Promise<T>;

/** Lance les étapes réseau l'une après l'autre ; un échec dit à laquelle il s'est produit. */
async function runSteps<T>(work: (step: Step) => Promise<T>): Promise<T> {
  let stage = "préparation";
  try {
    return await work((name, seconds, request) => {
      stage = name;
      return withTimeout(request, seconds * 1000, name);
    });
  } catch (e) {
    console.error(`[Documents] échec à l'étape "${stage}"`, e);
    throw e;
  }
}

type DepositedFile = Pick<Tables<"documents">, "id" | "name" | "storage_path">;

/** Fait lire le fichier déjà déposé, et garde le résultat sur sa ligne. */
async function analyzeDocument(doc: DepositedFile, step: Step): Promise<AnalysisResult> {
  const { data, error } = await step(
    "functions.invoke(analyze-pdf)",
    60,
    supabase.functions.invoke<AnalysisResult & { error?: string }>("analyze-pdf", {
      body: { storage_path: doc.storage_path, name: doc.name },
    }),
  );
  if (error) {
    throw new Error(
      error instanceof FunctionsFetchError
        ? "Service d'analyse inaccessible (erreur réseau). Réessaie dans un instant."
        : IMAGE_NAME.test(doc.storage_path)
          ? "Impossible d'analyser cette image. Essaie un JPG ou un PNG bien net."
          : "Impossible d'analyser ce document. Vérifie que le fichier s'ouvre bien.",
    );
  }
  if (data?.error) throw new Error(data.error);
  const analysis = data as AnalysisResult;
  const saved = await step(
    "documents.update (analyse)",
    15,
    supabase
      .from("documents")
      .update({
        module: analysis.detected_modules?.[0] ?? "documents",
        summary: analysis.summary,
        key_insights: analysis.key_insights,
        alerts: analysis.alerts,
        extracted_items: (analysis.modules?.documents ?? []) as Json[],
      })
      .eq("id", doc.id)
      .select()
      .single(),
  );
  if (saved.error) throw saved.error;
  return analysis;
}

/** Range ce que l'analyse a trouvé. La base ignore ce qu'elle a déjà : relancer ne double rien. */
async function depositAnalysis(
  documentId: string,
  analysis: AnalysisResult,
  step: Step,
): Promise<DepositResult> {
  const modules = Object.fromEntries(
    DEPOSIT_MODULES.map((key) => [key, analysis.modules?.[key] ?? []] as const).filter(
      ([, items]) => items.length > 0,
    ),
  );
  if (Object.keys(modules).length === 0) return { analysis, report: {} };
  const deposit = await step(
    "rpc.deposit_document_analysis",
    20,
    supabase.rpc("deposit_document_analysis", {
      p_document_id: documentId,
      p_modules: modules as Json,
    }),
  );
  if (deposit.error) throw deposit.error;
  return { analysis, report: deposit.data as DepositReport };
}

function useDepositMutation<TInput>(run: (input: TInput) => Promise<DepositResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: ({ report, analysis }) => {
      const figures = scanFigureCount(analysis);
      const modulesLabel = analysis.detected_modules?.map((m) => MODULE_LABELS[m] ?? m).join(", ");
      if (figures > 0) {
        toast.success(`Scan lu : ${figures} chiffres rangés`, {
          description: report.body?.skipped.map(({ reason }) => String(reason)).join(" "),
        });
      } else {
        toast.success(modulesLabel ? `Document analysé — ${modulesLabel}` : "Document analysé");
      }
      qc.invalidateQueries({ queryKey: ["documents"] });
      if (report.scan) qc.invalidateQueries({ queryKey: ["body_scans"] });
      if (report.body) qc.invalidateQueries({ queryKey: ["body_tracking"] });
      if (report.nutrition) qc.invalidateQueries({ queryKey: ["nutrition"] });
      if (report.supplements) qc.invalidateQueries({ queryKey: ["supplements"] });
      if (report.fitness_template)
        qc.invalidateQueries({ queryKey: ["fitness", "workout_templates"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      qc.invalidateQueries({ queryKey: ["documents"] });
    },
  });
}

/**
 * Pipeline unique de déversement : upload → analyse IA (analyze-pdf) →
 * écriture transactionnelle dans les modules concernés (RPC
 * deposit_document_analysis). Un seul appel = un clic sur "Déverser".
 */
export function useDeposeDocument() {
  return useDepositMutation((file: File) =>
    runSteps(async (step) => {
      const { data: auth } = await step("auth.getUser", 10, supabase.auth.getUser());
      if (!auth.user) throw new Error("Non authentifié");
      const isImage = isImageFile(file);
      if (!isImage && file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
        throw new Error("Format non supporté (PDF, JPG, PNG, WEBP, HEIC)");
      }
      if (file.size > 15 * 1024 * 1024) throw new Error("Fichier trop volumineux (max 15 Mo)");

      const name = file.name.replace(/\.(heic|heif)$/i, ".jpg");
      const path = `${auth.user.id}/${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const content = isImage && !isHeic(file) ? await shrinkPhoto(file, 1600) : file;
      const upload = await step(
        "storage.upload",
        30,
        supabase.storage.from("pdf-documents").upload(path, content, {
          contentType: isImage ? "image/jpeg" : file.type || "application/pdf",
          upsert: false,
        }),
      );
      if (upload.error) throw upload.error;

      // Créé avant l'analyse (module provisoire) : le RPC a besoin d'un document_id.
      const stub = await step(
        "documents.insert (stub)",
        15,
        supabase
          .from("documents")
          .insert({ user_id: auth.user.id, name, storage_path: path, module: "documents" })
          .select()
          .single(),
      );
      if (stub.error) throw stub.error;

      const analysis = await analyzeDocument(stub.data, step).catch((e: Error) => {
        throw new AnalysisError(`${e.message} Le fichier est gardé dans la liste.`);
      });
      return depositAnalysis(stub.data.id, analysis, step);
    }),
  );
}

/** Reprend un document dont l'analyse n'est jamais allée au bout. Un échec le laisse en place. */
export function useAnalyzeDocument() {
  return useDepositMutation((doc: DepositedFile) =>
    runSteps(async (step) => depositAnalysis(doc.id, await analyzeDocument(doc, step), step)),
  );
}

export function useDeleteDocument() {
  return useUserMutation(
    async (userId, doc: Tables<"documents">) => {
      await supabase.storage.from("pdf-documents").remove([doc.storage_path]);
      const { error } = await supabase
        .from("documents")
        .delete()
        .eq("id", doc.id)
        .eq("user_id", userId);
      if (error) throw error;
    },
    { success: "Document supprimé", invalidates: [["documents"], ["body_scans"]] },
  );
}
