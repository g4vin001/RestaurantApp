import { createClient } from "@supabase/supabase-js";

/** Public broadcasts contain only invalidations. Do not depend on an auth session
 * or share a cached channel with a previous page's asynchronous cleanup. */
export function createPublicRealtimeClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { accessToken: async () => null },
  );
}
