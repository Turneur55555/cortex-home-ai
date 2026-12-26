// Pesées automatiques : RENPHO écrit dans Santé, un raccourci de l'iPhone envoie les mesures ici.
//
// Un raccourci n'a pas de session : l'adresse appelée porte une clé personnelle, dont la base ne garde
// que l'empreinte (`weigh_in_links`). Cette clé ne permet que d'ajouter une pesée, jamais d'en lire.
import { adminClient, readBody, serve, UserError } from "../_shared/edge.ts";
import {
  BadShortcut,
  parseKg,
  parsePercent,
  readSamples,
  summary,
  weighInsToAdd,
} from "./samples.ts";

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

interface Link {
  user_id: string;
  time_zone: string;
  last_sample_at: string | null;
}
type Db = ReturnType<typeof adminClient>;

async function receive(db: Db, link: Link, body: Record<string, unknown>): Promise<string> {
  const weights = readSamples(body, "poids", "date", parseKg, link.time_zone);
  const fats = readSamples(body, "graisse", "date_graisse", parsePercent, link.time_zone);
  if (weights.length === 0) {
    throw new BadShortcut("Aucun poids reçu : Santé n'en a pas, ou le champ « poids » est vide.");
  }

  const { data: known, error } = await db
    .from("body_tracking")
    .select("date, created_at")
    .eq("user_id", link.user_id)
    .in("date", [...new Set(weights.map((s) => s.date))])
    .not("weight", "is", null);
  if (error) throw error;

  const { rows, newest } = weighInsToAdd({
    weights,
    fats,
    known,
    lastSampleAt: link.last_sample_at ? new Date(link.last_sample_at) : null,
    now: new Date(),
  });
  if (!newest) return summary([]);

  // Réserver AVANT d'écrire : deux envois simultanés n'ajoutent pas deux fois la même pesée.
  const moveLimit = (from: string | null, to: string | null) => {
    const update = db
      .from("weigh_in_links")
      .update({ last_sample_at: to })
      .eq("user_id", link.user_id);
    return (from ? update.eq("last_sample_at", from) : update.is("last_sample_at", null)).select(
      "user_id",
    );
  };
  const limit = newest.toISOString();
  const reserved = await moveLimit(link.last_sample_at, limit);
  if (reserved.error) throw reserved.error;
  if (reserved.data.length === 0 || rows.length === 0) return summary([]);

  const { error: refused } = await db.from("body_tracking").insert(
    rows.map((row) => ({
      ...row,
      user_id: link.user_id,
      body_fat_method: row.body_fat === undefined ? null : "bioimpedance",
    })),
  );
  if (refused) {
    await moveLimit(limit, link.last_sample_at);
    throw refused;
  }
  return summary(rows);
}

serve(
  "receive-weigh-in",
  { crash: "Pesée non enregistrée. Elle repartira au prochain envoi." },
  async (req) => {
    if (req.method !== "POST") {
      throw new UserError("Adresse réservée au raccourci de ton iPhone (méthode POST).", 405);
    }
    const db = adminClient();
    const key = new URL(req.url).pathname.split("/").pop() ?? "";
    const { data: link, error } = await db
      .from("weigh_in_links")
      .select("user_id, time_zone, last_sample_at")
      .eq("key_hash", await sha256Hex(key))
      .maybeSingle();
    if (error) throw error;
    if (!link) throw new UserError("Adresse remplacée ou inconnue. Copie celle d'Icortex.", 401);

    // Ce que l'app affiche du dernier envoi, réussi ou non.
    const note = (last_message: string) =>
      db
        .from("weigh_in_links")
        .update({ last_received_at: new Date().toISOString(), last_message })
        .eq("user_id", link.user_id);
    try {
      const message = await receive(db, link, await readBody(req));
      await note(message);
      return { message };
    } catch (e) {
      if (!(e instanceof BadShortcut || e instanceof UserError)) throw e;
      await note(e.message);
      throw new UserError(e.message);
    }
  },
);
