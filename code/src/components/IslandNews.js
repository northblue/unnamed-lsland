import { useEffect, useState } from 'react';
import { newsFor, readNewsIds } from '../game/islandNews';
import './islandNews.css';

export function useIslandNews(isDemo, offline = false) {
  const storageKey = 'unnamed-island-news:' + (isDemo ? 'demo' : 'member');
  const items = newsFor(isDemo).filter(item => !offline || item.action !== 'lagoon');
  const [seen, setSeen] = useState(null);
  useEffect(() => {
    const update = value => setSeen(readNewsIds(newsFor(isDemo), value));
    try { update(localStorage.getItem(storageKey)); } catch { update(null); }
    function sync(event) { if (event.key === storageKey) update(event.newValue); }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [isDemo, storageKey]);

  function markRead(item) {
    const ids = items.filter(entry => !item || entry === item || seen?.includes(entry.id)).map(entry => entry.id);
    setSeen(ids);
    try { localStorage.setItem(storageKey, JSON.stringify(ids)); } catch { /* Page only. */ }
  }
  return {items, unread:seen ? items.filter(item => !seen.includes(item.id)) : [], markRead};
}

export function NewsTicker({items, text, open, dismiss}) {
  const [index, setIndex] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const count = items.length;
  useEffect(() => {
    if (count < 2 || hover || focus) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = setInterval(() => {
      if (!motion.matches && !document.hidden) setIndex(i => (i + 1) % count);
    }, 6500);
    return () => clearInterval(timer);
  }, [count, hover, focus]);

  const item = items[index % count];
  const copy = text[item.copy];
  return <section className="news-ticker" aria-label={text.title}
    onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
    onFocus={()=>setFocus(true)} onBlur={event=>{if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false);}}>
    <button className="news-story" type="button" title={copy.detail} aria-label={copy.title} onClick={()=>open(item)}>
      <svg viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <path d="M11 2v4m0 10v4M2 11h4m10 0h4M4.5 4.5l3 3m7 7 3 3m0-13-3 3m-7 7-3 3"/>
        <path stroke="#ff968b" d="M21 17v7m-3.5-3.5h7"/>
        <circle cx="11" cy="11" r="1" fill="currentColor"/>
      </svg>
      <span><small>{text.title}</small><strong key={item.id}>{copy.title} ›</strong></span>
    </button>
    {count > 1 && <button type="button" aria-label={text.next} title={text.next}
      onClick={()=>setIndex(i=>(i+1)%count)}>{index % count + 1}/{count}</button>}
    <button className="news-close" type="button" aria-label={text.dismiss} title={text.dismiss} onClick={dismiss}>×</button>
  </section>;
}

export function NewsArchive({items, unread, text, open, disabled}) {
  return <details className="news-archive">
    <summary>{text.title}{unread.length > 0 && <small> · {unread.length}</small>}</summary>
    {items.map(item => <button key={item.id} type="button" disabled={disabled} onClick={()=>open(item)}>
      <strong>{text[item.copy].title} ›</strong>
      <span>{text[item.copy].detail}</span>
    </button>)}
  </details>;
}
