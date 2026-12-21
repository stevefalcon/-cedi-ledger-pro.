'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=html.indexOf('async function deriveLocalVaultKey(');
const end=html.indexOf('\nfunction showVaultUnlock',start);
assert.ok(start>=0&&end>start,'active vault crypto functions must remain present in the application');
const source=html.slice(start,end)+'\nglobalThis.__vaultFns={deriveLocalVaultKey,makeLocalVaultEnvelope,decryptLocalVaultEnvelope};';
const context={
  crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,Date,
  btoa:value=>Buffer.from(value,'binary').toString('base64'),
  atob:value=>Buffer.from(value,'base64').toString('binary'),
  bytesToB64:buf=>Buffer.from(buf).toString('base64'),
  b64ToBytes:value=>Uint8Array.from(Buffer.from(value,'base64')),
  activeVaultKey:null,activeVaultSalt:null,activeVaultIterations:310000
};
vm.runInNewContext(source,context);
const {deriveLocalVaultKey,makeLocalVaultEnvelope,decryptLocalVaultEnvelope}=context.__vaultFns;
(async()=>{
  const password='correct horse battery staple';
  const salt=webcrypto.getRandomValues(new Uint8Array(16));
  const key=await deriveLocalVaultKey(password,salt,310000);
  const ledger={accounts:[{id:'wallet-1',name:'MTN MoMo'}],transactions:[{id:'tx-1',type:'Expense',amount:10}],business:{palm:{},coconut:{}}};
  const envelope=await makeLocalVaultEnvelope(JSON.stringify(ledger),key,salt,310000);
  const opened=await decryptLocalVaultEnvelope(envelope,password);
  assert.deepEqual(JSON.parse(JSON.stringify(opened.data)),ledger,'valid encrypted ledger must round-trip unchanged');
  await assert.rejects(()=>decryptLocalVaultEnvelope(envelope,'incorrect password'),'wrong passphrase must not decrypt');
  const badIv={...envelope,iv:'AA=='};
  await assert.rejects(()=>decryptLocalVaultEnvelope(badIv,password),/malformed/,'short IV must be rejected before decryption');
  const badSalt={...envelope,salt:'AA=='};
  await assert.rejects(()=>decryptLocalVaultEnvelope(badSalt,password),/malformed/,'short salt must be rejected before key derivation');
  const tampered={...envelope,ciphertext:envelope.ciphertext.slice(0,-4)+'AAAA'};
  await assert.rejects(()=>decryptLocalVaultEnvelope(tampered,password),'tampered ciphertext must fail authentication');
  const invalidPayload=await makeLocalVaultEnvelope(JSON.stringify({accounts:[],transactions:'not-an-array'}),key,salt,310000);
  await assert.rejects(()=>decryptLocalVaultEnvelope(invalidPayload,password),/valid account and transaction structure/,'authenticated but structurally invalid payload must not be accepted');
  console.log('Encrypted vault round-trip, passphrase rejection, envelope validation and payload validation passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
