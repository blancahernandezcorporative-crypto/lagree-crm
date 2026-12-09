import "server-only";
import { createClient } from "@supabase/supabase-js";

// Cliente de Supabase SOLO para el servidor. Usa la clave secreta, que nunca
// llega al navegador (no lleva el prefijo NEXT_PUBLIC_).
export function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Faltan las variables SUPABASE_URL o SUPABASE_SECRET_KEY en el servidor.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
