// Un scan envoyé depuis la feuille de partage de l'iPhone, par l'app Raccourcis.
//
// Sur iPhone, une app installée depuis Safari n'apparaît pas dans la feuille de partage. Un raccourci y
// apparaît, lui, et envoie le PDF ici. Comme pour les pesées, l'adresse porte une clé dont la base ne
// garde que l'empreinte (`scan_links`) ; elle ne permet que d'ajouter un PDF, jamais d'en lire un.
import { addressKeyHash, adminClient, serve, UserError } from "../_shared/edge.ts";
import { readSentPdf, receivePdf } from "./receive.ts";

serve(
  "receive-scan",
  { crash: "Scan non enregistré. Renvoie-le dans une minute.", asText: true },
  async (req) => {
    if (req.method !== "POST") {
      throw new UserError("Adresse réservée au raccourci de ton iPhone (méthode POST).", 405);
    }
    const db = adminClient();
    const keyHash = await addressKeyHash(req);
    const { data: link, error } = await db
      .from("scan_links")
      .select("user_id")
      .eq("key_hash", keyHash)
      .maybeSingle();
    if (error) throw error;
    if (!link) throw new UserError("Adresse inconnue. Recopie le prompt d'Icortex.", 401);

    // Ce que l'app affiche du dernier envoi, réussi ou non.
    const note = (last_message: string) =>
      db
        .from("scan_links")
        .update({ last_received_at: new Date().toISOString(), last_message })
        .eq("key_hash", keyHash);
    try {
      const message = await receivePdf(db, link.user_id, await readSentPdf(req));
      await note(message);
      return message;
    } catch (e) {
      if (e instanceof UserError) await note(e.message);
      throw e;
    }
  },
);
