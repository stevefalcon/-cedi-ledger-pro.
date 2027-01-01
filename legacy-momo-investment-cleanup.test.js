'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const migrationStart=html.indexOf('function migrateLegacyMomoInvestmentLinks(){');
const migrationEnd=html.indexOf('\nfunction normalize(){',migrationStart);
assert.ok(migrationStart>=0&&migrationEnd>migrationStart,'legacy MoMo investment cleanup migration must exist');
const momoStart=html.indexOf('function isMomoLedgerTransaction(t){');
const momoEnd=html.indexOf('function normalizeMomoLedgerTransaction(t){',momoStart);
assert.ok(momoStart>=0&&momoEnd>momoStart,'MoMo identity helper must exist');
const migrationSource=html.slice(migrationStart,migrationEnd);
const normalizeStart=html.indexOf('function normalize(){');
const normalizeEnd=html.indexOf('\nfunction openLedgerVault()',normalizeStart);
assert.ok(normalizeStart>=0&&normalizeEnd>normalizeStart,'ledger normalization must include the migration');
const normalizeSource=html.slice(normalizeStart,normalizeEnd);
assert.ok(normalizeSource.includes('const legacyMomoInvestmentLinksChanged=migrateLegacyMomoInvestmentLinks();'),'the one-time migration must run during normal startup');
assert.ok(normalizeSource.includes('return legacyMomoInvestmentLinksChanged||legacyMomoCategoriesChanged||legacyMomoCategoriesV2Changed||legacyMomoCategoriesV3Changed||legacyMomoUserClassificationsV4Changed||legacyMomoNamedCounterpartiesV4Changed||legacyMomoNamedCounterpartiesV5Changed||legacyMotorPayDataBundlesV5Changed||legacyMotorPayDataBundlesV6Changed||legacyTradeSettlementChanged||legacyMomoSourceAccountsChanged||legacyPalmOilCostCategoryChanged;'),'normalization must report all migration changes for persistence');
assert.ok(html.includes('if(!needsRecovery)persist();'),'successful boot must persist the migrated ledger');

const walletSyncStart=html.indexOf('function syncInvestmentTransactionFromWallet(t){');
const walletSyncEnd=html.indexOf('\nfunction postTx(t)',walletSyncStart);
assert.ok(walletSyncStart>=0&&walletSyncEnd>walletSyncStart,'non-MoMo investment sync helper must exist');
const walletSyncSource=html.slice(walletSyncStart,walletSyncEnd);
assert.ok(walletSyncSource.includes("sourceEngine:String(t.sourceEngine||'Wallet transaction')"),'investment entries created from a bank/cash wallet must preserve their real source instead of being mislabeled MTN MoMo');
assert.ok(!walletSyncSource.includes("sourceEngine:'MTN MoMo'"),'non-MoMo wallet investment records must never be tagged as MoMo and deleted by the MoMo cleanup migration');

const momoSource=html.slice(momoStart,momoEnd);
const normalizeMomoStart=html.indexOf('function normalizeMomoLedgerTransaction(t){');
const normalizeMomoEnd=html.indexOf('function openTxQuickFilter',normalizeMomoStart);
assert.ok(normalizeMomoStart>=0&&normalizeMomoEnd>normalizeMomoStart,'legacy MoMo category normalizer must exist');
const normalizeMomoSource=html.slice(normalizeMomoStart,normalizeMomoEnd);
function run(db){
  return new Function('db',momoSource+normalizeMomoSource+migrationSource+';return migrateLegacyMomoInvestmentLinks();')(db);
}
const db={
  accounts:[
    {id:'momo',name:'MTN MoMo',ws:'personal'},
    {id:'cash',name:'Cash',ws:'personal'}
  ],
  transactions:[
    {id:'momo-copy',account:'momo',sourceEngine:'MTN MoMo',type:'Expense',category:'Savings / investments',amount:2000,txId:'MOMO-1',investmentTransactionId:'legacy-copy',economicEventType:'investment_transfer'},
    {id:'momo-linked-statement',account:'momo',sourceEngine:'MTN MoMo',type:'Expense',category:'Savings / investments',amount:50,txId:'MOMO-2',investmentTransactionId:'icw-entry'},
    {id:'momo-forex',account:'momo',sourceEngine:'MTN MoMo',type:'Expense',category:'Forex trading',amount:25,txId:'MOMO-3'},
    {id:'momo-loan',account:'momo',sourceEngine:'MTN MoMo',type:'Income',category:'Loan received',amount:100,txId:'MOMO-4'},
    {id:'cash-entry',account:'cash',type:'Expense',amount:10,investmentTransactionId:'manual-entry',economicEventType:'investment_transfer'},
    {id:'bank-entry',account:'cash',sourceEngine:'Bank statement',type:'Expense',category:'Savings / investments',amount:80,txId:'BANK-80'}
  ],
  investmentTxs:[
    {id:'legacy-copy',portfolioId:'momo-created',kind:'Deposit',amount:2000,sourceEngine:'MTN MoMo',sourceWalletTransactionId:'momo-copy',walletTransactionId:'momo-copy'},
    {id:'icw-entry',portfolioId:'icw',kind:'Deposit',amount:50,sourceEngine:'IC Wealth statement',statementReference:'ICW-001',sourceWalletTransactionId:'momo-linked-statement',walletTransactionId:'momo-linked-statement'},
    {id:'manual-entry',portfolioId:'manual',kind:'Deposit',amount:10,sourceEngine:'Manual',sourceWalletTransactionId:'cash-entry',walletTransactionId:'cash-entry'},
    {id:'bank-mislabelled',portfolioId:'bank',kind:'Deposit',amount:80,sourceEngine:'MTN MoMo',sourceWalletTransactionId:'bank-entry',walletTransactionId:'bank-entry'},
    {id:'independent-entry',portfolioId:'icw',kind:'Withdrawal',amount:75,sourceEngine:'IC Wealth statement',statementReference:'ICW-002'}
  ],
  investmentTrades:[{id:'trade-1',portfolioId:'icw',symbol:'GCB',quantity:1}],
  savings:[
    {id:'momo-created',name:'Legacy provider account',marketValue:null,holdings:[]},
    {id:'icw',name:'IC Wealth Liquidity Fund Account',marketValue:100.89,holdings:[]}
  ],
  migrations:{}
};
assert.equal(run(db),true,'first run records the migration');
assert.deepEqual(db.investmentTxs.map(x=>x.id).sort(),['bank-mislabelled','icw-entry','independent-entry','manual-entry'],'only genuine MoMo investment copies are excluded from active investment totals; bank-linked investments survive');
assert.equal(db.momoInvestmentArchive.length,1,'the legacy MoMo investment copy must be archived rather than deleted');
assert.equal(db.momoInvestmentArchive[0].originalId,'legacy-copy');
assert.equal(db.momoInvestmentArchive[0].record.amount,2000,'the full original investment copy must remain recoverable');
assert.equal(db.momoInvestmentArchive[0].record.sourceWalletTransactionId,'momo-copy','archive must preserve the original wallet link for audit');
assert.equal(db.transactions.length,6,'all original wallet and personal transaction rows are preserved');
const momoCopy=db.transactions.find(x=>x.id==='momo-copy');
assert.equal(momoCopy.amount,2000);
assert.equal(momoCopy.txId,'MOMO-1');
assert.equal(momoCopy.category,'Savings / investments','link cleanup preserves the original MoMo category; the V3 user-rule migration reclassifies it separately');
assert.equal(momoCopy.investmentTransactionId,undefined);
assert.equal(momoCopy.economicEventType,undefined);
const momoLinked=db.transactions.find(x=>x.id==='momo-linked-statement');
assert.equal(momoLinked.investmentTransactionId,undefined,'MoMo must not retain a link to an independent IC Wealth entry');
assert.equal(momoLinked.economicEventType,undefined);
assert.equal(momoLinked.category,'Savings / investments');
const momoForex=db.transactions.find(x=>x.id==='momo-forex');
assert.equal(momoForex.category,'Forex trading','link cleanup preserves the MoMo row category while retaining Forex as context');
assert.equal(momoForex.transactionContext,'Forex');
assert.ok(momoForex.contextTags.includes('Forex'));
const momoLoan=db.transactions.find(x=>x.id==='momo-loan');
assert.equal(momoLoan.category,'Loan received','genuine MoMo loan classifications must remain eligible for Loans & Debts');
const icw=db.investmentTxs.find(x=>x.id==='icw-entry');
assert.equal(icw.sourceEngine,'IC Wealth statement');
assert.equal(icw.statementReference,'ICW-001');
assert.equal(icw.sourceWalletTransactionId,undefined,'real IC Wealth statement entry is preserved but unlinked from MoMo');
assert.equal(icw.walletTransactionId,undefined);
const manual=db.investmentTxs.find(x=>x.id==='manual-entry');
assert.equal(manual.walletTransactionId,'cash-entry','unrelated non-MoMo investment link is preserved');

const bankInvestment=db.investmentTxs.find(x=>x.id==='bank-mislabelled');
assert.equal(bankInvestment.sourceEngine,'Bank statement','legacy false MoMo provenance must be corrected from the linked bank transaction');
assert.equal(bankInvestment.walletTransactionId,'bank-entry','the legitimate bank investment link must be preserved');
assert.equal(bankInvestment.sourceWalletTransactionId,'bank-entry','the bank source transaction reference must remain intact');

assert.equal(db.investmentTrades.length,1,'real share trades are preserved');
assert.equal(db.savings.length,2,'user portfolios and valuations are preserved');
assert.equal(db.savings.find(x=>x.id==='icw').marketValue,100.89);
assert.equal(db.migrations.momoInvestmentLinksV1,true);
const snapshot=JSON.stringify(db);
assert.equal(run(db),false,'migration is idempotent');
assert.equal(JSON.stringify(db),snapshot,'repeat startup does not change records again');
console.log('Legacy MoMo investment-link cleanup tests passed: original wallet rows, independent statement investments, trades and valuations are preserved.');
