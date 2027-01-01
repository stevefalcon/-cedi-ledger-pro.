'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const engine=require('./statement-import-engine');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function normalizePalmOilCostCategory(value){');
const end=html.indexOf('\nfunction normalize(){',start);
assert.ok(start>=0&&end>start,'financial migrations must exist');
const db={
  migrations:{},
  transactions:[
    {id:'out',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',txId:'93072214909',amount:30,statementRaw:'04-Nov-2026 02:13:21PM | 60188049 | 233547003347 | DEBIT | 30 | 0 | 0 | 355.00 | 324.53 | 233597201824 | JOSHUA BADABO | 67912231 | 93072214909 | NationalId--'},
    {id:'in',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',txId:'93066068099',amount:355,statementRaw:'04-Nov-2026 12:45:29PM | 65077476 | STEPHEN KWABENA SAAH 233547003347 | TRANSFER | 355 | 0 | 0 | 0.00 | 355.00 | 233547003347 | STEPHEN KWABENA SAAH | 60188049 | 93066068099 Tradelive | Internal'},
    {id:'fee',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSACTION_FEE',sourceDirection:'out',type:'Expense',txId:'93072214909-FEE',amount:1.5,statementRaw:''},
    {id:'uncertain',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',txId:'unknown-1',amount:12,statementRaw:'unparseable source row'},
    {id:'nancy',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',txId:'nancy-1',category:'Family',description:'Transfer to Nancy Nyanewah',amount:5}
  ],
  business:{palm:{costs:[
    {id:'mill',category:'Milling',amount:30,paid:30},
    {id:'oil',category:'Oil making',amount:70,paid:70},
    {id:'labour',category:'Labour',amount:30,paid:30}
  ]}},
  investmentTrades:[
    {id:'cash-only',side:'Buy',quantity:2,unitPrice:5.72,fees:0.30,status:'Fully Settled',settledQty:2,settledCash:11.74,notes:'Bought 2 GOIL at 5.72; cash debited GH₵11.74'},
    {id:'shares-and-cash',side:'Buy',quantity:2,unitPrice:5.72,fees:0.30,status:'Fully Settled',settledQty:2,settledCash:11.74,notes:'2 GOIL shares credited; cash debited GH₵11.74'},
    {id:'generic',side:'Buy',quantity:1,unitPrice:5,fees:0.14,status:'Fully Settled',settledQty:1,settledCash:5.14,notes:'Trade executed'}
  ]
};
const context={
  db,
  window:{PocketFinanceStatementEngine:engine},
  isMomoLedgerTransaction:tx=>tx?.sourceEngine==='MTN MoMo',
  resolveMomoMigrationCounterparty:tx=>{
    const source=[tx.description,tx.notes,tx.sourceCounterparty,tx.merchant,tx.counterparty,tx.statementRaw].filter(Boolean).join(' ');
    if(/\bnancy nyanewah\b|\bnancy nyamewah\b/i.test(source))return 'Nancy Nyanewah';
    if(/\bpriscilla asase\b|\bpriscilla asare\b/i.test(source))return 'Priscilla Asase';
    return '';
  },
  normalizeMomoLedgerTransaction:tx=>tx
};
vm.runInNewContext(html.slice(start,end)+'\nglobalThis.runOil=migrateLegacyPalmOilCostCategoryV1;globalThis.runWallet=migrateLegacyMomoSourceAccountsV1;globalThis.runTrades=migrateLegacyInvestmentTradeSettlementV1;globalThis.runMomo=migrateLegacyMomoUserClassificationsV4;',context);
const beforeAmounts=db.transactions.map(x=>x.amount);
assert.equal(context.runOil(),true);
assert.deepEqual(db.business.palm.costs.map(x=>x.category),['Oil milling / making','Oil milling / making','Labour']);
assert.deepEqual(db.business.palm.costs.map(x=>x.amount),[30,70,30],'category migration must preserve cost amounts');
assert.equal(context.runOil(),false,'oil category migration must be idempotent');
assert.equal(context.runWallet(),true);
assert.deepEqual(db.transactions.map(x=>x.sourceAccountNumber||''),['60188049','60188049','60188049','',''],'wallet recovery must use the correct source side and attach fees only to the matching parent transaction');
assert.deepEqual(db.transactions.map(x=>x.amount),beforeAmounts,'wallet recovery must not change transaction amounts');
assert.equal(context.runWallet(),false,'wallet recovery must be idempotent');
assert.equal(context.runTrades(),true);
const trades=Object.fromEntries(db.investmentTrades.map(x=>[x.id,x]));
assert.equal(trades['cash-only'].status,'Partially Settled');
assert.equal(trades['cash-only'].settledQty,0);
assert.equal(trades['cash-only'].settledCash,11.74);
assert.equal(trades['shares-and-cash'].status,'Fully Settled');
assert.equal(trades.generic.status,'Executed - Unsettled');
assert.equal(trades.generic.settlementEvidenceReview.previousSettledCash,5.14,'unsupported legacy cash must be preserved in the audit note');
assert.equal(trades.generic.settledCash,0,'unsupported cash must no longer be counted as settled');
assert.equal(context.runTrades(),false,'trade settlement migration must be idempotent');
assert.equal(context.runMomo(),true);
assert.equal(db.transactions.find(x=>x.id==='nancy').category,'Nancy Nyanewah','named counterparties must not be grouped under Family');
assert.equal(context.runMomo(),false,'MoMo category migration must be idempotent');
assert.equal(engine.classifyMomo('TRANSFER','out','IC Liquidity Fund','IC Liquidity Fund'),'Savings and investment');
assert.equal(engine.classifyMomo('TRANSFER','in','Acces Pay dividend payment','Acces Pay'),'Income from (Dividend payment) from savings and investment');

const namedRows=[
  {id:'nancy-canonical',sourceEngine:'MTN MoMo',category:'Family',description:'Transfer to Nancy Nyanewah',amount:5},
  {id:'nancy-alias',sourceEngine:'MTN MoMo',category:'Family',description:'Transfer to Nancy Nyamewah',amount:6},
  {id:'priscilla-canonical',sourceEngine:'MTN MoMo',category:'Family',description:'Transfer to Priscilla Asase',amount:7},
  {id:'priscilla-alias',sourceEngine:'MTN MoMo',category:'Family',description:'Transfer to Priscilla Asare',amount:8},
  {id:'non-momo',sourceEngine:'Other',category:'Family',description:'Transfer to Nancy Nyanewah',amount:9},
  {id:'unrelated',sourceEngine:'MTN MoMo',category:'Family',description:'Transfer to another person',amount:10},
  {id:'preserve',sourceEngine:'MTN MoMo',category:'Food',description:'Transfer to Nancy Nyanewah',sourceCounterparty:'Existing source',counterparty:'Existing counterparty',amount:11}
];
db.transactions.push(...namedRows);
db.migrations.momoNamedCounterpartiesV4=true;
const namedContext=vm.createContext({db,isMomoLedgerTransaction:tx=>tx?.sourceEngine==='MTN MoMo',normalizeMomoLedgerTransaction:tx=>tx});
vm.runInContext(
  html.slice(html.indexOf('function migrateLegacyMomoNamedCounterpartiesV5(){'),html.indexOf('function migrateLegacyMotorPayDataBundlesV5(){'))+
  '\nglobalThis.runNamed=migrateLegacyMomoNamedCounterpartiesV5;',
  namedContext
);
assert.equal(namedContext.runNamed(),true,'V5 must run even if V4 is already marked complete');
const namedById=Object.fromEntries(db.transactions.map(tx=>[tx.id,tx]));
for(const [id,person] of [['nancy-canonical','Nancy Nyanewah'],['nancy-alias','Nancy Nyanewah'],['priscilla-canonical','Priscilla Asase'],['priscilla-alias','Priscilla Asase']]){
  assert.equal(namedById[id].category,person,id+' category');
  assert.equal(namedById[id].sourceCounterparty,person,id+' source counterparty');
  assert.equal(namedById[id].counterparty,person,id+' counterparty');
}
assert.equal(namedById['non-momo'].category,'Family','non-MoMo records must remain untouched');
assert.equal(namedById.unrelated.category,'Family','unrelated names must remain untouched');
assert.equal(namedById.preserve.category,'Food','specific user category must be preserved');
assert.equal(namedById.preserve.sourceCounterparty,'Existing source','existing source counterparty must be preserved');
assert.equal(namedById.preserve.counterparty,'Existing counterparty','existing counterparty must be preserved');
assert.deepEqual(namedRows.map(tx=>namedById[tx.id].amount),[5,6,7,8,9,10,11],'amounts must remain unchanged');
assert.equal(namedContext.runNamed(),false,'V5 must be idempotent');
assert.equal(db.migrations.momoNamedCounterpartiesV5Changed,4,'exactly four legacy Family rows should be corrected');

console.log('December financial migration regression tests passed.');
