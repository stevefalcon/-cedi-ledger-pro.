/* Cedi Ledger Pro cloud transport.
 * Supabase anon/publishable key only. Financial payloads are AES-GCM encrypted
 * in the browser before leaving the device. Never put a service-role key here.
 */
(function(root){
'use strict';
const CONFIG=Object.freeze({
  url:'https://tigetmkyzrksbiknftgd.supabase.co',
  publishableKey:'sb_publishable_gbfY9z93m3uoHIzThEOfBQ_lKiZsv7v'
});
const TABLE='cedi_user_ledgers';
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>{const bytes=new Uint8Array(b);let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function assertCrypto(c){if(!c||!c.subtle||!c.getRandomValues)throw new Error('Secure browser cryptography is required. Open Cedi Ledger Pro over HTTPS.');}
async function deriveKey(passphrase,userId,salt,cryptoApi=root.crypto){
 assertCrypto(cryptoApi);
 if(typeof passphrase!=='string'||passphrase.length<10)throw new Error('Cloud encryption passphrase must contain at least 10 characters.');
 if(!(salt instanceof Uint8Array)||salt.length!==16)throw new Error('Invalid cloud encryption salt.');
 const material=await cryptoApi.subtle.importKey('raw',enc.encode(passphrase),'PBKDF2',false,['deriveKey']);
 const binding=new Uint8Array(enc.encode('cedi-ledger-cloud-v2:'+userId+'|').length+salt.length);
 const prefix=enc.encode('cedi-ledger-cloud-v2:'+userId+'|');binding.set(prefix);binding.set(salt,prefix.length);
 return cryptoApi.subtle.deriveKey({name:'PBKDF2',salt:binding,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptLedger(ledger,passphrase,userId,cryptoApi=root.crypto){
 assertCrypto(cryptoApi);
 const salt=cryptoApi.getRandomValues(new Uint8Array(16));
 const key=await deriveKey(passphrase,userId,salt,cryptoApi),iv=cryptoApi.getRandomValues(new Uint8Array(12));
 const plaintext=enc.encode(JSON.stringify(ledger));
 const ciphertext=await cryptoApi.subtle.encrypt({name:'AES-GCM',iv},key,plaintext);
 return {format:'cedi-ledger-cloud-v2',salt:b64(salt),iv:b64(iv),ciphertext:b64(ciphertext),createdAt:new Date().toISOString()};
}
async function decryptLedger(envelope,passphrase,userId,cryptoApi=root.crypto){
 if(!envelope||envelope.format!=='cedi-ledger-cloud-v2'||typeof envelope.salt!=='string'||typeof envelope.iv!=='string'||typeof envelope.ciphertext!=='string')throw new Error('Unsupported or invalid encrypted cloud ledger.');
 const key=await deriveKey(passphrase,userId,unb64(envelope.salt),cryptoApi);
 let plain;
 try{plain=await cryptoApi.subtle.decrypt({name:'AES-GCM',iv:unb64(envelope.iv)},key,unb64(envelope.ciphertext));}
 catch(_){throw new Error('Cloud encryption passphrase is incorrect or the encrypted ledger is damaged.');}
 let data;try{data=JSON.parse(dec.decode(plain));}catch(_){throw new Error('Decrypted cloud ledger is not valid JSON.');}
 if(!data||typeof data!=='object'||Array.isArray(data)||!Array.isArray(data.accounts)||!Array.isArray(data.transactions))throw new Error('Decrypted cloud ledger failed structural validation.');
 return data;
}
function createClient({url=CONFIG.url,publishableKey=CONFIG.publishableKey,fetchImpl=root.fetch}={}){
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url))throw new Error('Invalid Supabase project URL.');
 if(typeof publishableKey!=='string'||!publishableKey.startsWith('sb_publishable_'))throw new Error('A Supabase publishable key is required.');
 if(typeof fetchImpl!=='function')throw new Error('Fetch is unavailable.');
 let session=null;
 async function requestOnce(path,{method='GET',body,token}={}){
  const response=await fetchImpl(url+path,{method,headers:{apikey:publishableKey,Authorization:'Bearer '+(token||publishableKey),'Content-Type':'application/json',...(method==='POST'?{Prefer:'return=representation'}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  let payload=null;try{payload=await response.json();}catch(_){}
  return {response,payload};
 }
 async function request(path,options={}){
  let result=await requestOnce(path,{...options,token:options.token||(session&&session.access_token)});
  if(result.response.status===401&&session&&session.refresh_token&&!path.startsWith('/auth/v1/token?grant_type=refresh_token')){
   const refreshed=await requestOnce('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
   if(refreshed.response.ok&&refreshed.payload&&refreshed.payload.access_token){
    session={access_token:refreshed.payload.access_token,refresh_token:refreshed.payload.refresh_token||session.refresh_token,user:refreshed.payload.user||session.user};
    result=await requestOnce(path,{...options,token:session.access_token});
   }else{session=null;throw new Error('Your cloud session expired. Sign in again to continue.');}
  }
  if(!result.response.ok){const p=result.payload,msg=p&&(p.msg||p.message||p.error_description||p.error);throw new Error(String(msg||('Supabase request failed ('+result.response.status+')')).slice(0,300));}
  return result.payload;
 }
 async function auth(path,email,password){
  const result=await request('/auth/v1/'+path,{method:'POST',body:{email:String(email||'').trim().toLowerCase(),password}});
  if(!result||!result.user)throw new Error('Supabase did not return a user.');
  if(!result.access_token)return {user:result.user,requiresEmailConfirmation:true};
  session={access_token:result.access_token,refresh_token:result.refresh_token,user:result.user};
  return {user:result.user,requiresEmailConfirmation:false};
 }
 return Object.freeze({
  signUp:(email,password)=>auth('signup',email,password),
  signIn:(email,password)=>auth('token?grant_type=password',email,password),
  signOut:async()=>{if(session)try{await request('/auth/v1/logout',{method:'POST',token:session.access_token});}finally{session=null;}},
  getUser:()=>session&&session.user,
  pull:async()=>{
   if(!session)throw new Error('Sign in to Supabase first.');
   const rows=await request('/rest/v1/'+TABLE+'?select=user_id,encrypted_payload,revision,updated_at&limit=1',{token:session.access_token});
   return rows&&rows[0]?{payload:rows[0].encrypted_payload,revision:Number(rows[0].revision),updatedAt:rows[0].updated_at}:null;
  },
  push:async(payload,expectedRevision)=>{
   if(!session)throw new Error('Sign in to Supabase first.');
   if(!payload||payload.format!=='cedi-ledger-cloud-v2')throw new Error('Refusing to upload an unencrypted ledger payload.');
   const rows=await request('/rest/v1/rpc/cedi_save_my_ledger',{method:'POST',token:session.access_token,body:{p_encrypted_payload:payload,p_expected_revision:Number(expectedRevision)}});
   if(!Array.isArray(rows)||!rows[0]||!Number.isFinite(Number(rows[0].revision)))throw new Error('Supabase did not confirm the saved revision.');
   return {revision:Number(rows[0].revision),updatedAt:rows[0].updated_at};
  }
 });
}
root.CediCloudSync=Object.freeze({createClient,encryptLedger,decryptLedger,deriveKey});
if(typeof module!=='undefined'&&module.exports)module.exports=root.CediCloudSync;
})(typeof globalThis!=='undefined'?globalThis:this);
