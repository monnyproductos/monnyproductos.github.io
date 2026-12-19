// Configuración pública de Supabase para Monny Productos.
// Reemplaza ambos valores por los de Project Settings > API Keys.
// Usa la Publishable key (sb_publishable_...), NUNCA la secret/service_role key.

const SUPABASE_URL = "https://rmcqiltnnhpzlwyneanu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_I3Oi-4VbqA1mV_hF4wwlzQ_pohhkazl";

if (window.supabase && SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_PUBLISHABLE_KEY.startsWith("PEGA_AQUI")) {
  window.monnySupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );
} else {
  console.warn("Configura SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en js/supabase-config.js");
}
