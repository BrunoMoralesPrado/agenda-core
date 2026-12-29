-- Bootstrap idempotente del rol restringido `app_user` (sujeto a Row-Level Security).
-- Nota de seguridad: el fallback `'app_user_dev_pass'` es exclusivo para desarrollo local y CI efímero.
-- En entornos remotos/producción (ej. Neon), provisiona el rol con credenciales secretas aparte
-- o define `APP_USER_PASSWORD` antes de ejecutar `pnpm db:bootstrap`.
DO $$
DECLARE
  v_password text := COALESCE(
    NULLIF(current_setting('app.bootstrap_password', true), ''),
    'app_user_dev_pass'
  );
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    EXECUTE format(
      'CREATE ROLE app_user LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
      v_password
    );
  ELSE
    EXECUTE format(
      'ALTER ROLE app_user LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS',
      v_password
    );
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO app_user;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;

CREATE SCHEMA IF NOT EXISTS pgboss AUTHORIZATION app_user;
ALTER SCHEMA pgboss OWNER TO app_user;
