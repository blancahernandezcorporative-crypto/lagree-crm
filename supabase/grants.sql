-- =====================================================================
-- Lagree CRM · permissions
-- Runs after schema.sql and functions.sql.
--
-- New Supabase projects do not grant automatic access to tables created with
-- SQL. The app uses the secret key (service_role) from the server, so only that
-- role gets permissions. The public roles (anon, authenticated) get none: with
-- the public key nothing can be read or written.
-- =====================================================================

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
