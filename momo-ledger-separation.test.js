'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function applyScopedFinancialClear(scope){');
const end=html.indexOf('function clearDataScope(scope){',start);
assert.ok(start>=0&&end>start,'scoped clear implementation must exist');
const source=html.slice(start,end);
function run(scope,initial){
  const db=JSON.parse(JSON.stringify(initial));
  const wsOf=a=>a.ws||(/business/i.test(a.name||'')?'business':'personal');
  const importRecordFingerprint=x=>x.txId?(String(x.sourceEngine||'')==='MTN MoMo'?'momo:'+String(x.sourceAccountNumber||'')+'|'+String(x.txId).toLowerCase():'tx:'+String(x.txId).toLowerCase()):'row:'+String(x.sourceEngine||x.src||'').toLowerCase()+'|'+String(x.account||'').toLowerCase()+'|'+String(x.statementRaw||x.sourceText||'').toLowerCase();
  new Function('db','wsOf','importRecordFingerprint',source+';applyScopedFinancialClear('+JSON.stringify(scope)+');')(db,wsOf,importRecordFingerprint);
  return db;
}
const base={
 accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'},{id:'cash',name:'Personal cash',ws:'personal'},{id:'biz',name:'Palm business',ws:'business'}],
 transactions:[
  {id:'momo1',account:'momo',sourceEngine:'MTN MoMo',src:'stmt',txId:'MOMO-1',sourceAccountNumber:'233000000001'},
  {id:'momo2',account:'momo',sourceEngine:'MTN MoMo',description:'Manual MoMo wallet movement'},
  {id:'income',account:'cash',ws:'personal',type:'Income'},
  {id:'expense',account:'cash',ws:'personal',type:'Expense'},
  {id:'bank-statement',account:'cash',ws:'personal',src:'stmt',sourceTransactionType:'BANK_TRANSFER',description:'Bank transfer received',type:'Income'},
  {id:'business',account:'biz',ws:'business',type:'Expense'}
 ],
 transfers:[],budgets:[{}],debts:[{}],personalReceivables:[{}],business:{palm:{purchases:[],costs:[],production:[],sales:[],supplierAdvances:[],stockMovements:[]},coconut:{purchases:[],sales:[],costs:[],harvests:[]}},
 investmentTxs:[{}],investmentTrades:[],savings:[{}],excludedRecords:[
  {record:{kind:'transaction',sourceEngine:'MTN MoMo',src:'stmt',txId:'OLD-MOMO',sourceAccountNumber:'233000000001'}},
  {record:{kind:'transaction',ws:'personal',txId:'OLD-PERSONAL'}},
  {record:{kind:'palmSale',ws:'business'}}
 ],importHistory:[{recordFingerprints:['momo:233000000001|momo-1','tx:old-momo','tx:old-personal']}],
 trash:[{col:'transactions',item:{id:'momo1',account:'momo',sourceEngine:'MTN MoMo'}},{col:'transactions',item:{id:'income',account:'cash',ws:'personal'}}]
};
let d=run('personal',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['business','momo1','momo2'],'personal clearing must preserve the independent MoMo register and business ledger');
assert.equal(d.budgets.length,0);assert.equal(d.debts.length,0);assert.equal(d.personalReceivables.length,0);
assert.equal(d.trash.some(x=>x.item&&x.item.id==='momo1'),true,'personal clear must preserve MoMo trash');
assert.equal(d.excludedRecords.some(x=>(x.record||x).txId==='OLD-MOMO'),true,'personal clear must preserve MoMo excluded source rows');
d=run('momo',base);
assert.deepEqual(d.transactions.map(x=>x.id).sort(),['bank-statement','business','expense','income'],'MoMo clear must delete only wallet-register rows');
assert.equal(d.savings.length,1);assert.equal(d.investmentTxs.length,1);assert.equal(d.business.palm.purchases.length,0);
assert.equal(d.trash.some(x=>x.item&&x.item.id==='momo1'),false,'MoMo clear must permanently remove MoMo trash');
assert.equal(d.excludedRecords.some(x=>(x.record||x).txId==='OLD-MOMO'),false,'MoMo clear must remove excluded MoMo rows to permit re-import');
assert.equal(d.excludedRecords.some(x=>(x.record||x).txId==='OLD-PERSONAL'),true);
assert.equal(d.importHistory[0].recordFingerprints.includes('momo:233000000001|momo-1'),false,'MoMo clear must prune source fingerprints for re-import');

const accountFnStart=html.indexOf('function defaultImportAccountId(){');
const accountFnEnd=html.indexOf('function importRecords(',accountFnStart);
assert.ok(accountFnStart>=0&&accountFnEnd>accountFnStart,'MoMo import account resolver must exist');
const accountResolver=new Function('db','wsOf',html.slice(accountFnStart,accountFnEnd)+';return defaultImportAccountId;');
const resolveAccount=accountResolver({settings:{importDefaultAccount:'biz'},accounts:[{id:'biz',name:'Business MoMo',ws:'business'},{id:'cash',name:'Personal cash',ws:'personal'},{id:'momo',name:'MTN MoMo',ws:'personal'}]},a=>a.ws);
assert.equal(resolveAccount(),'momo','MoMo statement import must choose the personal MTN MoMo wallet, never a business wallet');
const noWalletResolver=accountResolver({settings:{importDefaultAccount:'cash'},accounts:[{id:'cash',name:'Personal cash',ws:'personal'}]},a=>a.ws);
assert.equal(noWalletResolver(),'','MoMo statement import must remain unassigned rather than silently using cash');

const reportStart=html.indexOf('function reports(v){');
const reportEnd=html.indexOf('function businessPage(k){',reportStart);
assert.ok(reportStart>=0&&reportEnd>reportStart,'financial reports implementation must exist');
const reportSource=html.slice(reportStart,reportEnd);
assert.ok(reportSource.includes('!isMomoLedgerTransaction(t)'),'personal P&L must exclude MTN MoMo statement rows');
const personalDashboard=fs.readFileSync(path.join(__dirname,'personal-dashboard.js'),'utf8');
assert.ok(personalDashboard.includes("!isMomoLedgerTransaction(t)"),'Personal income and expense dashboard must exclude all MoMo wallet statement rows');
assert.ok(personalDashboard.includes("go(\\'savings\\')")&&personalDashboard.includes("go(\\'debts\\')"),'Personal dashboard must keep savings and loans in separate modules');
const investmentSyncStart=html.indexOf('function syncInvestmentTransactionFromWallet(t){');
const investmentSyncEnd=html.indexOf('function postTx(t)',investmentSyncStart);
assert.ok(investmentSyncStart>=0&&investmentSyncEnd>investmentSyncStart,'wallet investment synchroniser must exist');
const investmentSync=html.slice(investmentSyncStart,investmentSyncEnd);
assert.ok(investmentSync.includes("String(t.sourceEngine||'').trim()==='MTN MoMo'"),'MTN MoMo movements must never be copied into investment transactions');
const afterSavedStart=html.indexOf('function afterTxSaved(t){');
const afterSavedEnd=html.indexOf('const walletOpts=',afterSavedStart);
const afterSaved=html.slice(afterSavedStart,afterSavedEnd);
assert.ok(afterSaved.includes('syncLoanTransaction(t);'),'genuine MoMo loans and repayments may update Loans & Debts');
assert.ok(afterSaved.includes('if(!momoStatement)syncInvestmentTransactionFromWallet(t);'),'MoMo must not be mirrored into savings or investments');
assert.ok(html.includes("String(t.sourceEngine||'').trim()!=='MTN MoMo'&&ledgerOf(t)==='business'"),'MoMo statement receipts must not be offered for business invoice matching');
assert.ok(html.includes("String(t.sourceEngine||'').trim()==='MTN MoMo'||t.businessReceiptLink"),'MoMo statement rows must be rejected by business customer reconciliation');
assert.ok(html.includes("String(savedWallet.sourceEngine||'').trim()!=='MTN MoMo'"),'MoMo imports must not be auto-linked to investment statement movements');
assert.ok(html.includes("wallet&&String(wallet.sourceEngine||'').trim()!=='MTN MoMo'&&!isMomoLedgerTransaction(wallet)"),'IC Wealth investment imports must not link back to MTN MoMo wallet transactions');

assert.ok(html.includes("if(/\\bblue\\s*penguin(?: company)?(?: limited)?\\b/.test(text))return 'Forex trading';"),'Forex is a MoMo transaction classification, not a business ledger');
assert.ok(html.includes("if(/\\b(?:ns\\s*momo|ns\\s*payouts)\\b/.test(text))return 'Forex trading';"),'NS MoMo is categorised inside the MoMo register only');
assert.ok(html.includes("if(/\\btransflow\\b|\\btransaction due mobile money\\b/.test(text))return 'Forex trading';"),'TransFlow is categorised inside the MoMo register only');
const workspaceStart=html.indexOf('function resolveTransactionWorkspace(t){');
const workspaceEnd=html.indexOf('const wsAccounts=',workspaceStart);
assert.ok(workspaceStart>=0&&workspaceEnd>workspaceStart,'workspace resolver must exist');
const workspaceSource=html.slice(workspaceStart,workspaceEnd);
const resolveWorkspace=new Function('db','wsOf',workspaceSource+';return resolveTransactionWorkspace;')(
 {accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'},{id:'biz',name:'Palm business',ws:'business'}]},
 a=>a.ws||'personal'
);
assert.equal(resolveWorkspace({id:'fx',account:'momo',sourceEngine:'MTN MoMo',category:'Forex trading',ws:'business'}),'','Forex-classified MoMo records must never enter Personal or Business mode');
assert.equal(resolveWorkspace({id:'inv',account:'momo',sourceEngine:'MTN MoMo',category:'Savings / investments'}),'','investment-labelled MoMo records must remain MoMo-only');
assert.equal(resolveWorkspace({id:'loan',account:'momo',sourceEngine:'MTN MoMo',category:'Debt repayment'}),'','the original loan transaction also remains in the MoMo register; only its loan balance/payment is mirrored');
const loanSyncStart=html.indexOf('function syncLoanTransaction(t){');
const loanSyncEnd=html.indexOf('function syncInvestmentTransactionFromWallet(t)',loanSyncStart);
assert.ok(loanSyncStart>=0&&loanSyncEnd>loanSyncStart,'loan-only cross-mode synchroniser must exist');
const loanSync=html.slice(loanSyncStart,loanSyncEnd);
assert.ok(loanSync.includes("const borrowed=t.category==='Loan received',repaid=t.category==='Debt repayment';"),'only loan proceeds, repayments, and loan receivables may enter Loans & Debts');
assert.ok(!loanSync.includes("t.category==='Forex trading'"),'Forex classification must never create a Loans & Debts record');



console.log('MoMo/personal ledger separation regression tests passed.');
