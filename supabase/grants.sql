-- =====================================================================
-- Lagree CRM · permisos
-- Se ejecuta después de schema.sql y functions.sql.
--
-- Los proyectos nuevos de Supabase no dan permisos automáticos sobre las
-- tablas creadas por SQL. La app usa la clave secreta (rol service_role)
-- desde el servidor, así que solo ese rol recibe permisos. Los roles
-- públicos (anon, authenticated) no reciben ninguno: con la clave pública
-- no se puede leer ni escribir nada.
-- =====================================================================

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
