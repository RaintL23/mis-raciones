import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.SUPABASE_URL as string | undefined;
const key = import.meta.env.SUPABASE_ANON_KEY as string | undefined;

/** null: sin configurar, la app funciona en modo local. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
