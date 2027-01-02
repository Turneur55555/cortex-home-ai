// Le pouls, les pas et la variabilité : la montre écrit dans Santé, un raccourci de l'iPhone envoie ici.
//
// Comme pour les pesées et les scans, l'adresse porte une clé dont la base ne garde que l'empreinte
// (`activity_links`) ; elle ne permet que d'envoyer des relevés, jamais d'en lire.
import { addressKeyHash, adminClient, readBody, serve, UserError } from "../_shared/edge.ts";
import { mergeActivity, readActivity, summary } from "./activity.ts";

/** La ligne de l'import Apple Santé. La saisie à la main a la sienne, et passe devant à la lecture. */
const SOURCE = "apple_health";

async function receive(
  db: ReturnType<typeof adminClient>,
  userId: string,
  body: Record<string, unknown>,
): Promise<string> {
  const now = new Date();
  const { days, problems } = readActivity(body, now);
  if (days.length === 0) throw new UserError(summary(days, problems).slice(0, 300));

  const { data: known, error } = await db
    .from("daily_activity")
    .select("date, steps, resting_hr, hrv_ms")
    .eq("user_id", userId)
    .eq("source", SOURCE)
    .in(
      "date",
      days.map(({ date }) => date),
    );
  if (error) throw error;

  const rows = mergeActivity(days, known, now);
  if (rows.length > 0) {
    const { error: refused } = await db.from("daily_activity").upsert(
      rows.map((row) => ({ ...row, user_id: userId, source: SOURCE })),
      { onConflict: "user_id,date,source" },
    );
    if (refused) throw refused;
  }
  return summary(days, problems).slice(0, 300);
}

serve(
  "receive-activity",
  { crash: "Relevés non enregistrés. Ils repartiront au prochain envoi.", asText: true },
  async (req) => {
    if (req.method !== "POST") {
      throw new UserError("Adresse réservée au raccourci de ton iPhone (méthode POST).", 405);
    }
    const db = adminClient();
    const keyHash = await addressKeyHash(req);
    const { data: link, error } = await db
      .from("activity_links")
      .select("user_id")
      .eq("key_hash", keyHash)
      .maybeSingle();
    if (error) throw error;
    if (!link) throw new UserError("Adresse inconnue. Recopie le prompt d'Icortex.", 401);

    // Ce que l'app affiche du dernier envoi, réussi ou non.
    const note = (last_message: string) =>
      db
        .from("activity_links")
        .update({ last_received_at: new Date().toISOString(), last_message })
        .eq("key_hash", keyHash);
    try {
      const message = await receive(db, link.user_id, await readBody(req));
      await note(message);
      return message;
    } catch (e) {
      if (e instanceof UserError) await note(e.message);
      throw e;
    }
  },
);
