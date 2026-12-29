import {validateIndex} from './parrotKnowledge.js';

export function sqlString(value) {
  if(typeof value!=='string'||value.includes('\0'))throw new Error('invalidSqlText');
  return "'"+value.replaceAll("'","''")+"'";
}

// An offline, credential-free artifact for the NAS container terminal.
// SET ROLE limits all knowledge writes to the existing project role.
export function knowledgeSql(index) {
  validateIndex(index,{model:index.model});
  const quote=sqlString,id=quote(index.id);
  const rows=index.chunks.map(d=>`(${[index.id,d.id,d.title,d.source,d.text,JSON.stringify(d.vector)].map(quote).join(',') }::vector)`).join(',\n');
  const probe=quote(JSON.stringify(index.chunks.find(d=>d.id==='diving').vector));
  return `-- Unnamed Island RAG knowledge import. No passwords or game saves.
-- Model: ${index.model}; dimensions: ${index.dimensions}; index: ${index.id}
-- Run: psql -X -U nas_admin -d unnamed_island -v ON_ERROR_STOP=1 -f parrot-knowledge-import.sql
\\set ON_ERROR_STOP on
\\pset pager off
BEGIN;
SET LOCAL standard_conforming_strings=on;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $guard$ BEGIN
  IF current_database() <> 'unnamed_island' THEN
    RAISE EXCEPTION 'Wrong database: expected unnamed_island';
  END IF;
END $guard$;
CREATE EXTENSION IF NOT EXISTS vector;
SET LOCAL ROLE island_app;
CREATE TABLE IF NOT EXISTS public."ParrotKnowledge" (
  index_id text NOT NULL,
  chunk_id text NOT NULL,
  title text NOT NULL,
  source text NOT NULL,
  content text NOT NULL,
  embedding vector NOT NULL,
  PRIMARY KEY (index_id,chunk_id)
);
SELECT pg_advisory_xact_lock(hashtext(${id}));
DELETE FROM public."ParrotKnowledge" WHERE index_id=${id};
INSERT INTO public."ParrotKnowledge" (index_id,chunk_id,title,source,content,embedding) VALUES
${rows};
DO $verify$ DECLARE n integer; dims boolean; nearest text;
BEGIN
  SELECT count(*),bool_and(vector_dims(embedding)=${index.dimensions}) INTO n,dims
    FROM public."ParrotKnowledge" WHERE index_id=${id};
  IF n<>${index.chunks.length} OR dims IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Knowledge count or vector dimension mismatch';
  END IF;
  SELECT chunk_id INTO nearest FROM public."ParrotKnowledge" WHERE index_id=${id}
    ORDER BY embedding <=> ${probe}::vector LIMIT 1;
  IF nearest IS DISTINCT FROM 'diving' THEN RAISE EXCEPTION 'Cosine search verification failed'; END IF;
END $verify$;
-- Keep the existing viewer account read-only; do not change LAN login rules.
DO $viewer$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nas_viewer') THEN
    GRANT SELECT ON public."ParrotKnowledge" TO nas_viewer;
  END IF;
END $viewer$;
COMMIT;
SELECT count(*) AS knowledge_chunks,min(vector_dims(embedding)) AS vector_dimensions
  FROM public."ParrotKnowledge" WHERE index_id=${id};
\\echo RAG knowledge imported and verified. Game saves were not accessed.
`;
}
