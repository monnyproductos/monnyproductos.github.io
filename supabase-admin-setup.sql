-- MONNY PRODUCTOS: permisos y almacenamiento para el panel administrativo
-- Ejecutar en Supabase > SQL Editor como propietario del proyecto.

-- Permisos SQL: RLS sigue controlando qué filas y operaciones están permitidas.
GRANT SELECT ON TABLE public.productos TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.productos TO authenticated;

-- El bucket es público para que las imágenes se vean en la tienda.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Lectura pública de las imágenes del catálogo.
DROP POLICY IF EXISTS "Public can view product images" ON storage.objects;
CREATE POLICY "Public can view product images"
ON storage.objects FOR SELECT TO public
USING (bucket_id = 'product-images');

-- Solo cuentas con app_metadata.role = admin pueden subir, modificar o borrar.
DROP POLICY IF EXISTS "Admins can upload product images" ON storage.objects;
CREATE POLICY "Admins can upload product images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-images' AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "Admins can update product images" ON storage.objects;
CREATE POLICY "Admins can update product images"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'product-images' AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
WITH CHECK (bucket_id = 'product-images' AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

DROP POLICY IF EXISTS "Admins can delete product images" ON storage.objects;
CREATE POLICY "Admins can delete product images"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'product-images' AND (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- IMPORTANTE: después de crear el usuario administrador en Authentication > Users,
-- asigna su correo en la siguiente consulta y ejecútala por separado:
-- UPDATE auth.users
-- SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
-- WHERE email = 'TU_CORREO_ADMIN';
-- Luego cierra sesión y vuelve a iniciar para renovar el JWT.
