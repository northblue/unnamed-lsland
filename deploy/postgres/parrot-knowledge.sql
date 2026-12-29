-- Optional RAG tables only. Run as nas_admin in unnamed_island after a backup.
-- This is separate from the Island save migrations and never run by the chat API.
BEGIN;
CREATE EXTENSION IF NOT EXISTS vector;
SET LOCAL ROLE island_app;
CREATE TABLE IF NOT EXISTS public."ParrotKnowledge" (
  index_id text NOT NULL,
  chunk_id text NOT NULL,
  title text NOT NULL,
  source text NOT NULL,
  content text NOT NULL,
  embedding vector NOT NULL,
  PRIMARY KEY (index_id, chunk_id)
);
COMMIT;
-- Optional, run as nas_admin if this viewing role exists:
-- GRANT SELECT ON public."ParrotKnowledge" TO nas_viewer;
