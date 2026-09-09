import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService } from '../src/api/authService.js';

test('asociar contactos actualiza la cuenta existente y usa verificaciones de cambio', async () => {
  const calls=[];
  const auth=Object.fromEntries(['updateUser','resend','verifyOtp','getUser'].map(name=>[name,async value=>{ calls.push([name,value]); return {data:{user:{id:'same-account'}},error:null}; }]));
  const service=createAuthService({auth});
  await service.updateContact('Persona@correo.com');
  await service.updateContact('+593 99 123 4567');
  await service.resendContact('persona@correo.com');
  await service.resendContact('+593991234567');
  await service.verifyContact('+593991234567','123456');
  assert.deepEqual(calls,[
    ['updateUser',{email:'persona@correo.com'}],
    ['updateUser',{phone:'+593991234567'}],
    ['resend',{email:'persona@correo.com',type:'email_change'}],
    ['resend',{phone:'+593991234567',type:'phone_change'}],
    ['verifyOtp',{phone:'+593991234567',token:'123456',type:'phone_change'}],
  ]);
  assert.equal((await service.currentUser()).user.id,'same-account');
});
