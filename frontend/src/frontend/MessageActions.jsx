import { useState } from 'react';
import { useStore } from './useStore';
import { Modal } from './UI';
import Icon from './Icon';
import { groupReactions } from './reactions';

/** Cambia únicamente el mensaje seleccionado; el servidor comprueba sus participantes. */
export default function MessageActions({ message: m, onReply }) {
  const { data, me, mode, update, saving, setNotice } = useStore();
  const [panel, setPanel] = useState('');
  async function change(values) {
    if (await update(d => { Object.assign(d.messages.find(x => x.id === m.id), values); return d; })) setPanel('');
  }
  // Compatibilidad durante el despliegue: no ofrecer órdenes que la BD aún no admite.
  if (m.unsent || (mode === 'supabase' && !Object.hasOwn(m, 'reactions'))) return null;
  return <>
    <div className="message-actions">
      <button type="button" aria-label="Reaccionar al mensaje" disabled={saving} onClick={() => setPanel('emoji')}><Icon name="smile" size={18} /></button>
      <button type="button" aria-label="Responder al mensaje" disabled={saving} onClick={() => onReply(m)}><Icon name="reply" size={18} /></button>
      <button type="button" aria-label="Más opciones del mensaje" disabled={saving} onClick={() => setPanel('menu')}><Icon name="more" size={18} /></button>
    </div>
    {groupReactions(m.reactions).length > 0 && <div className="message-reactions" aria-label="Reacciones">{groupReactions(m.reactions).map(({emoji, users}) => <button type="button" key={emoji} disabled={saving} aria-label={`${emoji}: ${users.length} reacciones`} aria-pressed={users.includes(me.id)} title={users.map(id => data.users.find(u => u.id === id)?.username || 'Usuario').join(', ')} onClick={() => change({reactions:{...m.reactions,[me.id]:users.includes(me.id) ? '' : emoji}})}>{emoji}<span>{users.length}</span></button>)}</div>}
    {panel && <Modal title={panel === 'emoji' ? 'Reaccionar' : panel === 'forward' ? 'Reenviar mensaje' : panel === 'unsend' ? '¿Anular envío?' : 'Opciones del mensaje'} close={() => setPanel('')}>
      {panel === 'emoji' && <div className="button-row">{['❤️','😂','😮','😢','👏','🔥'].map(emoji => <button type="button" key={emoji} disabled={saving} aria-label={`Reaccionar ${emoji}`} onClick={() => change({reactions: {...m.reactions, [me.id]: m.reactions?.[me.id] === emoji ? '' : emoji}})}>{emoji}</button>)}</div>}
      {panel === 'menu' && <div className="message-menu">
        <small>{new Date(m.date).toLocaleString('es')}</small>
        <button type="button" onClick={() => setPanel('forward')}>Reenviar</button>
        <button type="button" disabled={saving} onClick={() => change({pinned: !m.pinned})}>{m.pinned ? 'Desfijar' : 'Fijar'}</button>
        {m.from === me.id && <button type="button" className="danger" onClick={() => setPanel('unsend')}>Anular envío</button>}
      </div>}
      {panel === 'unsend' && <><p>El contenido dejará de estar disponible para ambos participantes.</p><button type="button" className="primary" disabled={saving} onClick={() => change({unsent:true,text:'',postId:null,pinned:false,reactions:{}})}>Anular envío</button></>}
      {panel === 'forward' && <div className="message-menu">{data.users.filter(u => u.id !== me.id && !u.suspended && !me.blocked.includes(u.id) && !u.blocked.includes(me.id)).map(u => <button type="button" key={u.id} disabled={saving} onClick={async () => {
        if (await update(d => { d.messages.push({id:crypto.randomUUID(),from:me.id,to:u.id,text:m.text,postId:m.postId || null,media:m.media || '',mediaType:m.mediaType || 'text',forwardId:m.id,date:new Date().toISOString()}); return d; })) { setPanel(''); setNotice('Mensaje reenviado.'); }
      }}>Reenviar a @{u.username}</button>)}</div>}
    </Modal>}
  </>;
}
