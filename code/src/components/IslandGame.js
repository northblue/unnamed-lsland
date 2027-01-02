'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { HUT, hutMaterialsMissing } from '../game/building';
import ParrotChat from './ParrotChat';
import IslandManager from './IslandManager';
import { NewsArchive, NewsTicker, useIslandNews } from './IslandNews';
import { ExplorerPicker } from './ExplorerPicker';
import TouchControls from './TouchControls';
import AuthControls from './AuthControls';
import { useIslandStorage } from './useIslandStorage';
import { TravelPanel } from './Archipelago';
import { islandEntry } from '../lib/islandViews';
import { createIslandState } from '../game/islandState';
import { messages } from '../game/messages';
import { formatIslandTime } from '../game/dayCycle';
import { POND } from '../game/world';
import { pondTotal } from '../game/pond';
import { FISH_KINDS, emptyCatch } from '../game/fishing';

const AURORA_KEY = 'unnamed-island-aurora';
const FOCUS_KEY = 'unnamed-island-focus-mode';

export default function IslandGame({ isDemo = false }) {
  const container = useRef(null);
  const gameRef = useRef(null);
  const pins = useRef([]);
  const [trip, setTrip] = useState({ mode: 'loading', home: 0 });
  const home = trip.mode === 'walk' && trip.home === 0;
  const storage = useIslandStorage();
  const [chatOpen,setChatOpen]=useState(false);
  const chatting = useRef(false);
  const parrotActivity = useCallback(activity => {
    gameRef.current?.setParrotActivity(chatting.current && activity === 'idle' ? 'listening' : activity);
  }, []);
  const openParrot = useCallback(() => {
    setChatOpen(true);
    chatting.current = true;
    gameRef.current?.setParrotActivity('listening');
    gameRef.current?.cameraCommand('parrot-chat');
  }, []);
  const closeParrot = useCallback(() => {
    setChatOpen(false);
    chatting.current = false;
    gameRef.current?.setParrotActivity('idle');
    gameRef.current?.cameraCommand('parrot-chat-end');
    container.current?.focus();
  }, []);
  const [offline, setOffline] = useState(false);
  const [manager, setManager] = useState(null);
  const [openingManager, setOpeningManager] = useState(false);
  const [status, setStatus] = useState('loading');
  const [hud, setHud] = useState({ wood: 0, stone: 0, target: null, collected: false, allDepleted: false, buildingMode: false, placementReason: 'choose', buildings: 0, built: false });
  const [language, setLanguage] = useState('zh');
  const [buildOpen, setBuildOpen] = useState(true);
  const [cameraOpen, setCameraOpen] = useState(true);
  const [timeOpen, setTimeOpen] = useState(true);
  const [aurora, setAurora] = useState(true);
  const [fishingOpen, setFishingOpen] = useState(true);
  const [ambientEnabled, setAmbientEnabled] = useState(false);
  const [ambientBusy, setAmbientBusy] = useState(false);
  const [ambientError, setAmbientError] = useState(false);
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [appearance, setAppearance] = useState('boy');
  const [portraits, setPortraits] = useState(null);
  const preferenceKey = useRef(null);
  const worldKey = useRef(null);
  const touch = !preview;
  const personal = !isDemo && !offline;
  const desktopTools = personal && !compact;
  const menuOverlay = menuOpen && !desktopTools;
  const focusMode = !menuOpen || (desktopTools && chatOpen);

  function toggleFocusMode() {
    setMenuOpen(!menuOpen);
    if (desktopTools) {
      // The original desktop preference is true when the tools are hidden.
      try { localStorage.setItem(FOCUS_KEY, String(!focusMode)); } catch { /* Session only. */ }
    }
    if (menuOpen) container.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const query = window.matchMedia('(max-width: 980px), (max-height: 500px) and (max-width: 1024px), (pointer: coarse)');
    function adaptPanels() {
      setCompact(query.matches);
      let showTools = false;
      if (personal && !query.matches) {
        try { showTools = localStorage.getItem(FOCUS_KEY) === 'false'; } catch { /* Start with the island in focus. */ }
      }
      setMenuOpen(showTools);
      setBuildOpen(!query.matches); setCameraOpen(!query.matches); setTimeOpen(!query.matches); setFishingOpen(!query.matches);
    }
    adaptPanels();
    query.addEventListener('change', adaptPanels);
    return () => query.removeEventListener('change', adaptPanels);
  }, [personal]);
  const text = messages[language];
  useEffect(() => { gameRef.current?.setInputBlocked(chatOpen || menuOverlay || !!portraits); }, [chatOpen, menuOverlay, portraits, status]);
  useEffect(() => {
    if (status === 'ready') gameRef.current?.setTouchControls(touch);
  }, [touch, status]);
  const fishing = hud.fishing ?? { phase: 'idle', catches: emptyCatch() };
  const supplies = hud.supplies ?? { nearby: null, notice: null, growing: 0 };
  const detailedTrees = hud.vegetation === 'on';
  const loadingTrees = hud.vegetation === 'loading';
  const pond = hud.pond ?? emptyCatch();
  const pondCount = pondTotal(pond);
  const fishingActive = fishing.phase !== 'idle';
  const fishTotal = Object.values(fishing.catches).reduce((sum, value) => sum + value, 0);
  const fishingPrompt = fishing.error ? text.fishing.errors[fishing.error]
    : fishing.phase === 'caught' ? text.fishing.caught.replace('{fish}', text.fishing.kinds[fishing.result])
    : fishing.phase === 'waiting' ? (touch ? text.touch.waiting : text.fishing.waiting) : fishing.phase === 'empty' ? text.fishing.empty
    : touch ? (fishing.nearShore ? text.touch.aim : text.fishing.shore)
    : fishing.phase === 'aim' ? (fishing.nearShore ? text.fishing.aim : text.fishing.shore) : text.fishing.help;
  const displayName = hud.islandName || text.name;
  const missing = hutMaterialsMissing(hud);
  const canAffordHut = missing.wood === 0 && missing.stone === 0;
  const missingText = `${text.materialsMissing}: ${missing.wood} ${text.wood} · ${missing.stone} ${text.stone}`;

  useEffect(() => {
    try {
      if (localStorage.getItem('unnamed-island-language') === 'en') setLanguage('en');
      setAurora(localStorage.getItem(AURORA_KEY) !== 'false');
    } catch { /* Preferences still work for this page. */ }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    document.title = `${displayName} · Unnamed Island`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', text.description);
  }, [language, text, displayName]);

  function changeLanguage(next) {
    setLanguage(next);
    try { localStorage.setItem('unnamed-island-language', next); } catch { /* Optional preference. */ }
  }

  useEffect(() => { gameRef.current?.setLanguage(language); }, [language,status]);
  useEffect(() => { gameRef.current?.setAurora(aurora); }, [aurora, status]);

  function toggleAurora() {
    setAurora(!aurora);
    try { localStorage.setItem(AURORA_KEY, String(!aurora)); } catch { /* Session only. */ }
  }

  useEffect(() => {
    let disposed = false;
    let game;
    const initialState = isDemo || offline ? Promise.resolve(createIslandState()) : storage.load();
    const scene = import('../game/createGame').catch(error => {
      console.error(error);
      if (!disposed) setStatus('renderError');
      return null;
    });
    Promise.all([scene, initialState]).then(async ([module, state]) => {
      if (!module || disposed) return;
      const { createGame, initIslandPhysics } = module;
      try {
        await initIslandPhysics();
        if (disposed) return;
        const entry = islandEntry(isDemo, new URLSearchParams(window.location.search));
        const scope = isDemo ? 'demo' : offline ? 'offline' : 'member:' + (storage.getAccountId() ?? 'shared');
        preferenceKey.current = 'unnamed-island-explorer:' + scope;
        worldKey.current = isDemo || offline ? null : 'unnamed-island-world:' + scope;
        let detailed;
        if (worldKey.current) {
          try {
            const trees = localStorage.getItem(worldKey.current + ':trees');
            if (trees === 'true' || trees === 'false') detailed = trees === 'true';
          } catch { /* The server save works without browser preferences. */ }
        }
        game = createGame(container.current, setHud, state, (snapshot) => {
          if (!isDemo && !offline) storage.save(snapshot).catch(() => {});
        }, {
          onParrotClick: openParrot, detailed,
          archipelago: { pins: pins.current, onChange: setTrip, start: entry.start, demoLighting: isDemo || offline },
        });
        gameRef.current = game;
        let selected = 'boy';
        try {
          if (localStorage.getItem(preferenceKey.current) === 'girl') selected = 'girl';
        } catch { /* Allow a session-only choice. */ }
        game.setAppearance(selected);
        setAppearance(selected);
        if (entry.preview) {
          setPreview(entry.preview);
          game.setTimePreview(entry.preview === 'grove' ? 12 : 21);
          game.cameraCommand(entry.preview);
        }
        setAmbientEnabled(false);
        setStatus('ready');
      } catch (error) {
        console.error(error); setStatus('renderError');
      }
    }).catch((error) => {
      if (disposed) return;
      if (error.message === 'authenticationRequired') {
        window.location.replace('/login?reason=expired');
        return;
      }
      setStatus('loadError');
    });
    return () => { disposed = true; game?.dispose(); gameRef.current = null; };
  }, [storage.load, storage.save, storage.getAccountId, offline, isDemo, openParrot]);

  function chooseExplorer() {
    if (!gameRef.current) return;
    try { setPortraits(gameRef.current.getPortraits()); }
    catch { setPortraits({}); } // Text choices still work if WebGL readback is unavailable.
  }
  function toggleTrees() {
    gameRef.current?.setDetailedVegetation(!detailedTrees);
    if (worldKey.current) {
      try { localStorage.setItem(worldKey.current + ':trees', String(!detailedTrees)); } catch { /* Optional. */ }
    }
  }
  function applyExplorer(id) {
    gameRef.current?.setAppearance(id);
    setAppearance(id);
    try { localStorage.setItem(preferenceKey.current, id); } catch { /* Session only. */ }
    setPortraits(null);
    setMenuOpen(false);
    container.current?.focus({preventScroll:true});
  }

  function watchFireworks() {
    setMenuOpen(false);
    gameRef.current?.lagoon?.act('fireworks');
  }

  function leavePreview() {
    setPreview(null);
    setMenuOpen(false);
    gameRef.current?.setTimePreview(null);
    gameRef.current?.cameraCommand('reset');
  }

  async function openManager() {
    if (isDemo) return;
    const game = gameRef.current;
    if (!game) return;
    game.setPaused(true); setOpeningManager(true);
    try {
      const snapshot = game.getSnapshot();
      await storage.save(snapshot);
      setManager(snapshot);
    } catch { game.setPaused(false); }
    finally { setOpeningManager(false); }
  }
  async function toggleAmbience() {
    if (!gameRef.current || ambientBusy) return;
    setAmbientBusy(true); setAmbientError(false);
    try { setAmbientEnabled(await gameRef.current.setAmbience(!ambientEnabled)); }
    catch { setAmbientError(true); }
    finally { setAmbientBusy(false); }
  }
  function closeManager() { setManager(null); gameRef.current?.setPaused(false); container.current?.focus(); }
  async function saveManager(state) {
    const saved = await storage.save(state);
    gameRef.current.applyState(saved);
    closeManager();
  }

  function fromMenu(action) {
    action();
    if (touch) setMenuOpen(false);
  }
  function selectView(view) {
    if (view === 'fireworks') return watchFireworks();
    fromMenu(() => gameRef.current?.cameraCommand(view));
  }
  const demoNotice = isDemo && <section className="demo-notice" aria-label={text.demo.title}>
    <strong>{text.demo.title}</strong>
    <span>{text.demo.progress}</span>
    <button type="button" onClick={() => window.location.reload()}>{text.demo.reset}</button>
  </section>;
  const recover = status === 'ready' && <button className="recover-player" type="button" title={text.recoverHelp}
    disabled={!!manager || openingManager} onClick={() => fromMenu(() => gameRef.current?.recoverPlayer())}>{text.recoverPlayer}</button>;
  const playing = home && status === 'ready' && !chatOpen && !manager && !openingManager && !portraits;
  const news = useIslandNews(isDemo, offline);
  const showNews = news.unread.length > 0 && playing && !preview && !menuOpen && !hud.surfing?.active && !hud.diving?.active
    && !hud.buildingMode && !fishingActive && !hud.basketball?.held;

  function openNews(item) {
    news.markRead(item);
    if (item.action === 'lagoon') fromMenu(() => gameRef.current?.lagoon?.act('map'));
    if (item.action === 'fireworks') watchFireworks();
    if (item.action === 'parrot') fromMenu(openParrot);
    if (item.action === 'explorer') chooseExplorer();
  }
  const ticker = showNews && <NewsTicker items={news.unread} text={text.news}
    open={openNews} dismiss={() => news.markRead()} />;

  const navigating = !home && status !== 'loadError';
  return <main className="game-shell" data-mode={trip.mode} data-away={navigating} data-touch={touch} data-night={hud.time?.night ? 'true' : 'false'} data-focus={focusMode ? 'true' : 'false'} data-demo={isDemo ? 'true' : 'false'}
    data-side-tools={desktopTools && !focusMode}>
    <div className="scene" ref={container} aria-label={text.scene} tabIndex={0} />
    {status !== 'loadError' && <TravelPanel game={gameRef} pins={pins} language={language} changeLanguage={changeLanguage}
      auroraEnabled={aurora} toggleAurora={toggleAurora}
      hud={status === 'renderError' ? {mode:'failed'} : trip} t={text.lagoon} name={displayName} main={home}
      isDemo={isDemo || offline} compact={compact} available={playing && !preview && !menuOverlay && !hud.diving?.active &&
        !hud.surfing?.active && !hud.buildingMode && !fishingActive && !hud.basketball?.held} />}
    {!touch && ticker}
    {touch && playing && !menuOverlay && hud.fishing && <TouchControls gameRef={gameRef} hud={hud} text={text}
      homeName={personal ? displayName : null}
      exploreHint={!compact ? text.lagoon.mainKeys : undefined}
      isDemo={isDemo} ticker={ticker} fishingPrompt={fishingPrompt} canAffordHut={canAffordHut} fishTotal={fishTotal} />}
    {touch && menuOverlay && <div className="touch-shade" onClick={toggleFocusMode} />}
    {(!touch || playing) && <button className="focus-toggle" type="button" aria-pressed={touch ? undefined : focusMode}
      aria-expanded={touch ? menuOpen : undefined} aria-controls="island-tools" onClick={toggleFocusMode}>
      <span aria-hidden="true">{focusMode ? '☰' : touch ? '×' : '◉'}</span>
      {touch ? (menuOpen ? text.touch.close : text.touch.menu) : focusMode ? text.display.showMenus : text.display.focusIsland}
    </button>}
    {focusMode && (status === 'loading' || status === 'renderError' || (!isDemo && (storage.saveStatus === 'error' || offline))) && <p className="focus-save-status" role="status">
      {status === 'loading' || status === 'renderError' ? text.status[status] : offline ? text.offlineNote : text.display.saveWarning}
    </p>}
    {!touch && demoNotice}
    {preview === 'christmas' && focusMode && <section className="christmas-preview" aria-label={text.landmarks.christmas}>
      <button type="button" onClick={watchFireworks}>{text.lagoon.fireworks}</button>
      <button type="button" onClick={() => gameRef.current?.setTimePreview(hud.time?.night ? 12 : 21)}>
        {hud.time?.night ? text.christmas.day : text.christmas.night}
      </button>
      <button type="button" onClick={leavePreview}>{text.vegetation.island}</button>
    </section>}
    {preview === 'grove' && focusMode && <section className="grove-preview" aria-label={text.vegetation.grove}>
      <div>
        <a href="/models/procthreetree/NOTICE.txt" target="_blank" rel="noreferrer">ProcThreeTree</a>
        <span role="status">{loadingTrees ? text.vegetation.loading : hud.vegetation === 'error' ? text.vegetation.failed
          : detailedTrees ? text.vegetation.species : text.vegetation.original}</span>
      </div>
      <button type="button" disabled={loadingTrees} onClick={() => gameRef.current?.setDetailedVegetation(!detailedTrees)}>
        {detailedTrees ? text.vegetation.compare : text.vegetation.show}
      </button>
      <button type="button" onClick={leavePreview}>{text.vegetation.island}</button>
    </section>}
    <header className="title-card">
      <span className="eyebrow">UNNAMED ISLAND</span>
      <h1><span className="island-title" title={displayName}>{displayName}</span><span>{text.tagline}</span></h1>
    </header>
    <div className="island-tools" id="island-tools">
    <nav className="language-switch" aria-label={text.language}>
      <button type="button" lang="zh-CN" aria-pressed={language === 'zh'} onClick={() => changeLanguage('zh')}>中文</button>
      <button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => changeLanguage('en')}>EN</button>
    </nav>
    {touch && <p className="touch-help">{text.touch.explore} · {text.touch.orbit}</p>}
    {status === 'ready' && hud.time && <details className="time-card" open={timeOpen} onToggle={(event) => setTimeOpen(event.currentTarget.open)}>
      <summary><span aria-hidden="true">{hud.time.night ? '☾' : '☀'}</span> {formatIslandTime(hud.time.minutes)} · {text.time.phases[hud.time.phase]}</summary>
      <p>{hud.time.preview ? text.time.preview : hud.time.dayMinutes === null ? text.time.live : text.time.accelerated.replace('{minutes}', hud.time.dayMinutes)}</p>
      <label htmlFor="island-day-length">{text.time.speed}</label>
      <select id="island-day-length" value={hud.time.dayMinutes ?? 'real'} onChange={(event) => gameRef.current?.setDayLength(event.target.value === 'real' ? null : Number(event.target.value))}>
        <option value="real">{text.time.realDay}</option>
        {[60, 24, 12].map((minutes) => <option key={minutes} value={minutes}>{text.time.shortDay.replace('{minutes}', minutes)}</option>)}
      </select>
      <label htmlFor="island-time">{text.time.slider}</label>
      <input id="island-time" type="range" min="0" max="1439" step="1" value={hud.time.minutes}
        aria-valuetext={formatIslandTime(hud.time.minutes)}
        onChange={(event) => gameRef.current?.setTimePreview(Number(event.target.value) / 60)} />
      <div className="time-presets">
        {[['sunrise', 6], ['noon', 12], ['sunset', 18], ['midnight', 0]].map(([key, hour]) =>
          <button key={key} type="button" onClick={() => gameRef.current?.setTimePreview(hour)}>{text.time[key]}</button>)}
      </div>
      <button className="time-live" type="button" aria-pressed={!hud.time.preview}
        onClick={() => gameRef.current?.setTimePreview(null)}>{text.time.resume}</button>
      <button className="time-live" type="button" aria-pressed={aurora} aria-label={text.lagoon.aurora}
        onClick={toggleAurora}>{aurora ? text.lagoon.hideAurora : text.lagoon.showAurora}</button>
    </details>}
    <div className="right-panel">
    {status === 'ready' && <button className="explorer-entry" type="button" onClick={chooseExplorer}>
      <svg aria-hidden="true" width="26" height="24" viewBox="0 0 28 24">
        <ellipse cx="14" cy="16" rx="13" ry="4" fill="#e9af52"/>
        <path d="M6 15 8 6Q14 2 20 6L22 15Q14 19 6 15" fill="#f7c76c"/>
        <path d="M6 15 7 12Q14 15 21 12L22 15Q14 19 6 15" fill="#298370"/>
        <circle cx="19" cy="13" r="2.5" fill="#fff4c7"/>
      </svg>
      <strong>{text.explorer.menu}</strong><span>{text.explorer[appearance]} ›</span>
    </button>}
    <NewsArchive items={news.items} unread={news.unread} text={text.news} open={openNews}
      disabled={!playing || hud.surfing?.active || hud.diving?.active || hud.buildingMode || fishingActive || hud.basketball?.held} />
    {!isDemo && <section className="storage-card" aria-label={text.storageTitle}>
      <button type="button" disabled={status !== 'ready' || openingManager || offline} onClick={openManager}>{openingManager ? text.savingChanges : text.managerTitle}</button>
      <p role="status">{offline ? text.offlineNote : text.saveStates[storage.saveStatus]}</p>
      <AuthControls text={text.auth} onBeforeLogout={async () => {
        if (gameRef.current && !offline) await storage.save(gameRef.current.getSnapshot());
      }} />
      <button className="ambience-toggle" type="button" disabled={status !== 'ready' || ambientBusy} aria-pressed={ambientEnabled} title={text.nature.soundHelp} onClick={toggleAmbience}>{ambientEnabled ? text.nature.soundOn : text.nature.soundOff}</button>
      {ambientError && <p role="alert">{text.nature.soundError}</p>}
      {status === 'ready' && !offline && storage.saveError && <p className="manager-error" role="alert">{text.storageErrors[storage.saveError] || text.storageErrors.databaseUnavailable}</p>}
      {status === 'ready' && !offline && storage.saveStatus === 'error' && storage.saveError !== 'saveConflict' && <button type="button" onClick={() => gameRef.current && storage.save(gameRef.current.getSnapshot()).catch(() => {})}>{text.retrySave}</button>}
    </section>}
    <section className="inventory" aria-label={text.resources}>
      <div className="resource-count"><span aria-hidden="true">▰</span><span>{text.wood}</span><strong>{hud.wood}</strong></div>
      <div className="resource-count"><span aria-hidden="true">◆</span><span>{text.stone}</span><strong>{hud.stone}</strong></div>
    </section>
    <div className="coastal-activities">
    <details className="fishing-card supplies-card">
      <summary>{text.supplies.title}</summary>
      <p>{touch ? text.touch.supplies : text.supplies.help}</p>
      <p>{text.supplies.growing.replace('{count}',supplies.growing)}</p>
      <button type="button" disabled={status!=='ready' || !supplies.nearby || fishingActive || hud.buildingMode}
        onClick={()=>gameRef.current?.collectSupplies()}>{touch ? text.touch.salvage : text.supplies.collect}</button>
      <p role="status">{supplies.notice ? text.supplies.found.replace('{wood}',supplies.notice.wood).replace('{stone}',supplies.notice.stone) : supplies.nearby ? text.supplies.prompt.replace('{kind}',text.supplies[supplies.nearby]) : text.supplies.waiting}</p>
      <button type="button" disabled={status !== 'ready' || loadingTrees} aria-pressed={detailedTrees} onClick={toggleTrees}>
        {loadingTrees ? text.vegetation.loading : detailedTrees ? text.vegetation.on : text.vegetation.off}
      </button>
      {hud.vegetation === 'error' && <p role="alert">{text.vegetation.failed}</p>}
      <div className="grove-views">
        {['grove', 'reset'].map(view => <button key={view} type="button" className="fish-cast-nearby"
          disabled={status !== 'ready' || (hud.surfing?.active && hud.surfing.follow) || (hud.diving?.active && hud.diving.follow)}
          onClick={() => selectView(view)}>
          {view === 'grove' ? text.vegetation.grove : text.resetView}
        </button>)}
      </div>
    </details>
    <details className="fishing-card" open={fishingOpen} onToggle={(event) => setFishingOpen(event.currentTarget.open)}>
      <summary>{text.fishing.title} · {fishTotal}</summary>
      <button type="button" disabled={status !== 'ready' || hud.diving?.active || hud.surfing?.active} aria-pressed={fishingActive} onClick={() => fromMenu(() => gameRef.current?.toggleFishing())}>
        {touch ? (fishingActive ? text.touch.reel : text.touch.fish) : fishingActive ? text.fishing.cancel : text.fishing.start}</button>
      <button className="fish-cast-nearby" type="button" disabled={status !== 'ready' || hud.diving?.active || hud.surfing?.active || ['waiting', 'caught'].includes(fishing.phase)} onClick={() => fromMenu(() => gameRef.current?.castNearbyFish())}>{text.fishing.nearby}</button>
      <p role="status">{fishingPrompt}</p>
      <div className="fish-basket" aria-label={text.fishing.basket}>
        {FISH_KINDS.map((kind) => <span key={kind}>{text.fishing.kinds[kind]} <strong>{fishing.catches[kind]}</strong></span>)}
      </div>
      <small>{text.fishing.note}</small>
      <a className="fish-preview-link" href="/fish-preview">{text.fishPreview.link}</a>
      <details className="pond-panel">
        <summary>{text.pond.title} · {pondCount}/{POND.capacity}</summary>
        <p>{text.pond.help}</p>
        {FISH_KINDS.map(kind => <div className="pond-row" key={kind}>
          <span>{text.fishing.kinds[kind]} <strong>{pond[kind]}</strong></span>
          <button type="button" disabled={status !== 'ready' || fishing.catches[kind] === 0 || pondCount >= POND.capacity}
            aria-label={`${text.pond.deposit} ${text.fishing.kinds[kind]}`} onClick={() => gameRef.current?.transferFish(kind, 'deposit')}>{text.pond.deposit}</button>
          <button type="button" disabled={status !== 'ready' || pond[kind] === 0 || fishing.catches[kind] >= 1000000}
            aria-label={`${text.pond.withdraw} ${text.fishing.kinds[kind]}`} onClick={() => gameRef.current?.transferFish(kind, 'withdraw')}>{text.pond.withdraw}</button>
        </div>)}
        <small>{pondCount >= POND.capacity ? text.pond.full : text.pond.note}</small>
      </details>
    </details>
    </div>
    <details className="build-card" aria-label={text.buildTitle} open={buildOpen} onToggle={(event) => setBuildOpen(event.currentTarget.open)}>
      <summary>{text.hut}</summary>
      <p>{hud.wood}/{HUT.wood} {text.wood} · {hud.stone}/{HUT.stone} {text.stone}</p>
      {!canAffordHut && <p className="materials-needed" role="status">{missingText}</p>}
      <button type="button" disabled={status !== 'ready' || hud.diving?.active || hud.surfing?.active || (touch && !canAffordHut)} aria-pressed={hud.buildingMode}
        onClick={() => fromMenu(() => gameRef.current?.setBuilding(!hud.buildingMode && canAffordHut))}>
        {hud.buildingMode ? text.returnToGather : canAffordHut ? text.startBuild : text.gatherFirst}
      </button>
      {hud.buildingMode && <div className="build-actions">
        <button type="button" onClick={() => gameRef.current?.suggestBuild()}>{text.suggestBuild}</button>
        <button type="button" disabled={Boolean(hud.placementReason)} onClick={() => gameRef.current?.confirmBuild()}>{text.confirmBuild}</button>
      </div>}
      <p className="build-hint" role="status">{touch ? (canAffordHut ? text.touch.choose : text.findResource) : hud.buildingMode
        ? hud.placementReason === 'materials' ? missingText : text.placement[ hud.placementReason ?? 'valid' ]
        : !canAffordHut ? text.gatherForHut : text.buildReady}</p>
      {!touch && hud.buildingMode && canAffordHut && <p className="build-hint">{text.buildSelectionHelp}</p>}
      <small>{text.hutsBuilt}: {hud.buildings}</small>
    </details>
    <details className="camera-panel" aria-label={text.cameraTitle} open={cameraOpen} onToggle={(event) => setCameraOpen(event.currentTarget.open)}>
      <summary>{text.cameraTitle}</summary>
      <div className="camera-presets">
        <button type="button" onClick={() => selectView('angled')}>{text.angled}</button>
        <button type="button" onClick={() => selectView('top')}>{text.top}</button>
        <button type="button" onClick={() => selectView('side')}>{text.side}</button>
        <button type="button" onClick={() => selectView('reset')}>{text.resetView}</button>
        <button type="button" disabled={status !== 'ready'} onClick={() => selectView('surf')}>{text.surfing.station}</button>
        <button type="button" disabled={status !== 'ready'} onClick={() => selectView('dive')}>{text.diving.station}</button>
        <button type="button" disabled={status !== 'ready' || hud.surfing?.active || hud.diving?.active}
          onClick={() => selectView('fireworks')}>{text.lagoon.fireworks}</button>
        {['christmas', 'lighthouse', 'court', 'garden', 'parrot'].map(place => <button type="button" key={place} disabled={status !== 'ready'} onClick={() => selectView(place)}>{text.landmarks[place]}</button>)}
      </div>
      <div className="camera-buttons">
        {[['left', '↶'], ['right', '↷'], ['in', '+'], ['out', '−']].map(([action, label]) =>
          <button type="button" key={action} aria-label={text.cameraActions[action]} title={text.cameraActions[action]}
            onClick={() => gameRef.current?.cameraCommand(action)}>{label}</button>)}
      </div>
      {status === 'ready' && hud.parrot && <div className="parrot-actions" aria-label={text.parrotFlight.title} role="group">
        <strong>{text.parrotFlight.title}</strong>
        <p role="status">{text.parrotFlight[!hud.parrot.canLand && hud.parrot.status === 'tree' ? 'onLand' : hud.parrot.status]}</p>
        <div className="camera-presets">
          <button type="button" disabled={Boolean(manager) || openingManager || chatOpen || !hud.parrot.canLand || ['shoulder', 'toShoulder'].includes(hud.parrot.status)}
            onClick={() => gameRef.current?.directParrot('shoulder')}>{text.parrotFlight.call}</button>
          <button type="button" disabled={Boolean(manager) || openingManager || chatOpen || ['tree', 'toTree'].includes(hud.parrot.status)}
            onClick={() => gameRef.current?.directParrot('tree')}>{text.parrotFlight.return}</button>
        </div>
      </div>}
      <p>{touch ? text.touch.orbit : text.cameraHelp}</p>
      <p>{text.landmarks.note} · <a href="/models/mesh2motion-pets/NOTICE.txt" target="_blank" rel="noreferrer">{text.modelCredits}</a></p>
    </details>
    </div>
    {touch && recover}
    {touch && demoNotice}
    </div>
    <aside className="chapter"><span className="chapter-number">01</span><div><small>{text.chapter}</small><p>{text.goal}</p></div></aside>
    <section className="guide" aria-label={text.instructions}>
      <span className="guide-icon">✦</span>
      <div><h2>{text.guideTitle}</h2><p>{text.guideBody}</p>
        <div className="controls"><kbd>W A S D</kbd><span>{text.or}</span><kbd>↑ ← ↓ →</kbd><span>{text.move}</span><kbd>{text.space}</kbd><span>{text.jump}</span></div>
        <div className="gather-prompt" aria-live="polite">
          {fishingActive ? fishingPrompt : !hud.buildingMode && supplies.nearby ? <><kbd>E</kbd> {text.supplies.prompt.replace('{kind}',text.supplies[supplies.nearby])}</> : hud.buildingMode ? text.buildHelp : hud.target
            ? hud.target.remaining > 0
              ? <><kbd>E</kbd> {text.gather[hud.target.type]} <span>({text.remaining}: {hud.target.remaining})</span></>
              : text.depleted[hud.target.type]
            : hud.allDepleted ? text.allDepleted : text.findResource}
        </div>
        <p className="session-note">{isDemo ? text.demo.progress : offline ? text.offlineNote : text.sessionNote}</p>
      </div>
    </section>
    <div className="gather-feedback" role="status">
      {hud.built ? <span>{text.built}</span> : hud.collected && <span key={hud.feedbackSequence}>{text.collected[hud.collected]}</span>}
    </div>
    {status === 'ready' && <>
      <button className="parrot-chat-toggle" type="button" disabled={!!manager || openingManager} onClick={openParrot}>{text.parrotChat.open}</button>
      <ParrotChat key={isDemo ? 'guest' : 'member'} isDemo={isDemo} open={chatOpen && !manager} language={language}
        context={{islandName: displayName, wood: hud.wood, stone: hud.stone, buildings: hud.buildings, phase: hud.time?.phase}}
        onClose={closeParrot} onActivity={parrotActivity}/>
    </>}
    {!touch && recover}
    {!touch && status === 'ready' && (hud.diving?.active || hud.diving?.nearby) && <section className="basketball-card dive-card" aria-label={text.diving.title}>
      <strong>{text.diving.title}</strong>{hud.diving.active && <span>{text.diving.depth.replace('{depth}', hud.diving.depth.toFixed(1))}</span>}
      <p>{hud.diving.active ? (hud.diving.auto ? text.diving.autoHelp : text.diving.freeHelp) : text.diving.hint}</p>
      <div><button type="button" disabled={hud.buildingMode || hud.surfing?.active || ['waiting','caught'].includes(hud.fishing?.phase)} onClick={() => gameRef.current?.toggleDiving()}>{hud.diving.active ? text.diving.finish : text.diving.start}</button>
      {hud.diving.active && <button type="button" aria-pressed={hud.diving.follow} onClick={() => gameRef.current?.toggleDiveCamera()}>{hud.diving.follow ? text.surfing.overview : text.surfing.follow}</button>}</div>
      {hud.diving.active && <div className="dive-controls"><button type="button" onClick={() => gameRef.current?.changeDiveDepth(-.25)}>{text.diving.up}</button><button type="button" onClick={() => gameRef.current?.changeDiveDepth(.25)}>{text.diving.down}</button><button type="button" onClick={() => gameRef.current?.toggleDiveAuto()}>{hud.diving.auto ? text.diving.free : text.diving.auto}</button></div>}
      {hud.diving.active && hud.diving.follow && <div className="dive-controls"><button type="button" aria-label={text.cameraActions.left} onClick={() => gameRef.current?.cameraCommand('left')}>↶</button><button type="button" onClick={() => gameRef.current?.cameraCommand('surf-front')}>{text.surfing.front}</button><button type="button" aria-label={text.cameraActions.right} onClick={() => gameRef.current?.cameraCommand('right')}>↷</button></div>}
    </section>}
    {!touch && status === 'ready' && !hud.diving?.active && (hud.surfing?.active || hud.surfing?.nearby) && <section className="basketball-card surf-card" aria-label={text.surfing.title}>
      <strong>{text.surfing.title}</strong><span>{text.surfing.laps.replace('{laps}', hud.surfing.laps)}</span>
      <p>{hud.surfing.active ? text.surfing.help : text.surfing.hint}</p>
      <div><button type="button" disabled={hud.buildingMode || ['waiting', 'caught'].includes(hud.fishing?.phase)} onClick={() => gameRef.current?.toggleSurfing()}>{hud.surfing.active ? text.surfing.finish : text.surfing.start}</button>{hud.surfing.active && <><button type="button" aria-pressed={hud.surfing.follow} onClick={() => !hud.surfing.follow && gameRef.current?.toggleSurfCamera()}>{text.surfing.follow}</button><button type="button" aria-pressed={!hud.surfing.follow} onClick={() => hud.surfing.follow && gameRef.current?.toggleSurfCamera()}>{text.surfing.overview}</button></>}</div>
      {hud.surfing.active && hud.surfing.follow && <>
        <p className="surf-orbit-hint">{text.surfing.orbit}</p>
        <div><button type="button" aria-label={text.cameraActions.left} onClick={() => gameRef.current?.cameraCommand('left')}>↶</button>
        <button type="button" onClick={() => gameRef.current?.cameraCommand('surf-front')}>{text.surfing.front}</button>
        <button type="button" aria-label={text.cameraActions.right} onClick={() => gameRef.current?.cameraCommand('right')}>↷</button></div>
      </>}
    </section>}
    {!touch && status === 'ready' && hud.basketball?.visible && <section className="basketball-card" aria-label={text.basketball.title}>
      <strong>{text.basketball.title}</strong><span>{text.basketball.score.replace('{makes}', hud.basketball.makes).replace('{shots}', hud.basketball.shots)}</span>
      <p aria-live="polite">{hud.basketball.result ? text.basketball[hud.basketball.result] : hud.basketball.held ? (hud.basketball.canShoot ? text.basketball.held : text.basketball.range) : hud.basketball.flying ? text.basketball.flying : text.basketball.find}</p>
      <div><button type="button" disabled={hud.buildingMode || (!hud.basketball.held && !hud.basketball.canPickup)} onClick={() => gameRef.current?.toggleBasketball()}>{hud.basketball.held ? text.basketball.drop : text.basketball.pickup}</button>
      <button type="button" disabled={hud.buildingMode || !hud.basketball.canShoot} onClick={() => gameRef.current?.shootBasketball()}>{text.basketball.shoot}</button></div>
    </section>}
    {!isDemo && status === 'loadError' && <div className="database-error" role="alert">
      <h2>{text.status.loadError}</h2>
      <p>{text.storageErrors[storage.saveError] || text.storageErrors.databaseUnavailable}</p>
      <p>{text.loadHelp}</p>
      <button type="button" onClick={() => window.location.reload()}>{text.retryLoad}</button>{' '}
      <button type="button" onClick={() => { setStatus('loading'); setOffline(true); }}>{text.playOffline}</button>
    </div>}
    {!isDemo && manager && <IslandManager initial={manager} text={text} onSave={saveManager} onClose={closeManager} />}
    {portraits && <ExplorerPicker text={text.explorer} current={appearance} portraits={portraits}
      onApply={applyExplorer} onCancel={()=>setPortraits(null)} />}
    <footer><span className="status" role="status">{text.status[status]}</span><span>{text.prototype}</span></footer>
  </main>;
}
