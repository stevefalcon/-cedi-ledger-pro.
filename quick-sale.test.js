'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function parseQuickPalmSale(');
const end=html.indexOf('function quickParseNotebook()',start);
assert.ok(start>=0&&end>start,'quick sale parser must exist in the application');
const parseQuickPalmSale=new Function(html.slice(start,end)+'; return parseQuickPalmSale;')();

const cases=[
  ['I sold 2 gallons of oil to Maa Zalia at a unit price of 350',{customer:'Maa Zalia',quantity:2,unitPrice:350,total:700,paid:0,balance:700,paymentStatus:'Unspecified'}],
  ['Sis Yaa 4 gal edible 1400 paid 1000',{customer:'Sis Yaa',quantity:4,unitPrice:350,total:1400,paid:1000,balance:400,paymentStatus:'Part-paid'}],
  ['Sis Olivia 2 gal edible 700 credit 2 empty gallons',{customer:'Sis Olivia',quantity:2,unitPrice:350,total:700,paid:0,balance:700,paymentStatus:'Unpaid',containersDelivered:2}],
  ['Sold 3 gallons at GH₵350 per gallon, fully paid',{quantity:3,unitPrice:350,total:1050,paid:1050,balance:0,paymentStatus:'Paid in full'}],
  ['Sis Example sold 4 edible gallons @ GH₵350 = GH₵1,400; GH₵0 paid; 4 empty gallons delivered.',{customer:'Sis Example',quantity:4,unitPrice:350,total:1400,paid:0,balance:1400,paymentStatus:'Unpaid',product:'Edible oil',containersDelivered:4}],
  ['Sis Example sold 2 non-edible gallons @ GH₵50 = GH₵100; GH₵25 paid',{customer:'Sis Example',quantity:2,unitPrice:50,total:100,paid:25,balance:75,paymentStatus:'Part-paid',product:'Non-edible oil'}],
  ['Maa Zalia 2 gallons at GH₵350 paid GH₵800',{error:true}],
  ['Fuel 120 momo',null]
];
for(const [input,expected] of cases){
  const actual=parseQuickPalmSale(input);
  if(expected===null){assert.equal(actual,null,input);continue;}
  if(expected.error){assert.match(actual.error,/exceeds the sale total/,input);continue;}
  for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,input+' ('+key+')');
}
console.log('Cedi Ledger Pro quick palm sale tests passed: unit-price multiplication, customer extraction, unspecified/unpaid/partial/full payments, container count, overpayment rejection and non-sale fallback.');

const importHelperStart=html.indexOf('function resolveBusinessWalletHint(');
const importHelperEnd=html.indexOf('async function categorizeWithOpenAI()',importHelperStart);
assert.ok(importHelperStart>=0&&importHelperEnd>importHelperStart,'business wallet and AI import account helpers must exist');
const importHelpers=new Function('r2','money',html.slice(importHelperStart,importHelperEnd)+'; return {resolveBusinessWalletHint,inferPalmPurchasePaid,resolveAIImportAccount};')(
  n=>Math.round((Number(n)||0)*100)/100,n=>'GH₵ '+Number(n).toFixed(2)
);
const importAccounts=[{id:'p',name:'Personal MoMo'},{id:'b',name:'Business MoMo'}];
assert.equal(importHelpers.resolveBusinessWalletHint('Maa Zalia paid 100',importAccounts),null);
assert.equal(importHelpers.resolveBusinessWalletHint('Maa Zalia paid 100 from Business MoMo',importAccounts),null,'business payments must never resolve to a business wallet');
assert.equal(importHelpers.resolveBusinessWalletHint('Maa Zalia paid 100 from MoMo',importAccounts),null);
assert.equal(importHelpers.resolveBusinessWalletHint('cash sale',importAccounts),null);
assert.equal(importHelpers.inferPalmPurchasePaid('Sofo Kwansah 40 baskets 800',800),0);
assert.equal(importHelpers.inferPalmPurchasePaid('Sofo Kwansah 40 baskets 800 paid 500',800),500);
assert.equal(importHelpers.inferPalmPurchasePaid('Sofo Kwansah 40 baskets 800 paid in full',800),800);
assert.equal(importHelpers.resolveAIImportAccount('palmSale','',importAccounts,'p','p'),'');
assert.equal(importHelpers.resolveAIImportAccount('palmSale','Business MoMo',importAccounts,'p','p'),'','business sales must never be assigned to a wallet');
assert.equal(importHelpers.resolveAIImportAccount('transaction','Business MoMo',importAccounts,'b','p','business'),'','business transaction imports must not create business-wallet entries');
assert.equal(importHelpers.resolveAIImportAccount('transaction','',importAccounts,'b','p'),'','wallet must remain unassigned when the source does not name an account');
assert.equal(importHelpers.resolveAIImportAccount('investment','',importAccounts,'b','p'),'','investment cash movements must not inherit an unspecified wallet');
console.log('Pocket Finance account-separation tests passed: business-ledger receipts do not create wallets and unpaid purchases remain unpaid.');
const aiSaleStart=html.indexOf('function normalizeAISaleAmounts(');
const aiSaleEnd=html.indexOf('async function categorizeWithOpenAI()',aiSaleStart);
assert.ok(aiSaleStart>=0&&aiSaleEnd>aiSaleStart,'AI sale amount normalizer must exist');
const normalizeAISaleAmounts=new Function('r2','money',html.slice(aiSaleStart,aiSaleEnd)+'; return normalizeAISaleAmounts;')(
  n=>Math.round((Number(n)||0)*100)/100,
  n=>'GH₵ '+Number(n).toFixed(2)
);
const aiSaleCases=[
  [{quantity:2,unitPrice:350,total:700,amount:700},{total:700,mismatch:false,corrected:false}],
  [{quantity:2,unitPrice:350,total:650,amount:650},{total:650,mismatch:true,corrected:false}],
  [{quantity:2,unitPrice:350},{total:700,mismatch:false,corrected:false}],
  [{quantity:2,unitPrice:350,amount:700},{total:700,mismatch:false,corrected:false}],
  [{quantity:2,unitPrice:350,total:350,amount:350,description:'I sold 2 gallons of oil at a unit price of GH₵350'},{total:700,mismatch:false,corrected:true}],
  [{quantity:2,unitPrice:350,total:350,amount:350,description:'2 gallons sold; total GH₵350'},{total:350,mismatch:true,corrected:false}]
];
for(const [input,expected] of aiSaleCases){
  const actual=normalizeAISaleAmounts(input);
  assert.equal(actual.total,expected.total);
  assert.equal(actual.amount,expected.total);
  assert.equal(actual.notes.includes('Stated total preserved.'),expected.mismatch);
  assert.equal(actual.notes.includes('Corrected AI amount'),expected.corrected);
}
console.log('Pocket Finance AI sale import tests passed: explicit totals are preserved, mismatches are flagged, and missing totals are calculated.');
const coconutStart=html.indexOf('function parseQuickCoconutSale(');
const coconutEnd=html.indexOf('function quickParseNotebook()',coconutStart);
assert.ok(coconutStart>=0&&coconutEnd>coconutStart,'quick coconut sale parser must exist in the application');
const parseQuickCoconutSale=new Function(html.slice(coconutStart,coconutEnd)+'; return parseQuickCoconutSale;')();
const coconutCases=[
  ['I sold 20 coconuts to Maa Zalia at GH₵3 each',{customer:'Maa Zalia',quantity:20,unitPrice:3,total:60,paid:0,balance:60,paymentStatus:'Unspecified'}],
  ['Maa Zalia sold 10 coconuts at 5 each paid 30',{customer:'Maa Zalia',quantity:10,unitPrice:5,total:50,paid:30,balance:20,paymentStatus:'Part-paid'}],
  ['Sold 15 coconuts to Sis Yaa at 4 each on credit',{customer:'Sis Yaa',quantity:15,unitPrice:4,total:60,paid:0,balance:60,paymentStatus:'Unpaid'}],
  ['Sold 10 coconuts to Maa Zalia at 3 each fully paid',{customer:'Maa Zalia',quantity:10,unitPrice:3,total:30,paid:30,balance:0,paymentStatus:'Paid in full'}],
  ['Sold 2.5 coconuts to Sis Yaa at 3 each',{error:true}],
  ['Sold 10 coconuts to Maa Zalia at 3 each paid 50',{error:true}],
  ['Maa Zalia owes 15 coconut',null]
];
for(const [input,expected] of coconutCases){
  const actual=parseQuickCoconutSale(input);
  if(expected===null){assert.equal(actual,null,input);continue;}
  if(expected.error){assert.ok(actual.error,input);continue;}
  for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,input+' ('+key+')');
}
console.log('Cedi Ledger Pro quick coconut sale tests passed: quantity × unit price, customer extraction, unspecified/credit/partial/full payments, fractional quantity rejection and overpayment rejection.');

const coconutCashParserStart=html.indexOf('function parseQuickCoconutCashSale(');
const coconutCashParserEnd=html.indexOf('function quickParseNotebook()',coconutCashParserStart);
assert.ok(coconutCashParserStart>=0&&coconutCashParserEnd>coconutCashParserStart,'quick coconut cash-sale parser must exist');
const parseQuickCoconutCashSale=new Function('r2',html.slice(coconutStart,coconutCashParserEnd)+'; return parseQuickCoconutCashSale;')(n=>Math.round((Number(n)||0)*100)/100);
assert.deepEqual(parseQuickCoconutCashSale('Nov 12 — cash/direct sales GH₵30','2026-11-12'),{kind:'coconutCashSale',date:'2026-11-12',customer:'Cash sales',quantity:0,amount:30,notes:'Nov 12 — cash/direct sales GH₵30'});
assert.deepEqual(parseQuickCoconutCashSale('Cash sale: 10 coconuts to Maa Zalia at GH₵3 each','2026-11-12'),{kind:'coconutCashSale',date:'2026-11-12',customer:'Maa Zalia',quantity:10,amount:30,notes:'Cash sale: 10 coconuts to Maa Zalia at GH₵3 each'});
assert.equal(parseQuickCoconutCashSale('Maa Zalia sold 10 coconuts on credit GH₵30','2026-11-12'),null,'credit sales must not be misclassified as cash sales');
assert.equal(parseQuickCoconutCashSale('Cash/direct sales GH₵30; Maa Zalia paid GH₵10 toward an old debt','2026-11-12').amount,30,'a later unrelated amount must not replace the cash-sale total');
assert.equal(parseQuickCoconutCashSale('Cash sale: 10 coconuts to Maa Zalia at GH₵3 each; unpaid','2026-11-12'),null,'explicit unpaid status must not be overwritten by cash-sale wording');
assert.equal(parseQuickCoconutCashSale('Cash sale: 10 coconuts to Maa Zalia at GH₵3 each; paid GH₵10','2026-11-12'),null,'explicit part-payment must be preserved by the ordinary sale parser');
const partPaidCashSale=parseQuickCoconutSale('Cash sale: 10 coconuts to Maa Zalia at GH₵3 each; paid GH₵10');
assert.equal(partPaidCashSale.paymentStatus,'Part-paid','an explicit partial payment must override the generic cash-sale wording');
assert.equal(partPaidCashSale.balance,20);

assert.match(html,/const coconutCash=parseQuickCoconutCashSale\(raw,today\)/,'quick entry must route direct coconut cash sales into the coconut sales ledger');
assert.match(html,/paymentStatus:'Paid in full'/,'quick-entry coconut cash sales must be recorded as paid');
assert.doesNotMatch(html,/description:'Coconut cash sale: '\+coconutCash\.customer/,'quick-entry coconut cash sales must not create a business-wallet transaction');
assert.match(html,/if\(section==='coconut'&&!isRepayment\)[\s\S]*?parseQuickCoconutCashSale\(line,date\)/,'offline text import must route coconut cash-sale lines into the Coconut ledger');
assert.ok(html.includes("x.error?'<b class=\"negative\">"),'import preview must visibly flag malformed coconut cash-sale rows');
assert.match(html,/customer:x\.customer\|\|x\.person\|\|\'Cash sales\'/,'cash sale import must preserve a named customer when supplied');
console.log('Pocket Finance coconut cash-sale import tests passed: direct cash totals, named cash customers, quantity preservation and credit-sale exclusion.');


const seedStart=html.indexOf('function seedRecords(d){');
const seedEnd=html.indexOf('function sampleData()',seedStart);
assert.ok(seedStart>=0&&seedEnd>seedStart,'opening business records must be seedable');
const seedRecords=new Function('id','r2',html.slice(seedStart,seedEnd)+'; return seedRecords;')(
  (()=>{let n=0;return()=>String(++n)})(),
  n=>Math.round((Number(n)||0)*100)/100
);
const seeded={business:{palm:{},coconut:{}},suppliers:[],containers:{},collections:[]};
seedRecords(seeded);
const sofoPurchase=seeded.business.palm.purchases.find(x=>x.supplier==='Sofo Kwansah'&&x.date==='2026-10-22');
assert.ok(sofoPurchase,'Sofo Kwansah 22 October purchase must be present');
assert.equal(sofoPurchase.total,1040);
assert.equal(sofoPurchase.advanceUsed,600);
assert.equal(sofoPurchase.paid,0,'GH₵440 was not paid in cash');
assert.equal(sofoPurchase.balance,440,'the unpaid supplier balance must remain payable');

const ledgerStart=html.indexOf('function defaultLedger(t){');
const ledgerEnd=html.indexOf('function ledgerOf',ledgerStart);
assert.ok(ledgerStart>=0&&ledgerEnd>ledgerStart,'MoMo ledger classification must exist');
const momoGuardStart=html.indexOf('function isMomoLedgerTransaction(t){');
const momoGuardEnd=html.indexOf('function isLoanLedgerCategory',momoGuardStart);
assert.ok(momoGuardStart>=0&&momoGuardEnd>momoGuardStart,'single MTN MoMo wallet guard must exist');
const momoGuardSource=html.slice(momoGuardStart,momoGuardEnd);
const defaultLedger=new Function('db','wsOf',momoGuardSource+html.slice(ledgerStart,ledgerEnd)+'; return defaultLedger;')(
  {accounts:[{id:'personal',name:'Personal MoMo'},{id:'business',name:'Business MoMo'}]},
  a=>a.ws||(/business/i.test(a.name)?'business':'personal')
);
assert.equal(defaultLedger({src:'stmt',category:'Business income',description:'MoMo payment: Maa Zalia'}),'personal','unassigned statement rows must not be treated as business receipts');
assert.equal(defaultLedger({src:'stmt',category:'Business income',description:'MoMo payment: Maa Zalia',account:'business'}),'momo','even legacy Business MoMo wallet rows must remain in the single MoMo register');
assert.equal(defaultLedger({src:'stmt',category:'Other',description:'MoMo payment: Maa Zalia'}),'personal','unassigned statement rows remain unassigned to the MoMo register');
assert.equal(defaultLedger({category:'Savings / investments',account:'business'}),'momo','investment-labelled transactions attached to a MoMo wallet must remain MoMo-only');
assert.equal(defaultLedger({category:'Other',account:'personal'}),'momo','manual transactions on the MTN MoMo wallet remain in the MoMo register');
assert.equal(defaultLedger({category:'Other',account:'business'}),'momo','legacy business-labelled MoMo wallet rows must never become Business ledger activity');
assert.match(html,/ledgerOf\(t\)==='business'&&t\.type==='Income'/,'MoMo-to-customer invoice matching must require explicit Business classification');
console.log('Cedi Ledger Pro MoMo separation tests passed: personal default, savings/investments, wallet choice and explicit business-only matching.');

const statementBlock=html.slice(html.indexOf('function readBulkText(){'),html.indexOf('function autoLoadRecords()',html.indexOf('function readBulkText(){')));
assert.match(html,/momoZeroValueEvents\.push/,'zero-value MoMo statement events must be preserved in import audit history instead of silently discarded');
assert.match(html,/zero-value MoMo source event\(s\) were retained in the import audit history/,'the import preview must explain why zero-value source events are not posted as cash movements');
assert.match(statementBlock,/seenStatementIds=new Set\(\)/,'MoMo imports must deduplicate transaction IDs inside a single batch');
assert.match(statementBlock,/seenStatementKeys=new Set\(\)/,'MoMo imports without IDs must use a fallback duplicate key');
assert.match(statementBlock,/isDuplicateStatement\(balanceAccountKey,date,m\[4\],txType,amount,description,txId\)/,'statement transactions must pass through account-holder-wallet-scoped duplicate checking');
assert.match(statementBlock,/isDuplicateStatement\(balanceAccountKey,date,'TRANSACTION_FEE'/,'MoMo fee duplicates must use the account-holder wallet');
assert.match(statementBlock,/isDuplicateStatement\(balanceAccountKey,date,'E_LEVY'/,'MoMo levy duplicates must use the account-holder wallet');
assert.match(statementBlock,/src:'stmt',notes:/,'imported MoMo rows must retain their statement source marker');
assert.match(html,/src:x\.src==='stmt'\?'stmt':undefined/,'confirming an import must preserve its statement source marker');
assert.doesNotMatch(statementBlock,/MoMoBoost advance \(covered a shortfall\)/,'balance differences must not invent loan advances');
assert.doesNotMatch(statementBlock,/Unexplained wallet credit/,'balance differences must not invent income');
assert.match(html,/pKey\(d\.person\)===k/,'automatic loan matching must require exact normalized counterparty names');
assert.match(html,/startsWith\('TxID: '\+fee\[1\]\+' '\)/,'MoMo fee entries must inherit the parent transaction\'s ledger');
console.log('Cedi Ledger Pro statement-import tests passed: source preservation, duplicate controls, no inferred loans/credits and exact loan counterparty matching.');

const loanFnStart=html.indexOf('function syncLoanTransaction(t){');
const loanFnEnd=html.indexOf('const walletOpts=',loanFnStart);
assert.ok(loanFnStart>=0&&loanFnEnd>loanFnStart,'loan reconciliation function must exist');
const makeAfterTxSaved=(db)=>{
  const resolveWorkspace=t=>{
    const account=(db.accounts||[]).find(a=>String(a.id)===String(t&&t.account||''));
    const accountWorkspace=account?(account.ws||(/business/i.test(account.name||'')?'business':'personal')):'';
    if(accountWorkspace==='business')return 'business';
    if(t&&(t.ws==='business'||t.businessLedger))return 'business';
    if(accountWorkspace==='personal')return 'personal';
    if(t&&t.ws==='personal')return 'personal';
    return '';
  };
  const momoGuardStart=html.indexOf('function isMomoLedgerTransaction(t){');
  const momoGuardEnd=html.indexOf('function openTxQuickFilter',momoGuardStart);
  assert.ok(momoGuardStart>=0&&momoGuardEnd>momoGuardStart,'MoMo wallet guard and normalizer must be available to transaction saving');
  const momoGuardSource=html.slice(momoGuardStart,momoGuardEnd);
  return new Function('db','pName','pKey','r2','id','today','resolveTransactionWorkspace','mobileTopupCategory',momoGuardSource+html.slice(loanFnStart,loanFnEnd)+'; return afterTxSaved;')(
    db,
    (n,c)=>String(n).replace(/^(?:Loan received|Loan repayment received|Debt repayment|Loan receivable|Loan repayment|Repayment received|Loan given):\\s*/i,'').trim()||'Unlabelled',
    n=>String(n).toLowerCase().replace(/[^a-z]/g,''),
    n=>Math.round((Number(n)||0)*100)/100,
    (()=>{let i=0;return()=>String(++i)})(),
    '2026-11-24',
    resolveWorkspace,
    ()=>''
  );
};
const owedToMe={id:'d1',direction:'Owed to me',person:'Ama Serwaa',principal:100,balance:100,since:'2026-01-01'};
const lentDb={debts:[{...owedToMe}]};
const lentTx={category:'Loan receivable',type:'Expense',description:'Loan given: Ama Serwaa',amount:40,date:'2026-11-24'};
makeAfterTxSaved(lentDb)(lentTx);
assert.equal(lentDb.debts[0].balance,140,'money lent must increase the correct Owed to me balance');
assert.equal(lentTx.debtLink.delta,40,'loan disbursement must be linked for reversal');
const repaymentDb={debts:[{...owedToMe}]};
const repaymentTx={category:'Loan repayment received',type:'Income',description:'Loan repayment received: Ama Serwaa',amount:30,date:'2026-11-24'};
makeAfterTxSaved(repaymentDb)(repaymentTx);
assert.equal(repaymentDb.debts[0].balance,70,'repayment received must reduce the correct Owed to me balance');
assert.equal(repaymentTx.debtLink.delta,-30,'received repayment must be linked for reversal');
const borrowedDb={debts:[]};
const borrowedTx={category:'Loan received',type:'Income',description:'Loan received: Kofi Mensah',amount:200,date:'2026-11-24'};
makeAfterTxSaved(borrowedDb)(borrowedTx);
assert.equal(borrowedDb.debts[0].direction,'I owe','borrowed money must create a liability');
const loanPayDb={debts:[{id:'d2',direction:'I owe',person:'Kofi Mensah',principal:200,balance:200,since:'2026-01-01'}]};
const loanPayTx={category:'Debt repayment',type:'Expense',description:'Debt repayment: Kofi Mensah',amount:50,date:'2026-11-24'};
makeAfterTxSaved(loanPayDb)(loanPayTx);
assert.equal(loanPayDb.debts[0].balance,150,'repayment of borrowed money must reduce the liability');
const totalsStart=html.indexOf('function txTotal(');
assert.match(html.slice(totalsStart,html.indexOf('function businessMetrics',totalsStart)),/Loan receivable.*Loan repayment received/,'loan principal movements must be excluded from ordinary income and expense totals');
assert.match(html,/category:d\.direction==='I owe'\?'Debt repayment':'Loan repayment received'/,'manual repayments must classify money received from borrowers as loan principal returned');
assert.match(html,/category:'Loan receivable'/,'manual lending must be recorded as a receivable, not an ordinary expense');
console.log('Cedi Ledger Pro loan accounting tests passed: lending, repayment received, borrowing, repayment paid and principal reporting.');

assert.match(html,/\['Savings \/ investments','Trading \/ investment income','Debt repayment','Loan received','Loan receivable','Loan repayment received'\]\.includes\(c\)/,'all personal loan movements must default to Personal ledger');
assert.match(html,/const skip=\['Internal Transfer','Loan received','Savings \/ investments','Debt repayment','Loan receivable','Loan repayment received'\]/,'cash forecast must not treat lending as ordinary spending');
assert.match(html,/const excluded=\['Internal Transfer','Loan received','Debt repayment','Savings \/ investments','Loan receivable','Loan repayment received'\]/,'operating cash flow must exclude loan principal movements');
assert.match(html,/Money lent to others/,'statements must report loans given separately');
assert.match(html,/Loan principal collected/,'statements must report principal received separately');
const categoryStart=html.indexOf('const EXPENSE_CATS=[');
const categoryEnd=html.indexOf('];',categoryStart);
const categorySource=html.slice(categoryStart,categoryEnd);
assert.match(categorySource,/'Loan receivable'/,'loan receivable must be an available transaction category');
assert.match(categorySource,/'Loan repayment received'/,'loan repayment received must be an available transaction category');
console.log('Cedi Ledger Pro loan reporting tests passed: personal classification, cash forecast, operating cash flow and category options.');

assert.match(html,/MOMO_HISTORY\.filter\(r=>!\/-GAP\$\|-BOOST\$\//,'bundled history must not stage balance-gap loan estimates as real transactions');
assert.match(html,/const excluded=\['Internal Transfer','Loan received','Debt repayment','Savings \/ investments','Loan receivable','Loan repayment received'\];\s*const inPeriod=/,'Excel operating cash flow must exclude loan principal movements');
assert.match(html,/Loan receivable','Loan repayment received','Charges & Fees'\]\.includes\(t\.category\)/,'safe-to-spend must exclude money lent and principal returned');
console.log('Cedi Ledger Pro final loan flow checks passed: synthetic history filter, Excel cash flow and safe-to-spend.');


// Accounting boundary regression checks: MoMo, palm oil and farm-grown coconut
// must remain distinct unless a user explicitly assigns a transaction elsewhere.
const ledgerStart2=html.indexOf('function defaultLedger(t){');
const ledgerEnd2=html.indexOf('function ledgerOf',ledgerStart2);
assert.ok(ledgerStart2>=0&&ledgerEnd2>ledgerStart2,'ledger defaults must be defined');
const ledgerSource=html.slice(ledgerStart2,ledgerEnd2);
assert.match(ledgerSource,/if\(t\.src==='stmt'\).*?'personal'/s,'MoMo statement activity must default to Personal unless its wallet is explicitly mapped');
assert.match(ledgerSource,/Savings \/ investments.*Debt repayment.*Loan received.*Loan receivable.*Loan repayment received/s,'savings and loan principal movements must remain personal by default');

// Coconut operations are harvest-and-sale based. They must not use a purchased-stock ledger.
const metricsStart=html.indexOf('function businessMetrics(k){');
const metricsEnd=html.indexOf('function businessProfit',metricsStart);
assert.ok(metricsStart>=0&&metricsEnd>metricsStart,'business metrics must exist');
const metricsSource=html.slice(metricsStart,metricsEnd);
const coconutMetricsBranchStart=metricsSource.indexOf('}else{');
const coconutMetricsBranchEnd=metricsSource.indexOf('const inventoryLabel',coconutMetricsBranchStart);
const coconutBranch=metricsSource.slice(coconutMetricsBranchStart,coconutMetricsBranchEnd);
assert.match(coconutBranch,/const harvests=b\.harvests\|\|\[\]/,'coconut costing must start from recorded farm harvests');
assert.match(coconutBranch,/const harvested=sum\(harvests/,'coconut available quantity must derive from harvested coconuts');
assert.doesNotMatch(coconutBranch,/b\.purchases|palmPurchase|purchaseValue/,'coconut accounting must not create or rely on purchased inventory');
assert.match(metricsSource,/harvest costs per usable nut/,'coconut cost estimates must be based on farm harvest costs');

assert.match(fs.readFileSync(path.join(__dirname,'server.js'),'utf8'),/coconutHarvest.*coconutCashSale.*coconutCredit.*coconutPayment/s,'AI import must recognise harvests, coconut sales, credit sales and repayments');
assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'server.js'),'utf8'),/coconutPurchase/,'AI import must not classify farm-grown coconuts as purchased stock');
console.log('Cedi Ledger Pro accounting-boundary checks passed: MoMo separation, personal savings/loans, palm-only purchases and harvest-based coconut accounting.');


// Prevent a coconut purchase action from creating a palm-fruit purchase.
const openBizStart=html.indexOf('function openBiz(k,kind){');
const openBizEnd=html.indexOf('function openCoconutHarvest(){',openBizStart);
assert.ok(openBizStart>=0&&openBizEnd>openBizStart,'business entry form must exist');
const openBizSource=html.slice(openBizStart,openBizEnd);
assert.match(openBizSource,/if\(c&&purchase\)\{notify\('Coconuts are recorded through farm harvests, not purchases\./,'coconut purchase attempts must be blocked with a clear instruction to record harvest');
assert.match(openBizSource,/if\(purchase\)[\s\S]*?db\.business\.palm\.purchases\.push\(rec\)/,'palm fruit purchase workflow must remain assigned to the palm business only');
assert.match(openBizSource,/db\.business\[k\]\.sales\.push\(rec\)/,'palm and coconut sales must be saved to their selected business ledger');
console.log('Cedi Ledger Pro coconut purchase guard tests passed: farm-grown coconut cannot be entered as purchased stock.');


// AI-import coconut credit and repayment rows may identify the counterparty as
// either person or customer; both forms must validate and save consistently.
const importStart=html.indexOf('function confirmBulkText(){');
const importEnd=html.indexOf('async function handleUniversalFile',importStart);
assert.ok(importStart>=0&&importEnd>importStart,'bulk import confirmation function must exist');
const importSource=html.slice(importStart,importEnd);
assert.match(importSource,/x\.person\|\|x\.customer/,'coconut credit and repayment imports must accept person or customer as the name field');
assert.match(importSource,/quantity:Number\(x\.quantity\|\|0\),total,product:'Coconuts',paid,balance:/,'coconut credit imports must preserve quantity, full sale value, partial payments and balance');
assert.doesNotMatch(importSource,/if\(paid>0&&x\.account\)db\.transactions\.push\(\{id:id\(\),type:'Income'/,'coconut credit imports must update the business ledger only, without a business wallet transaction');
assert.match(importSource,/applyCustomerPayment\(customer,x\.amount,x\.date,x\.account\|\|'',x\.paymentMethod\|\|'Imported payment',x\.txId\|\|''\)/,'coconut repayments must be applied to the named customer account with an import reference');
assert.match(importSource,/if\(applied\+0\.001>=Number\(x\.amount\|\|0\)\)n\+\+/,'repayment import count must increase only when the full payment was allocated');
console.log('Cedi Ledger Pro coconut import tests passed: customer/person fallback, quantity retention and repayment allocation.');

const sigStart=html.indexOf('function importRecordSignature(x){');
const sigEnd=html.indexOf('function dedupeStagedRecords',sigStart);
assert.ok(sigStart>=0&&sigEnd>sigStart,'business import signature must exist');
const importRecordSignature=new Function(html.slice(sigStart,sigEnd)+'; return importRecordSignature;')();
const creditA={kind:'coconutCredit',date:'2026-11-13',person:'Maa Zalia',amount:15,quantity:0,notes:'Additional coconuts on credit'};
const creditB={kind:'coconutCredit',date:'2026-11-13',customer:'maa zalia',total:15,quantity:0,notes:'Bought more coconuts'};
assert.equal(importRecordSignature(creditA),importRecordSignature(creditB),'customer/person aliases and paraphrased notes must not defeat duplicate matching');
const dedupeStart=html.indexOf('function dedupeStagedRecords(records){');
const dedupeEnd=html.indexOf('function isDuplicateBusinessRecord',dedupeStart);
const dedupeStagedRecords=new Function('importRecordSignature',html.slice(dedupeStart,dedupeEnd)+'; return dedupeStagedRecords;')(importRecordSignature);
const repeatedCredits=dedupeStagedRecords([creditA,creditB]);
assert.equal(repeatedCredits.length,2,'repeated coconut credit events without source IDs must remain visible');
assert.equal(repeatedCredits[1].needsReview,true,'the possible duplicate must require explicit human review');
const duplicateFnStart=html.indexOf('function isDuplicateBusinessRecord(x){');
const duplicateFnEnd=html.indexOf('function isDuplicateTxId',duplicateFnStart);
const isDuplicateBusinessRecord=new Function('db','canon','r2','importRecordSignature',html.slice(duplicateFnStart,duplicateFnEnd)+'; return isDuplicateBusinessRecord;')(
  {business:{palm:{},coconut:{sales:[{id:'c1',date:'2026-11-13',customer:'Maa Zalia',total:15,paid:10,balance:5,quantity:0,product:'Coconuts',notes:'Original entry',paymentHistory:[]} ]}}},
  n=>String(n||'').trim().toLowerCase().replace(/\\s+/g,' '),
  n=>Math.round((Number(n)||0)*100)/100,
  importRecordSignature
);
assert.equal(isDuplicateBusinessRecord(creditB),true,'re-pasting an existing coconut credit under person/customer aliases must be skipped');
assert.match(html,/stagedCreditByCustomer/,'same-import coconut credit sales must be included when validating repayments');
assert.match(html,/stagedPaymentByCustomer/,'multiple staged repayments must not exceed the combined outstanding balance');
assert.ok(html.includes("stagedImportDiagnostics.warnings.push('Entry '+(index+1)+' was not imported:"),'invalid-date entries must be isolated and reported individually');
assert.match(html,/const rowsForCorrection=stagedTextRecords\.filter\(x=>!ready\.includes\(x\)&&!isDuplicateBusinessRecord\(x\)\)/,'rejected rows must remain available for correction after valid rows are saved');
assert.match(html,/sourceTxId/,'imported customer repayment references must be retained for future duplicate detection');
console.log('Cedi Ledger Pro smart-import regression tests passed: normalized business duplicate matching, staged credit/payment allocation, and safe undated-row handling.');


// Dashboard and usability safeguards: workspace reports, personal budget scope,
// customer account history, and mobile-friendly table scrolling.
assert.match(html,/function personalBudgetBars\(personalTx,month\)/,'personal budget progress must use only personal transactions');
assert.match(html,/function dashboardAlerts\(P,B,pDue,pDebt,bDue\)/,'dashboard must show relevant balances and low-stock alerts');
assert.match(html,/dashboardAlerts\(P,B,pDue,pDebt,bDue\)/,'dashboard must render actionable alerts');
assert.match(html,/Personal Financial Report/,'reports must provide a dedicated personal financial report');
assert.match(html,/Business Financial Report/,'reports must provide a dedicated business financial report');
assert.match(html,/Palm Oil Business/,'business reporting must distinguish palm oil');
assert.match(html,/Coconut Farm Business/,'business reporting must distinguish coconut farming');
assert.match(html,/function openCustomerHistory\(name\)/,'customer book must expose a detailed account history');
assert.match(html,/paymentHistory\|\|\[\]/,'customer history must show recorded payment allocations');
assert.match(html,/function safeToSpend\(\)[\\s\\S]*?resolveTransactionWorkspace\(t\)==='personal'/,'safe-to-spend spending must use personal transactions only');
assert.match(html,/function cashSummaryAccounts\(\)\\{return WS==='business'\?\[\]:db\.accounts\.filter\(a=>wsOf\(a\)==='personal'\);\\}/,'cash summaries must include personal wallets but never business wallets');
assert.match(html,/function cashForecast\(days\)[\\s\\S]*?if\(WS==='business'\)return \\{verified:false,notApplicable:true/,'business cash forecasts must not borrow personal wallet cash');
assert.match(html,/function coming\(v\)[\\s\\S]*?if\(WS==='business'\)/,'business outlook must not show personal bills or debts');
assert.match(html,/const personalAccounts=db\.accounts\.filter\(a=>wsOf\(a\)==='personal'\)/,'personal reports must include the MTN MoMo wallet in wallet balances');
const planning=fs.readFileSync(path.join(__dirname,'financial-planning.js'),'utf8');
const personalRowsStart=planning.indexOf('function personalRows(){');
const personalRowsEnd=planning.indexOf('root.personalBudgetTransactions',personalRowsStart);
assert.ok(personalRowsStart>=0&&personalRowsEnd>personalRowsStart,'personal planning wallet selector must exist');
const personalRowsSource=planning.slice(personalRowsStart,personalRowsEnd);
assert.match(personalRowsSource,/=== 'personal'\\);/,'personal planning must include all personal wallets, including MTN MoMo');
assert.match(personalRowsSource,/!isMomoTransaction\(t\)/,'MoMo transactions must remain outside ordinary personal planning history');
assert.match(personalRowsSource,/accounts\.length>0&&invalidAccounts\.length===0/,'an empty wallet list must not be treated as verified zero cash');
assert.match(html,/db\.accounts\.find\(a=>a\.id===t\.account\)\?\.name/,'transaction search must include wallet names');
assert.match(html,/\.tablewrap table\{min-width:620px\}/,'wide tables must scroll cleanly on mobile rather than compressing text');
console.log('Cedi Ledger Pro dashboard, reporting, customer-history and mobile-usability checks passed.');

assert.match(html,/Income and spending trend/,'insights must include a readable income-versus-spending trend');
assert.match(html,/Where spending goes/,'insights must show top expense categories');
assert.match(html,/Monthly totals/,'monthly trend chart must identify its period');
console.log('Cedi Ledger Pro visual reporting checks passed.');


// Imported own-farm harvests must preserve explicitly recorded spoilage/loss.
assert.match(html,/spoiled:Number\(x\.spoiled\|\|0\)/,'coconut harvest import must preserve spoiled quantity');
const duplicateCheckStart=html.indexOf('function isDuplicateBusinessRecord(x){');
const duplicateCheckEnd=html.indexOf('function isDuplicateTxId',duplicateCheckStart);
assert.ok(duplicateCheckStart>=0&&duplicateCheckEnd>duplicateCheckStart,'business duplicate detection must exist');
assert.match(html.slice(duplicateCheckStart,duplicateCheckEnd),/\['coconutCashSale',db\.business\?\.coconut\?\.sales\]/,'coconut cash-sale imports must be checked against existing sales to prevent duplicates');
console.log('Pocket Finance import-integrity regression checks passed: coconut spoilage retention and coconut cash-sale duplicate detection.');


// Legacy duplicate protection for imported customer receipts and empty-container returns.
const duplicateStart=html.indexOf('function isDuplicateBusinessRecord(');
const duplicateEnd=html.indexOf('function isDuplicateTxId(',duplicateStart);
assert.ok(duplicateStart>=0&&duplicateEnd>duplicateStart,'business duplicate guard must exist');
const makeDuplicateChecker=(database)=>new Function('db','canon','r2','importRecordSignature','isDuplicateTxId',html.slice(duplicateStart,duplicateEnd)+'; return isDuplicateBusinessRecord;')(
  database,v=>String(v||'').trim().toLowerCase(),n=>Math.round((Number(n)||0)*100)/100,
  x=>[x.kind,x.date,String(x.customer||x.person||'').toLowerCase(),Number(x.amount??x.total??0).toFixed(2),Number(x.quantity||0)].join('|'),
  ()=>false
);
const legacyDb={importHistory:[],transactions:[],excludedRecords:[],investmentTrades:[],investmentTxs:[],savings:[],suppliers:[],business:{palm:{sales:[
  {customer:'Sis Hannah',paymentHistory:[{date:'2026-12-08',amount:1000,method:'Imported customer payment'}],containerReturnHistory:[{date:'2026-12-07',quantity:1}]}
],purchases:[],costs:[],production:[],supplierAdvances:[]},coconut:{sales:[{customer:'Maa Zalia',paymentHistory:[{date:'2026-12-08',amount:75,sourceTxId:''}]}],harvests:[],costs:[]}}};
const legacyDuplicate=makeDuplicateChecker(legacyDb);
assert.equal(legacyDuplicate({kind:'palmCustomerPayment',customer:'Sis Hannah',date:'2026-12-08',amount:1000}),true,'legacy customer receipt must not be applied twice');
assert.equal(legacyDuplicate({kind:'palmCustomerPayment',customer:'Sis Hannah',date:'2026-12-09',amount:1000}),false,'different-date customer receipt must remain importable');
assert.equal(legacyDuplicate({kind:'palmContainerReturn',customer:'Sis Hannah',date:'2026-12-07',quantity:1}),true,'legacy container return must not increase returned count twice');
assert.equal(legacyDuplicate({kind:'palmContainerReturn',customer:'Sis Hannah',date:'2026-12-08',quantity:1}),false,'a later legitimate container return must remain importable');
console.log('Business import recovery tests passed: legacy customer receipts and container returns are protected from re-import.');

assert.equal(legacyDuplicate({kind:'coconutPayment',customer:'Maa Zalia',date:'2026-12-08',amount:75}),true,'legacy coconut repayment must not be allocated twice');
legacyDb.business.coconut.sales.push({customer:'Maa Zalia',paymentHistory:[{date:'2026-12-09',amount:50,sourceTxId:'fid-coco-002'}]});
assert.equal(legacyDuplicate({kind:'coconutPayment',customer:'Maa Zalia',date:'2026-12-09',amount:50,txId:'FID-COCO-002'}),true,'coconut repayment IDs must match case-insensitively');
legacyDb.business.palm.supplierAdvances.push({date:'2026-11-05',supplier:'Sofo Kwansah',amount:500,type:'Advance deposited'});
assert.equal(legacyDuplicate({kind:'palmSupplierAdvance',date:'2026-11-05',supplier:'Sofo Kwansah',amount:500,type:'Advance deposited'}),true,'supplier advance must not be credited twice');
console.log('Coconut repayment and supplier advance re-import tests passed.');

const txGuardStart=html.indexOf('function isDuplicateTxId(');
const txGuardEnd=html.indexOf('function extractMomoFid(',txGuardStart);
assert.ok(txGuardStart>=0&&txGuardEnd>txGuardStart,'source transaction ID guard must exist');
const makeTxIdChecker=database=>new Function('db',html.slice(txGuardStart,txGuardEnd)+'; return isDuplicateTxId;')(database);
const crossSourceDb={importHistory:[],transactions:[],excludedRecords:[],investmentTxs:[{sourceTxId:'ICW-100'}],investmentTrades:[{txId:'TRADE-200'}],business:{palm:{supplierAdvances:[{sourceTxId:'ADV-300'}],sales:[{paymentHistory:[{sourceTxId:'PAY-400'}]}]},coconut:{sales:[{paymentHistory:[{sourceTxId:'COCO-500'}]}]}}};
const crossSourceDuplicate=makeTxIdChecker(crossSourceDb);
for(const ref of ['icw-100','TRADE-200','adv-300','pay-400','COCO-500'])assert.equal(crossSourceDuplicate(ref),true,'source ID must be found across persisted ledger: '+ref);
assert.equal(crossSourceDuplicate('NEW-600'),false,'a new source ID must remain importable');
console.log('Cross-ledger source transaction ID duplicate tests passed.');

assert.match(html,/parsePalmCostBreakdown\?\.\(line\)/,'bulk palm cost import must use the shared component parser and avoid counting aggregate totals twice');
assert.match(html,/else if\(paidMatch\|\|\/awaiting payment\|not yet paid\|unpaid\|payment pending\/i\.test\(lower\)\)\{paid=0;paymentStatus='Unpaid';\}/,'an explicit GH₵0 paid palm sale must be recorded as unpaid, not unspecified');
console.log('Palm notebook regression tests passed: edible/non-edible gallon sales, explicit zero payments and bracketed production costs.');


// End-to-end pasted notebook import: production rows can carry cost breakdowns,
// and customer sales must not be mistaken for palm-fruit purchases.
const notebookEngine=require('./statement-import-engine.js');
const bulkStart=html.indexOf('function readBulkText(){');
const bulkEnd=html.indexOf('\nfunction resolveBusinessWalletHint(',bulkStart);
assert.ok(bulkStart>=0&&bulkEnd>bulkStart,'bulk notebook importer must exist');
const bulkSource=html.slice(bulkStart,bulkEnd);
const notebookText=[
  'Palm Oil Business Ledger',
  '10 Oct 2026 Sofo Example bought 76 buckets/baskets; GH₵1,600 paid.',
  '12 Oct 2026 Production Batch 1 produced 4 gallons (2 edible, 2 non-edible); GH₵60 paid (GH₵30 milling + GH₵30 labour).',
  '14 Oct 2026 Production Batch 2 produced 4 edible gallons; GH₵190 paid (GH₵70 oil making + GH₵120 food & water).',
  '15 Oct 2026 Sis Example sold 4 edible gallons @ GH₵350 = GH₵1,400; GH₵0 paid; 4 empty gallons delivered.',
  '16 Oct 2026 Sis Example sold 2 edible gallons @ GH₵350 = GH₵700.'
].join('\n');
const notebookDateParser={
  parse(value){const m=String(value).match(/(\d{1,2})\s+Oct(?:ober)?\s+(20\d{2})/i);return m?m[2]+'-10-'+m[1].padStart(2,'0'):'';},
  parsePartial(){return '';}
};
const notebookScope={
  val:key=>key==='bulkText'?notebookText:'',
  notify:()=>{},
  importFingerprint:()=>'notebook-regression',
  stagedImportSource:null,
  stagedExcludedRecords:[],
  stagedImportDiagnostics:{},
  window:{PocketFinanceStatementEngine:notebookEngine,PocketFinanceImportDate:notebookDateParser},
  db:{accounts:[],transactions:[],business:{palm:{sales:[],purchases:[],costs:[],production:[],supplierAdvances:[],stockMovements:[]},coconut:{sales:[],costs:[],harvests:[],purchases:[],supplierAdvances:[]}},customers:[],suppliers:[]},
  today:'2026-12-27',
  r2:n=>Math.round((Number(n)||0)*100)/100,
  sum:(rows,fn)=>rows.reduce((n,row)=>n+Number(fn(row)||0),0),
  canon:value=>String(value||'').trim(),
  momoCategory:(type,incoming,description,counterparty)=>notebookEngine.classifyMomo(type,incoming?'in':'out',description,counterparty),
  extractMomoFid:value=>notebookEngine.extractMomoFid(value),
  isDuplicateTxId:()=>false,
  defaultImportAccountId:()=>'momo',
  reviewStagedImportDuplicates:rows=>rows,
  renderStagedPreview:()=>{},
  document:{getElementById:()=>null},
  stagedTextRecords:[]
};
const notebookEnv=new Proxy(notebookScope,{
  has:()=>true,
  get(target,key){if(key in target)return target[key];if(key in globalThis)return globalThis[key];return ()=>undefined;}
});
const runBulkNotebookImport=new Function('scope','with(scope){'+bulkSource+';return readBulkText;}')(notebookEnv);
runBulkNotebookImport();
const importedNotebookRows=notebookScope.stagedTextRecords;
const purchases=importedNotebookRows.filter(x=>x.kind==='palmPurchase');
const production=importedNotebookRows.filter(x=>x.kind==='palmProduction');
const costs=importedNotebookRows.filter(x=>x.kind==='palmCost');
const sales=importedNotebookRows.filter(x=>x.kind==='palmSale');
assert.equal(purchases.length,1,'palm fruit purchase must be retained as a purchase');
assert.equal(purchases[0].quantity,76);
assert.equal(purchases[0].amount,1600);
assert.equal(purchases[0].paid,1600);
assert.equal(production.length,2,'both production batches must be retained');
assert.deepEqual([production[0].edible,production[0].nonEdible],[2,2]);
assert.deepEqual([production[1].edible,production[1].nonEdible],[4,0]);
assert.equal(costs.length,4,'production cost breakdowns must be imported alongside the output batches');
assert.equal(costs.reduce((n,x)=>n+x.amount,0),250,'production costs must total GH₵250, not include aggregate totals twice');
assert.equal(costs.reduce((n,x)=>n+x.paid,0),250,'the recorded GH₵250 paid must be allocated to the actual cost components');
assert.equal(sales.length,2,'palm oil customer sales must not be classified as palm-fruit purchases');
assert.deepEqual(sales.map(x=>x.total),[1400,700]);
assert.equal(sales[0].paid,0);
assert.equal(sales[0].paymentStatus,'Unpaid','an explicit GH₵0 paid must be treated as unpaid');
assert.equal(sales[0].containersDelivered,4,'empty gallons delivered must be retained on the sale');
assert.equal(sales[1].paymentStatus,'Unspecified','no payment status must not be invented when the note does not state one');
assert.equal(notebookScope.stagedImportDiagnostics.unmatchedLines.length,0,'section headings must not be reported as missing financial records');
console.log('Cedi Ledger Pro pasted palm notebook end-to-end tests passed: purchases, production, cost breakdowns, customer sales, zero payments and empty-container counts.');


// Coconut credit and repayment rows under a combined "Sales & Credit" heading
// must remain business-ledger entries and preserve the customer's running balance.
const inferStart=html.indexOf('function inferCoconutCreditPayment(');
const inferEnd=html.indexOf('\nfunction ',inferStart+10);
assert.ok(inferStart>=0&&inferEnd>inferStart,'coconut credit payment parser must exist');
const inferSource=html.slice(inferStart,inferEnd);
const inferCoconutPayment=new Function('r2',inferSource+';return inferCoconutCreditPayment;')(n=>Math.round((Number(n)||0)*100)/100);
const coconutNotes=[
  'Coconut Sales & Credit Ledger',
  '10 Oct 2026 Maa Example credit GH₵30.',
  '13 Nov 2026 Maa Example credit GH₵15.',
  '16 Nov 2026 Maa Example paid GH₵10.',
  '25 Nov 2026 Maa Example credit GH₵20.',
  '26 Nov 2026 Maa Example bought 2 coconuts; GH₵30 paid.'
].join('\n');
const coconutDateParser={
  parse(value){const m=String(value).match(/(\d{1,2})\s+(Oct|Nov|October|November)\s+(20\d{2})/i);return m?m[3]+'-'+(/Oct/i.test(m[2])?'10':'11')+'-'+m[1].padStart(2,'0'):'';},
  parsePartial(){return '';}
};
const coconutScope={
  ...notebookScope,
  val:key=>key==='bulkText'?coconutNotes:'',
  importFingerprint:()=>'coconut-credit-regression',
  inferCoconutCreditPayment:inferCoconutPayment,
  window:{PocketFinanceStatementEngine:notebookEngine,PocketFinanceImportDate:coconutDateParser},
  db:{accounts:[],transactions:[],business:{palm:{sales:[],purchases:[],costs:[],production:[],supplierAdvances:[],stockMovements:[]},coconut:{sales:[],costs:[],harvests:[],purchases:[],supplierAdvances:[]}},customers:[],suppliers:[]},
  stagedTextRecords:[],
  stagedImportDiagnostics:{}
};
const coconutEnv=new Proxy(coconutScope,{
  has:()=>true,
  get(target,key){if(key in target)return target[key];if(key in globalThis)return globalThis[key];return ()=>undefined;}
});
const runCoconutNotebookImport=new Function('scope','with(scope){'+bulkSource+';return readBulkText;}')(coconutEnv);
runCoconutNotebookImport();
const coconutRows=coconutScope.stagedTextRecords;
const coconutCredits=coconutRows.filter(x=>x.kind==='coconutCredit');
const coconutPayments=coconutRows.filter(x=>x.kind==='coconutPayment');
assert.equal(coconutCredits.length,4,'all new coconut credit/purchase entries must remain in the coconut ledger');
assert.equal(coconutPayments.length,1,'a simple named payment under the credit heading must be recorded as a debt repayment');
assert.equal(coconutCredits.reduce((n,x)=>n+x.amount,0),95);
assert.equal(coconutCredits.reduce((n,x)=>n+x.paid,0),30,'a fully paid new purchase must not inflate outstanding credit');
assert.equal(coconutPayments.reduce((n,x)=>n+x.amount,0),10);
assert.equal(coconutCredits.reduce((n,x)=>n+x.amount-x.paid,0)-coconutPayments.reduce((n,x)=>n+x.amount,0),55,'Maa Example outstanding balance must reconcile to GH₵55');
assert.equal(coconutScope.stagedImportDiagnostics.unmatchedLines.length,0,'coconut ledger headings and credit/payment rows must not be reported as unmatched');
console.log('Coconut credit regression tests passed: new purchases, paid purchases and repayments remain distinct and the balance reconciles.');


// Customer receipts must use legacy payment-history-only sales and detect retries
// even when the original receipt fully closed its first invoice.
const customerHelpersStart=html.indexOf('function salePaid(');
const customerHelpersEnd=html.indexOf('function custRows()',customerHelpersStart);
assert.ok(customerHelpersStart>=0&&customerHelpersEnd>customerHelpersStart,'customer payment allocation helpers must exist');
const customerHelpers=new Function('db','canon','r2','id','today','audit',html.slice(customerHelpersStart,customerHelpersEnd)+';return {salePaid,saleOutstanding,applyUnifiedCustomerPayment};');
const customerDb={business:{palm:{sales:[
 {id:'closed-sale',customer:'Maa Zalia',date:'2026-12-01',total:100,paid:100,balance:0,paymentHistory:[{date:'2026-12-02',amount:100,sourceTxId:'momo-receipt-001'}]},
 {id:'open-sale',customer:'Maa Zalia',date:'2026-12-03',total:50,balance:50,paymentHistory:[]}
]},coconut:{sales:[]}}};
const customerApi=customerHelpers(customerDb,x=>String(x||'').trim().toLowerCase(),x=>Math.round((Number(x)||0)*100)/100,()=> 'new-id','2026-12-30',()=>{});
assert.equal(customerApi.salePaid({total:100,balance:100,paymentHistory:[{amount:25},{amount:15}]}),40,'payment-history-only sales must count recorded receipts');
assert.equal(customerApi.saleOutstanding({total:100,balance:100,paymentHistory:[{amount:25},{amount:15}]}),60,'outstanding must reflect payment-history-only receipts instead of stale derived balances');
const duplicateReceipt=customerApi.applyUnifiedCustomerPayment('Maa Zalia',20,'2026-12-30','','MoMo statement','momo-receipt-001');
assert.equal(duplicateReceipt.duplicate,true,'a receipt already allocated to a fully paid sale must not be reallocated to another open sale');
assert.equal(duplicateReceipt.allocated,0,'duplicate receipt retries must allocate nothing');
assert.equal(customerDb.business.palm.sales[1].paid,undefined,'duplicate receipt retries must not alter later open sales');
const newReceipt=customerApi.applyUnifiedCustomerPayment('Maa Zalia',20,'2026-12-30','','Cash');
assert.equal(newReceipt.allocated,20,'a new receipt should allocate to the oldest open sale');
assert.equal(customerDb.business.palm.sales[1].paid,20,'new payment must update the open sale paid total');
assert.equal(customerDb.business.palm.sales[1].balance,30,'new payment must update the open sale balance');
console.log('Customer payment runtime tests passed: legacy payment history, accurate outstanding balances and duplicate receipts on closed invoices.');
