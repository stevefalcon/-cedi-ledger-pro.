'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const engine=require('./statement-import-engine');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
function slice(a,b,label){
  const start=html.indexOf(a),end=html.indexOf(b,start);
  assert.ok(start>=0&&end>start,label+' must exist');
  return html.slice(start,end);
}
const identity=slice('function isMomoLedgerTransaction(t){','function isLoanLedgerCategory(category){','MoMo identity');
const loan=slice('function isLoanLedgerCategory(category){','function normalizeMomoLedgerTransaction(t){','loan category');
const normalizer=slice('function normalizeMomoLedgerTransaction(t){','function openTxQuickFilter','MoMo normalizer');
const migration=slice('function resolveMomoMigrationCounterparty(tx){','function normalize(){','MoMo category v2 migration');
const db={migrations:{momoCategoryIsolationV1:true},transactions:[
 {id:'trade-in',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',category:'Airtime',suggestedCategory:'Airtime',amount:500,sourceCounterparty:'Internal KWABENA',txId:'TRADE-1',statementRaw:'04-Nov-2026 12:45:29 PM 65077476 0 TRANSFER 500 0 0 0 500 233547003347 60188049 93066068099 Tradelive Internal'},
 {id:'ic-out',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Savings / investments',amount:2000,sourceCounterparty:'ICLiquidityFund',txId:'IC-1',statementRaw:'07-Nov-2026 04:41:19 PM 60188049 233547003347 DEBIT 2000 0 0 2568.35 568.35 0 65077476 93318489742 ICLiquidityFund ICS3.sp'},
 {id:'mojo',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Unclassified — review',amount:20,sourceCounterparty:'MojoPay',txId:'MOJO-1',statementRaw:'01-Nov-2026 01:09:09 PM 60188049 233547003347 DEBIT 20 0 0 605.86 585.86 233598349348 MojoPay 77698654 92837855206 KWICBOX'},
 {id:'unknown-in',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',category:'Unclassified — review',amount:25,sourceCounterparty:'Yaw Mensah',txId:'YAW-1',statementRaw:'01-Nov-2026 09:00:00 AM 60000001 YAW MENSAH 233244000000 TRANSFER 25 0 0 0 25 233547003347 60188049 99999999999'},
 {id:'nancy',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Unclassified — review',amount:10,sourceCounterparty:'Internal SAAH',txId:'NANCY-1',statementRaw:'01-Nov-2026 07:49:11 PM 60188049 233547003347 TRANSFER 10 0 0 121.26 111.26 233554446773 51240438 88888888888 Internal'},
 {id:'manual-family',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Family',amount:15,sourceCounterparty:'Priscilla Asase',txId:'FAMILY-1'},
 {id:'cashout',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'CASH_OUT',sourceDirection:'out',type:'Expense',category:'Cash withdrawal',amount:30,sourceCounterparty:'Joshua Badabo',txId:'CASH-1'}
]};
const win={PocketFinanceStatementEngine:engine};
const migrate=new Function('db','window',identity+loan+normalizer+migration+';return migrateLegacyMomoCategoriesV2;')(db,win);
const before=db.transactions.map(x=>({id:x.id,amount:x.amount,txId:x.txId}));
assert.equal(migrate(),true,'first V2 migration must run');
assert.equal(db.migrations.momoCategoryIsolationV2,true);
assert.equal(db.transactions.length,7,'migration must not create or delete transactions');
assert.equal(db.transactions.find(x=>x.id==='trade-in').category,'Savings and investment','TradeLive incoming transfers use the user-confirmed savings and investment label in the MoMo register');
assert.equal(db.transactions.find(x=>x.id==='trade-in').sourceCounterparty,'TradeLive','the source account mapping must repair the displayed counterparty');
assert.equal(db.transactions.find(x=>x.id==='ic-out').category,'Savings and investment','IC Liquidity movements use the user-confirmed savings and investment label in the MoMo register');
assert.equal(db.transactions.find(x=>x.id==='mojo').category,'Data bundles','MojoPay follows the user-confirmed data bundles mapping');
assert.equal(db.transactions.find(x=>x.id==='unknown-in').category,'Yaw Mensah','ordinary incoming transfers retain the actual sender name in the MoMo register, not personal income');
assert.equal(db.transactions.find(x=>x.id==='nancy').category,'Nancy Nyanewah','known sender/recipient must use the individual counterparty label, not Family');
assert.equal(db.transactions.find(x=>x.id==='nancy').sourceCounterparty,'NANCY NYAMEWAH','legacy internal memo must resolve from the recipient account number');
assert.equal(db.transactions.find(x=>x.id==='manual-family').category,'Family','manual categories outside the repair set must remain untouched');
assert.equal(db.transactions.find(x=>x.id==='cashout').category,'Cash withdrawal','already-correct cash classifications must remain untouched');
assert.deepEqual(db.transactions.map(x=>({id:x.id,amount:x.amount,txId:x.txId})),before,'migration must preserve amounts, row identities and transaction IDs');
const snapshot=JSON.stringify(db);
assert.equal(migrate(),false,'V2 migration must be idempotent');
assert.equal(JSON.stringify(db),snapshot,'repeat startup must not alter the ledger again');
console.log('MoMo category V2 migration tests passed.');
