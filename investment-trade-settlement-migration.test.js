'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const engine=require('./statement-import-engine');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function migrateLegacyInvestmentTradeSettlementV1()');
const end=html.indexOf('\nfunction normalize()',start);
assert.ok(start>=0&&end>start,'legacy trade settlement migration must be present');
assert.match(html,/return legacyTradeSettlementChanged\|\|legacyMomoSourceAccountsChanged/,'normalize must persist legacy settlement corrections');
const db={migrations:{},investmentTrades:[
  {id:'buy-cash-only',side:'Buy',quantity:2,unitPrice:5.72,fees:0.30,status:'Fully Settled',settledQty:2,settledCash:11.74,notes:'Bought 2 GOIL at 5.72; cash debited GH₵11.74'},
  {id:'sell-cash-only',side:'Sell',quantity:38,unitPrice:6.51,fees:6.18,status:'Fully Settled',settledQty:38,settledCash:241.20,notes:'Sold 38 MTNGH at 6.51; cash credited GH₵241.20'},
  {id:'share-only',side:'Buy',quantity:3,unitPrice:1.67,fees:0.13,status:'Fully Settled',settledQty:3,settledCash:0,notes:'3 KASA shares credited'},
  {id:'both-confirmed',side:'Buy',quantity:1,unitPrice:5,fees:0.14,status:'Fully Settled',settledQty:1,settledCash:5.14,notes:'1 share credited; cash debited GH₵5.14'},
  {id:'generic-settled',side:'Buy',quantity:1,unitPrice:5,fees:0.14,status:'Fully Settled',settledQty:1,settledCash:5.14,notes:'Bought 1 share at 5.00; execution completed'},
  {id:'legacy-empty-settlement',side:'Buy',quantity:1,unitPrice:5,fees:0.14,status:'Fully Settled',settledQty:0,settledCash:0,notes:'Trade executed'} ,
  {id:'already-unsettled',side:'Buy',quantity:1,unitPrice:5,fees:0.14,status:'Executed - Unsettled',settledQty:0,settledCash:0,notes:'Bought 1 share at 5.00'}
]};
const context={db,window:{PocketFinanceStatementEngine:engine}};
vm.runInNewContext(html.slice(start,end)+'\nglobalThis.runMigration=migrateLegacyInvestmentTradeSettlementV1;',context);
const beforeCount=db.investmentTrades.length;
const beforeCash=db.investmentTrades.map(t=>t.settledCash);
assert.equal(context.runMigration(),true,'one-time settlement evidence migration should run');
assert.equal(db.investmentTrades.length,beforeCount,'migration must not add or remove trades');
const byId=Object.fromEntries(db.investmentTrades.map(t=>[t.id,t]));
assert.equal(byId['buy-cash-only'].status,'Partially Settled');
assert.equal(byId['buy-cash-only'].settledQty,0);
assert.equal(byId['buy-cash-only'].settledCash,11.74);
assert.equal(byId['sell-cash-only'].status,'Partially Settled');
assert.equal(byId['sell-cash-only'].settledQty,0);
assert.equal(byId['sell-cash-only'].settledCash,241.20);
assert.equal(byId['share-only'].status,'Partially Settled');
assert.equal(byId['share-only'].settledQty,3);
assert.equal(byId['share-only'].settledCash,0);
assert.equal(byId['both-confirmed'].status,'Fully Settled','explicit confirmation of both shares and matching cash must remain fully settled');
assert.equal(byId['generic-settled'].status,'Executed - Unsettled','generic completed/settled wording without both settlement confirmations must not be treated as settled');
assert.equal(byId['generic-settled'].settledQty,0);
assert.equal(byId['generic-settled'].settledCash,0);
assert.equal(byId['already-unsettled'].status,'Executed - Unsettled');
assert.equal(byId['legacy-empty-settlement'].status,'Executed - Unsettled','a legacy full-settlement label without any settlement evidence must be reset to executed-unsettled');
assert.ok(byId['buy-cash-only'].settlementEvidenceReview,'previous settlement fields must be preserved in a review audit note');
assert.equal(byId['buy-cash-only'].settledCash,beforeCash[0],'confirmed buy cash must remain unchanged');
assert.equal(byId['sell-cash-only'].settledCash,beforeCash[1],'confirmed sale proceeds must remain unchanged');
assert.equal(byId['generic-settled'].settlementEvidenceReview.previousSettledCash,beforeCash[4],'unsupported legacy cash settlement must be preserved in the review audit note');
assert.equal(byId['generic-settled'].settledCash,0,'unverified legacy cash must not remain counted as settled');
assert.equal(db.migrations.tradeSettlementEvidenceV1Changed,5);
assert.equal(context.runMigration(),false,'migration must be idempotent');
console.log('Legacy trade settlement migration tests passed.');
