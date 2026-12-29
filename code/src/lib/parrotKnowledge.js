import { createHash } from 'node:crypto';
import guide from '../knowledge/island-guide.json' with { type: 'json' };
import { boundedJson } from './llmProvider.js';

export const knowledge = guide;
export const corpusHash = createHash('sha256').update(JSON.stringify(guide)).digest('hex');
const prefixes = model => model.startsWith('nomic-embed-text')?['search_document: ','search_query: ']:['',''];
export const indexId = (model,digest) => createHash('sha256').update(JSON.stringify([1,corpusHash,model,digest,...prefixes(model)])).digest('hex');

export function embeddingSettings(env=process.env) {
  if (env.PARROT_RAG_ENABLED !== '1') return null;
  const model=env.PARROT_EMBED_MODEL?.trim();
  const base=new URL(env.PARROT_EMBED_BASE_URL || env.PARROT_LLM_BASE_URL || 'http://127.0.0.1:11434');
  const store=env.PARROT_RAG_STORE || 'bundled';
  if(!model || !['bundled','postgresql'].includes(store) || !['http:','https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || base.pathname!=='/' || model.length>160 || /[\r\n\0]/.test(model))throw new Error('ragConfiguration');
  return {model,base:base.href,store};
}
export async function modelDigest(config,{fetchImpl=fetch,signal}={}) {
  const response=await fetchImpl(new URL('/api/tags',config.base),{signal,redirect:'error',cache:'no-store'});
  if(!response.ok){await response.body?.cancel();throw new Error('ragUnavailable');}
  const data=await boundedJson(response.body,262144);
  const model=data.models?.find(m=>m.name===config.model || m.name===config.model+':latest');
  if(!model || typeof model.digest!=='string' || !/^[a-f0-9]{64}$/.test(model.digest))throw new Error('ragModelMissing');
  return model.digest;
}
export function validVector(vector,dimensions) {
  return Array.isArray(vector) && vector.length>0 && vector.length<=4096 && (!dimensions || vector.length===dimensions) && vector.every(Number.isFinite) && vector.some(n=>n!==0);
}
export async function embed(config,texts,{query=false,fetchImpl=fetch,signal}={}) {
  const prefix=prefixes(config.model)[query?1:0];
  const response=await fetchImpl(new URL('/api/embed',config.base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:config.model,input:texts.map(text=>prefix+text),truncate:false,keep_alive:'5m'}),signal,redirect:'error',cache:'no-store'});
  if(!response.ok){await response.body?.cancel();throw new Error('ragUnavailable');}
  const data=await boundedJson(response.body,4*1024*1024);
  if(data.error || data.embeddings?.length!==texts.length || !data.embeddings.every(v=>validVector(v,data.embeddings[0]?.length)))throw new Error('ragUnavailable');
  return data.embeddings;
}
export async function buildIndex(config,options={}) {
  // Two checks ensure a model replacement during indexing cannot label mixed embeddings as valid.
  const digest=await modelDigest(config,options);
  const vectors=await embed(config,guide.map(d=>d.title+'\n'+d.text),options);
  if(await modelDigest(config,options)!==digest)throw new Error('ragModelChanged');
  return {schema:1,corpusHash,model:config.model,digest,id:indexId(config.model,digest),dimensions:vectors[0].length,chunks:guide.map((d,i)=>({...d,vector:vectors[i]}))};
}
export function validateIndex(index,config) {
  if(index?.schema!==1 || index.corpusHash!==corpusHash || index.model!==config.model || !/^[a-f0-9]{64}$/.test(index.digest) || !Number.isInteger(index.dimensions) || index.dimensions<1 || index.dimensions>4096 || index.id!==indexId(index.model,index.digest) || index.chunks?.length!==guide.length)throw new Error('ragIndexStale');
  for(let i=0;i<guide.length;i++)if(JSON.stringify({...index.chunks[i],vector:undefined})!==JSON.stringify(guide[i]) || !validVector(index.chunks[i].vector,index.dimensions))throw new Error('ragIndexStale');
  return index;
}
export function cosine(a,b) {
  if(!validVector(a,b.length) || !validVector(b))throw new Error('ragIndexStale');
  let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}return dot/Math.sqrt(aa*bb);
}
export function rankChunks(index,vector,{limit=3,minScore=.3}={}) {
  if(!validVector(vector,index.dimensions))throw new Error('ragIndexStale');
  return index.chunks.map(({vector:v,...chunk})=>({...chunk,score:cosine(vector,v)})).filter(d=>d.score>=minScore).sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id)).slice(0,limit);
}
