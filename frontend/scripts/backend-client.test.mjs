import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackendClient } from '../src/api/backendClient.js';
test('API C#: envía sesión y operaciones, conserva la ruta del archivo asignada por el servidor', async () => {
 const original=globalThis.fetch; const calls=[];
 globalThis.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,status:200,json:async()=>({path:'server/file.png'})};};
 try {
  const client=createBackendClient({auth:{getSession:async()=>({data:{session:{access_token:'test-token'}}})}});
  await client.rpc('lc_mutate',{operations:[{kind:'like',postId:'1'}]});
  assert.equal(calls[0].url,'/api/social/operations');
  assert.equal(calls[0].options.headers.Authorization,'Bearer test-token');
  assert.equal((await client.storage.from().upload('ignored',new Blob(['x'],{type:'image/png'}))).data.path,'server/file.png');
  assert.equal(calls[1].url,'/api/media?purpose=post');
  await client.storage.from().upload('ignored',new Blob(['x'],{type:'image/png'}),{purpose:'avatar'});
  assert.equal(calls[2].url,'/api/media?purpose=avatar');
 } finally {globalThis.fetch=original;}
});
test('API C#: sin sesión no envía solicitudes',async()=>{
 const result=await createBackendClient({auth:{getSession:async()=>({data:{session:null}})}}).rpc('lc_snapshot');
 assert.match(result.error.message,/Inicia sesión/);
});
