import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/** service_role istemcisi; yalnızca sunucuda. Yazmalar SECURITY DEFINER fonksiyonlarla yapılır. */
export function db(): SupabaseClient {
  return (client ??= createClient(process.env.CASE_SUPABASE_URL!, process.env.CASE_SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}

export async function rpc<T = Record<string, unknown>>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
