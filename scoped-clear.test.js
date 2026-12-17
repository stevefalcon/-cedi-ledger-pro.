'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function applyScopedFinancialClear(scope){'),end=html.indexOf('function clearDataScope(scope){',start);
assert.ok(start>=0&&end>start,'scoped-clear helper must exist');
const source=html.slice(start,end);
function run(scope,initial){const db=JSON.parse(JSON.stringify(initial));const wsOf=a=>a.ws||(/business/i.test(a.name||'')?'business':'personal');const fingerprint=x=>{if(x.txId)return String(x.sourceEngine||'').trim()==='MTN MoMo'?'momo:'+String(x.sourceAccountNumber||'').trim()+'|'+String(x.txId).trim().toLowerCase():'tx:'+String(x.txId).trim().toLowerCase();const source=String(x.sourceEngine||x.src||'').trim().toLowerCase(),account=String(x.account||x.accountId||'').trim().toLowerCase(),raw=String(x.sourceText||x.statementRaw||'').trim().toLowerCase().replace(/\\s+/g,' ');return 'row:'+source+'|'+account+'|'+(raw||String(x.kind||''));};new Function('db','wsOf','importRecordFingerprint',source+';applyScopedFinancialClear('+JSON.stringify(scope)+');')(db,wsOf,fingerprint);return db;}
const base={
 accounts:[{id:'p1',name:'Personal MoMo',ws:'personal'},{id:'b1',name:'Business MoMo',ws:'business'}],
 transactions:[
  {id:'p',account:'p1'},{id:'b',account:'b1'},{id:'legacy-b',ws:'business'},{id:'legacy-p',ws:'personal'},{id:'orphan',account:'unknown'},{id:'personal-note-no-txid',account:'p1',sourceEngine:'statement',sourceText:'personal note'},
  {id:'invest-wallet',account:'p1',category:'Savings / investments'},
  {id:'tp-debit',account:'p1',xfer:'tp'},{id:'tp-credit',account:'b1',xfer:'tp'},
  {id:'tb-debit',account:'b1',xfer:'tb'},{id:'tb-credit',account:'p1',xfer:'tb'}
 ],
 transfers:[{id:'tp',from:'p1',to:'b1'},{id:'tb',from:'b1',to:'p1'}],
 business:{palm:{purchases:[{sourceEngine:'notebook',sourceText:'old business note'}],costs:[{}],production:[{}],sales:[{}],supplierAdvances:[{}],stockMovements:[{}]},coconut:{purchases:[{}],sales:[{}],costs:[{}],harvests:[{}]}},
 budgets:[{}],debts:[{}],personalReceivables:[{}],suppliers:[{}],customers:{ama:'123'},customerAliases:{ama:['a']},stock:[{}],cashups:[{}],
 containers:{purchasedCount:2,returnedCount:1},collections:[{}],investmentTxs:[{id:'inv'}],investmentTrades:[{id:'trade'}],savings:[{id:'port'}],
 businessMonthlyReviews:[{}],businessTaxSettings:{taxRate:.1},recurringPlans:[{id:'bp',ws:'business'},{id:'pp',ws:'personal'}],
 importHistory:[{id:'history',recordFingerprints:['tx:old-business-id','tx:old-personal-id','row:notebook||old business note','row:statement|p1|personal note']}],
 excludedRecords:[
  {record:{kind:'palmSale',txId:'old-business-id',ws:'business'}},
  {record:{kind:'personalReceivable',txId:'old-personal-id',ws:'personal'}},
  {record:{kind:'transaction',txId:'keep-id',ws:'personal',account:'p1'}},
  {record:{kind:'investment',txId:'old-investment-id'}}
 ],
 trash:[{col:'transactions',item:{id:'p',account:'p1'}},{col:'transactions',item:{id:'b',account:'b1'}},{col:'palmSales',item:{id:'sale'}}]
};
let d=run('business',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['invest-wallet','legacy-p','orphan','p','personal-note-no-txid'],'business deletion uses wallet workspace and preserves personal transactions');
assert.equal(d.transfers.length,0,'cross-workspace transfer touching business wallet is removed as one linked event');
assert.equal(d.transactions.some(x=>x.xfer),false,'both transfer legs are removed');
assert.equal(d.business.palm.purchases.length,0);assert.equal(d.business.coconut.harvests.length,0);
assert.equal(d.suppliers.length,0);assert.equal(d.collections.length,0);assert.equal(d.businessMonthlyReviews.length,0);
assert.deepEqual(d.recurringPlans.map(x=>x.id),['pp'],'personal recurring plans survive business clearing');
assert.equal(d.savings.length,1,'business clearing preserves savings portfolios');
assert.deepEqual(d.importHistory[0].recordFingerprints,['tx:old-personal-id','row:statement|p1|personal note'],'deleted business ID and no-ID fingerprints are pruned while personal fingerprints survive');
assert.equal(d.excludedRecords.some(x=>x.record.kind==='palmSale'),false,'excluded business rows cannot block re-import');
assert.equal(d.excludedRecords.length,3,'unrelated personal and investment exclusions remain');
assert.equal(d.trash.some(x=>x.col==='palmSales'),false,'business trash copies cannot be restored after clearing');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='p'),true,'personal transaction trash survives business clearing');

d=run('personal',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['b','legacy-b','orphan'],'personal deletion preserves business and unclassified rows');
assert.equal(d.importHistory[0].recordFingerprints.includes('row:statement|p1|personal note'),false,'personal clearing removes fingerprints for deleted records that have no source transaction ID');
assert.equal(d.transfers.length,0,'transfers touching personal wallets are removed as complete pairs');
assert.equal(d.budgets.length,0);assert.equal(d.debts.length,0);assert.equal(d.personalReceivables.length,0);
assert.equal(d.excludedRecords.some(x=>x.record.kind==='personalReceivable'),false,'personal excluded rows cannot block re-import');
assert.equal(d.business.palm.purchases.length,1,'personal clearing preserves business ledgers');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='p'),false,'personal transaction trash is permanently cleared');
assert.equal(d.trash.some(x=>x.col==='palmSales'),true,'business trash survives personal clearing');

d=run('investments',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['b','legacy-b','legacy-p','orphan','p','personal-note-no-txid','tb-credit','tb-debit','tp-credit','tp-debit'],'investment clearing removes investment cash movements only');
assert.equal(d.investmentTxs.length,0);assert.equal(d.investmentTrades.length,0);assert.equal(d.savings.length,1);
assert.equal(d.excludedRecords.some(x=>x.record.kind==='investment'),false,'excluded investment rows cannot block re-import');

d=run('savings',base);
assert.equal(d.savings.length,0);assert.equal(d.investmentTxs.length,1,'savings-only clearing preserves investment transaction history');
assert.equal(d.transactions.length,10,'savings-only clearing preserves wallet transaction history');
assert.throws(()=>run('unknown',base),/Unknown financial deletion scope/);
console.log('Scoped permanent-clear regression tests passed: workspace ownership, linked transfers, duplicate fingerprints, excluded rows, trash, investments and savings.');
