import { createClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "../config";
import { createDemoClient, isDemo } from "../dev/demoSupabase";

// « ?demo » n'existe qu'en développement : le build de production l'ignore.
export const supabase = import.meta.env.DEV && isDemo() ? createDemoClient() : createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: "tocsin-auth",
  },
  realtime: { params: { eventsPerSecond: 10 } },
});
