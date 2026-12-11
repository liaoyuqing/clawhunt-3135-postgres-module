-- 99_verify.sql
-- Acceptance check for the extension part of S2-INFRA-004.
-- Expected: vector, pg_trgm and pgcrypto all present; the platform needs vector for embeddings.
\set ON_ERROR_STOP on

SELECT version();

SELECT extname, extversion
FROM pg_extension
WHERE extname IN ('vector', 'pg_trgm', 'pgcrypto')
ORDER BY extname;

-- Fails loudly if an extension is missing.
DO $$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(e, ',') INTO missing
  FROM unnest(ARRAY['vector', 'pg_trgm', 'pgcrypto']) AS e
  WHERE NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = e);
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'missing extensions: %', missing;
  END IF;
END
$$;
