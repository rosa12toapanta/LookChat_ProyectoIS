import { useEffect, useRef, useState } from 'react';
import { Modal } from './UI';
import EmojiPicker from './EmojiPicker';
import Icon from './Icon';

const limit = 2 * 1024 * 1024;
const asDataUrl = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });

export default function ChatComposer({ onSend, saving, mediaEnabled }) {
  const [draft, setDraft] = useState('');
  const [panel, setPanel] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const input = useRef(null), file = useRef(null), recorder = useRef(null), timer = useRef(null);
  const mounted = useRef(true), starting = useRef(false), discard = useRef(false);
  useEffect(() => { mounted.current = true; return () => {
    mounted.current = false; discard.current = true; clearInterval(timer.current);
    if (recorder.current?.state === 'recording') recorder.current.stop();
    recorder.current?.stream.getTracks().forEach(track => track.stop());
  }; }, []);
  function insert(emoji) {
    const start = input.current?.selectionStart ?? draft.length;
    const end = input.current?.selectionEnd ?? start;
    const next = draft.slice(0,start) + emoji + draft.slice(end);
    if (next.length > 2000) {setError('El mensaje admite hasta 2000 caracteres.'); return;}
    setDraft(next); setPanel('');
    requestAnimationFrame(() => {input.current?.focus(); input.current?.setSelectionRange(start+emoji.length,start+emoji.length);});
  }
  async function choose(e) {
    const selected = e.target.files?.[0]; e.target.value = '';
    if (!selected) return;
    if (!['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'].includes(selected.type) || selected.size > limit) {setError('Elige una imagen o video de hasta 2 MB.'); return;}
    try {const media = await asDataUrl(selected); if(mounted.current) {setAttachment({media, mediaType:selected.type.startsWith('image/')?'image':'video',name:selected.name});setError('');}} catch {setError('No se pudo leer el archivo.');}
  }
  async function record() {
    if (starting.current || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {setError('Este navegador no permite grabar audio. Usa Chrome, Edge o Safari actualizado con HTTPS.'); return;}
    starting.current = true; setError('');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (!mounted.current) {stream.getTracks().forEach(t=>t.stop());return;}
      const mime = ['audio/webm','audio/mp4','audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) throw new Error('Formato no compatible');
      const rec = new MediaRecorder(stream,{mimeType:mime}); recorder.current = rec;
      const chunks = []; let bytes=0, elapsed=0; discard.current=false;
      rec.ondataavailable = e => {bytes+=e.data.size;chunks.push(e.data);if(bytes>limit){discard.current=true; if(rec.state==='recording')rec.stop();if(mounted.current)setError('El audio supera 2 MB. Graba uno más corto.');}};
      rec.onstop = async () => {
        clearInterval(timer.current); stream.getTracks().forEach(t=>t.stop());
        if(mounted.current)setRecording(false);
        if(discard.current || !mounted.current) return;
        const blob = new Blob(chunks,{type:mime});
        if(!blob.size || blob.size>limit) {setError('El audio debe pesar entre 1 byte y 2 MB.');return;}
        try {const media=await asDataUrl(blob);if(mounted.current)setAttachment({media,mediaType:'audio',name:'Nota de voz'});}catch{if(mounted.current)setError('No se pudo preparar el audio.');}
      };
      rec.onerror=()=>{discard.current=true;stream.getTracks().forEach(t=>t.stop());clearInterval(timer.current);if(mounted.current){setRecording(false);setError('No se pudo grabar el audio.');}};
      rec.start(250);setSeconds(0);setRecording(true);
      timer.current=setInterval(()=>{elapsed++;setSeconds(elapsed);if(elapsed>=60 && rec.state==='recording')rec.stop();},1000);
    } catch {stream?.getTracks().forEach(t=>t.stop());if(mounted.current)setError('No se pudo acceder al micrófono. Revisa el permiso del navegador.');}
    finally {starting.current=false;}
  }
  async function submit(e) {
    e.preventDefault(); if(saving || recording || (!draft.trim() && !attachment))return;
    if(await onSend({text:draft.trim() || ({image:'Imagen',video:'Video',audio:'Nota de voz',sticker:'Sticker'}[attachment?.mediaType]),media:attachment?.media || '',mediaType:attachment?.mediaType || 'text'})) {setDraft('');setAttachment(null);setError('');input.current?.focus();}
  }
  return <div className="chat-composer">
    {attachment && <div className="attachment-preview">
      {attachment.mediaType==='image' ? <img src={attachment.media} alt="Imagen por enviar" /> : attachment.mediaType==='audio' ? <audio controls src={attachment.media} /> : attachment.mediaType==='video' ? <video controls src={attachment.media} /> : <span className="chat-sticker">{attachment.media}</span>}
      <span>{attachment.name}</span><button type="button" disabled={saving} aria-label="Quitar adjunto" onClick={()=>setAttachment(null)}>×</button>
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {recording ? <div className="recording-controls" role="status"><span>Grabando · {seconds} s / 60 s</span><button type="button" onClick={()=>{discard.current=true;recorder.current?.stop();}}>Cancelar</button><button type="button" onClick={()=>recorder.current?.stop()}>Terminar y escuchar</button></div> : <form className="message-form" onSubmit={submit} autoComplete="off">
      <button type="button" className="composer-tool" aria-label="Elegir emoji" onClick={()=>setPanel('emoji')}><Icon name="smile" size={23}/></button>
      <textarea ref={input} aria-label="Escribe un mensaje" autoComplete="off" rows={1} value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}} placeholder="Envía un mensaje…" maxLength={2000} disabled={saving}/>
      {mediaEnabled && <div className="composer-tools">
        <button type="button" className="composer-tool" aria-label="Grabar nota de voz" disabled={saving} onClick={record}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/></svg></button>
        <button type="button" className="composer-tool" aria-label="Adjuntar imagen o video" disabled={saving} onClick={()=>file.current?.click()}><Icon name="image" size={23}/></button>
        <button type="button" className="composer-tool" aria-label="Elegir sticker" disabled={saving} onClick={()=>setPanel('sticker')}><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M14 22H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v8zM14 22v-4a4 4 0 0 1 4-4h4M7 8h1M16 8h1M8 13q4 4 8 0"/></svg></button>
      </div>}
      <button className="primary" aria-label="Enviar mensaje" disabled={saving||(!draft.trim()&&!attachment)}><Icon name="send" size={20}/></button>
    </form>}
    <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" onChange={choose}/>
    {panel && <Modal title={panel==='emoji'?'Emojis':'Stickers'} close={()=>setPanel('')}><EmojiPicker onPick={emoji=>{if(panel==='emoji')insert(emoji);else {setAttachment({media:emoji,mediaType:'sticker',name:'Sticker'});setPanel('');}}}/></Modal>}
  </div>;
}
