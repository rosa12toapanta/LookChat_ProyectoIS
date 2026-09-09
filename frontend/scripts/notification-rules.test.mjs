import test from 'node:test';
import assert from 'node:assert/strict';
import { isMessageNotice, noticeMatches } from '../src/frontend/notificationRules.js';
test('mensajes nuevos y antiguos nunca se mezclan con actividad social', () => {
  const me = {following:['a']};
  for (const notice of [{type:'MENSAJE',text:'nuevo',from:'a'},{text:'te envió un mensaje.',from:'a'}]) {
    assert.equal(isMessageNotice(notice),true);
    assert.equal(noticeMatches(notice,'Todas',me),false);
    assert.equal(noticeMatches(notice,'Personas que sigues',me),false);
  }
  assert.equal(noticeMatches({type:'COMENTARIO',text:'comentó',from:'a'},'Comentarios',me),true);
  assert.equal(noticeMatches({type:'ETIQUETA',text:'etiquetó',from:'b'},'Personas que sigues',me),false);
});
