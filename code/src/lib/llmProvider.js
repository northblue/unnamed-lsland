import { jsonLines } from './jsonLines.js';

// Provider metadata and thinking tokens never enter the player-facing stream.
// Add another adapter here to support a different LLM protocol without changing the parrot.
const adapters={ollama:async(config,messages,{signal,fetchImpl,onDelta})=>{
  // Keep the small chat model warm between activities. Even non-streaming calls use quick replies.
  const response = await fetchImpl(config.url, {
    method:'POST', headers:{'Content-Type':'application/json'}, signal, redirect:'error', cache:'no-store',
    body: JSON.stringify({
      model:config.model, messages, stream:!!onDelta, think:false, keep_alive:'15m',
      options:{temperature:0.4, num_predict:96, num_ctx:4096},
    }),
  });
  if(!response.ok){await response.body?.cancel();throw new Error(response.status===404?'aiModelMissing':'aiUnavailable');}
  if (onDelta) {
    let reply = '';
    for await (const part of jsonLines(response.body, 65536)) {
      if (part.error || signal?.aborted) throw new Error('aiUnavailable');
      const delta = part.message?.content ?? '';
      if (typeof delta !== 'string' || reply.length + delta.length > 1600) throw new Error('aiUnavailable');
      if (delta) {
        reply += delta;
        onDelta(delta);
      }
      if (part.done === true && reply.trim()) return reply.trim();
    }
    throw new Error('aiUnavailable');
  }
  const data=await boundedJson(response.body,65536),reply=typeof data.message?.content==='string'?data.message.content.trim():'';
  if(data.error||!data.done||!reply)throw new Error('aiUnavailable');return reply.slice(0,1600);
}};
export async function generateReply(config,messages,{signal,fetchImpl=fetch,onDelta}={}) {
  const adapter=Object.hasOwn(adapters,config.provider)&&adapters[config.provider];if(!adapter)throw new Error('aiConfiguration');
  return adapter(config,messages,{signal,fetchImpl,onDelta});
}
export function llmSettings(env=process.env) {
  const provider=env.PARROT_LLM_PROVIDER||'ollama';
  if(!Object.hasOwn(adapters,provider))throw new Error('aiConfiguration');
  const model=(env.PARROT_LLM_MODEL||env.OLLAMA_MODEL)?.trim();if(!model)return null;
  const base=new URL(env.PARROT_LLM_BASE_URL||env.OLLAMA_BASE_URL||'http://127.0.0.1:11434');
  if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash||base.pathname!=='/'||model.length>160||/[\r\n\0]/.test(model))throw new Error('aiConfiguration');
  return {provider,url:new URL('/api/chat',base).href,model};
}
export async function boundedBytes(stream,limit) {
  const reader=stream?.getReader();if(!reader)throw new Error('invalidRequest');
  const chunks=[];let size=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('invalidRequest');}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes;
  }finally{reader.releaseLock();}
}
export async function boundedJson(stream,limit) {
  return JSON.parse(new TextDecoder().decode(await boundedBytes(stream,limit)));
}
