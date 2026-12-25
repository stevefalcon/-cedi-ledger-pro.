'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');

// Portfolio names are user data. Broad crypto/provider keyword filtering must never delete them.
assert.ok(!html.includes("!/crypto|binance|bybit|usdt|btc/i.test((s.name||'')+(s.provider||'')+(s.type||''))"));
assert.match(html,/db\.savings=Array\.isArray\(db\.savings\)\?db\.savings:\[\]/);

// Account assignment is workspace-aware. Unknown or cross-workspace accounts stay unassigned.
const accountStart=html.indexOf('function resolveAIImportAccount(');
const accountEnd=html.indexOf('function normalizeAISaleAmounts(',accountStart);
assert.ok(accountStart>=0&&accountEnd>accountStart);
const resolve=new Function('wsOf',html.slice(accountStart,accountEnd)+';return resolveAIImportAccount;')(
  a=>a.ws||(/business/i.test(a.name)?'business':'personal')
);
const accounts=[{id:'p',name:'Personal MoMo',ws:'personal'},{id:'b',name:'Palm Oil Cash',ws:'business'}];
assert.equal(resolve('transaction','b',accounts,'b','','personal'),'','personal transaction must not be assigned to a business wallet');
assert.equal(resolve('transaction','p',accounts,'b','','personal'),'p');
assert.equal(resolve('transaction','',accounts,'b','','personal'),'','business default must not become a personal default');
assert.equal(resolve('transaction','b',accounts,'','', 'business'),'','business workspace must not be assigned a wallet');
assert.equal(resolve('transaction','p',accounts,'','', 'business'),'','business workspace must not use a personal wallet');
assert.equal(resolve('personalReceivable','b',accounts,'b',''),'','personal receivable must not use a business wallet');
assert.equal(resolve('personalReceivable','',accounts,'','p'),'','personal receivable must remain unassigned without source account evidence');
assert.equal(resolve('palmSale','b',accounts,'b',''),'','business sale imports must remain in the business ledger, not a wallet');
assert.equal(resolve('palmSale','',accounts,'b',''),'','business ledger events must not inherit an unknown default wallet');

// Identical rows without unique source IDs are retained for human review, not discarded.
const dedupeStart=html.indexOf('function importRecordSignature(');
const dedupeEnd=html.indexOf('function isDuplicatePersonalReceivable(',dedupeStart);
assert.ok(dedupeStart>=0&&dedupeEnd>dedupeStart);
const helpers=new Function(html.slice(dedupeStart,dedupeEnd)+';return {importRecordSignature,dedupeStagedRecords,reviewStagedImportDuplicates,canonicalInvestmentPlatform};')();
const staged=helpers.dedupeStagedRecords([
  {kind:'transaction',date:'2026-11-01',type:'Income',amount:50,description:'Cash received'},
  {kind:'transaction',date:'2026-11-01',type:'Expense',amount:50,description:'Cash received'},
  {kind:'transaction',date:'2026-11-01',type:'Income',amount:50,description:'Cash received'}
]);
assert.equal(staged.length,3,'no source rows may be silently removed');
assert.equal(staged[0].needsReview,undefined);
assert.equal(staged[1].needsReview,undefined,'transaction direction must distinguish otherwise identical rows');
assert.equal(staged[2].needsReview,true,'same-direction identical rows without IDs must be marked for review');
assert.match(staged[2].duplicateWarning,/no unique source ID/);
const sameId=helpers.dedupeStagedRecords([{kind:'transaction',txId:'X1',date:'2026-11-01',type:'Income',amount:5},{kind:'transaction',txId:'X1',date:'2026-11-01',type:'Income',amount:5}]);
assert.equal(sameId.length,2,'duplicate source IDs remain visible for review');
assert.equal(sameId[1].needsReview,true);
const duplicateReview=helpers.reviewStagedImportDuplicates([
 {kind:'transaction',txId:'SAVED-1',date:'2026-11-01',type:'Income',amount:10},
 {kind:'transaction',txId:'NEW-1',date:'2026-11-02',type:'Expense',amount:5},
 {kind:'transaction',txId:'NEW-1',date:'2026-11-02',type:'Expense',amount:5}
],id=>id==='SAVED-1');
assert.equal(duplicateReview.length,3,'existing and within-file duplicate rows must all remain visible');
assert.equal(duplicateReview[0].needsReview,true,'previously imported source IDs must be flagged, not dropped');
assert.equal(duplicateReview[1].needsReview,undefined,'first occurrence of a new source ID remains clean');
assert.equal(duplicateReview[2].needsReview,true,'repeated source IDs within one file must be flagged');
assert.match(duplicateReview[0].duplicateWarning,/already exists/);
assert.match(duplicateReview[2].duplicateWarning,/more than once/);
const notebookParserStart=html.indexOf('function readBulkText(){');
const notebookParserEnd=html.indexOf('function resolveBusinessWalletHint(',notebookParserStart);
assert.ok(notebookParserStart>=0&&notebookParserEnd>notebookParserStart,'notebook parser must be identifiable');
const notebookParser=html.slice(notebookParserStart,notebookParserEnd);
assert.ok(!notebookParser.includes('if(isDuplicateTxId(txId))return;'),'notebook rows with previously imported IDs must reach duplicate review rather than being silently discarded');
assert.ok(notebookParser.includes('reviewStagedImportDuplicates(items,isDuplicateTxId)'),'notebook rows must be flagged by the shared duplicate review stage');


assert.equal(helpers.canonicalInvestmentPlatform('ICLF'),'IC Wealth Liquidity Fund');
assert.equal(helpers.canonicalInvestmentPlatform('TradeLive Cash'),'IC TradeLive Cash');
assert.equal(helpers.canonicalInvestmentPlatform('TradeLive Equities'),'IC TradeLive Equities');
const investmentRows=helpers.dedupeStagedRecords([
  {kind:'investmentPortfolioSnapshot',date:'2025-01-15',platform:'IC Wealth Liquidity Fund',marketValue:100,amount:0},
  {kind:'investmentPortfolioSnapshot',date:'2025-01-15',platform:'IC TradeLive Cash',marketValue:17.5,amount:0},
  {kind:'investmentPortfolioSnapshot',date:'2025-01-15',platform:'IC TradeLive Equities',marketValue:33.8,amount:0},
  {kind:'investmentHolding',date:'2025-01-15',platform:'IC TradeLive Equities',symbol:'AAA',isin:'GH0000000001',quantity:10,averageCost:1.1,marketPrice:1.2,marketValue:12},
  {kind:'investmentHolding',date:'2025-01-15',platform:'IC TradeLive Equities',symbol:'BBB',isin:'GH0000000002',quantity:10,averageCost:1.1,marketPrice:1.2,marketValue:12},
  {kind:'investmentTrade',date:'2025-01-15',platform:'IC TradeLive Equities',symbol:'AAA',side:'Buy',quantity:2,unitPrice:1.2,fees:0.1},
  {kind:'investmentTrade',date:'2025-01-15',platform:'IC TradeLive Equities',symbol:'BBB',side:'Sell',quantity:2,unitPrice:1.2,fees:0.1},
  {kind:'palmProduction',date:'2025-01-15',batchName:'Morning batch',baskets:10,litres:30,edible:25,nonEdible:5},
  {kind:'palmProduction',date:'2025-01-15',batchName:'Afternoon batch',baskets:10,litres:30,edible:25,nonEdible:5},
  {kind:'palmStockMovement',date:'2025-01-15',direction:'out',counterparty:'Supplier A',quantity:5,unit:'gallons'},
  {kind:'palmStockMovement',date:'2025-01-15',direction:'out',counterparty:'Supplier B',quantity:5,unit:'gallons'}
]);
assert.equal(investmentRows.length,11);
assert.ok(investmentRows.every(x=>!x.duplicateWarning),'different portfolio classes, securities, trades, production batches and counterparties must not be falsely marked as duplicates');

// Imported investment cash movements must create correctly classified portfolio accounts.
assert.match(html,/const portfolioType=\/cash\|liquidity\/i\.test\(platform\)\?'Money Market \/ Liquidity':\/equities\|shares\|mfund\|mutual fund\/i\.test\(platform\)\?'Mutual Fund \/ Shares':'Investment Account'/);
assert.match(html,/name:platform\+' Account',[\s\S]{0,180}type:portfolioType/);

// A wallet transaction matched to an existing investment ledger movement must
// link without applying the same deposit/withdrawal to cached market value twice.
assert.ok(html.includes('const createdFromWallet=!inv;'));
const syncStart=html.indexOf('function syncInvestmentTransactionFromWallet(t){');
const syncEnd=html.indexOf('function postTx(t){',syncStart);
assert.ok(syncStart>=0&&syncEnd>syncStart,'investment wallet synchronizer must be testable');
const syncSource=html.slice(syncStart,syncEnd);
assert.match(syncSource,/if\(createdFromWallet&&portfolio\.marketValue!==null/);
assert.ok(!syncSource.includes('if(portfolio.marketValue!==null&&portfolio.marketValue!==undefined&&(!portfolio.snapshotDate'), 'cached valuation must not be adjusted for an already-existing linked investment record');

// Investment reconciliation must prefer stable statement IDs and must never
// create a fresh movement when multiple linked ledger entries match ambiguously.
assert.ok(html.includes("const sourceId=String(x.txId||'').trim().toLowerCase();"));
assert.ok(html.includes("const sourceMatches=sourceId?investmentRows.filter"));
assert.ok(html.includes("const candidates=sourceMatches.length?sourceMatches:matchingLedgerRows;"));
assert.ok(html.includes("if(candidates.length>1){"));
assert.ok(html.includes("No new entry was created; reconcile the duplicates before importing this movement."));
assert.ok(html.includes("savedInvestment.sourceWalletTransactionId=wallet.id"));
assert.ok(html.includes("wallet.economicEventType='investment_transfer'"));

// Both active business ledgers accept expenses, and palm costs require a specific purpose.
assert.match(html,/coconutCost:'Coconut farm operating cost'/);
assert.match(html,/const allowedKinds=new Set\([^;]*'coconutCost'/);
assert.ok(html.includes("if(x.kind==='palmCost')return amount>0&&!!String(x.costCategory||x.category||'').trim()"));
assert.match(html,/db\.business\.coconut\.costs\.push\(/);
assert.match(html,/db\.business\.palm\.costs\.push\([^\n]*category:x\.costCategory\|\|x\.category\|\|'Unclassified — review'/);
assert.match(html,/Blue Penguin is an ordinary personal transaction counterparty/);
assert.equal(html.includes("db.transactions=(db.transactions||[]).filter(t=>{if(isBluePenguinRecord(t))"),false);
const importCommitStart=html.indexOf('const importRollbackSnapshot=JSON.stringify(db);');
const importCommitEnd=html.indexOf('async function handleUniversalFile(e)',importCommitStart);
assert.ok(importCommitStart>=0&&importCommitEnd>importCommitStart,'import commit must have an explicit rollback boundary');
const importCommitCode=html.slice(importCommitStart,importCommitEnd);
assert.ok(importCommitCode.includes('catch(importError)'), 'unexpected commit errors must enter rollback handling');
assert.ok(importCommitCode.includes('db=JSON.parse(importRollbackSnapshot)'), 'failed commit must restore the pre-import in-memory ledger');
assert.ok(importCommitCode.includes('stagedTextRecords=importStagedSnapshot'), 'failed commit must preserve staged rows for correction and retry');
// Unmatched source-row diagnostics must surface missing dates and money amounts
// instead of silently omitting financially meaningful notebook lines.
assert.ok(html.includes('const candidate='),'unmatched-line diagnostics must identify financial source rows');
assert.ok(html.includes('missingAmountRows=0,missingDateRows=0'),'diagnostics must count missing money amounts and dates');
assert.ok(html.includes('missing dates and money amounts have not been invented'),'diagnostics must explain that missing fields are not guessed');
// Coconut credit imports must preserve the full credit total and any explicit
// initial payment as separate paid/balance components.
const creditHelperStart=html.indexOf('function inferCoconutCreditPayment(');
const creditHelperEnd=html.indexOf('function resolveAIImportAccount(',creditHelperStart);
assert.ok(creditHelperStart>=0&&creditHelperEnd>creditHelperStart);
const inferCreditPayment=new Function('r2',html.slice(creditHelperStart,creditHelperEnd)+';return inferCoconutCreditPayment;')((n)=>Math.round((Number(n)+Number.EPSILON)*100)/100);
assert.deepEqual(inferCreditPayment('Maa Zalia bought on credit; total GH₵100, paid GH₵40 now',100),{total:100,paid:40,paymentStatus:'Partially Paid',needsReview:false,error:''});
assert.deepEqual(inferCreditPayment('Maa Zalia credit; paid GH₵20, total GH₵75',20),{total:75,paid:20,paymentStatus:'Partially Paid',needsReview:false,error:''});
assert.deepEqual(inferCreditPayment('Maa Zalia owes GH₵55; unpaid',55),{total:55,paid:0,paymentStatus:'Unpaid',needsReview:false,error:''});
assert.equal(inferCreditPayment('Maa Zalia credit total GH₵50, paid GH₵60',50).needsReview,true);
// Settled share sales release average-cost basis and accumulate realised P/L
// net of allocated broker fees; the portfolio screen exposes the cumulative result.
assert.ok(html.includes("const allocatedFees=r2(Number(t.fees||0)*q/Math.max(Number(t.quantity||0),0.000001));"));
assert.ok(html.includes("const netProceeds=r2(q*Number(t.unitPrice||0)-allocatedFees);"));
assert.ok(html.includes("const costReleased=r2(q*oldCost);"));
assert.ok(html.includes("const realisedGain=r2(netProceeds-costReleased);"));
assert.ok(html.includes("t.realisedGain=r2(Number(t.realisedGain||0)+realisedGain);"));
assert.ok(html.includes("realisedGain:t._lastSettlementAccounting.realisedGain"));
assert.ok(html.includes("const realisedGain=sum(trades,t=>Number(t.realisedGain||0));"));
assert.ok(html.includes("stat('Realised gain / loss',money(realisedGain)"));
assert.ok(html.includes("h.marketValue=r2(Math.max(0,Number(h.marketValue)*(oldQty-q)/Math.max(oldQty,0.000001)))"),'partial share sales must reduce cached holding value in proportion to settled shares');
assert.ok(html.includes("h.marketValue=r2(Number(h.marketValue)+q*Number(h.price||t.unitPrice||0))"),'share purchases must increase a cached holding value by the current per-share price');

// Personal financial reports must exclude transfers by economic-event metadata,
 // even when an import omitted or changed the visible category.
assert.ok(html.includes("const isOrdinaryPersonalCashflow=t=>!t.economicEventType?.includes('transfer')"));
assert.ok(html.includes("!t.isInternalTransfer&&!excl.includes(t.category)"));
assert.ok(html.includes("const reportPersonalIncome=personalTx.filter(t=>t.type==='Income'&&isOrdinaryPersonalCashflow(t));"));
assert.ok(html.includes("const reportPersonalExpenses=personalTx.filter(t=>t.type==='Expense'&&isOrdinaryPersonalCashflow(t));"));
assert.ok(html.includes("reportPersonalExpenses.forEach(t=>{const k=t.category||'Uncategorised';"));

// Investment reporting must keep capital movements, valuation changes, and realised gains distinct.
assert.ok(html.includes("const investmentMarketValue=r2(sum(db.savings||[],portfolioBalance));"));
assert.ok(html.includes("const investmentCostBasis=r2(sum(db.savings||[],portfolioCostBasis));"));
assert.ok(html.includes("x.kind==='Interest / Gain'"));
assert.ok(html.includes("x.kind==='Fee'"));
assert.ok(html.includes("x.side==='Sell'),x=>x.realisedGain"));
assert.ok(html.includes('Investment performance (separate from personal cash flow)'));
assert.ok(html.includes('Deposits and withdrawals are capital movements, not income or expenses.'));

// Twelve-month reporting groups records by entry dates and labels business costs as recorded costs, not cash paid or profit.
assert.ok(html.includes("Array.from({length:12},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-(11-i));"));
assert.ok(html.includes("String(t.date||'').startsWith(m)"));
assert.ok(html.includes("String(x.date||'').startsWith(m)"));
assert.ok(html.includes('Monthly financial performance · Last 12 months'));
assert.ok(html.includes('Business figures are recorded sales and recorded purchase/operating costs by entry date; they are not monthly net profit or cash received.'));
assert.ok(html.includes('money(income-expense)'));

// Wallet reconciliation separates operating cash flow from internal transfers.
const ledgerCore=require('./ledger-core.js');
const walletRecon=ledgerCore.accountReconciliation(
 [{id:'personal',name:'Personal MoMo',ws:'personal',opening:100},{id:'business',name:'Business Cash',ws:'business',opening:50}],
 [
  {account:'personal',date:'2026-11-30',type:'Income',amount:20},
  {account:'personal',date:'2026-12-02',type:'Income',amount:30},
  {account:'personal',date:'2026-12-03',type:'Expense',amount:5},
  {account:'personal',date:'2026-12-04',type:'Expense',category:'Internal Transfer',xfer:'X1',amount:10},
  {account:'business',date:'2026-12-04',type:'Income',category:'Internal Transfer',xfer:'X1',amount:10}
 ],'2026-12');
assert.equal(walletRecon.accounts[0].periodOpening,120);
assert.equal(walletRecon.accounts[0].income,30);
assert.equal(walletRecon.accounts[0].expense,5);
assert.equal(walletRecon.accounts[0].transferOut,10);
assert.equal(walletRecon.accounts[0].netMovement,15);
assert.equal(walletRecon.accounts[0].periodClosing,135);
assert.equal(walletRecon.accounts[0].currentBalance,135);
assert.equal(walletRecon.accounts[1].transferIn,10);
assert.equal(walletRecon.accounts[1].periodClosing,60);
assert.ok(walletRecon.accounts[0].warnings.some(x=>x.includes('Opening balance date is not recorded')));
assert.equal(walletRecon.mutates,false);
assert.ok(html.includes('Personal wallet reconciliation ·'));
assert.ok(!html.includes('Business wallet reconciliation ·'),'business reports must not expose a second wallet reconciliation');

console.log('Pocket Finance import safety tests passed: portfolio preservation, workspace-safe account assignment, duplicate review, and coconut/palm cost classification.');

// Import confirmation must not clear staged rows when both durable storage copies fail.
const bulkConfirmStart=html.indexOf('async function confirmBulkText(');
const bulkConfirmEnd=html.indexOf('\nasync function handleUniversalFile(',bulkConfirmStart);
assert.ok(bulkConfirmStart>=0&&bulkConfirmEnd>bulkConfirmStart,'bulk import commit handler must exist');
const bulkConfirmCode=html.slice(bulkConfirmStart,bulkConfirmEnd);
assert.ok(bulkConfirmCode.includes('await vaultWriteQueue'),'import confirmation must wait for queued storage writes');
assert.ok(bulkConfirmCode.includes('primarySaveAvailable')&&bulkConfirmCode.includes('recoverySaveAvailable'),'unencrypted import must require at least one durable storage copy');
assert.ok(bulkConfirmCode.includes('if(vaultEncryptionEnabled&&!recoverySaveAvailable)'),'encrypted import must require the encrypted recovery vault confirmation');
assert.ok(bulkConfirmCode.includes('stagedTextRecords=importStagedSnapshot'),'failed persistence must retain the staged import for retry');
assert.match(html,/db\.storageMeta\.primaryStorageStatus='available'/,'successful primary local storage writes must be tracked');
assert.match(html,/db\.storageMeta\.primaryStorageStatus='failed'/,'failed primary local storage writes must be tracked');
