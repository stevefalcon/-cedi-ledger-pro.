'use strict';
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const assert=require('node:assert/strict');
const engine=require('./statement-import-engine');
assert.equal(engine.classifyMomo('PAYMENT','out','MTNONLINEAIRTIMEVENDOR','MTN Airtime'),'Airtime');
assert.equal(engine.classifyMomo('PAYMENT','out','MTN data bundle purchase','MTN'),'Data bundles');
assert.equal(engine.classifyMomo('CASH_IN','in','cash in from customer','Customer'),'Cash deposit');
assert.equal(engine.classifyMomo('CASH_OUT','out','cash out','Agent'),'Cash withdrawal');
assert.equal(engine.classifyMomo('TRANSFER','out','transfer to Tradelive','Tradelive'),'Internal Transfer');
assert.equal(engine.classifyMomo('DEBT_REPAYMENT','out','loan repayment','QWIKLOAN'),'Debt repayment');
assert.equal(engine.classifyMomo('DEBIT','out','unrecognised merchant','Unknown'),'Unclassified — review');
assert.equal(engine.classifyMomo('TRANSFER','in','Blue Penguin Company Limited','Blue Penguin'),'Other');
const portfolio={id:'ic1',name:'IC Wealth Liquidity Fund',provider:'IC Wealth'};
const investment={id:'i1',portfolioId:'ic1',kind:'Deposit',date:'2026-11-07',amount:2000};
const wallet={id:'w1',type:'Expense',date:'2026-11-07',amount:2000,description:'MoMo debit: IC Liquidity Fund'};
assert.equal(engine.findMatchingWalletMovement(investment,[wallet],[portfolio]),wallet);
assert.equal(engine.findMatchingInvestmentMovement(wallet,[investment],[portfolio]),investment);
assert.equal(engine.findMatchingWalletMovement(investment,[wallet,{...wallet,id:'w2'}],[portfolio]),null);
assert.equal(engine.findMatchingInvestmentMovement({...wallet,description:'MoMo debit: unknown merchant'},[investment],[portfolio]),null);
assert.equal(engine.findMatchingInvestmentMovement({...wallet,description:'MoMo debit: generic investment'},[investment],[portfolio]),null);

// MTN MoMo rows contain several 11/12-digit phone numbers before the actual F_ID.
assert.equal(engine.extractMomoFid('233531048194 TransFlow 87783496 94964894601 Mobile Money Payment TransFlow'),'94964894601');
assert.equal(engine.extractMomoFid('233547003347 STEPHEN KWABENA SAAH 60188049 94964912432 Tradelive Internal'),'94964912432');
assert.equal(engine.extractMomoFid('0 39011161 94779761004 MTNONLINEAIRTIMEVENDOR'),'94779761004');
assert.equal(engine.extractMomoFid('recipient details without a source F_ID'),'');


const layout=engine.reconstructPdfText([
  {str:'Date',transform:[1,0,0,1,10,700],width:20},
  {str:'Description',transform:[1,0,0,1,100,700],width:55},
  {str:'Credit',transform:[1,0,0,1,300,700],width:25},
  {str:'2026-11-01',transform:[1,0,0,1,10,680],width:55},
  {str:'Contribution',transform:[1,0,0,1,100,680],width:60},
  {str:'352.95',transform:[1,0,0,1,300,680],width:30},
  {str:'2026-11-02',transform:[1,0,0,1,10,660],width:55},
  {str:'Withdrawal',transform:[1,0,0,1,100,660],width:55},
  {str:'125.00',transform:[1,0,0,1,300,660],width:30}
]);
assert.match(layout,/Date \| Description \| Credit/);
assert.match(layout,/2026-11-01 \| Contribution \| 352\.95/);
assert.match(layout,/2026-11-02 \| Withdrawal \| 125\.00/);

const icFixture=[
'IC Securities (Ghana) LTD','Report Date: 30th November 2026','ICLF Transactions',
'1 02/11/2026 Contribution Monday 2 November, 2026(Tradelive) 352.95 0.00',
'2 04/11/2026 Withdrawal Wednesday 4 November, 2026 0.00 355.00',
'3 09/11/2026 Contribution Monday 9 November, 2026(Momo) 2,000.00 0.00',
'4 13/11/2026 Withdrawal Friday 13 November, 2026 0.00 500.00',
'5 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 400.00',
'6 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 500.00',
'7 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 350.00',
'8 18/11/2026 Contribution Wednesday 18 November, 2026(Momo) 500.00 0.00',
'9 18/11/2026 Withdrawal Wednesday 18 November, 2026 0.00 250.00',
'10 20/11/2026 Contribution Friday 20 November, 2026(Tradelive) 219.82 0.00',
'11 23/11/2026 Contribution Monday 23 November, 2026(Momo) 70.00 0.00',
'12 23/11/2026 Withdrawal Monday 23 November, 2026 0.00 250.00',
'13 24/11/2026 Withdrawal Tuesday 24 November, 2026 0.00 72.87',
'14 24/11/2026 Contribution Tuesday 24 November, 2026(Momo) 500.00 0.00',
'15 24/11/2026 Withdrawal Tuesday 24 November, 2026 0.00 400.00',
'16 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 200.00',
'17 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 70.00',
'18 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 200.00',
'Total portfolio value GHS 1,794.33','IC Liquidity (IC Liquidity Fund) 5,744.54 5,649.51 5.86 2.2688 100.89','GHS Cash 0.71 0.71',
'MTNGH (TradeLive Portfolio) GHEMTN051541 138 6.62 6.51 651.00','CAL (TradeLive Portfolio) GH0000000649 158 0.81 0.74 116.92',
'GCB (TradeLive Portfolio) GH0000000094 3 39.42 39.78 79.56','ETI (TradeLive Portfolio) TG0000000132 65 2.16 1.22 79.30',
'GOIL (TradeLive Portfolio) GH0000000722 20 7.74 5.60 112.00','ADB (TradeLive Portfolio) GHEADB043726 4 5.05 5.30 21.20',
'SIC (TradeLive Portfolio) GH0000000730 39 5.33 4.13 161.07','IIL (TradeLive Portfolio) GH0000001258 143 0.65 0.53 75.79',
'KASA (TradeLive Portfolio) GHEKCPI00011 203 1.31 1.62 328.86','EGH (TradeLive Portfolio) GH0000000680 1 33.67 34.00 34.00',
'CLYD (TradeLive Portfolio) GH0000000573 4 3.47 3.57 14.28','ACCESS (TradeLive Portfolio) GHEABG043772 1 31.90 18.75 18.75'
].join('\n');
const ic=engine.normalizeICWealthStatementText(icFixture);
assert.equal(ic.matched,true);
assert.equal(engine.normalizeICWealthStatementText(icFixture.replace('Report Date: 30th','Report Date: | 30th')).diagnostics.reportDate,'2026-11-30');
assert.equal(ic.diagnostics.holdings,12);
assert.equal(ic.diagnostics.contributions,6);
assert.equal(ic.diagnostics.withdrawals,12);
assert.equal(ic.diagnostics.contributionTotal,3642.77);
assert.equal(ic.diagnostics.withdrawalTotal,3547.87);
assert.match(ic.text,/IC Wealth Liquidity Fund market value GH₵100\.89/);
assert.match(ic.text,/IC TradeLive Cash cash balance GH₵0\.71/);
assert.match(ic.text,/IC Wealth portfolio value GH₵1794\.33/);
assert.match(ic.text,/MTNGH qty 138 average cost GH₵6\.62 market price GH₵6\.51 market value GH₵651/);
assert.equal(engine.normalizeICWealthStatementText('ordinary bank statement').matched,false);


assert.equal(engine.extractBareNotebookAmount('Kobi graduation Nov 20 — 230',{datePattern:/Nov 20/i}),230);
assert.equal(engine.extractBareNotebookAmount('yam 5 + Kobi 150 — 155'),155);
assert.equal(engine.extractBareNotebookAmount('yam 5 + Kobi 150 = 155'),155);
assert.equal(engine.extractBareNotebookAmount('Oct 22 Sofo Kwansah 52 baskets @ GH₵20 = GH₵1,040'),1040);
assert.equal(engine.extractPaidNotebookAmount('Batch 3: GH₵100 (40 food/water paid, 60 processing unpaid)'),40);
assert.equal(engine.extractPaidNotebookAmount('Batch 6: GH₵50 (30 food/water paid, 20 production unpaid)'),30);
assert.equal(engine.extractPaidNotebookAmount('GH₵85 (25 food/water paid, 60 processing unpaid)'),25);
assert.equal(engine.extractPaidNotebookAmount('GH₵60 processing paid'),60);
assert.equal(engine.extractPaidNotebookAmount('GH₵60 processing unpaid'),0);
assert.equal(engine.parseCoconutCashAmount('Cash sales Dec 7 — 40'),40);
assert.equal(engine.parseCoconutCashAmount('Cash sales Nov 26 GH₵250'),250);

assert.equal(engine.parseCoconutCashAmount('Nov 12 — cash/direct sales 30'),30);

// Only explicit repayments (or paid entries under an active-credit heading) reduce customer balances.
assert.equal(engine.isCoconutRepayment('Kofi payment for 2 baskets GH₵100'),false);
assert.equal(engine.isCoconutRepayment('Kofi payment pending GH₵100'),false);
assert.equal(engine.isCoconutRepayment('Kofi payment received GH₵50'),true);
assert.equal(engine.isCoconutRepayment('Kofi repaid GH₵50'),true);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50 toward outstanding balance'),true);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50'),false);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50',true),true);
assert.match(html,/statement-import-engine\.js\?v=2\.26\.0&rev=notebook-import-v3/,'updated importer logic must bypass previously cached script assets');
console.log('statement-import-engine tests passed');
