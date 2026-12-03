import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

// Mirrors the functions in supabase/schema.sql. The tables are not exposed.
export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: {
      create_raffle_session: { Args: Record<string, never>; Returns: Json };
      get_raffle_session_status: { Args: { p_code: string }; Returns: string };
      join_raffle: {
        Args: { p_code: string; p_device_id: string; p_name: string; p_avatar_url: string };
        Returns: string;
      };
      list_raffle_entries: { Args: { p_code: string; p_host_token: string }; Returns: Json };
      remove_raffle_entry: {
        Args: { p_code: string; p_host_token: string; p_entry_id: string };
        Returns: undefined;
      };
      close_raffle_session: { Args: { p_code: string; p_host_token: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Null when the env vars are missing: manual name entry keeps working without sign-up.
export const supabase: SupabaseClient<Database> | null =
  url && anonKey
    ? createClient<Database>(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;
