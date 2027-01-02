'use strict';
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
global.crypto=webcrypto;
global.btoa=s=>Buffer.from(s,'binary').toString('base64');
global.atob=s=>Buffer.from(s,'base64').toString('binary');
const cloud=require('./cloud-sync.js');
const sample={accounts:[{id:'momo',name:'MTN MoMo'}],transactions:[{id:'t1',amount:12.5}],business:{palm:{sales:[]}}};
(async()=>{
 const encrypted=await cloud.encryptLedger(sample,'a-long-private-cloud-passphrase','user-123');
 assert.equal(encrypted.format,'cedi-ledger-cloud-v2');\n assert.equal(typeof encrypted.salt,'string');
 assert.equal(JSON.stringify(encrypted).includes('12.5'),false,'plaintext amount must not be present in ciphertext envelope');
 assert.deepEqual(await cloud.decryptLedger(encrypted,'a-long-private-cloud-passphrase','user-123'),sample);
 await assert.rejects(()=>cloud.decryptLedger(encrypted,'wrong-passphrase-123','user-123'),/incorrect|damaged/i);
 await assert.rejects(()=>cloud.decryptLedger(encrypted,'a-long-private-cloud-passphrase','other-user'),/incorrect|damaged/i);
 await assert.rejects(()=>cloud.decryptLedger({format:'plain',accounts:[],transactions:[]},'a-long-private-cloud-passphrase','user-123'),/Unsupported/);
 const calls=[];
 const fakeFetch=async(url,options)=>{
  calls.push({url,options});
  if(url.includes('/auth/v1/token?grant_type=password'))return {ok:true,json:async()=>({access_token:'test-access',refresh_token:'test-refresh',user:{id:'user-123',email:'owner@example.com'}})};
  if(url.includes('/rest/v1/rpc/cedi_save_my_ledger'))return {ok:true,json:async()=>[{revision:2,updated_at:'2027-01-02T00:00:00Z'}]};
  if(url.includes('/rest/v1/cedi_user_ledgers'))return {ok:true,json:async()=>[{user_id:'user-123',encrypted_payload:encrypted,revision:1,updated_at:'2027-01-01T00:00:00Z'}]};
  if(url.includes('/auth/v1/logout'))return {ok:true,json:async()=>({})};
  throw new Error('Unexpected URL '+url);
 };
 const client=cloud.createClient({url:'https://example.supabase.co',publishableKey:'sb_publishable_test',fetchImpl:fakeFetch});
 await client.signIn('owner@example.com','correct horse battery');
 assert.equal(client.getUser().id,'user-123');
 const remote=await client.pull();assert.equal(remote.revision,1);
 const saved=await client.push(encrypted,1);assert.equal(saved.revision,2);
 assert.equal(calls.at(-1).options.headers.Authorization,'Bearer test-access');
 assert.equal(JSON.parse(calls.at(-1).options.body).p_expected_revision,1);
 await assert.rejects(()=>client.push(sample,2),/unencrypted/i);
 await client.signOut();assert.equal(client.getUser(),null);
 await assert.rejects(()=>client.pull(),/Sign in/);
 let refreshCalls=0,protectedCalls=0;
 const refreshFetch=async(url,options)=>{
  if(url.includes('/auth/v1/token?grant_type=password'))return {ok:true,status:200,json:async()=>({access_token:'expired-access',refresh_token:'refresh-1',user:{id:'user-123'}})};
  if(url.includes('/rest/v1/cedi_user_ledgers')){
   protectedCalls++;
   if(protectedCalls===1)return {ok:false,status:401,json:async()=>({message:'JWT expired'})};
   assert.equal(options.headers.Authorization,'Bearer fresh-access');
   return {ok:true,status:200,json:async()=>[]};
  }
  if(url.includes('/auth/v1/token?grant_type=refresh_token')){
   refreshCalls++;assert.equal(JSON.parse(options.body).refresh_token,'refresh-1');
   return {ok:true,status:200,json:async()=>({access_token:'fresh-access',refresh_token:'refresh-2',user:{id:'user-123'}})};
  }
  throw new Error('Unexpected refresh URL '+url);
 };
 const refreshClient=cloud.createClient({url:'https://example.supabase.co',publishableKey:'sb_publishable_test',fetchImpl:refreshFetch});
 await refreshClient.signIn('owner@example.com','correct horse battery');
 assert.equal(await refreshClient.pull(),null);
 assert.equal(refreshCalls,1);assert.equal(protectedCalls,2);
 let signupClient=cloud.createClient({url:'https://example.supabase.co',publishableKey:'sb_publishable_test',fetchImpl:async()=>({ok:true,status:200,json:async()=>({user:{id:'pending-user'},access_token:null})})});
 const signup=await signupClient.signUp('new@example.com','correct horse battery');
 assert.equal(signup.requiresEmailConfirmation,true);assert.equal(signupClient.getUser(),null);
 await assert.rejects(async()=>cloud.createClient({url:'http://example.supabase.co',publishableKey:'sb_publishable_test'}),/URL/);
 console.log('cloud-sync tests passed: encrypted round-trip, wrong-key rejection, user-bound key, auth, pull, optimistic push, plaintext upload rejection, sign-out, token refresh, email-confirmation signup.');
})().catch(e=>{console.error(e);process.exitCode=1;});
