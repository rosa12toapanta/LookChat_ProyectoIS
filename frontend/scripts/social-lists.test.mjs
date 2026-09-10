import test from 'node:test';
import assert from 'node:assert/strict';
import { conversationPeople, inspiringPeople } from '../src/frontend/socialLists.js';
test('cuentas nuevas solo aparecen al buscarlas, no como chats ni publicaciones de seguidos',()=>{
  const me={id:'me',following:['friend'],blocked:[]};
  const data={users:[{id:'friend',name:'Amiga',username:'amiga',blocked:[]},{id:'new',name:'Nuevo',username:'andrecitow',blocked:[]}],messages:[{from:'friend',to:'me',date:'2026-09-09'}],posts:[{userId:'friend'}]};
  assert.deepEqual(conversationPeople(data,me).map(u=>u.id),['friend']);
  assert.deepEqual(conversationPeople(data,me,'andrec').map(u=>u.id),['new']);
  assert.deepEqual(inspiringPeople(data,me).map(u=>u.id),['friend']);
  data.posts=[];
  assert.deepEqual(inspiringPeople(data,me),[]);
});
