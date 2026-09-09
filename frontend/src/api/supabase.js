import { createClient } from "@supabase/supabase-js";

const urlSupabase = import.meta.env.VITE_SUPABASE_URL;
const clavePublica = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Reutiliza el proyecto existente y permite mostrar un error legible si falta configuración.
// El navegador solo debe recibir una clave anon/publicable; nunca una service_role.
export const supabase =
  urlSupabase && clavePublica ? createClient(urlSupabase, clavePublica) : null;
