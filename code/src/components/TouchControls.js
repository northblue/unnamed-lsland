import { useEffect, useRef } from 'react';
import { nearbyAction, stickVector } from '../game/playerInput';
import './touchControls.css';

function Joystick({ gameRef, label }) {
  const pointer = useRef(null);
  const thumb = useRef(null);

  useEffect(() => {
    function reset() {
      pointer.current = null;
      if (thumb.current) thumb.current.style.transform = '';
      gameRef.current?.setStick(null);
    }
    window.addEventListener('blur', reset);
    window.addEventListener('resize', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      reset();
      window.removeEventListener('blur', reset);
      window.removeEventListener('resize', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [gameRef]);

  function move(event) {
    if (event.pointerId !== pointer.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const radius = rect.width * 0.32;
    const stick = stickVector(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2, radius);
    thumb.current.style.transform = `translate(${stick.x * radius}px, ${-stick.z * radius}px)`;
    gameRef.current?.setStick(stick);
  }

  function begin(event) {
    if (pointer.current !== null || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointer.current = event.pointerId;
    move(event);
  }

  function release(event) {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    thumb.current.style.transform = '';
    gameRef.current?.setStick(null);
  }

  return <div className="touch-stick" role="group" aria-label={label}
    onPointerDown={begin} onPointerMove={move} onPointerUp={release}
    onPointerCancel={release} onLostPointerCapture={release}>
    <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M44 15l6-5 6 5M85 44l5 6-5 6M44 85l6 5 6-5M15 44l-5 6 5 6"/>
    </svg>
    <span ref={thumb} />
  </div>;
}

function TouchButton({ children, icon, tone, onClick, ...props }) {
  // A second thumb may not produce a click while the first holds the stick.
  const secondary = useRef(null);
  function press(event) {
    secondary.current = null;
    if (event.pointerType === 'touch' && !event.isPrimary && !props.disabled) {
      event.preventDefault();
      secondary.current = event.pointerId;
      onClick();
    }
  }
  function click(event) {
    if (secondary.current === null || !event.detail) onClick();
    secondary.current = null;
  }
  return <button type="button" data-tone={tone} {...props} onPointerDown={press} onClick={click}>
    {icon && <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon}/></svg>}
    {children}
  </button>;
}

export default function TouchControls({ gameRef, hud, text, isDemo, homeName, ticker, canAffordHut, fishingPrompt, fishTotal, exploreHint }) {
  const { diving, surfing, basketball, fishing, supplies, target, buildingMode } = hud;
  const t = text.touch;
  const action = nearbyAction(hud);
  const fishingActive = fishing.phase !== 'idle';
  const waiting = ['waiting', 'caught'].includes(fishing.phase);
  const afloat = diving.active || surfing.active;
  const tracking = diving.active ? diving.follow : surfing.active ? surfing.follow : hud.trackingPlayer;
  function toggleView() {
    if (diving.active) gameRef.current?.toggleDiveCamera();
    else if (surfing.active) gameRef.current?.toggleSurfCamera();
    else gameRef.current?.cameraCommand(tracking ? 'reset' : 'player');
  }

  let hint = exploreHint || t.explore;
  let actions;
  if (buildingMode) {
    hint = !hud.placementReason || hud.placementReason === 'choose' ? t.choose : text.placement[hud.placementReason];
    actions = <>
      <TouchButton onClick={() => gameRef.current?.setBuilding(false)}>{text.cancelBuild}</TouchButton>
      <TouchButton onClick={() => gameRef.current?.suggestBuild()}>{text.suggestBuild}</TouchButton>
      <TouchButton tone="primary" disabled={!!hud.placementReason} onClick={() => gameRef.current?.confirmBuild()}>{text.confirmBuild}</TouchButton>
    </>;
  } else if (afloat) {
    hint = diving.active
      ? text.diving.depth.replace('{depth}', diving.depth.toFixed(1)) + ' · ' + (diving.auto ? text.diving.auto : t.swim)
      : text.surfing.laps.replace('{laps}', surfing.laps) + ' · ' + t.ride;
    actions = <>
      {diving.active && <>
        <TouchButton onClick={() => gameRef.current?.changeDiveDepth(-0.25)}>{text.diving.up}</TouchButton>
        <TouchButton onClick={() => gameRef.current?.changeDiveDepth(0.25)}>{text.diving.down}</TouchButton>
        <TouchButton onClick={() => gameRef.current?.toggleDiveAuto()}>{diving.auto ? text.diving.free : text.diving.auto}</TouchButton>
      </>}
      <TouchButton tone="primary" onClick={() => gameRef.current?.interact(action)}>{t.land}</TouchButton>
    </>;
  } else if (fishingActive) {
    hint = fishingPrompt;
    actions = <>
      <TouchButton onClick={() => gameRef.current?.toggleFishing()}>{t.reel}</TouchButton>
      <TouchButton tone="primary" disabled={waiting || !fishing.nearShore} onClick={() => gameRef.current?.castNearbyFish()}>{t.cast}</TouchButton>
    </>;
  } else {
    if (action === 'bridge') hint = exploreHint ? text.lagoon.bridgeHint : text.lagoon.bridgeTouchHint;
    else if (supplies.notice) hint = text.supplies.found.replace('{wood}', supplies.notice.wood).replace('{stone}', supplies.notice.stone);
    else if (basketball.result) hint = text.basketball[basketball.result];
    else if (basketball.held) hint = basketball.canShoot ? text.basketball.score.replace('{makes}', basketball.makes).replace('{shots}', basketball.shots) : text.basketball.range;
    else if (action === 'salvage') hint = text.supplies.prompt.replace('{kind}', text.supplies[supplies.nearby]);
    else if (action === 'surf') hint = text.surfing.hint;
    else if (action === 'dive') hint = text.diving.hint;
    else if (target) hint = target.remaining ? `${text.gather[target.type]} · ${text.remaining} ${target.remaining}` : text.depleted[target.type];
    else if (basketball.visible) hint = basketball.flying ? text.basketball.flying : basketball.canPickup ? text.basketball.title : t.find;
    else if (fishing.nearShore) hint = text.fishing.title;
    actions = <>
      {action && <TouchButton tone="context" onClick={() => gameRef.current?.interact(action)}>
        {action === 'bridge' ? text.lagoon.bridgeEntry : text.gather[action] || t[action]}
      </TouchButton>}
      {action === 'bridge' && diving.nearby &&
        <TouchButton tone="context" onClick={() => gameRef.current?.toggleDiving()}>{t.dive}</TouchButton>}
      {basketball.held
        ? <TouchButton disabled={!basketball.canShoot} onClick={() => gameRef.current?.shootBasketball()}>{t.shoot}</TouchButton>
        : <TouchButton icon="M2 7l5 5-5 5V7zm5 5Q15 2 22 12 15 22 7 12zm10-1h.1" onClick={() => gameRef.current?.toggleFishing()}>{t.fish}</TouchButton>}
      <TouchButton tone="primary" icon="M12 18V4m-6 6 6-6 6 6M5 21h14" onClick={() => gameRef.current?.jump()}>{text.jump}</TouchButton>
    </>;
  }

  return <section className="touch-controls" aria-label={t.controls}>
    <div className="touch-summary">
      <div className="touch-counts">
        <span aria-label={text.wood}><i aria-hidden="true">▰</i>{hud.wood}</span>
        <span aria-label={text.stone}><i aria-hidden="true">◆</i>{hud.stone}</span>
        <span aria-label={text.fishing.basket}><svg aria-hidden="true" viewBox="0 0 24 24"><path fillRule="evenodd" d="M1 6l6 6-6 6zm6 6Q15 1 23 12 15 23 7 12zm9-1a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0"/></svg>{fishTotal}</span>
      </div>
      {homeName && <small className="touch-home-name" title={homeName}>01 · <bdi>{homeName}</bdi></small>}
      {isDemo && <small>{t.demo}</small>}
      {ticker}
      {canAffordHut && !buildingMode && !afloat && !fishingActive && !basketball.held &&
        <TouchButton tone="context" onClick={() => gameRef.current?.setBuilding(true)}>{t.build}</TouchButton>}
    </div>
    <TouchButton className="touch-view" aria-label={tracking ? t.overview : t.follow} onClick={toggleView}
      icon={tracking ? 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12h8m-4-4v8' : 'M12 5a7 7 0 1 0 .01 0M12 2v5m0 10v5M2 12h5m10 0h5M12 12h.1'} />
    <p role="status" className="touch-hint">{hint}</p>
    {!buildingMode && !waiting && <Joystick gameRef={gameRef} label={text.move} />}
    <div className="touch-actions" data-building={buildingMode}>{actions}</div>
  </section>;
}
