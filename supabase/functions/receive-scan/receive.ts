// Ce que devient un PDF envoyé par le raccourci : rangé comme depuis l'app, sans jamais être perdu.
import type { SupabaseClient } from "@supabase/supabase-js";
import { UserError } from "../_shared/edge.ts";
import { readScan, scanAnalysis, scanDay } from "../_shared/visbody.ts";

/** La même limite que dans l'app. Un rapport Visbody pèse moins de 1 Mo. */
const MAX_BYTES = 15 * 1024 * 1024;
/** Une adresse qui s'échapperait ne remplit pas le stockage. */
const MAX_PER_HOUR = 30;

interface SentPdf {
  bytes: Uint8Array<ArrayBuffer>;
  /** Le nom du fichier, quand le raccourci l'envoie. */
  name: string | null;
}

/** Le PDF envoyé : le corps de la requête (« Fichier »), ou le fichier d'un formulaire. */
export async function readSentPdf(req: Request): Promise<SentPdf> {
  const tooBig = () => new UserError("Fichier trop lourd : 15 Mo au maximum.", 413);
  if (Number(req.headers.get("content-length")) > MAX_BYTES) throw tooBig();

  let sent: Request | File | undefined = req;
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    sent = [...(await req.formData()).values()].find((value) => value instanceof File);
  }
  const bytes = new Uint8Array(sent ? await sent.arrayBuffer() : 0);
  if (bytes.length > MAX_BYTES) throw tooBig();
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== "%PDF") {
    throw new UserError(
      "Aucun PDF reçu. Partage le fichier du rapport ; dans le raccourci, le corps de la requête doit être « Fichier ».",
    );
  }
  return { bytes, name: sent instanceof File ? sent.name : null };
}

interface DepositReport {
  scan: { written: unknown[]; skipped: Array<{ reason: string }> };
  body: { written: unknown[]; skipped: Array<{ reason: string }> };
}

/** Range un PDF. Renvoie la phrase que l'iPhone affiche. */
export async function receivePdf(
  db: SupabaseClient,
  userId: string,
  { bytes, name }: SentPdf,
): Promise<string> {
  const scan = await readScan(bytes);
  if (!scan) {
    await storePdf(db, userId, bytes, name ?? "PDF reçu par raccourci.pdf");
    return "Pas de scan Visbody reconnu. Le PDF t'attend dans « Mes analyses », où l'app peut le lire.";
  }

  // Le même rapport partagé deux fois ne se garde qu'une fois.
  const { data: known, error: unread } = await db
    .from("body_scans")
    .select("document_id")
    .eq("user_id", userId)
    .eq("taken_at", scan.takenAt)
    .maybeSingle();
  if (unread) throw unread;
  const day = scanDay(scan.takenAt);
  const documentId =
    known?.document_id ?? (await storePdf(db, userId, bytes, `Scan du ${day}.pdf`));

  const { modules, detected_modules, ...reading } = scanAnalysis(scan);
  const { data, error } = await db.rpc("deposit_document_analysis", {
    p_document_id: documentId,
    p_modules: modules,
  });
  if (error) throw error;
  const report = data as DepositReport;
  if (report.scan.written.length === 0) {
    throw new Error(`Scan refusé par la base : ${report.scan.skipped[0]?.reason}`);
  }
  // En dernier : si le rangement échoue, le document reste « à relancer » dans l'app.
  const { error: unsaved } = await db
    .from("documents")
    .update({ module: detected_modules[0], ...reading })
    .eq("id", documentId);
  if (unsaved) throw unsaved;

  const count = Object.keys(scan.figures).length;
  const asides = report.body.skipped.map(({ reason }) => reason);
  return [
    `Scan du ${day} : ${count} chiffres ${known ? "déjà rangés" : "rangés"}.`,
    ...asides,
  ].join(" ");
}

/** Garde le fichier, prêt à être lu. Renvoie l'identifiant de son document. */
async function storePdf(
  db: SupabaseClient,
  userId: string,
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
): Promise<string> {
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error: uncounted } = await db
    .from("documents")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", hourAgo);
  if (uncounted) throw uncounted;
  if ((count ?? 0) >= MAX_PER_HOUR) {
    throw new UserError("Trop de PDF cette heure-ci. Réessaie plus tard.", 429);
  }

  const files = db.storage.from("pdf-documents");
  const path = `${userId}/${Date.now()}-${name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const { error: unstored } = await files.upload(path, bytes, { contentType: "application/pdf" });
  if (unstored) throw unstored;
  const { data, error } = await db
    .from("documents")
    .insert({
      user_id: userId,
      name: name.slice(0, 200),
      storage_path: path,
      module: "documents",
    })
    .select("id")
    .single();
  if (error) {
    await files.remove([path]);
    throw error;
  }
  return data.id;
}
