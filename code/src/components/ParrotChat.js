'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {messages} from '../game/messages';

import { createParrotPlayer } from './parrotPlayer.js';
import { readChatResponse } from './readParrotReply.js';

export default function ParrotChat({open,language,context,onClose,onActivity,isDemo=false}) {
  const text=messages[language].parrotChat;
  const demoText=messages[language].demoChat;
  const endpoint=isDemo ? '/api/demo/parrot/chat' : '/api/parrot/chat';
  const credentials=isDemo ? 'omit' : 'same-origin';
  const [turns,setTurns]=useState([]),[input,setInput]=useState(''),[pending,setPending]=useState(''),[ready,setReady]=useState(null),[error,setError]=useState('');
  const voice = messages[language].parrotVoice;
  const [partial,setPartial] = useState('');
  const [playback,setPlayback] = useState({});
  const [voiceMode,setVoiceMode] = useState(null);
  const autoReply = useRef(null);
  const player = useMemo(() => createParrotPlayer(state => {
    setPlayback(state);
    if (['voiceCreditsExceeded', 'voiceBudgetExceeded', 'voiceLimited'].includes(state.error)) {
      // Pause autoplay here without changing the account's saved preference.
      setVoiceMode(mode => mode && {...mode, paused:state.error});
    }
  },onActivity),[onActivity]);
  useEffect(() => () => player.retain([]),[player]);
  useEffect(() => {player.retain(turns);},[player,turns]);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const request=useRef(null),speechTimer=useRef(null),field=useRef(null),log=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();setReady(null);setError('');
    // Reconnecting only checks the session and configuration. Never resend a question.
    fetch(endpoint, {signal:controller.signal, cache:'no-store',credentials})
      .then(readChatResponse)
      .then(data => {
        if (controller.signal.aborted) return;
        if (!data.ready) throw new Error('aiNotConfigured');
        const key = !isDemo && data.voiceKey;
        if (key) {
          const storageKey = 'unnamed-island-parrot-voice:' + key;
          let saved;
          try { saved = localStorage.getItem(storageKey); } catch { /* Keep the choice in this page. */ }
          setVoiceMode(previous => saved === undefined && previous?.key === key
            ? previous : {key, storageKey, enabled:saved !== 'text'});
          window.addEventListener('storage', event => {
            if (event.key !== storageKey) return;
            const enabled = event.newValue !== 'text';
            if (!enabled) { autoReply.current = null; player.stop(); }
            setVoiceMode({key, storageKey, enabled});
          }, {signal:controller.signal});
        } else setVoiceMode(null);
        setReady(true);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        setReady(false);
        setError(error.message || 'aiUnavailable');
      });
    return ()=>{controller.abort();request.current?.abort();request.current=null;clearTimeout(speechTimer.current);player.stop();setPending('');setPartial('');onActivity('idle');};
  },[open,onActivity,connectionAttempt,player,endpoint,credentials,isDemo]);
  useEffect(()=>{if(open&&ready)field.current?.focus();},[open,ready]);
  useEffect(()=>{log.current?.scrollTo({top:log.current.scrollHeight,behavior:partial?'instant':'smooth'});},[turns,pending,error,partial,playback.error]);
  useEffect(()=>()=>{request.current?.abort();clearTimeout(speechTimer.current);},[]);
  function changeVoice(enabled) {
    if (!enabled) {
      autoReply.current = null;
      player.stop();
    }
    setVoiceMode({...voiceMode,enabled,paused:null});
    try { localStorage.setItem(voiceMode.storageKey,enabled ? 'auto' : 'text'); } catch { /* Page only. */ }
  }
  async function send(event) {
    event.preventDefault();const content=input.trim();if(!content||pending||!ready||request.current)return;
    player.stop();
    // Opting out cancels this turn too. Turning sound on never reads earlier messages.
    autoReply.current = voiceMode?.enabled && !voiceMode.paused ? voiceMode.key : null;
    const controller=new AbortController();request.current=controller;setInput('');setPending(content);setError('');clearTimeout(speechTimer.current);onActivity('thinking');
    const history=[...turns,{role:'user',content}];
    try {
      const recent=isDemo ? history.slice(-5) : history;
      const body={language,messages:recent.map(({role,content})=>({role,content})),context};
      const response=await fetch(endpoint,{method:'POST',credentials,headers:{'Content-Type':'application/json',Accept:'application/x-ndjson'},body:JSON.stringify(body),signal:controller.signal});
      const data=await readChatResponse(response,value=>{
        if(!controller.signal.aborted)setPartial(value);
      });
      if(typeof data.reply!=='string'||!data.reply)throw new Error('aiUnavailable');
      if(controller.signal.aborted)return;
      if (voiceMode && data.voiceKey !== voiceMode.key) setVoiceMode(null);
      const message = {role:'assistant',content:data.reply,voiceKey:data.voiceKey,speech:isDemo ? undefined : data.speech,sources:Array.isArray(data.sources)?data.sources:[]};
      setTurns([...history,message].slice(-10));
      if (message.speech) {
        onActivity('idle');
        if (autoReply.current && autoReply.current === data.voiceKey) player.toggle(message);
        return;
      }
      onActivity('speaking');
      speechTimer.current=setTimeout(()=>onActivity('idle'),Math.min(9000,Math.max(2000,data.reply.length*60)));
    } catch (error) {
      if (controller.signal.aborted) return;
      if (['authenticationRequired', 'authUnavailable', 'aiNotConfigured', 'aiConfiguration', 'demoDisabled'].includes(error.message)) {
        setReady(false);
      }
      setError(error.message || 'aiUnavailable');
      setInput(content);
      onActivity('idle');
    }
    finally{if(request.current===controller){request.current=null;setPartial('');setPending('');field.current?.focus();}}
  }
  function stop(){request.current?.abort();request.current=null;setInput(pending);setPartial('');setPending('');onActivity('idle');}
  function reset(){if(pending)return;player.retain([]);setPlayback({});setTurns([]);setInput('');if(ready)setError('');clearTimeout(speechTimer.current);onActivity('idle');field.current?.focus();}
  function voiceControls(message) {
    if (!ready || !voiceMode?.enabled || message.voiceKey !== voiceMode.key) return null;
    const key = message.speech.signature;
    const selected = playback.key === key;
    const phase = selected ? playback.phase : 'idle';
    const cached = player.cached(key);
    if (voiceMode.paused && !cached) return null;
    const blocked = selected && playback.error === 'voicePlaybackBlocked';
    const label = phase === 'loading' ? voice.loading : phase === 'playing' ? voice.stop : cached && !blocked ? voice.replay : voice.listen;
    return <span className="parrot-voice">
      <button type="button" disabled={!!pending} onClick={() => {
        clearTimeout(speechTimer.current);
        onActivity('idle');
        player.toggle(message);
      }}>
        <span aria-hidden="true">{phase === 'idle' ? '▶' : '■'}</span> {label}
      </button>
      {selected && playback.error && <small role="alert">{voice.errors[playback.error]}</small>}
    </span>;
  }
  if(!open)return null;
  return <section className="parrot-chat" role="dialog" aria-labelledby="parrot-chat-title" onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onClose();}}}>
    <header><h2 id="parrot-chat-title">{text.title}</h2><button type="button" onClick={onClose} aria-label={text.close}>×</button></header>
    <p className="parrot-chat-note">{isDemo ? demoText.note : text.note}</p>
    {ready && voiceMode && <div className="parrot-reply-mode">
      <div role="group" aria-label={voice.mode}>
        <span>{voice.mode}</span>
        <button type="button" aria-pressed={voiceMode.enabled} onClick={()=>changeVoice(true)}>{voice.auto}</button>
        <button type="button" aria-pressed={!voiceMode.enabled} onClick={()=>changeVoice(false)}>{voice.textOnly}</button>
      </div>
      {voiceMode.enabled && (voiceMode.paused
        ? <small role="status">{voice.errors[voiceMode.paused]}</small>
        : <small>{voice.autoNotice}</small>)}
    </div>}
    <div className="parrot-chat-log" role="log" aria-label={text.conversation} aria-live="polite" ref={log}>
      {!turns.length&&!pending&&<p className="parrot-chat-welcome">{text.welcome}</p>}
      {turns.map((m,i)=><p key={i} data-role={m.role}><strong>{m.role==='user'?text.you:text.parrot}</strong><span>{m.content}</span>{m.sources?.length>0&&<small>{text.sources}: {m.sources.map(s=>s.title).join(' · ')}</small>}{m.speech && voiceControls(m)}</p>)}
      {pending&&<><p data-role="user"><strong>{text.you}</strong><span>{pending}</span></p>{partial.trim() ? <p data-role="assistant" aria-live="off"><strong>{text.parrot}</strong><span>{partial}</span></p> : <p role="status">{text.thinking}</p>}</>}
      {error&&<p role="alert">
        {(isDemo && demoText.errors[error]) || text.errors[error] || text.errors.aiUnavailable}
        {error==='authenticationRequired' && <a href="/login?reason=expired" target="_blank" rel="noopener noreferrer">
          {messages[language].auth.relogin}
        </a>}
      </p>}
      {isDemo && !pending && error && <p role="status">{demoText.tip}</p>}
    </div>
    <form onSubmit={send}>
      <label htmlFor="parrot-chat-message">{text.message}</label>
      <textarea id="parrot-chat-message" ref={field} value={input} maxLength={isDemo ? 300 : 1600} disabled={!!pending||ready!==true} placeholder={text.placeholder} rows={2} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(input.trim()&&!pending&&ready)send(e);}}}/>
      <div>
        {pending ? <button key="stop" type="button" onClick={stop}>{text.stop}</button>
          : ready === false ? <button key="retry" type="button" onClick={() => setConnectionAttempt(n => n + 1)}>{messages[language].retryLoad}</button>
          : <button key="send" type="submit" disabled={!ready||!input.trim()}>{ready===null?text.connecting:text.send}</button>}
        <button type="button" disabled={!!pending||!turns.length} onClick={reset}>{text.clear}</button>
      </div>
    </form>
  </section>;
}
