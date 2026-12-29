'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function migrateLegacyMomoSourceAccountsV1()');
const end=html.indexOf('\nfunction normalize()',start);
assert.ok(start>=0&&end>start,'the legacy MoMo source-wallet migration must be present');
assert.match(html,/return legacyMomoSourceAccountsChanged\\|\\|legacyMomoInvestmentLinksChanged/,'normalize must persist the source-wallet migration when it repairs saved rows');
const db={migrations:{},transactions:[
  {id:'out-1',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',txId:'93072214909',amount:30,statementRaw:'04-Nov-2026 02:13:21PM | 60188049 | 233547003347 | DEBIT | 30 | 0 | 0 | 355.00 | 324.53 | 233597201824 | JOSHUA BADABO | 67912231 | 93072214909 | NationalId--'},
  {id:'in-1',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',txId:'93066068099',amount:355,statementRaw:'04-Nov-2026 12:45:29PM | 65077476 | STEPHEN KWABENA SAAH 233547003347 | TRANSFER | 355 | 0 | 0 | 0.00 | 355.00 | 233547003347 | STEPHEN KWABENA SAAH | 60188049 | 93066068099 Tradelive | Internal'},
  {id:'fee-1',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSACTION_FEE',sourceDirection:'out',type:'Expense',txId:'93072214909-FEE',amount:1.5,statementRaw:''},
  {id:'uncertain',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',txId:'unknown-1',amount:12,statementRaw:'unparseable source row'},
  {id:'existing',sourceEngine:'MTN MoMo',sourceTransactionType:'CASH_IN',sourceDirection:'in',type:'Income',txId:'existing-1',amount:5,sourceAccountNumber:'60188049',statementRaw:''}
]};
const context={db,isMomoLedgerTransaction:tx=>tx?.sourceEngine==='MTN MoMo'};
vm.runInNewContext(html.slice(start,end)+'\nglobalThis.runMigration=migrateLegacyMomoSourceAccountsV1;',context);
const beforeCount=db.transactions.length;
const beforeAmounts=db.transactions.map(tx=>tx.amount);
assert.equal(context.runMigration(),true,'the migration should backfill recoverable legacy source-wallet IDs');
assert.equal(db.transactions.length,beforeCount,'migration must not add or remove ledger transactions');
assert.deepEqual(db.transactions.map(tx=>tx.sourceAccountNumber||''),['60188049','60188049','60188049','','60188049'],'outgoing rows use FROM-ACCT, incoming rows use TO-ACCT, and fees inherit only their exact parent wallet');
assert.deepEqual(db.transactions.map(tx=>tx.amount),beforeAmounts,'migration must not change financial amounts');
assert.equal(db.migrations.momoSourceAccountsV1Changed,3,'only three confidently recoverable missing wallet IDs should be filled');
assert.equal(context.runMigration(),false,'the migration must be idempotent');
assert.equal(db.migrations.momoSourceAccountsV1Changed,3,'a second run must not alter the migration audit count');
console.log('MoMo legacy source-wallet migration tests passed.');
