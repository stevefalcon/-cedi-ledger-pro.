'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const engine=require('./statement-import-engine');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');

function sliceFunction(startMarker,endMarker,label){
  const start=html.indexOf(startMarker);
  const end=html.indexOf(endMarker,start);
  assert.ok(start>=0&&end>start,label+' must exist');
  return html.slice(start,end);
}
const momoIdentity=sliceFunction('function isMomoLedgerTransaction(t){','function isLoanLedgerCategory(category){','MoMo identity helper');
const loanCategory=sliceFunction('function isLoanLedgerCategory(category){','function normalizeMomoLedgerTransaction(t){','loan category helper');
const momoNormalize=sliceFunction('function normalizeMomoLedgerTransaction(t){','function openTxQuickFilter','MoMo normalizer');
const momoClassifier=sliceFunction('function momoCategory(type,inc,t,merchantName){','function resortTransactions','MoMo classifier');
const migration=sliceFunction('function migrateLegacyMomoCategoriesV1(){','function normalize(){','MoMo category migration');

const db={
  accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'},{id:'bank',name:'Bank',ws:'personal'}],
  transactions:[
    {id:'blue',account:'momo',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Forex trading',description:'Transfer to The Blue Penguin Company Limited',sourceCounterparty:'Blue Penguin Company Limited',amount:50},
    {id:'ic',account:'momo',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Savings / investments',description:'Transfer to IC Liquidity Fund',sourceCounterparty:'IC Liquidity Fund',amount:100},
    {id:'incoming',account:'momo',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',category:'Unclassified — review',description:'Money received from Yaw Mensah',sourceCounterparty:'Yaw Mensah',amount:25},
    {id:'debit',account:'momo',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Unclassified — review',description:'Unrecognised wallet debit',sourceCounterparty:'Unknown',amount:8},
    {id:'manual',account:'momo',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Family',description:'Transfer to Nancy Nyanewah',sourceCounterparty:'Nancy Nyanewah',amount:10},
    {id:'bank-row',account:'bank',sourceEngine:'Bank statement',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Unclassified — review',description:'Bank payment to Yaw',amount:12}
  ],
  migrations:{}
};
const windowStub={PocketFinanceStatementEngine:engine};
const migrate=new Function('db','window','smartCategory','mobileTopupCategory',
  momoIdentity+loanCategory+momoNormalize+momoClassifier+migration+';return migrateLegacyMomoCategoriesV1;'
)(db,windowStub,()=> 'Other',()=> '');
assert.equal(migrate(),true,'first startup should migrate legacy MoMo categories');
assert.equal(db.migrations.momoCategoryIsolationV1,true);
assert.equal(db.migrations.momoCategoryIsolationV1Changed,4);
assert.equal(db.transactions.length,6,'category migration must not add or delete transactions');
assert.equal(db.transactions.find(x=>x.id==='blue').category,'Forex','Forex-context counterparty is labelled Forex inside the MoMo register');
assert.equal(db.transactions.find(x=>x.id==='blue').transactionContext,'Forex','Forex must be retained as context, not as a separate ledger');
assert.equal(db.transactions.find(x=>x.id==='ic').category,'Savings and investment','IC Liquidity uses the user-confirmed category inside the MoMo register');
assert.equal(db.transactions.find(x=>x.id==='incoming').category,'Yaw Mensah','ordinary incoming transfer retains the actual sender name inside the MoMo register, not personal income');
assert.equal(db.transactions.find(x=>x.id==='debit').category,'Other MoMo debit','unknown debit must be retained with a neutral MoMo category');
assert.equal(db.transactions.find(x=>x.id==='manual').category,'Family','user-confirmed MoMo categories must not be overwritten');
assert.equal(db.transactions.find(x=>x.id==='bank-row').category,'Unclassified — review','non-MoMo transactions must not be changed');
const snapshot=JSON.stringify(db);
assert.equal(migrate(),false,'migration must be idempotent');
assert.equal(JSON.stringify(db),snapshot,'repeat startup must not alter the ledger again');

const emptyDb={accounts:[],transactions:[],migrations:{}};
const migrateEmpty=new Function('db','window','smartCategory','mobileTopupCategory',
  momoIdentity+loanCategory+momoNormalize+momoClassifier+migration+';return migrateLegacyMomoCategoriesV1;'
)(emptyDb,windowStub,()=> 'Other',()=> '');
assert.equal(migrateEmpty(),true,'first run must persist the migration marker even when no legacy rows exist');
assert.equal(migrateEmpty(),false,'empty-ledger migration marker must make subsequent starts idempotent');

console.log('MoMo category migration tests passed: legacy unclassified and cross-ledger categories are normalized without changing amounts, rows or manual categories.');
