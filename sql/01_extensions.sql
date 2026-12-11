-- 01_extensions.sql
-- Run once per instance, connected as db_admin (the privileged account), from the bastion host.
-- Idempotent: re-running on an existing instance changes nothing.
\set ON_ERROR_STOP on

-- db_admin owns the extensions; a normal application account is not allowed to create them.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Report what is installed so the operator can paste the result into the ticket.
SELECT extname, extversion
FROM pg_extension
ORDER BY extname;
