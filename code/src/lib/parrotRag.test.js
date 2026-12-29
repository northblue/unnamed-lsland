import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledge,corpusHash,indexId,embeddingSettings,buildIndex,validateIndex,rankChunks,embed} from './parrotKnowledge.js';
import {retrieveKnowledge} from './parrotRag.js';
import {createParrotHandlers} from './parrotChat.js';
import {knowledgeSql,sqlString} from './parrotRagExport.js';
const digest='a'.repeat(64),model='nomic-embed-text:latest';
const env={PARROT_RAG_ENABLED:'1',PARROT_EMBED_MODEL:model,PARROT_LLM_MODEL:'test'};
const config=embeddingSettings(env);
const fixture=()=>({schema:1,corpusHash,model,digest,id:indexId(model,digest),dimensions:2,chunks:knowledge.map((d,i)=>({...d,vector:i===5?[1,0]:[0,1]}))});
const tags=()=>Response.json({models:[{name:model,digest}]});
const request=()=>new Request('http://localhost:3000/api/parrot/chat',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost:3000'},body:JSON.stringify({language:'zh',messages:[{role:'user',content:'怎么潜水？'}]})});

test('RAG uses explicit server settings and rejects credentials, paths and unknown stores',()=>{
 assert.equal(embeddingSettings({}),null);
 assert.equal(embeddingSettings({...env,PARROT_EMBED_BASE_URL:'http://ollama:11434'}).base,'http://ollama:11434/');
 for(const change of [{PARROT_EMBED_MODEL:''},{PARROT_EMBED_BASE_URL:'file:///tmp/x'},{PARROT_EMBED_BASE_URL:'http://user:secret@host'},{PARROT_EMBED_BASE_URL:'http://host/private'},{PARROT_RAG_STORE:'untrusted'}])assert.throws(()=>embeddingSettings({...env,...change}));
});
test('NAS offline SQL confines writes to knowledge, preserves literal text and includes transactional checks',()=>{
 assert.equal(sqlString("a'b\\c"),"'a''b\\c'");assert.throws(()=>sqlString('a\0b'));
 const sql=knowledgeSql(fixture());
 assert.ok(sql.includes('SET LOCAL standard_conforming_strings=on;'));
 assert.ok(sql.includes("current_database() <> 'unnamed_island'"));
 assert.ok(sql.includes('SET LOCAL ROLE island_app;'));
 assert.ok(sql.includes('BEGIN;')&&sql.includes('COMMIT;'));
 assert.ok(sql.includes('Cosine search verification failed'));
 assert.ok(sql.includes('GRANT SELECT ON public."ParrotKnowledge" TO nas_viewer'));
 assert.ok(!/(?:UPDATE|DELETE FROM|INSERT INTO) public\."(?:Island|User|GameSave)"/.test(sql));
 assert.ok(!sql.includes('DATABASE_URL'));assert.throws(()=>knowledgeSql({...fixture(),corpusHash:'old'}));
});
test('indexing embeds once per corpus, records identity, and rejects silently truncated or invalid vectors',async()=>{
 let calls=0;
 const result=await buildIndex(config,{fetchImpl:async(url,options)=>{
   if(String(url).endsWith('/api/tags'))return tags();
   calls++;const body=JSON.parse(options.body);assert.equal(body.truncate,false);assert.ok(body.input[0].startsWith('search_document: '));
   return Response.json({embeddings:knowledge.map(()=>[.2,.3])});
 }});
 assert.equal(calls,1);assert.equal(result.chunks.length,knowledge.length);validateIndex(result,config);
 for(const vectors of [[[0,0]],[[1,null]],[]])await assert.rejects(embed(config,['a'],{fetchImpl:async()=>Response.json({embeddings:vectors})}));
 const changing=async(url)=>String(url).endsWith('/api/embed')?Response.json({embeddings:knowledge.map(()=>[1,0])}):Response.json({models:[{name:model,digest:(calls++===1?'a':'b').repeat(64)}]});
 await assert.rejects(buildIndex(config,{fetchImpl:changing}),/ragModelChanged/);
});
test('stale content, model, dimensions and removed chunks never silently mix with the current index',()=>{
 const index=fixture();validateIndex(index,config);
 for(const change of [{corpusHash:'old'},{model:'different'},{dimensions:3},{chunks:index.chunks.slice(1)}])assert.throws(()=>validateIndex({...index,...change},config));
 const changed=structuredClone(index);changed.chunks[0].text='obsolete';assert.throws(()=>validateIndex(changed,config));
 assert.equal(rankChunks(index,[1,0])[0].id,'diving');assert.equal(rankChunks(index,[-1,-1]).length,0);
 assert.throws(()=>rankChunks(index,[1,0,0]));
});
test('retrieval embeds the question only and checks the installed model digest before searching',async()=>{
 let embeds=0;
 const fetchImpl=async(url,options)=>{
   if(String(url).endsWith('/api/tags'))return tags();
   embeds++;assert.deepEqual(JSON.parse(options.body).input,['search_query: 怎么潜水？']);return Response.json({embeddings:[[1,0]]});
 };
 const found=await retrieveKnowledge('怎么潜水？',{env,index:fixture(),fetchImpl});assert.equal(found[0].id,'diving');assert.equal(embeds,1);assert.equal(found[0].vector,undefined);
 await assert.rejects(retrieveKnowledge('a',{env,index:{...fixture(),digest:'b'.repeat(64),id:indexId(model,'b'.repeat(64))},fetchImpl}),/ragIndexStale/);assert.equal(embeds,1);
 let pgCalls=0;
 await retrieveKnowledge('怎么潜水？',{env:{...env,PARROT_RAG_STORE:'postgresql'},index:fixture(),fetchImpl,searchPostgres:async(index,vector)=>{pgCalls++;assert.equal(index.id,fixture().id);assert.deepEqual(vector,[1,0]);return [];}});assert.equal(pgCalls,1);
});
test('RAG chat enforces auth first, passes only reference text to LLM and exposes safe source titles',async()=>{
 let retrieved=0,sent;
 const handlers=createParrotHandlers({env:()=>env,retrieve:async()=>{retrieved++;return [{id:'diving',title:'潜水 / Diving',text:'Southwest station. E enters.'}];},fetchImpl:async(_,options)=>{sent=JSON.parse(options.body);return Response.json({done:true,message:{content:'去西南岸按 E。'}});}});
 const evil=new Request(request(),{headers:{Origin:'https://evil.example','Content-Type':'application/json'}});assert.equal((await handlers.POST(evil)).status,403);assert.equal(retrieved,0);
 const result=await handlers.POST(request());assert.equal(result.status,200);assert.deepEqual((await result.json()).sources,[{id:'diving',title:'潜水 / Diving'}]);
 assert.ok(sent.messages[1].content.includes('Southwest station'));assert.ok(!sent.messages[0].content.includes('Known game facts'));assert.ok(!JSON.stringify(sent).includes('vector'));
 const unavailable=createParrotHandlers({env:()=>env,retrieve:async()=>{throw new Error('secret database URL');},fetchImpl:async()=>assert.fail('must not guess with stale static facts')});assert.deepEqual(await (await unavailable.POST(request())).json(),{error:'ragUnavailable'});
 const empty=createParrotHandlers({env:()=>env,retrieve:async()=>[],fetchImpl:async(_,options)=>{assert.ok(JSON.parse(options.body).messages[1].content.includes('does not cover'));return Response.json({done:true,message:{content:'资料里没有这个玩法。'}});}});assert.equal((await empty.POST(request())).status,200);
});
