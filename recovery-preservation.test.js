'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=html.indexOf('async function recoverLedgerMirror(){');
const end=html.indexOf('\nfunction audit(',start);
assert.ok(start>=0&&end>start,'recovery function must remain present');
const source=html.slice(start,end)+'\nglobalThis.__recover=recoverLedgerMirror;';
async function run({saved,readError}={}){
  const calls={persist:0,render:0,normalize:0,ensure:0,notices:[],warnings:0};
  const context={
    window:{__cediNeedsVaultRecovery:true},
    db:{accounts:[{id:'existing'}],transactions:[{id:'existing-tx'}]},
    readLedgerMirror:async()=>{if(readError)throw readError;return saved;},
    isEncryptedVaultRecord:value=>{try{return JSON.parse(value)?.format==='cedi-ledger-encrypted-vault';}catch{return false;}},
    normalize(){calls.normalize++;},ensureNests(){calls.ensure++;},persist(){calls.persist++;},render(){calls.render++;},
    notify(message){calls.notices.push(message);},console:{warn(){calls.warnings++;}}
  };
  vm.runInNewContext(source,context);
  const result=await context.__recover();
  return {result,context,calls};
}
(async()=>{
  let out=await run({readError:new Error('IndexedDB temporarily unavailable')});
  assert.equal(out.result,false);
  assert.equal(out.context.window.__cediNeedsVaultRecovery,true);
  assert.equal(out.calls.persist,0,'read failure must not overwrite recovery data');
  assert.equal(out.calls.render,0);

  out=await run({saved:undefined});
  assert.equal(out.result,false);
  assert.equal(out.context.window.__cediNeedsVaultRecovery,true);
  assert.equal(out.calls.persist,0,'missing mirror must not write an empty ledger');

  out=await run({saved:JSON.stringify({format:'cedi-ledger-encrypted-vault'})});
  assert.equal(out.result,false);
  assert.equal(out.context.window.__cediNeedsVaultRecovery,true);
  assert.equal(out.calls.persist,0);

  out=await run({saved:'not-json'});
  assert.equal(out.result,false);
  assert.equal(out.context.window.__cediNeedsVaultRecovery,true);
  assert.equal(out.calls.persist,0);

  const ledger={accounts:[{id:'wallet'}],transactions:[{id:'tx-1',amount:25}]};
  out=await run({saved:JSON.stringify(ledger)});
  assert.equal(out.result,true);
  assert.equal(out.context.window.__cediNeedsVaultRecovery,false);
  assert.deepEqual(JSON.parse(JSON.stringify(out.context.db)),ledger);
  assert.equal(out.calls.persist,1);
  assert.equal(out.calls.render,1);
  console.log('Recovery failure preservation, encrypted/missing/corrupt mirror handling, and valid restore passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
