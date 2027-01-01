import { useEffect, useRef, useState } from 'react';
import './explorerPicker.css';

export function ExplorerPicker({ text, current, portraits, onApply, onCancel }) {
  const [choice, setChoice] = useState(current);
  const dialog = useRef(null);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="explorer-picker" aria-labelledby="explorer-heading" onCancel={onCancel}>
    <header>
      <h2 id="explorer-heading">{text.title}</h2>
      <button type="button" aria-label={text.cancel} onClick={onCancel}>×</button>
    </header>
    <div className="explorer-options">
      {['boy','girl'].map(id => <button key={id} type="button" data-style={id}
        aria-pressed={choice===id} onClick={() => setChoice(id)}>
        <span className="explorer-portrait" aria-hidden="true">
          <svg viewBox="0 0 200 200" fill="#fff">
            <circle cx="47" cy="66" r="30" opacity=".62" />
            <path opacity=".64" d="M-4 101q5-15 20-13 9-24 27-6 16-2 19 11 10 0 15 8zM135 64q3-9 15-9 12-23 27-6 21-2 25 15z"/>
            <path opacity=".32" d="M0 149q50-12 93 0t107-3v55H0z"/>
            <path fill="#234f57" opacity=".18" d="M0 176q12-23 36-26l23 12q28 4 50 25 42-29 68-31l23-17v61H0z"/>
          </svg>
          {portraits[id] && <img src={portraits[id]} alt="" />}
        </span>
        <strong>{text[id]}</strong>
        {choice===id && <span aria-hidden="true" className="explorer-check">✓</span>}
      </button>)}
    </div>
    <p>{text.note}</p>
    <button className="explorer-choose" type="button" onClick={()=>onApply(choice)}>{text.apply}</button>
  </dialog>;
}
