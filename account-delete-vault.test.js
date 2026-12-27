'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
function section(startMarker,endMarker){
  const start=html.indexOf(startMarker),end=html.indexOf(endMarker,start);
  assert.ok(start>=0&&end>start,'Expected source section: '+startMarker);
  return html.slice(start,end);
}
const deletion=section('async function deleteLedgerMirror(storageKey){','async function readLedgerMirror(){');
assert.match(deletion,/transaction\(IDB_STORE,'readwrite'\)/,'account recovery copy must be deleted in a read/write transaction');
assert.match(deletion,/objectStore\(IDB_STORE\)\.delete\(storageKey\)/,'deletion must target the exact account storage key');
assert.match(deletion,/transaction\(IDB_STORE,'readonly'\)/,'deletion must be independently verified');
assert.match(deletion,/if\(remaining!==undefined\)throw/,'a surviving recovery copy must fail verification');
const account=section('function openDeleteAccount(){','// Sanitize & ensure schema integrity');
assert.ok(account.includes('await vaultWriteQueue'),'account deletion must wait for pending saves');
assert.ok(account.includes('await deleteLedgerMirror(storageKey)'),'account deletion must remove and verify the IndexedDB recovery copy');
assert.ok(account.indexOf('await deleteLedgerMirror(storageKey)')<account.indexOf("localStorage.removeItem(key)"),'primary local data must not be removed before the recovery copy is verified deleted');
assert.ok(account.includes("if(localStorage.getItem(storageKey)!==null)throw"),'primary ledger deletion must be verified');
assert.ok(account.includes("getAccountsList().some(a=>a.id===accountToDelete.id)"),'account profile deletion must be verified');
assert.ok(account.includes('catch(error)'),'storage/authentication failures must be surfaced without claiming success');
assert.ok(account.includes('localSnapshot=accountKeys.map'),'all affected local keys must be snapshotted before destructive changes');
assert.ok(account.includes('recoverySnapshot=await readLedgerMirror()'),'the recovery copy must be snapshotted before deletion');
assert.ok(account.includes('await mirrorToIndexedDB(recoverySnapshot)'),'a partial deletion failure must restore the recovery copy');
assert.ok(account.includes('saveAccountsList(accountsSnapshot)'),'a partial deletion failure must restore the account profile list');
assert.ok(account.includes('copies previously downloaded or stored on another device'),'deletion scope must disclose that external copies cannot be deleted');
console.log('Account deletion safety tests passed: queued writes, exact IndexedDB removal, secondary verification, ordered primary deletion, profile verification and failure reporting.');
