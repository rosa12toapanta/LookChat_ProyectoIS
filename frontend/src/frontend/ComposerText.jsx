import { useRef, useState } from 'react';
import { useStore } from './useStore';

/** Sugiere seguidos y etiquetas del contenido visible, respetando la posición del cursor. */
export default function ComposerText({ value, onChange }) {
  const { data, me } = useStore();
  const input = useRef(null);
  const [cursor, setCursor] = useState(0);
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState(false);
  const token = value.slice(0, cursor).match(/(?:^|\s)([@#][\p{L}\p{N}._]*)$/u)?.[1];
  const candidates = token?.startsWith('@')
    ? data.users.filter(u => me.following.includes(u.id) && !u.suspended && !me.blocked.includes(u.id) && !u.blocked.includes(me.id)).map(u => `@${u.username}`)
    : [...new Set(data.posts.flatMap(p => p.text.match(/#[\p{L}\p{N}_]+/gu) || []))];
  const choices = token && !closed ? candidates.filter(x => x.toLowerCase().startsWith(token.toLowerCase())).slice(0, 8) : [];
  function choose(choice) {
    const next = value.slice(0, cursor - token.length) + choice + ' ' + value.slice(cursor);
    if (next.length > 2200) return;
    onChange(next); setClosed(true);
    requestAnimationFrame(() => { input.current.focus(); input.current.setSelectionRange(cursor - token.length + choice.length + 1, cursor - token.length + choice.length + 1); });
  }
  return <div className="composer-suggestions">
    <textarea ref={input} value={value} maxLength={2200} rows={7} autoComplete="off"
      placeholder="Cuenta tu historia… Usa #hashtags y @usuario para etiquetar."
      aria-label="Qué quieres compartir" aria-autocomplete="list" aria-controls={choices.length ? 'composer-options' : undefined}
      onChange={e => { onChange(e.target.value); setCursor(e.target.selectionStart); setActive(0); setClosed(false); }}
      onClick={e => { setCursor(e.currentTarget.selectionStart); setClosed(false); }}
      onKeyDown={e => {
        if (!choices.length) return;
        if (e.key === 'Escape') { setClosed(true); e.preventDefault(); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((active + (e.key === 'ArrowDown' ? 1 : choices.length - 1)) % choices.length); }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(choices[active] || choices[0]); }
      }} />
    {!!choices.length && <div id="composer-options" role="listbox" aria-label="Sugerencias">{choices.map((choice, i) => <button type="button" role="option" aria-selected={active === i} key={choice} onMouseDown={e => e.preventDefault()} onClick={() => choose(choice)}>{choice}</button>)}</div>}
  </div>;
}
