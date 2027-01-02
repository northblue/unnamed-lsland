'use client';

import { useEffect, useRef, useState } from 'react';
import { BLOCKS, ISLES, VILLA_ISLAND } from '../game/lagoon.js';
import './lagoon.css';

const icons = {
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
  day: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  night: 'M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12ZM17 2v6m-3-3h6',
  fireworks: 'M11 2v4m-7-.5L7 8m-5 4 4-.5M18 5l-3 3m5 4-4-.5M4 18q1-4 5-5m2 1v7m3-7q3 1 3 5M20 16v5m-2.5-2.5h5M5 2h.1M21 7h.1M11 10h.1',
  reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  overhead: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  focus:
    'M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM7 17q5-6 10 0',
  fir: 'M12 2 6 9h3l-5 6h4l-5 4h18l-5-4h4l-5-6h3zM12 19v3',
  train: 'M5 14V6q0-4 7-4t7 4v8q0 4-4 4H9q-4 0-4-4ZM5 6h14M5 12h14M12 6v6M8 15h.5m7 0h.5M8 18l-3 4m11-4 3 4M7 21h10',
  boat: 'M2 19q3 3 5 1t5 0 5 0 5 0M5 17l-3-5 10-3 10 3-3 5M6 11V5h12v6M10 5V2h4v3M12 9v8',
  swim: 'M2 15q3 3 5 1t5 0 5 0 5 0M2 20q3 3 5 1t5 0 5 0 5 0M5 14l6-5-4-4 5-3m-1 7 6 5m2-7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  sub: 'M3 13l-2-3v8l2-3q2 5 10 4 9 0 9-5t-9-5q-8-1-10 4ZM9 9V6h6v3M12 6V2h3M9 14h.5m3 0h.5m3 0h.5',
  villa: 'M2 10l10-8 10 8H2ZM5 10v9m14-9v9M3 16h18M10 16v-4h4v4M2 21q3 2 5 0t5 0 5 0 5 0',
  back: 'M20 12H4m7-7-7 7 7 7',
};
function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={icons[name]} />
    </svg>
  );
}
function Stick({ game, label }) {
  const thumb = useRef(null);
  function move(e) {
    const el = e.currentTarget;
    if (!el.hasPointerCapture(e.pointerId)) return;
    const r = el.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      z = e.clientY - r.top - r.height / 2;
    const k = Math.max(1, Math.hypot(x, z) / 27);
    thumb.current.style.transform = `translate(${x / k}px,${z / k}px)`;
    game.current?.lagoon?.stick(x / k / 27, z / k / 27);
  }
  function stop() {
    if (thumb.current) thumb.current.style.transform = '';
    game.current?.lagoon?.stick(0, 0);
  }
  useEffect(() => () => game.current?.lagoon?.stick(0, 0), [game]);
  return (
    <div
      className="lag-stick"
      role="group"
      aria-label={label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={stop}
      onPointerCancel={stop}
    >
      <span ref={thumb} />
    </div>
  );
}

export function TravelPanel({ game, pins, language, changeLanguage, hud, t, isDemo, main, available, compact, name,
  auroraEnabled, toggleAurora }) {
  const [expanded, setExpanded] = useState(false);
  const swap = () => changeLanguage(language === 'zh' ? 'en' : 'zh');
  const { mode, home, day, cabin, waiting } = hud,
    map = mode === 'map',
    walk = mode === 'walk',
    bridge = mode === 'bridge';
  const ready = mode !== 'loading' && mode !== 'failed';
  function act(action, n) {
    setExpanded(false);
    game.current?.lagoon?.act(action, n);
  }
  function option(action, label = t[action], icon = action, onClick = () => act(action)) {
    return (
      <button key={action} data-action={action} onClick={onClick} type="button" title={label} aria-label={label}>
        {icons[icon] && <Icon name={icon} />}
        <span>{label}</span>
      </button>
    );
  }
  const aurora = (
    <button type="button" className="lag-aurora" aria-pressed={auroraEnabled}
      title={auroraEnabled ? t.hideAurora : t.showAurora}
      onClick={() => { toggleAurora(); setExpanded(false); }}>
      {t.aurora}<i aria-hidden />
    </button>
  );
  const sky = ready && <>
    {option('day', day ? t.night : t.day, day ? 'night' : 'day')}
    {!day && aurora}
  </>;
  if (mode === 'fireworks') {
    return <div className="lagoon" data-mode={mode} lang={language}>
      <nav className="lag-ui lag-show" aria-label={t.fireworks}>
        {aurora}
        {option('replay', t.replay, 'reset', () => act('fireworks'))}
        {option('exit', t.exitShow, 'back')}
      </nav>
    </div>;
  }
  if (main) {
    if (!available) return null;
    const views = ['overhead', 'focus', 'fir'];
    return <div className="lagoon lag-main" data-compact={compact}>
      {compact && <button type="button" className="lag-depart" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}><Icon name="map" />{expanded ? t.close : t.travel}</button>}
      {(!compact || expanded) && <>
        <nav aria-label={t.travel}>
          <div className="lag-route">
            {option('map')}
            {['train', 'swim', 'boat', 'sub'].map((action) => option(action))}
          </div>
          {option('fireworks')}
          {sky}
          {compact && views.map((action) => option(action))}
        </nav>
        {!compact && <aside className="lag-views" aria-label={t.views}>{views.map((action) => option(action))}</aside>}
      </>}
    </div>;
  }
  // Keep route IDs stable even if a player picks the same name as another island.
  const islands = ISLES.map(({ id }) => id === 0 && !isDemo ? name : t.islands[id]);
  const labels = islands.map((island, i) => i === 0 && !isDemo
    ? <bdi className="lag-home-name" title={island}>{island}</bdi> : island);
  let hint = map ? t.hint : walk ? t.walk : t[mode];
  if (bridge) hint = hud.platform ? (compact ? t.platformTouchHint : t.platformHint) : t.bridgeWalk;
  if (mode === 'swim') hint = hud.target != null ? <>{t.going} · {labels[hud.target]}</> : t.choose;
  if (mode === 'train') {
    const boarding = !waiting && hud.station >= 0;
    const [before, after] = t.autoStop.split('{island}');
    hint = <>
      {waiting ? t.waiting : boarding ? t.boarding : t.arriving} · {labels[waiting || boarding ? home : hud.next]} · {hud.seconds}{t.seconds}{boarding && t.departure}
      <span className="lag-stop-hint">
        {hud.destination == null ? t.chooseStop : <>{before}{labels[hud.destination]}{after}</>}
      </span>
    </>;
  }
  if (mode === 'sub') hint = t.sub + ' · ' + hud.depth + ' m';
  if (mode === 'bricks') hint = t.build;
  if (mode === 'villa') hint = t.villa + ' 0' + (hud.villa + 1) + ' · ' + t.deck;
  if (mode === 'tank') hint = t.tank + ' · ' + hud.count + ' / 12';
  return (
    <div className="lagoon" data-day={!!day} lang={language} data-mode={mode}>
      {mode === 'sub' && cabin && <div className="lag-porthole" aria-hidden />}
      <header>
        <div className="lag-logo">
          <small>{t.logo}</small>
          <h1>{walk || bridge ? labels[home] : t.title}</h1>
          {map && isDemo && <span className="lag-demo-note">{t.temporary}</span>}
        </div>
        <nav>
          {ready && !map && option('map')}
          {ready && !cabin && option('reset')}
          {sky}
          <button type="button" onClick={swap}>
            {t.language}
          </button>
        </nav>
      </header>
      <div hidden={!map} className="lag-pins">
        {labels.map((label, i) => (
          <button
            key={i}
            ref={(node) => {
              pins.current[i] = node;
            }}
            type="button"
            onClick={() => act('land', i)}
          >
            <b>{String(i + 1).padStart(2, '0')}</b>
            {label}
            <i>›</i>
          </button>
        ))}
      </div>
      {!ready && (
        <div className="lag-loading" role="status">
          {t[mode]}
          {mode === 'failed' && <button onClick={() => location.reload()}>{t.retry}</button>}
        </div>
      )}
      {(walk || bridge || mode === 'swim') && (
        <>
          <aside className="lag-views" aria-label={t.views}>
            {option('overhead')}
            {option('focus')}
          </aside>
          <Stick game={game} label={t.joystick} />
        </>
      )}
      {ready && (
        <section className="lag-ui">
          <div className="lag-caption" role="status">
            {hint}
            {walk && (
              <span className="lag-orbit-help">
                <span>{t.orbitHelp}</span>
                <span>{t.touchOrbit}</span>
              </span>
            )}
          </div>
          <div className="lag-deck">
            {map && option('fireworks')}
            {map &&
              option('villa', t.villa, 'villa', () => {
                act('land', VILLA_ISLAND.id);
                act('villa');
              })}
            {walk && ISLES[home].rides.map((name) => option(name))}
            {walk && option('fireworks')}
            {(map || walk) && ['train', 'swim', 'boat', 'sub'].map((name) => option(name))}
            {bridge && option('train', hud.platform ? t.board : t.toStation, 'train')}
            {mode === 'swim' && hud.deck >= 0 && option('climb', t.climb + ' 0' + (hud.deck + 1), 'villa')}
            {mode === 'swim' &&
              labels.map((label, i) => (
                <button
                  type="button"
                  key={i}
                  aria-pressed={hud.target === i}
                  onClick={() => act('swim', hud.target === i ? null : i)}
                >
                  {label}
                </button>
              ))}
            {mode === 'train' && (
              <div className="lag-stops" role="group" aria-label={t.destination}>
                {labels.map((label, i) => i !== home && (
                  <button key={i} type="button" aria-pressed={hud.destination === i} onClick={() => act('destination', i)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {mode === 'train' && waiting && option('skip')}
            {mode === 'train' && !waiting && hud.station >= 0 && option('alight', t.leave)}
            {mode === 'boat' && hud.port != null && option('dock', t.home + ' · ' + islands[hud.port])}
            {mode === 'sub' && option('dive', hud.deep ? t.rise : t.dive)}
            {['sub', 'boat', 'train'].includes(mode) && !waiting && option('cabin', cabin ? t.outside : t.cabin)}
            {mode === 'villa' && (
              <>
                {option('next')}
                {option('splash', t.splash, 'swim')}
                {option('water', hud.clearWater ? t.simple : t.clear)}
              </>
            )}
            {mode === 'tank' && (
              <>
                {t.fish.map((name, i) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => act('add', i)}
                    disabled={hud.count >= 12}
                    aria-label={t.add + ' ' + name}
                  >
                    + {name}
                  </button>
                ))}
                <button disabled={hud.fed || !hud.count} onClick={() => act('feed')}>
                  {hud.fed ? t.fed : t.feed}
                </button>
                <button disabled={!hud.count} onClick={() => act('remove')}>
                  {t.remove}
                </button>
              </>
            )}
            {mode === 'bricks' && (
              <>
                {BLOCKS.map((color, i) => (
                  <button
                    className="lag-swatch"
                    key={color}
                    type="button"
                    onClick={() => act('color', i)}
                    aria-label={t.colors[i]}
                    aria-pressed={hud.selected === i}
                  >
                    <i style={{ backgroundColor: color }} />
                  </button>
                ))}
                <button type="button" onClick={() => act('undo')} disabled={!hud.count}>
                  {t.undo}
                </button>
              </>
            )}
            {!map && !walk && option('exit', t.back, 'back')}
          </div>
        </section>
      )}
      {map && (
        <div className="lag-notes">
          <span>{t.drag}</span>
          <span>{isDemo ? t.temporary : t.savedHome}</span>
        </div>
      )}
    </div>
  );
}
