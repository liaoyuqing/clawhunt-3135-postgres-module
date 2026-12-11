-- 02_monitor_role.sql
-- Grant the built-in pg_monitor role to the monitoring account.
-- Run as db_admin after the account resources have applied (role monitor must exist).
\set ON_ERROR_STOP on

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'monitor') THEN
    RAISE EXCEPTION 'role monitor does not exist: apply the terraform account resources first';
  END IF;
  EXECUTE 'GRANT pg_monitor TO monitor';
END
$$;

SELECT m.rolname AS member, r.rolname AS granted_role
FROM pg_auth_members am
JOIN pg_roles r ON r.oid = am.roleid
JOIN pg_roles m ON m.oid = am.member
WHERE r.rolname = 'pg_monitor'
ORDER BY member;
