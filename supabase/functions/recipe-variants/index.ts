// Point d'entrée de POST /recipe-variants — "Proposer des variantes" (module
// Recettes). Ce fichier ne fait que : CORS, auth Supabase, lecture des
// secrets d'env, parsing du corps HTTP. Toute la logique métier (validation,
// rate limit, appel Gemini, sanitation stricte) vit dans
// ../_shared/recipe-variants-handler.ts — testable sans `Deno.serve`/`Deno.env`
// (voir recipe-variants.e2e.test.ts). Même convention que recipe-import.
import { readBody, requireUser, serve } from "../_shared/edge.ts";
import { handleRecipeVariants } from "../_shared/recipe-variants-handler.ts";

serve(
  "recipe-variants",
  {
    crash: "Erreur inattendue lors de la génération des variantes. Réessaie.",
    alwaysOk: true,
    errorFields: { code: "server_error" },
  },
  async (req) => {
    const { supa, userId } = await requireUser(req);
    return handleRecipeVariants(await readBody(req), {
      userSupa: supa,
      userId,
      geminiApiKey: Deno.env.get("GEMINI_API_KEY") ?? null,
    });
  },
);
