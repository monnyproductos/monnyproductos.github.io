-- Monny Productos: estado de disponibilidad de cosecha.
-- Ejecutar UNA SOLA VEZ en Supabase > SQL Editor.
-- No modifica la tabla productos ni las conexiones existentes.

CREATE TABLE IF NOT EXISTS public.configuracion_tienda (
  id integer PRIMARY KEY CHECK (id = 1),
  disponibilidad_cosecha boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.configuracion_tienda ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.configuracion_tienda TO anon, authenticated;
GRANT UPDATE ON TABLE public.configuracion_tienda TO authenticated;

DROP POLICY IF EXISTS "Public can read harvest availability" ON public.configuracion_tienda;
CREATE POLICY "Public can read harvest availability"
ON public.configuracion_tienda FOR SELECT TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Admins can update harvest availability" ON public.configuracion_tienda;
CREATE POLICY "Admins can update harvest availability"
ON public.configuracion_tienda FOR UPDATE TO authenticated
USING ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

INSERT INTO public.configuracion_tienda (id, disponibilidad_cosecha)
VALUES (1, false)
ON CONFLICT (id) DO NOTHING;
