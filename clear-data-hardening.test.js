'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');

function section(startMarker,endMarker){
  const start=html.indexOf(startMarker);
  const end=html.indexOf(endMarker,start);
  assert.ok(start>=0&&end>start,'Expected source section: '+startMarker);
  return html.slice(start,end);
}

const settings=section('function settings(v){','function ledgerContentSignature(data){');
for(const scope of ['personal','business','investments','savings']){
  assert.ok(settings.includes("clearDataScope('"+scope+"')"),'Settings must expose '+scope+' permanent clear');
}
assert.ok(settings.includes("onclick=\"clearAll()\""),'Settings must expose full financial reset');

const scoped=section('function clearDataScope(scope){','function clearAll(){');
assert.ok(scoped.indexOf('backup();')<scoped.indexOf('(async()=>{'),'Scoped backup download must start synchronously before yielding to asynchronous storage work');
assert.ok(scoped.includes('A JSON recovery backup will be downloaded before deletion'),'Scoped-clear confirmation must accurately disclose the recovery backup');
assert.ok(scoped.includes('try{backup();}catch(error){'),'Scoped deletion must stop if the recovery download cannot be initiated');
assert.ok(scoped.includes('No records were deleted.'),'Scoped backup failure must explicitly confirm that no deletion occurred');
assert.ok(scoped.includes("business records will remain")||scoped.includes("business records, savings and investments will remain"),'MTN MoMo clear scope must disclose that business records are preserved');


assert.ok(scoped.includes('confirmScopedFinancialClear'),'Scoped deletion requires explicit confirmation');
assert.ok(scoped.includes('vaultEncryptionEnabled&&!activeVaultKey'),'Encrypted ledger must be unlocked before deletion');
assert.ok(scoped.includes("['closeModal','cancelModal']"),'Scoped deletion must prevent dismissal while storage verification is running');
assert.ok(scoped.includes('await vaultWriteQueue'),'Scoped deletion must wait for pending storage writes');
assert.ok(scoped.includes('readLedgerMirror()'),'Scoped deletion must verify the recovery copy');
assert.ok(scoped.includes('ledgerContentSignature(primary)!==ledgerContentSignature(db)')||scoped.includes('!same(primary,db)||!same(secondary,db)'),'Scoped deletion must compare persisted data with the in-memory ledger');
assert.ok(scoped.includes('db=previous'),'Scoped deletion must restore the prior ledger when verification fails');

const backupSection=section('function backup(){','function openEncryptedBackupExport(){');
assert.ok(backupSection.includes('Manual backup download initiated'),'Backup audit metadata must describe initiation, not claim the browser completed the download');
assert.ok(backupSection.includes('JSON backup download started. Check your Downloads folder.'),'Backup confirmation must instruct the user to verify the file');
assert.ok(!backupSection.includes('JSON backup downloaded!'),'Backup UI must not claim an unverified download completed');
const full=section('function clearAll(){','/* Build a 12-month operational trend');
assert.ok(full.indexOf('backup();')<full.indexOf('(async()=>{'),'Full backup download must start synchronously before yielding to asynchronous storage work');
assert.ok(full.includes('try{backup();}catch(error){'),'Full reset must stop if the recovery download cannot be initiated');
assert.ok(full.includes('No records were deleted.'),'Full-reset backup failure must explicitly confirm that no deletion occurred');
assert.ok(full.includes('A JSON recovery backup will be downloaded before deletion'),'Full-clear confirmation must accurately disclose the recovery backup');
assert.ok(full.includes('recovery backup download was initiated before deletion'),'Full-clear completion message must accurately describe the backup action');
assert.ok(!full.includes('No backup was created.'),'Full-clear completion must not contradict the pre-deletion recovery backup');


for(const key of ['investmentTxs','investmentTrades','excludedRecords','importHistory','auditTrail','businessMonthlyReviews','businessTaxSettings','recurringPlans','notifications','nests','migrations']){
  assert.ok(full.includes('fresh.'+key),'Full reset must explicitly clear '+key);
}
assert.ok(full.includes('stagedTextRecords=[]')&&full.includes('stagedExcludedRecords=[]'),'Full reset must discard pending import preview rows');
assert.ok(full.includes("['bulkText','extractedText','csvPreview','textPreview','universalFile']"),'Full reset must clear visible import inputs');
assert.ok(full.includes('isEmpty(localData)||!isEmpty(mirrorData)'),'Full reset must verify both persisted copies are empty');
assert.ok(full.includes('db=previous'),'Full reset must restore the prior in-memory ledger when verification fails');
assert.ok(full.includes('resetCloseButtons.forEach(button=>button.disabled=true)'),'Full reset must prevent closing while deletion is running');

console.log('Permanent-clear hardening tests passed: scoped controls, confirmation, encrypted unlock, write serialization, dual-copy verification, rollback, auxiliary ledgers and staged-import cleanup.');
