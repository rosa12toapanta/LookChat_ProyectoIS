/** Los mensajes tienen su propio contador y nunca aparecen como actividad social. */
export const isMessageNotice = n => n.type === 'MENSAJE' || (!n.type && /envió un mensaje/i.test(n.text));
export function noticeMatches(n, filter, me) {
  if (isMessageNotice(n)) return false;
  if (filter === 'Personas que sigues') return me.following.includes(n.from);
  if (filter === 'Comentarios') return n.type === 'COMENTARIO' || /coment/i.test(n.text);
  if (filter === 'Seguidores') return ['SEGUIDOR','SOLICITUD_SEGUIMIENTO'].includes(n.type) || /seguir|seguimiento/i.test(n.text);
  if (filter === 'Etiquetas y menciones') return n.type === 'ETIQUETA' || /etiquet|mencion/i.test(n.text);
  return true;
}
