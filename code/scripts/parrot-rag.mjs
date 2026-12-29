import {config as loadEnv} from 'dotenv';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {embeddingSettings,buildIndex,validateIndex} from '../src/lib/parrotKnowledge.js';
loadEnv({path:'.env.local',quiet:true});loadEnv({quiet:true});
const file=new URL('../src/knowledge/parrot-index.json',import.meta.url);
try {
  const settings=embeddingSettings(process.env);
  if(!settings)throw new Error('Set PARROT_RAG_ENABLED=1 and PARROT_EMBED_MODEL');
  const action=process.argv[2];
  if(action==='build') {
    const index=await buildIndex(settings,{signal:AbortSignal.timeout(120000)});
    const temp=new URL('./parrot-index.json.tmp',file);
    await writeFile(temp,JSON.stringify(index)+'\n');await rename(temp,file);
    console.log(`Indexed ${index.chunks.length} island passages; ${index.dimensions} dimensions; ${index.model}; ${index.id}`);
  } else if(action==='import-postgres') {
    const index=validateIndex(JSON.parse(await readFile(file,'utf8')),settings);
    const {importKnowledge}=await import('../src/lib/parrotRagPostgres.js');
    await importKnowledge(index);
    console.log(`Imported ${index.chunks.length} passages into ParrotKnowledge; game saves were not accessed.`);
  } else if(action==='export-sql') {
    const index=validateIndex(JSON.parse(await readFile(file,'utf8')),settings);
    const {knowledgeSql}=await import('../src/lib/parrotRagExport.js');
    const target=process.argv[3];if(!target)throw new Error('Missing output SQL path');
    await writeFile(target,knowledgeSql(index));
    console.log(`Exported ${index.chunks.length} passages; ${index.dimensions} dimensions; no credentials included.`);
  } else throw new Error('Use build, import-postgres or export-sql');
} catch(error) {
  // Never print a database URL or an upstream response, including through an exception stack.
  console.error(`RAG command failed: ${['ragConfiguration','ragUnavailable','ragModelMissing','ragModelChanged','ragIndexStale'].includes(error.message)?error.message:'Check configuration, model availability and knowledge table permissions.'}`);
  process.exitCode=1;
}
