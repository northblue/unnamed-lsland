// Imported by server/CLI only; this connection is independent of the save database provider.
import {PrismaClient} from '../generated/postgresql/index.js';
import {PrismaPg} from '@prisma/adapter-pg';
import {postgresOptions} from './databaseConfig.js';
import {validVector,validateIndex} from './parrotKnowledge.js';

export function ragDatabase(env=process.env) {
  const options=postgresOptions({DATABASE_URL:env.PARROT_RAG_DATABASE_URL});
  return new PrismaClient({adapter:new PrismaPg({...options,max:2}),transactionOptions:{timeout:15000}});
}
export async function importKnowledge(index,{env=process.env,db=ragDatabase(env)}={}) {
  try {
    validateIndex(index,{model:env.PARROT_EMBED_MODEL});
    await db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${index.id}))`;
      await tx.$executeRaw`DELETE FROM public."ParrotKnowledge" WHERE index_id=${index.id}`;
      for(const chunk of index.chunks)await tx.$executeRaw`INSERT INTO public."ParrotKnowledge" (index_id,chunk_id,title,source,content,embedding) VALUES (${index.id},${chunk.id},${chunk.title},${chunk.source},${chunk.text},${JSON.stringify(chunk.vector)}::vector)`;
    });
  } finally {await db.$disconnect();}
}
export async function searchKnowledge(index,vector,{env=process.env,signal}={}) {
  if(signal?.aborted)throw new Error('cancelled');
  if(!validVector(vector,index.dimensions))throw new Error('ragIndexStale');
  const db=ragDatabase(env);
  try {
    // All values are parameters. No raw vectors are returned through Prisma or to the browser.
    const rows=await db.$transaction(async tx=>{
      await tx.$executeRaw`SET LOCAL statement_timeout='5000'`;
      return tx.$queryRaw`SELECT chunk_id AS id,title,source,content AS text,1-(embedding <=> ${JSON.stringify(vector)}::vector) AS score, (count(*) OVER ())::int AS total FROM public."ParrotKnowledge" WHERE index_id=${index.id} ORDER BY embedding <=> ${JSON.stringify(vector)}::vector,chunk_id LIMIT 3`;
    });
    if(rows[0]?.total!==index.chunks.length)throw new Error('ragIndexStale');
    if(signal?.aborted)throw new Error('cancelled');
    return rows.filter(d=>d.score>=.3).map(({total,...d})=>d);
  } finally {await db.$disconnect();}
}
