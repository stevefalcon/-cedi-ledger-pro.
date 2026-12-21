'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function applyScopedFinancialClear(scope){'),end=html.indexOf('function clearDataScope(scope){',start);
assert.ok(start>=0&&end>start,'scoped-clear helper must exist');
const source=html.slice(start,end);
function run(scope,initial){const db=JSON.parse(JSON.stringify(initial));const wsOf=a=>a.ws||(/business/i.test(a.name||'')?'business':'personal');const fingerprint=x=>{if(x.txId){const id=String(x.txId).trim().toLowerCase();return String(x.sourceEngine||'').trim()==='MTN MoMo'?'momo:'+String(x.sourceAccountNumber||'').trim()+'|'+id:'tx:'+id;}const source=String(x.sourceEngine||x.src||'').trim().toLowerCase(),account=String(x.account||x.accountId||'').trim().toLowerCase(),raw=String(x.sourceText||x.statementRaw||'').trim().toLowerCase().replace(/\\s+/g,' ');return 'row:'+source+'|'+account+'|'+(raw||'fallback-signature');};new Function('db','wsOf','importRecordFingerprint',source+';applyScopedFinancialClear('+JSON.stringify(scope)+');')(db,wsOf,fingerprint);return db;}
const base={
 accounts:[{id:'p1',name:'Personal MoMo',ws:'personal'},{id:'b1',name:'Business MoMo',ws:'business'}],
 transactions:[
  {id:'p',account:'p1'},{id:'b',account:'b1'},{id:'legacy-b',ws:'business'},{id:'legacy-p',ws:'personal'},{id:'orphan',account:'unknown'},
  {id:'b-tagged-personal',account:'b1',ws:'personal'},{id:'p-tagged-business',account:'p1',ws:'business'},
  {id:'invest-wallet',account:'p1',category:'Savings / investments'},
  {id:'momo-business-legacy',account:'b1',src:'stmt',sourceEngine:'MTN MoMo',ws:'business',businessLedger:true,txId:'MOMO-BIZ-1'},
  {id:'momo-personal',account:'p1',src:'stmt',sourceTransactionType:'CASH_IN',txId:'MOMO-PER-1'},
  {id:'tp-debit',account:'p1',xfer:'tp'},{id:'tp-credit',account:'b1',xfer:'tp'},
  {id:'tb-debit',account:'b1',xfer:'tb'},{id:'tb-credit',account:'p1',xfer:'tb'}
 ],
 transfers:[{id:'tp',from:'p1',to:'b1'},{id:'tb',from:'b1',to:'p1'}],
 business:{palm:{purchases:[{}],costs:[{}],production:[{}],sales:[{}],supplierAdvances:[{}],stockMovements:[{}]},coconut:{purchases:[{description:'business notebook purchase row',sourceEngine:'Manual / AI import',account:'',statementRaw:'business notebook purchase row'}],sales:[{}],costs:[{}],harvests:[{}]}},
 budgets:[{}],debts:[{}],personalReceivables:[{}],suppliers:[{}],customers:{ama:'123'},customerAliases:{ama:['a']},stock:[{}],cashups:[{}],
 containers:{purchasedCount:2,returnedCount:1},collections:[{}],investmentTxs:[{id:'inv'}],investmentTrades:[{id:'trade'}],savings:[{id:'port',name:'Emergency Savings',provider:'Personal Savings'},{id:'ic-port',name:'IC TradeLive Equities',provider:'IC Wealth',holdings:[{sym:'MTNGH'}],holdingsAsOf:'2026-11-30',snapshotDate:'2026-11-30'}],
 businessMonthlyReviews:[{}],businessTaxSettings:{taxRate:.1},recurringPlans:[{id:'bp',ws:'business'},{id:'pp',ws:'personal'}],
 importHistory:[{id:'history',recordFingerprints:['tx:old-business-id','tx:old-personal-id','row:manual / ai import||business notebook purchase row']}],
 excludedRecords:[
  {record:{kind:'palmSale',txId:'old-business-id',ws:'business'}},
  {record:{kind:'personalReceivable',txId:'old-personal-id',ws:'personal'}},
  {record:{kind:'transaction',txId:'keep-id',ws:'personal',account:'p1'}},
  {record:{kind:'transaction',txId:'stale-personal-business-account',ws:'personal',account:'b1'}},
  {record:{kind:'transaction',txId:'stale-business-personal-account',ws:'business',account:'p1'}},
  {record:{kind:'investment',txId:'old-investment-id'}},
  {record:{kind:'transaction',txId:'momo-excluded',sourceEngine:'MTN MoMo',businessLedger:true,ws:'business'}}
 ],
 trash:[{col:'transactions',item:{id:'p',account:'p1'}},{col:'transactions',item:{id:'b',account:'b1'}},{col:'transactions',item:{id:'momo-business-legacy',account:'b1',sourceEngine:'MTN MoMo',businessLedger:true,ws:'business'}},{col:'palmSales',item:{id:'sale'}},{col:'savings',item:{id:'port',name:'Emergency Savings'}},{col:'savings',item:{id:'ic-trash',name:'IC Wealth Liquidity Fund',provider:'IC Wealth'}}]
};
let d;
const momoBase=JSON.parse(JSON.stringify(base));
momoBase.importHistory[0].recordFingerprints.push('tx:momo-per-1','momo:|momo-biz-1');
momoBase.investmentTxs=[
 {id:'linked-investment',walletTransactionId:'momo-personal',sourceWalletTransactionId:'momo-personal'},
 {id:'unlinked-investment',walletTransactionId:'other-wallet',sourceWalletTransactionId:'other-wallet'}
];
d=run('momo',momoBase);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['b','b-tagged-personal','invest-wallet','legacy-b','legacy-p','orphan','p','p-tagged-business'],'MoMo clearing removes only MoMo rows and complete transfer pairs touching the MoMo wallet');
assert.equal(d.transfers.length,0,'MoMo clearing removes linked transfer metadata for removed wallet legs');
assert.equal(d.investmentTxs.length,2,'MoMo clearing must preserve separate investment history');
assert.equal(d.investmentTxs[0].walletTransactionId,'','investment wallet links to deleted MoMo rows must be cleared');
assert.equal(d.investmentTxs[0].sourceWalletTransactionId,'','investment source-wallet links to deleted MoMo rows must be cleared');
assert.equal(d.investmentTxs[1].walletTransactionId,'other-wallet','unrelated investment wallet links must remain intact');
assert.equal(d.savings.length,2,'MoMo clearing must preserve savings and investment portfolios');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='momo-personal'),false,'MoMo trash rows must be cleared with the active register');
assert.equal(d.excludedRecords.some(x=>x.record.txId==='momo-excluded'),false,'excluded MoMo rows must not block a later statement re-import');
assert.equal(d.importHistory[0].recordFingerprints.includes('tx:momo-per-1'),false,'legacy MoMo rows without sourceEngine metadata must have their transaction fingerprint pruned');
assert.equal(d.importHistory[0].recordFingerprints.includes('momo:|MOMO-BIZ-1'),false,'legacy business-tagged MoMo fingerprints must also be pruned');
assert.equal(d.business.palm.purchases.length,1,'MoMo clearing must preserve business records');
assert.equal(d.budgets.length,1,'MoMo clearing must preserve personal budgets');
assert.equal(d.debts.length,1,'MoMo clearing must preserve personal debts');

d=run('business',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['invest-wallet','legacy-p','momo-business-legacy','momo-personal','orphan','p'],'business deletion preserves both MoMo statement rows, including legacy rows carrying business flags');
assert.equal(d.transfers.length,0,'cross-workspace transfer touching business wallet is removed as one linked event');
assert.equal(d.transactions.some(x=>x.xfer),false,'both transfer legs are removed');
assert.equal(d.business.palm.purchases.length,0);assert.equal(d.business.coconut.harvests.length,0);
assert.equal(d.suppliers.length,0);assert.equal(d.collections.length,0);assert.equal(d.businessMonthlyReviews.length,0);
assert.deepEqual(d.recurringPlans.map(x=>x.id),['pp'],'personal recurring plans survive business clearing');
assert.equal(d.savings.length,2,'business clearing preserves ordinary savings and investment portfolios');
assert.deepEqual(d.importHistory[0].recordFingerprints,['tx:old-personal-id'],'deleted business fingerprints are pruned from audit history');
assert.equal(d.importHistory[0].recordFingerprints.includes('row:manual / ai import||business notebook purchase row'),false,'deleted no-ID business row fingerprints are pruned so the same row can be re-imported');
assert.equal(d.excludedRecords.some(x=>x.record.kind==='palmSale'),false,'excluded business rows cannot block re-import');
assert.equal(d.excludedRecords.some(x=>x.record.kind==='coconutPurchase'),false,'excluded coconut purchases must be cleared with business records');
assert.equal(d.excludedRecords.length,4,'unrelated personal, investment and MoMo exclusions remain');
assert.equal(d.excludedRecords.some(x=>x.record.txId==='momo-excluded'),true,'business clearing must preserve excluded MoMo statement rows even when legacy business flags are present');
assert.equal(d.excludedRecords.some(x=>x.record.txId==='stale-personal-business-account'||x.record.txId==='stale-business-personal-account'),false,'business clearing must remove excluded business transactions even when their workspace tags conflict with wallet ownership');
assert.equal(d.trash.some(x=>x.col==='palmSales'),false,'business trash copies cannot be restored after clearing');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='p'),true,'personal transaction trash survives business clearing');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='momo-business-legacy'),true,'business clearing preserves trashed MoMo rows even when legacy business flags are present');

d=run('personal',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['b','b-tagged-personal','legacy-b','momo-business-legacy','momo-personal','orphan','p-tagged-business'],'personal deletion preserves business-owned wallets and both MoMo statement rows');
assert.equal(d.transfers.length,0,'transfers touching personal wallets are removed as complete pairs');
assert.equal(d.budgets.length,0);assert.equal(d.debts.length,0);assert.equal(d.personalReceivables.length,0);
assert.equal(d.excludedRecords.some(x=>x.record.kind==='personalReceivable'),false,'personal excluded rows cannot block re-import');
assert.deepEqual(d.excludedRecords.map(x=>x.record.txId).sort(),['momo-excluded','old-business-id','old-investment-id','stale-business-personal-account','stale-personal-business-account'],'personal clearing must preserve business-linked and MoMo exclusions regardless of stale workspace tags');
assert.equal(d.business.palm.purchases.length,1,'personal clearing preserves business ledgers');
assert.equal(d.trash.some(x=>x.col==='transactions'&&x.item.id==='p'),false,'personal transaction trash is permanently cleared');
assert.equal(d.trash.some(x=>x.col==='palmSales'),true,'business trash survives personal clearing');

d=run('investments',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['b','b-tagged-personal','legacy-b','legacy-p','momo-business-legacy','momo-personal','orphan','p','p-tagged-business','tb-credit','tb-debit','tp-credit','tp-debit'],'investment clearing removes investment cash movements only and preserves MTN MoMo history');
assert.equal(d.investmentTxs.length,0);assert.equal(d.investmentTrades.length,0);assert.deepEqual(d.savings.map(x=>x.id),['port'],'investment clearing removes IC Wealth portfolio snapshots but preserves ordinary savings');
assert.equal(d.trash.some(x=>x.col==='savings'&&x.item.id==='ic-trash'),false,'investment clearing permanently removes trashed investment portfolios');
assert.equal(d.trash.some(x=>x.col==='savings'&&x.item.id==='port'),true,'investment clearing preserves ordinary savings trash');
assert.equal(d.excludedRecords.some(x=>x.record.kind==='investment'),false,'excluded investment rows cannot block re-import');

d=run('savings',base);
assert.deepEqual(d.savings.map(x=>x.id),['ic-port'],'savings-only clearing preserves IC Wealth investment portfolios');
assert.equal(d.trash.some(x=>x.col==='savings'&&x.item.id==='port'),false,'savings clearing permanently removes ordinary savings trash');
assert.equal(d.trash.some(x=>x.col==='savings'&&x.item.id==='ic-trash'),true,'savings clearing preserves investment portfolio trash');
assert.equal(d.investmentTxs.length,1,'savings-only clearing preserves investment transaction history');
assert.equal(d.transactions.length,14,'savings-only clearing preserves all wallet history, including both MoMo statement rows');
assert.throws(()=>run('unknown',base),/Unknown financial deletion scope/);
const taggedMomoBase=JSON.parse(JSON.stringify(base));
taggedMomoBase.transactions.find(x=>x.id==='momo-business-legacy').category='Savings / investments';
taggedMomoBase.transactions.find(x=>x.id==='momo-business-legacy').investmentTransactionId='legacy-investment-link';
taggedMomoBase.transactions.find(x=>x.id==='momo-business-legacy').economicEventType='investment_transfer';
taggedMomoBase.transactions.find(x=>x.id==='momo-personal').category='Savings / investments';
taggedMomoBase.transactions.find(x=>x.id==='momo-personal').investmentTransactionId='legacy-investment-link-2';
taggedMomoBase.transactions.find(x=>x.id==='momo-personal').economicEventType='investment_transfer';
d=run('investments',taggedMomoBase);
assert.ok(d.transactions.some(x=>x.id==='momo-business-legacy'),'investment clearing must preserve MTN MoMo rows even when old business flags and investment tags are present');
assert.ok(d.transactions.some(x=>x.id==='momo-personal'),'investment clearing must preserve legacy MTN MoMo statement rows with investment tags');
for(const id of ['momo-business-legacy','momo-personal']){
  const row=d.transactions.find(x=>x.id===id);
  assert.equal(row.investmentTransactionId,undefined,'stale investment links must be removed from preserved MoMo rows');
  assert.notEqual(row.economicEventType,'investment_transfer','preserved MoMo rows must not retain investment-transfer cross-ledger tags');
  assert.equal(row.category,'Savings / investments','the source classification is not rewritten by clearing; normal MoMo normalization handles its display classification');
}
console.log('Scoped permanent-clear regression tests passed: workspace ownership, linked transfers, duplicate fingerprints, excluded rows, trash, investments and savings.');
