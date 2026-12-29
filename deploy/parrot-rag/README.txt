无名岛 / Unnamed Island — NAS RAG knowledge import

状态 / Status: prepared locally; NAS SQL and connectivity not yet verified.
SQL includes 10 public gameplay passages and 1024-dimensional BGE-M3 vectors.
No passwords, private saves or model weights are included.

1. Upload/decompress this parrot-rag folder to:
   /volume1/backup/nas-postgres/transfers/parrot-rag
   In the PostgreSQL container it is /backups/transfers/parrot-rag.

2. Open nas-postgres database container terminal (/bin/bash).
   Run each command and stop if one fails:

   sh /backups/backup-in-container.sh
   cd /backups/transfers/parrot-rag
   sha256sum -c SHA256SUMS
   psql -X -U nas_admin -d unnamed_island -v ON_ERROR_STOP=1 -f parrot-knowledge-import.sql

   Expected final output: knowledge_chunks = 10, vector_dimensions = 1024,
   followed by "RAG knowledge imported and verified. Game saves were not accessed."
   Import checks the database, row count, dimensions and cosine search in a transaction.
   It only writes the ParrotKnowledge table, keeps other index versions,
   and gives the existing nas_viewer role SELECT on this table if the role exists.
   It does not change Island saves, roles/passwords or pg_hba.conf.

3. Optional Beekeeper read-only check:
   SELECT chunk_id, title, vector_dims(embedding) AS dimensions
   FROM public."ParrotKnowledge" ORDER BY index_id, chunk_id;

4. After the new AI Web image is published, merge web-environment.example.yaml
   into the existing Web environment. Copy DATABASE_URL into PARROT_RAG_DATABASE_URL
   privately in NAS; do not paste passwords into chat or public files.
   Internal database endpoint remains nas-postgres:5432, not LAN port 5433.
   NAS Web must reach Mac Ollama at http://192.168.4.21:11434.
   Mac must stay online; the NAS-to-Mac path is not verified by a Mac-local test.
   If Mac IP changes, update both model base URLs. Model offline affects chat only.
   Do not apply the example environment to the old image before the new release.

重新生成 / Regenerate after updating gameplay knowledge:
   In code/: npm run rag:build
   npm run rag:export -- ../deploy/parrot-rag/parrot-knowledge-import.sql
   Repackage with refreshed checksums; code and imported index must match.
