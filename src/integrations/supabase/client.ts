import { createClient } from "@supabase/supabase-js";
import {
  SUPABASE_AUTH_STORAGE_KEY,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
} from "@/config/supabase-project";
import type { Database } from "./types";

// Toujours le projet épinglé dans `supabase-project.ts` : les variables VITE_SUPABASE_* injectées par
// Lovable Cloud pointent vers une autre instance et ne sont jamais lues.
const createSupabaseClient = () =>
  createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { storageKey: SUPABASE_AUTH_STORAGE_KEY, flowType: "pkce" },
  });

let client: ReturnType<typeof createSupabaseClient> | undefined;

// Créé au premier usage : le rendu serveur importe ce module sans jamais devoir ouvrir de session.
export const supabase = new Proxy({} as ReturnType<typeof createSupabaseClient>, {
  get(_, prop, receiver) {
    client ??= createSupabaseClient();
    return Reflect.get(client, prop, receiver);
  },
});
