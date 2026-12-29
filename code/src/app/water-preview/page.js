'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_WATER_DETAIL } from '../../game/waterDetail.js';
import { messages } from '../../game/messages.js';
import styles from './preview.module.css';

export default function WaterPreview() {
  const canvas = useRef(null);
  const preview = useRef(null);
  const [language, setLanguage] = useState('zh');
  const [status, setStatus] = useState('loading');
  const [mode, setMode] = useState('watery');
  const [detail, setDetail] = useState(DEFAULT_WATER_DETAIL);
  const [strength, setStrength] = useState(100);
  const [paused, setPaused] = useState(false);
  const [fps, setFps] = useState({});
  const labels = messages[language];
  const text = labels.waterPreview;

  useEffect(() => {
    let active = true;
    try {
      if (localStorage.getItem('unnamed-island-language') === 'en') setLanguage('en');
    } catch { /* Language preference is optional. */ }
    setPaused(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    import('./scene.js').then(({ mountPreview }) => {
      if (!active) return;
      preview.current = mountPreview(canvas.current, (model, value) => {
        setFps(last => ({ ...last, [model]: value }));
      });
      setStatus('ready');
    }).catch(error => {
      if (active) {
        console.error(error);
        setStatus('error');
      }
    });
    return () => {
      active = false;
      preview.current?.dispose();
      preview.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;
    preview.current.configure(mode, strength / 100, paused);
    if (!paused) setFps(last => ({ ...last, [mode]: null }));
  }, [status, mode, strength, paused]);

  useEffect(() => {
    if (status === 'ready') preview.current.setSurfaceDetail(detail);
  }, [status, detail]);

  return (
    <main className={styles.preview} lang={language === 'zh' ? 'zh-CN' : 'en'}>
      <canvas ref={canvas} aria-label={text.scene} />
      <header className={styles.header}>
        <div className={styles.title}>
          <svg aria-hidden="true" viewBox="0 0 32 32">
            <circle cx="16" cy="9" r="5" />
            <path d="M3 17q3-4 7 0t7 0 7 0 5 0M3 23q3-4 7 0t7 0 7 0 5 0" />
          </svg>
          <h1>{text.title}</h1>
        </div>
        <nav>
          <a href="/demo" title={text.back} aria-label={text.back}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M10 5l-7 7 7 7M3 12h18" /></svg>
            <span>{labels.name}</span>
          </a>
          <button type="button" aria-label={labels.language}
            onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}>
            {language === 'zh' ? labels.auth.enLabel : labels.auth.zhLabel}
          </button>
        </nav>
      </header>
      {status !== 'ready' ? <p role="status" className={styles.status}>{text[status]}</p> : (
        <section className={styles.dock} aria-label={text.mode}>
          <div className={styles.panel}>
            <div className={styles.models}>
              {['original', 'watery'].map(model => (
                <button key={model} type="button" aria-pressed={mode === model}
                  onClick={() => setMode(model)}>
                  <strong>{text[model]}</strong>
                  <span><i data-live={mode === model && !paused} />{fps[model] ?? '—'} {text.fps}</span>
                </button>
              ))}
            </div>
            <div className={styles.sliders}>
              <label className={styles.strength}>
                {text.strength}
                <output>{mode === 'watery' ? strength + '%' : '—'}</output>
                <input type="range" min="25" max="175" step="5" value={strength}
                  aria-label={text.strength} aria-valuetext={strength + '%'} disabled={mode !== 'watery'}
                  onChange={event => setStrength(Number(event.target.value))} />
              </label>
              <label className={styles.strength}>
                {text.detail}
                <output>{detail}%</output>
                <input type="range" min="0" max="100" step="5" value={detail}
                  aria-label={text.detail} aria-valuetext={detail + '%'}
                  onChange={event => setDetail(Number(event.target.value))} />
              </label>
            </div>
            <div className={styles.actions}>
              <button type="button" aria-label={paused ? text.play : text.pause}
                title={paused ? text.play : text.pause} onClick={() => setPaused(value => !value)}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  {paused ? <path d="M7 4l13 8-13 8z" fill="currentColor" /> : <path strokeWidth="4" d="M8 5v14M16 5v14" />}
                </svg>
              </button>
              <button type="button" aria-label={text.reset} title={text.reset} onClick={() => preview.current.reset()}>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M3 4v6h6M4 9a8.5 8.5 0 1 1 .5 8" />
                </svg>
              </button>
            </div>
          </div>
          <p>{paused ? text.paused : text.hint}</p>
        </section>
      )}
    </main>
  );
}
