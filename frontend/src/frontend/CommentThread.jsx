import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, RichText } from './UI';
import Icon from './Icon';
import { useStore } from './useStore';
import { tiempoRelativo } from '../utilidades/formatearFecha';

/** Mantiene cada respuesta bajo su padre; si se elimina el padre, se presenta como raíz. */
export default function CommentThread({ post, onReply }) {
  const { data, me } = useStore();
  const visible = post.comments.filter(c => {
    const u=data.users.find(x=>x.id===c.userId);
    return u && !u.suspended && !me.blocked.includes(u.id) && !u.blocked.includes(me.id);
  });
  const ids = new Set(visible.map(c=>c.id));
  return <div className="comment-thread">{visible.filter(c=>!c.parentId || !ids.has(c.parentId)).map(c=><CommentNode key={c.id} comment={c} all={visible} post={post} onReply={onReply} depth={0}/>)}</div>;
}
function CommentNode({ comment:c, all, post, onReply, depth }) {
  const { data, me, mode, update, saving } = useStore();
  const [expanded,setExpanded]=useState(false);
  const author=data.users.find(u=>u.id===c.userId);
  const children=all.filter(x=>x.parentId===c.id);
  const enabled=mode==='demo' || Object.hasOwn(c,'parentId');
  const likes=c.likes || [];
  async function like() {
    await update(d=>{const item=d.posts.find(p=>p.id===post.id).comments.find(x=>x.id===c.id);item.likes=likes.includes(me.id) ? likes.filter(id=>id!==me.id) : [...likes,me.id];return d;});
  }
  return <div className="comment-node">
    <div className="comment-line"><Link to={`/perfil/${author.username}`}><Avatar user={author}/></Link>
      <div className="comment-copy"><p><Link to={`/perfil/${author.username}`}><strong>{author.username}</strong></Link> <RichText text={c.text}/></p>
        <div className="comment-meta">
          {c.date && <time dateTime={c.date} title={new Date(c.date).toLocaleString('es')}>{tiempoRelativo(c.date)}</time>
          /* {c.date && <time dateTime={c.date} title={new Date(c.date).toLocaleString('es')}>{new Date(c.date).toLocaleDateString('es',{day:'numeric',month:'short'})}</time>} */
          }
          {!!likes.length && <span>{likes.length} Me gusta</span>}
          {enabled && <button type="button" disabled={saving} onClick={()=>{setExpanded(true);onReply(c);}}>Responder</button>}
          {(c.userId===me.id || post.userId===me.id || me.role==='admin') && <button type="button" disabled={saving} onClick={()=>update(d=>{const p=d.posts.find(x=>x.id===post.id);p.comments=p.comments.filter(x=>x.id!==c.id);for(const item of p.comments) if(item.parentId===c.id)item.parentId=null;return d;})}>Eliminar</button>}
        </div>
      </div>
      {enabled && <button className={`icon-button ${likes.includes(me.id)?'liked':''}`} type="button" aria-label="Me gusta este comentario" aria-pressed={likes.includes(me.id)} disabled={saving} onClick={like}><Icon name="heart" size={16}/></button>}
    </div>
    {!!children.length && <button type="button" className="comment-expand" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Ocultar respuestas':`Ver respuestas (${children.length})`}</button>}
    {expanded && depth<30 && <div className={`comment-children ${depth>=2?'flat-replies':''}`}>{children.map(child=><CommentNode key={child.id} comment={child} all={all} post={post} onReply={onReply} depth={depth+1}/>)}</div>}
  </div>;
}
