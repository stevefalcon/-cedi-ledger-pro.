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
assert.ok(afterSaved.includes('if(!momoWallet)syncInvestmentTransactionFromWallet(t);'),'only non-MoMo transactions may sync into savings or investments');
assert.ok(afterSaved.includes('normalizeMomoLedgerTransaction(t);'),'MoMo records must be normalised before any cross-mode processing');
assert.ok(html.includes("return !!account&&/\\bmtn\\b|\\bmomo\\b/i.test(String(account.name||''));"),'manual transactions attached to the MTN MoMo wallet must also be protected from cross-mode posting');
assert.ok(!html.includes("t.category='MoMo transfer';"),'normalization must not overwrite the user-confirmed MoMo purpose category');
assert.ok(html.includes("String(t.sourceEngine||'').trim()!=='MTN MoMo'&&ledgerOf(t)==='business'"),'MoMo statement receipts must not be offered for business invoice matching');
assert.ok(html.includes("String(t.sourceEngine||'').trim()==='MTN MoMo'||t.businessReceiptLink"),'MoMo statement rows must be rejected by business customer reconciliation');
assert.ok(html.includes("String(savedWallet.sourceEngine||'').trim()!=='MTN MoMo'"),'MoMo imports must not be auto-linked to investment statement movements');
assert.ok(html.includes("wallet&&String(wallet.sourceEngine||'').trim()!=='MTN MoMo'&&!isMomoLedgerTransaction(wallet)"),'IC Wealth investment imports must not link back to MTN MoMo wallet transactions');

const momoCategoryStart=html.indexOf('function momoCategory(type,inc,t,merchantName){');
const momoCategoryEnd=html.indexOf('/* Re-run the matcher',momoCategoryStart);
assert.ok(momoCategoryStart>=0&&momoCategoryEnd>momoCategoryStart,'MoMo-specific categorisation must exist');
const momoCategorySource=html.slice(momoCategoryStart,momoCategoryEnd);
assert.ok(momoCategorySource.includes("return 'Forex';")&&momoCategorySource.includes("return 'Savings and investment';"),'named counterparties must show the user-confirmed Forex and Savings and investment categories inside the MoMo register');
assert.ok(!momoCategorySource.includes("return 'Forex trading';"),'Forex must not be a separate transaction destination or ledger');
assert.ok(!momoCategorySource.includes("return 'Savings / investments';"),'MoMo transactions must never be categorised as savings or investments');
assert.ok(!momoCategorySource.includes("return inc?'Trading / investment income'"),'MoMo inflows must not be labelled as investment income');
assert.ok(html.includes("t.transactionContext='Forex';"),'Forex may be retained as transaction context only');
assert.ok(html.includes("if(t.transactionContext==='Forex'||String(t.category||'')==='Forex'||String(t.category||'')==='Forex trading'"),'historical Forex context must survive repeated MoMo normalisation passes');
assert.ok(html.includes("t.contextTags=Array.from(new Set"),'Forex context must be preserved as a tag without creating another ledger');
assert.ok(html.includes("x.category==='MoMo transfer'?PERSONAL_CATS.concat('MoMo transfer'):PERSONAL_CATS"),'MoMo transfer must remain selectable in the import review without adding it to ordinary personal categories');
assert.ok(html.includes("['Person / organisation','Entries','Received','Sent','Context','Register']"),'Forex context must be visible as a context column in MoMo counterparty analysis');
assert.ok(html.includes("row('Context',t.transactionContext||'—')"),'transaction detail must show Forex context without treating it as a separate ledger');
const workspaceStart=html.indexOf('function resolveTransactionWorkspace(t){');
const workspaceEnd=html.indexOf('const wsAccounts=',workspaceStart);
assert.ok(workspaceStart>=0&&workspaceEnd>workspaceStart,'workspace resolver must exist');
const workspaceSource=html.slice(workspaceStart,workspaceEnd);
const momoGuardStart=html.indexOf('function isMomoLedgerTransaction(t){');
const momoGuardEnd=html.indexOf('function isLoanLedgerCategory',momoGuardStart);
assert.ok(momoGuardStart>=0&&momoGuardEnd>momoGuardStart,'MoMo wallet identity guard must exist');
const momoGuardSource=html.slice(momoGuardStart,momoGuardEnd);
const resolveWorkspace=new Function('db','wsOf',momoGuardSource+workspaceSource+';return resolveTransactionWorkspace;')(
 {accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'},{id:'biz',name:'Palm business',ws:'business'}]},
 a=>a.ws||'personal'
);
assert.equal(resolveWorkspace({id:'fx',account:'momo',sourceEngine:'MTN MoMo',category:'Forex trading',ws:'business'}),'','Forex-classified MoMo records must never enter Personal or Business mode');
assert.equal(resolveWorkspace({id:'inv',account:'momo',sourceEngine:'MTN MoMo',category:'Savings / investments'}),'','investment-labelled MoMo records must remain MoMo-only');
assert.equal(resolveWorkspace({id:'loan',account:'momo',sourceEngine:'MTN MoMo',category:'Debt repayment'}),'','the original loan transaction also remains in the MoMo register; only its loan balance/payment is mirrored');
assert.equal(resolveWorkspace({id:'manual-momo',account:'momo',category:'Food / household',type:'Expense'}),'','manual entries attached to the MoMo wallet must also stay outside Personal and Business modes');
const momoNormalizeEnd=html.indexOf('function openTxQuickFilter',momoGuardStart);
const momoNormalizeSource=html.slice(momoGuardStart,momoNormalizeEnd);
const normalizeMomo=new Function('db',momoNormalizeSource+';return normalizeMomoLedgerTransaction;')(
 {accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'}]}
);
const forexRow={account:'momo',category:'Forex trading',description:'Blue Penguin Limited payment',type:'Expense'};
normalizeMomo(forexRow);
assert.equal(forexRow.category,'Forex trading','the normalizer preserves the source category; V3 migration applies the named counterparty category');
assert.equal(forexRow.transactionContext,'Forex','Forex must be retained only as transaction context');
assert.ok(forexRow.contextTags.includes('Forex'),'Forex context tag must survive normalisation');
const namedForexRow={account:'momo',category:'Forex',description:'Customer Mobile Money',type:'Expense'};
normalizeMomo(namedForexRow);
assert.equal(namedForexRow.transactionContext,'Forex','all user-mapped Forex counterparties must retain Forex as context, not as a separate ledger');
const investmentRow={account:'momo',category:'Savings / investments',description:'IC Wealth contribution',type:'Expense'};
normalizeMomo(investmentRow);
assert.equal(investmentRow.category,'Savings / investments','the normalizer preserves the source category; V3 migration applies the named counterparty category');
const loanRow={account:'momo',category:'Loan received',description:'Loan borrowed',type:'Income'};
normalizeMomo(loanRow);
assert.equal(loanRow.category,'Loan received','genuine loan transactions must remain eligible for Loans & Debts');
assert.ok(html.includes("db.transactions.filter(t=>isLoanTx(t)&&(isMomoLedgerTransaction(t)||resolveTransactionWorkspace(t)!=='business'))"),'MoMo loan exceptions must remain visible in Loans & Debts even though ordinary MoMo is hidden from Personal mode');

assert.ok(html.includes("const LEDGERS={momo:'MTN MoMo register'};"),'the MoMo activity screen must expose one wallet register, not business/personal sub-ledgers');
const previewStart=html.indexOf('function renderStagedPreview(){');
const previewEnd=html.indexOf('function ',previewStart+30);
assert.ok(previewStart>=0&&previewEnd>previewStart,'staged import preview must exist');
const previewSource=html.slice(previewStart,previewEnd);
assert.ok(previewSource.includes("x.kind==='transaction'&&String(x.sourceEngine||'').trim()==='MTN MoMo'?'<span class=\"small muted\">Wallet: MTN MoMo (fixed)</span>'"),'MTN MoMo statement rows must display the fixed single-wallet destination');
assert.ok(previewSource.includes("x.kind==='transaction'?`"),'ordinary bank and non-MoMo transaction imports must retain their destination-wallet selector');

assert.ok(html.includes("const LEDG_KEYS=['momo'];"),'MoMo counterparty grouping must not create other ledger destinations');
assert.ok(html.includes("const momoRows=db.transactions.filter(isMomoLedgerTransaction);"),'MoMo ledger totals must be calculated from MoMo wallet rows only');
assert.ok(html.includes("db.transactions.filter(isMomoLedgerTransaction).forEach(t=>{")&&html.includes("normalizeMomoLedgerTransaction(t);")&&html.includes("if(normalized)persist();"),'opening the MoMo register must migrate old Forex and investment-labelled MoMo rows without deleting them');
assert.ok(html.includes("const wsAccounts=()=>db.accounts.filter(a=>(WS==='all'||wsOf(a)===WS)&&!(WS!=='all'&&/mtn|momo/i.test(String(a.name||''))));"),'MoMo wallet accounts must be excluded from Personal and Business workspace account summaries');
assert.ok(html.includes("const personalAccounts=db.accounts.filter(a=>wsOf(a)==='personal')"),'Personal wallet totals must include MTN MoMo while MoMo transactions stay excluded from personal income and expenses');
assert.ok(html.includes("if(WS==='business')return {verified:false,notApplicable:true"),'Business Records cash forecasts must not use personal wallet balances');
assert.ok(html.includes("const wallet=netWorth(),cash=wallet.liquid"),'Personal cash forecasts must use the verified personal wallet balance including MTN MoMo');
assert.ok(html.includes("function cashSummaryAccounts(){return WS==='business'?[]:db.accounts.filter(a=>wsOf(a)==='personal');}"),'cash summary account selection must be workspace-safe and include the personal MoMo wallet');
assert.ok(html.includes("!isMomoLedgerTransaction(t)&&t.type==='Expense'&&!t.xfer"),'MoMo outflows must not be counted as ordinary forecast spending');
assert.ok(html.includes("!isMomoLedgerTransaction(t)&&!t.src&&!/^MoMo/.test(t.description)"),'MoMo activity must not affect the personal activity streak');
assert.ok(html.includes("function openLedgerMove(){\n  notify('MTN MoMo activity cannot be moved into another finance mode.');"),'MoMo movements must not be moved between other finance modes');
const loanSyncStart=html.indexOf('function syncLoanTransaction(t){');
const loanSyncEnd=html.indexOf('function syncInvestmentTransactionFromWallet(t)',loanSyncStart);
assert.ok(loanSyncStart>=0&&loanSyncEnd>loanSyncStart,'loan-only cross-mode synchroniser must exist');
const loanSync=html.slice(loanSyncStart,loanSyncEnd);
assert.ok(loanSync.includes("const borrowed=t.category==='Loan received',repaid=t.category==='Debt repayment';"),'only loan proceeds, repayments, and loan receivables may enter Loans & Debts');
assert.ok(!loanSync.includes("t.category==='Forex trading'"),'Forex classification must never create a Loans & Debts record');



console.log('MoMo/personal ledger separation regression tests passed.');
