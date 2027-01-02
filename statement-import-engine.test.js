'use strict';
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const assert=require('node:assert/strict');
const engine=require('./statement-import-engine');
assert.match(html,/statement-import-engine\.js\?v=2\.26\.7&rev=databank-pdf-recovery-v22/,'the updated DataBank parser must be cache-busted so installed web clients do not keep loading the pre-fix parser');
assert.match(html,/statementEngine\?\.classifyMomo\?\.\(type,inc\?'in':'out',t,merchantName\)/,'the live MoMo preview classifier must use the shared user-confirmed category rules');
assert.match(html,/const category=momoCategory\(m\[4\],isIncome,m\[2\]\+' '\+cp\+' '\+tail,cp\)/,'the MTN statement importer must retain recognised counterparty categories even when the payment rail is TransFlow');
assert.doesNotMatch(html,/const category=isTransFlow\?'Unclassified — review':momoCategory/,'TransFlow must not override a recognised counterparty category with Unclassified');
assert.equal(engine.momoBalanceAccountNumber('233547003347','233547003347','60188049','0','65077476'),'60188049','MoMo balance continuity must use the account-holder FROM-ACCT');
assert.equal(engine.momoBalanceAccountNumber('233547003347','0','65077476','233547003347','60188049'),'60188049','MoMo balance continuity must use the account-holder TO-ACCT for incoming movements');
assert.equal(engine.momoMovementIdentity('60188049','93066068099'),'60188049|93066068099','MoMo movement identity must include the originating account');
assert.notEqual(engine.momoMovementIdentity('60188049','93066068099'),engine.momoMovementIdentity('65077476','93066068099'),'the same F_ID on two source accounts must remain two distinct movements');
assert.equal(engine.classifyMomo('PAYMENT','out','MTNONLINEAIRTIMEVENDOR','MTN Airtime'),'Airtime');
assert.equal(engine.classifyMomo('PAYMENT','out','MTN data bundle purchase','MTN'),'Data bundles');
assert.equal(engine.classifyMomo('CASH_IN','in','cash in from customer','Customer'),'Cash deposit');
assert.equal(engine.classifyMomo('CASH_OUT','out','cash out','Agent'),'Withdrawal cash');
assert.equal(engine.classifyMomo('TRANSFER','out','transfer to Tradelive','Tradelive'),'Savings and investment');
assert.equal(engine.classifyMomo('DEBT_REPAYMENT','out','loan repayment','QWIKLOAN'),'Debt repayment');
assert.equal(engine.classifyMomo('DEBIT','out','unrecognised merchant','Unknown'),'Other MoMo debit','unknown-purpose debits must still import as wallet movements');
assert.equal(engine.classifyMomo('TRANSFER','out','transfer to an unfamiliar recipient','Unknown'),'MoMo transfer sent — review','unknown-purpose outgoing transfers must be retained without guessing the reason');
assert.equal(engine.classifyMomo('TRANSFER','in','transfer from an unfamiliar sender','Unknown'),'MoMo transfer received — review','unknown-purpose incoming transfers must be retained without calling them income');
assert.equal(engine.classifyMomo('PAYMENT','out','payment to an unfamiliar merchant','Unknown'),'Merchant / service payment','merchant payments must import even when the purpose is not identifiable');
assert.equal(engine.classifyMomo('TRANSFER','in','Blue Penguin Company Limited','Blue Penguin'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','in','Tradelive Internal MTNONLINEAIRTIMEVENDOR','Tradelive'),'Savings and investment','TradeLive is labelled Savings & Investment inside the MoMo register');
assert.equal(engine.classifyMomo('TRANSFER','out','IC Liquidity Fund','IC Liquidity Fund'),'Savings and investment');
assert.equal(engine.classifyMomo('TRANSFER','out','NS Momo','NS MOMO'),'Forex');
assert.equal(engine.classifyMomo('CASH_OUT','out','Cash out','Agent'),'Withdrawal cash');
assert.equal(engine.classifyMomo('TRANSFER','out','Blue Penguin Company Limited','Blue Penguin'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','out','Company Limited Mobile Money','Company Limited Mobile Money'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','out','Acces Pay','Acces Pay'),'Savings & Investment — review');
assert.equal(engine.classifyMomo('TRANSFER','in','Acces Pay dividend payment','Acces Pay'),'Income from (Dividend payment) from savings and investment');
assert.equal(engine.classifyMomo('TRANSFER','out','Nancy Nyanewah','Nancy Nyanewah'),'Nancy Nyanewah');
assert.equal(engine.classifyMomo('TRANSFER','out','Priscilla Asase','Priscilla Asase'),'Priscilla Asase');
assert.equal(engine.classifyMomo('TRANSFER','out','Customer Mobile Money','Customer Mobile Money'),'Forex');
assert.equal(engine.classifyMomo('PAYMENT','out','Mojopay data bundle','Mojopay'),'Data bundles');
assert.equal(engine.classifyMomo('TRANSFER','out','Mobile Money (TransFlow transfer)','TransFlow'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','out','Transaction Due Mobile Money (TransFlow transfer)','TransFlow'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','out','VPOS','VPOS'),'Forex');
assert.equal(engine.classifyMomo('TRANSFER','in','QWIKLOAN-PERSONAL loan disbursement','QWIKLOAN-PERSONAL'),'Loan received','incoming loan proceeds must route to Loans, not personal income');
assert.equal(engine.classifyMomo('TRANSFER','in','loan repayment from borrower','Kwame'),'Loan repayment received','incoming loan repayments must route to Loans');
assert.equal(engine.classifyMomo('TRANSFER','out','repayment to QWIKLOAN-PERSONAL','QWIKLOAN-PERSONAL'),'Debt repayment','outgoing loan repayments must route to Loans');
assert.equal(engine.classifyMomo('TRANSFER','out','ordinary transfer','Internal SAAH'),'MoMo transfer sent — review','generic parser placeholders must not be promoted to people or routed into another ledger');
assert.equal(engine.classifyMomo('TRANSFER','out','IC Securities investment contribution','IC Securities'),'Savings and investment','identified IC Securities movements retain the Savings & Investment label in the MoMo register');
assert.equal(engine.classifyMomo('TRANSFER','in','money received from Yaw','Yaw'),'Yaw','preserve the actual statement sender name while keeping the movement in the MoMo register');
assert.equal(engine.classifyMomo('TRANSFER','out','money sent to Yaw','Yaw'),'Yaw','preserve the actual statement recipient name while keeping the movement in the MoMo register');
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
assert.equal(engine.extractMomoFid('recipient details 233547003347 payment reference 12345678901'),'', 'an unrelated 11-digit reference must not be mistaken for an F_ID');
assert.equal(engine.extractMomoFid('recipient account 60188049 94964912432 reference 12345678901'),'94964912432', 'the adjacent account/F_ID pair takes precedence over a later reference number');

// Counterparty names must survive phone-number cleanup and wrapped PDF columns.
assert.equal(engine.extractMomoCounterparty('Yaw Mensah 233244123456','', '94964912432','in'),'Yaw Mensah','incoming sender names should be retained without phone numbers');
assert.equal(engine.extractMomoCounterparty('', '233244123456 | Yaw Mensah | 60188049 | 94964912432 | Mobile Money Payment','94964912432','out'),'Yaw Mensah','outgoing recipient names should be read from the TO NAME column');
assert.equal(engine.extractMomoCounterparty('', '0 | MTNONLINEAIRTIMEVENDOR | 39011161 | 94779761004','94779761004','out'),'MTN Online Airtime Vendor','service counterparties should be retained with a readable canonical name');
assert.equal(engine.extractMomoCounterparty('', '233244123456 |  | 60188049 | 94964912432 | Tradelive Internal','94964912432','out'),'TradeLive','recipient references after the F_ID should resolve to the named organisation');
assert.equal(engine.extractMomoCounterparty('', '233244123456 |  | 60188049 | 94964912432','94964912432','out','','','65077476'),'IC Securities (ICS3)','the same account number must resolve directionally to IC Securities for outgoing movements');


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
const reorderedLayout=engine.reconstructPdfText([
  {str:'Header',transform:[1,0,0,1,10,700],width:30},
  {str:'Lower',transform:[1,0,0,1,10,696],width:30},
  // This item is nearer to the lower row (1.6pt) than the header row (2.4pt).
  {str:'Continuation',transform:[1,0,0,1,100,697.6],width:60}
]);
assert.match(reorderedLayout,/Lower \| Continuation|Lower Continuation/,'out-of-order PDF text must be assigned to its nearest baseline');
assert.doesNotMatch(reorderedLayout,/Header.*Continuation/,'a nearby first row must not steal an item belonging to a closer row');
const momoHeaderLabels=['TRANSACTION DATE','FROM ACCT','FROM NAME','FROM NO.','TRANS. TYPE','AMOUNT','FEES','E-LEVY','BAL BEFORE','BAL AFTER','TO NO.','TO NAME','TO ACCT','F_ID','REF','OVA'];
const momoHeaderX=[10,110,200,300,380,460,520,570,620,700,780,850,930,1000,1060,1120];
const momoHeaderWidths=[90,60,60,50,65,45,25,40,65,60,50,50,55,25,30,25];
const momoPdfItems=momoHeaderLabels.map((str,i)=>({str,transform:[1,0,0,1,momoHeaderX[i],700],width:momoHeaderWidths[i]}));
const addMomoPdfItem=(str,x,y,width=40)=>momoPdfItems.push({str,transform:[1,0,0,1,x,y],width});
[
  ['28-Nov-2026 08:06:08 PM',10,680,90],['60188049',110,680,40],
  ['STEPHEN KWABENA SAAH',200,680,80],['233547003347',300,680,55],
  ['TRANSFER',380,680,55],['100',460,680,20],['0.75',520,680,25],
  ['0',570,680,8],['765.61',620,680,35],['664.86',700,680,35],
  ['233547719261',780,680,60],['MANYIOBAYATE',850,680,65],
  ['95421653',930,680,40],['94885746174',1000,680,55],['Internal',1120,680,35],
  ['ELIEZER',850,690,35],['BINDITIM',850,670,40]
].forEach(([str,x,y,width])=>addMomoPdfItem(str,x,y,width));
const momoPdfLayout=engine.reconstructPdfText(momoPdfItems);
const reconstructedMomoRow=momoPdfLayout.split('\n').find(line=>line.startsWith('28-Nov-2026'));
assert.ok(reconstructedMomoRow,'column-aware PDF reconstruction must preserve the dated MoMo row');
assert.ok(reconstructedMomoRow.includes('233547719261 | ELIEZER MANYIOBAYATE BINDITIM | 95421653'),'wrapped TO NAME fragments above and below the transaction baseline must be joined in the correct cell');
assert.equal(engine.extractMomoCounterparty('', '233547719261 | ELIEZER MANYIOBAYATE BINDITIM | 95421653 | 94885746174 | Internal','94885746174','out'),'ELIEZER MANYIOBAYATE BINDITIM','the complete wrapped recipient name must be retained for grouping');
assert.equal(engine.extractMomoCounterparty('', '233547003347 |  | 60188049 | 94964894601 | TransFlow | PAYMENT-REF-77821','94964894601','out'),'PAYMENT-REF-77821','when TO NAME is blank, use the exact statement reference instead of the TransFlow channel');
assert.equal(engine.extractMomoCounterparty('', '233547003347 |  | 60188049 | 94964894601 | MojoPay | KWICBOX-ORDER-882','94964894601','out'),'KWICBOX-ORDER-882','when a payment rail and a useful reference are both present, group by the exact useful reference');

assert.equal(engine.extractMomoCounterparty('', '0 |  | 39011161 | 94779761004 |  | MTNONLINEAIRTIMEVEND OR','94779761004','out'),'MTN Online Airtime Vendor','split MTN airtime vendor text must not be mistaken for a person');

assert.deepEqual(engine.findRepeatedStatementHeaders([['Date','Description','Debit','Credit'],['01/12/2026','Transfer','10','0'],['Date','Description','Debit','Credit'],['02/12/2026','Cash out','5','0']]),[3],'repeated statement headers should be detected without discarding source rows');
assert.deepEqual(engine.findRepeatedStatementHeaders([['Date','Description','Debit','Credit'],['01/12/2026','Transfer','10','0']]),[],'a single statement header is not a repeated header');
assert.equal(engine.shouldOcrPdfPage('Page 1 of 12', [{str:'Page 1 of 12'}]),true,'sparse selectable footer text must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('Date Description Credit Debit'.repeat(10), Array.from({length:12},()=>({str:'statement row'}))),false,'substantial selectable PDF text should not trigger unnecessary OCR');
assert.equal(engine.shouldOcrPdfPage('',[]),true,'image-only PDF pages must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('Date          '.repeat(6), Array.from({length:12},()=>({str:'statement row'}))),true,'whitespace-heavy extracted text must be normalised before deciding whether OCR is needed');

const icFixture=[
'IC Securities (Ghana) LTD','Report Date: 15th January 2025','Portfolio Summary',
'Total portfolio value','GHS 151.30','As at 15 January 2025, across 3 asset classes',
'Asset class Value (GHS) Allocation','ICLF 100.00 66.09%','Equities 33.80 22.34%','Cash 17.50 11.57%','Total 151.30 100.00%',
'IC TradeLive Equities',
'GCB (TradeLive Portfolio) GH0000000001 10 1.10 1.20 12.00',
'GOIL (TradeLive Portfolio) GH0000000002 5 2.00 1.90 9.50',
'MTNGH (TradeLive Portfolio) GH0000000003 3 4.00 4.10 12.30',
'ICLF Transactions',
'1 02/01/2025 Contribution 100.00 0.00',
'2 03/01/2025 Withdrawal 0.00 25.00',
'TradeLive Transactions',
'1 02/01/2025 Transfer of Funds to ICLF 0.00 100.00',
'2 03/01/2025 Funding for Purchase of shares 20.00 0.00',
'3 04/01/2025 Funding for Purchase of shares 30.00 0.00',
'4 05/01/2025 Funding for IC Liquidity Fund - MemoPost 0.00 25.00',
'5 06/01/2025 Bought 2 GOIL at 1.20 for a consideration of 2.40 and total charges of 0.10 0.00 2.50',
'6 07/01/2025 Bought 3 GCB at 2.00 for a consideration of 6.00 and total charges of 0.20 0.00 6.20',
'7 08/01/2025 Sold 1 MTNGH at 3.00 for a consideration of 3.00 and total charges of',
'2.90 0.00','0.10'
].join('\n');
const compactICFixture=[
  'ICLFTransactions',
  'PortfolioSummary',
  'ICLF 100.89 5.62%',
  'Equities 1,692.73 94.34%',
  'Cash 0.71 0.04%',
  'MTNGH(TradeLivePortfolio) GHEMTN051541 138 6.62 6.51 651.00',
  'NEWCO(TradeLivePortfolio) GHENEWCO123456 10 2.00 2.10 21.00',
  'ICLFTransactions',
  '1 02/11/2026 ContributionMonday2November,2026(Tradelive) 352.95 0.00',
  'TradeLiveTransactions',
  '1 30/11/2026 Sold38MTNGHat6.51foraconsiderationof247.38andtotalchargesof',
  '6.18',
  '241.20 0.00'
].join('\n');
const compactIC=engine.normalizeICWealthStatementText(compactICFixture);
assert.equal(compactIC.matched,true,'compact PDF section headings must still identify an IC Wealth statement');
const incompleteIC=engine.normalizeICWealthStatementText('ICLFTransactions\\nPortfolioSummary');
assert.equal(incompleteIC.detected,true,'an IC statement header must remain distinguishable even when row extraction fails');
assert.equal(incompleteIC.matched,false,'an IC statement with no safely parsed rows must not be treated as a successful import');
const unrelatedIC=engine.normalizeICWealthStatementText('ordinary notebook text');
assert.equal(unrelatedIC.detected,false,'ordinary notes must not be blocked as IC Wealth statements');

assert.equal(compactIC.diagnostics.holdings,2,'compact TradeLive holding rows, including an unfamiliar future ticker, must be recognised');
assert.equal(compactIC.diagnostics.summaryClasses,3,'compact Portfolio Summary must preserve all three asset classes');
assert.equal(compactIC.diagnostics.contributions,1,'compact ICLF transaction descriptions must be retained');
assert.equal(compactIC.diagnostics.tradeLiveTrades,1,'compact TradeLive share-trade descriptions and wrapped charges must be recognised');
assert.match(compactIC.text,/Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of 6.18; cash credited GH₵241.2/);
const ic=engine.normalizeICWealthStatementText(icFixture);
assert.equal(ic.matched,true);
assert.equal(engine.normalizeICWealthStatementText(icFixture.replace('Report Date: 15th','Report Date: | 15th')).diagnostics.reportDate,'2025-01-15');
assert.equal(ic.diagnostics.holdings,3);
assert.equal(ic.diagnostics.contributions,1);
assert.equal(ic.diagnostics.withdrawals,1);
assert.equal(ic.diagnostics.contributionTotal,100);
assert.equal(ic.diagnostics.withdrawalTotal,25);
assert.equal(ic.diagnostics.tradeLiveDeposits,2);
assert.equal(ic.diagnostics.tradeLiveWithdrawals,2);
assert.equal(ic.diagnostics.tradeLiveTrades,3);
assert.equal(ic.diagnostics.tradeLiveDepositTotal,50);
assert.equal(ic.diagnostics.tradeLiveWithdrawalTotal,125);
assert.equal(ic.diagnostics.summaryClasses,3);
assert.equal(ic.diagnostics.aggregateIgnored,true);
assert.match(ic.text,/IC Wealth Liquidity Fund market value GH₵100/);
assert.match(ic.text,/IC TradeLive Equities market value GH₵33\.8/);
assert.match(ic.text,/IC TradeLive Cash market value GH₵17\.5/);
assert.doesNotMatch(ic.text,/IC Wealth portfolio value/,'aggregate portfolio total must not become a fourth snapshot when asset-class values are present');
assert.match(ic.text,/GCB ISIN GH0000000001 qty 10 average cost GH₵1\.1 market price GH₵1\.2 market value GH₵12/);
assert.match(ic.text,/IC TradeLive Cash Withdrawal GH₵100/);
assert.match(ic.text,/IC TradeLive Cash Deposit GH₵20/);
assert.match(ic.text,/Bought 2 GOIL at 1\.2 for a consideration of 2\.4 and total charges of 0\.1; cash debited GH₵2\.5/);
assert.match(ic.text,/Sold 1 MTNGH at 3 for a consideration of 3 and total charges of 0\.1; cash credited GH₵2\.9/);
assert.equal(engine.normalizeICWealthStatementText('ordinary bank statement').matched,false);

const actualIcFixture=[
'IC Securities (Ghana) LTD','Account Portfolio','Client Name: Stephen Kwabena Saah','Report Date: 30th November 2026','Account Number: 2611488709','Report Currency: Ghana Cedi','Period: 01/11/2026 – 30/11/2026',
'IC Liquidity (IC Liquidity Fund) 5,744.54 5,649.51 5.86 2.2688 100.89',
'MTNGH (TradeLive Portfolio) GHEMTN051541 138 6.62 6.51 651.00',
'CAL (TradeLive Portfolio) GH0000000649 158 0.81 0.74 116.92',
'GCB (TradeLive Portfolio) GH0000000094 3 39.42 39.78 79.56',
'ETI (TradeLive Portfolio) TG0000000132 65 2.16 1.22 79.30',
'GOIL (TradeLive Portfolio) GH0000000722 20 7.74 5.60 112.00',
'ADB (TradeLive Portfolio) GHEADB043726 4 5.05 5.30 21.20',
'SIC (TradeLive Portfolio) GH0000000730 39 5.33 4.13 161.07',
'IIL (TradeLive Portfolio) GH0000001258 143 0.65 0.53 75.79',
'KASA (TradeLive Portfolio) GHEKCPI00011 203 1.31 1.62 328.86',
'EGH (TradeLive Portfolio) GH0000000680 1 33.67 34.00 34.00',
'CLYD (TradeLive Portfolio) GH0000000573 4 3.47 3.57 14.28',
'ACCESS (TradeLive Portfolio) GHEABG043772 1 31.90 18.75 18.75',
'Portfolio Summary','Total portfolio value','GHS 1,794.33','As at 30 November 2026, across 3 asset classes',
'ICLF 100.89 5.62%','Equities 1,692.73 94.34%','Cash 0.71 0.04%',
'ICLF Transactions',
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
'TradeLive Transactions',
'1 02/11/2026 Transfer of Funds to ICLF 0.00 352.95',
'2 12/11/2026 Funding for Purchase of shares 50.00 0.00',
'3 17/11/2026 Funding for Purchase of shares 150.00 0.00',
'4 20/11/2026 Funding for IC Liquidity Fund - MemoPost 0.00 219.82',
'5 23/11/2026 Bought 2 GOIL at 5.72 for a consideration of 11.44 and total charges of 0.30 0.00 11.74',
'6 24/11/2026 Bought 3 KASA at 1.67 for a consideration of 5.01 and total charges of 0.13 0.00 5.14',
'7 30/11/2026 Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of',
'6.18','241.20 0.00'
].join('\n');
const actualIc=engine.normalizeICWealthStatementText(actualIcFixture);
assert.equal(actualIc.matched,true,'actual IC Wealth November 2026 statement must be recognised');
assert.equal(actualIc.diagnostics.reportDate,'2026-11-30');
assert.match(actualIc.text,/^2026-11-30 MTNGH ISIN/m,'all holdings must inherit the exact statement report date');
assert.match(actualIc.text,/^2026-11-30 IC Wealth Liquidity Fund market value/m,'portfolio class valuation must inherit the exact report date');
assert.match(actualIc.text,/^2026-11-02 IC Wealth Liquidity Fund Contribution/m,'transaction entries must keep their own transaction date rather than the report date');
assert.equal(engine.normalizeICWealthStatementText(actualIcFixture.replace('Report Date: 30th November 2026','Report Date: 30th November, 2026')).diagnostics.reportDate,'2026-11-30','punctuation in the statement report date must not break date recognition');
assert.equal(actualIc.diagnostics.holdings,12,'all 12 actual holdings must be extracted');
assert.equal(actualIc.diagnostics.contributions,6,'all six actual ICLF contributions must be extracted');
assert.equal(actualIc.diagnostics.withdrawals,12,'all twelve actual ICLF withdrawals must be extracted');
assert.equal(actualIc.diagnostics.contributionTotal,3642.77);
assert.equal(actualIc.diagnostics.withdrawalTotal,3547.87);
assert.equal(actualIc.diagnostics.tradeLiveDeposits,2);
assert.equal(actualIc.diagnostics.tradeLiveWithdrawals,2);
assert.equal(actualIc.diagnostics.tradeLiveTrades,3);
assert.equal(actualIc.diagnostics.tradeLiveDepositTotal,200);
assert.equal(actualIc.diagnostics.tradeLiveWithdrawalTotal,572.77);
assert.equal(actualIc.diagnostics.summaryClasses,3);
assert.equal(actualIc.diagnostics.aggregatePortfolioValue,1794.33);
assert.match(actualIc.text,/Sold 38 MTNGH at 6\.51 for a consideration of 247\.38 and total charges of 6\.18; cash credited GH₵241\.2/,'wrapped sale charge must be preserved and net settlement must match credit');
assert.match(actualIc.text,/MTNGH ISIN GHEMTN051541 qty 138 average cost GH₵6\.62 market price GH₵6\.51 market value GH₵651/);


assert.equal(engine.extractBareNotebookAmount('Kobi graduation Nov 20 — 230',{datePattern:/Nov 20/i}),230);
assert.equal(engine.extractBareNotebookAmount('yam 5 + Kobi 150 — 155'),155);
assert.equal(engine.extractBareNotebookAmount('yam 5 + Kobi 150 = 155'),155);
assert.equal(engine.extractBareNotebookAmount('Oct 22 Sofo Kwansah 52 baskets @ GH₵20 = GH₵1,040'),1040);
assert.equal(engine.extractBareNotebookAmount('Palm fruit 5 bags; transport cost GH₵1,250'),1250,'quantity in bags must not be mistaken for the amount');
assert.equal(engine.extractBareNotebookAmount('Palm oil 3 crates, total GHS 1,250.50'),1250.5,'labelled GHS amounts with thousands separators and pesewas must parse');
assert.equal(engine.extractBareNotebookAmount('Coconut 12 baskets; cash received GH₵240'),240,'basket quantity must not override labelled cash received');
assert.equal(engine.extractBareNotebookAmount('Production 4 trips; amount: GHC 85.75'),85.75,'GHC-labelled amount must parse after a quantity');
assert.equal(engine.extractBareNotebookAmount('Cash received GH₵1,234'),1234,'valid thousands grouping must remain supported');
assert.equal(engine.parseMomoStatementAmount('120'),120,'MoMo integer amounts must remain valid cedis');
assert.equal(engine.parseMomoStatementAmount('1,234.56'),1234.56,'MoMo valid grouped decimals must remain valid');
assert.equal(engine.parseMomoStatementAmount('1,2'),null,'MoMo malformed grouping must be rejected, not converted to 12');
assert.equal(engine.parseMomoStatementAmount('12,34'),null,'MoMo malformed grouping must be rejected');
assert.equal(engine.parseMomoStatementAmount('1,234,56'),null,'MoMo malformed multi-group values must be rejected');
assert.equal(engine.parseMomoStatementAmount('123.456'),null,'MoMo amounts with more than two decimal places must be reviewed');
assert.equal(engine.classifyMomo('DEBIT','out','MTN airtime purchase','MTN Online Airtime Vendor'),'Airtime','airtime purchases must be classified as outgoing airtime expenses');
assert.equal(engine.classifyMomo('DEBIT','out','MTN data bundle','MTN Online Airtime Vendor'),'Data bundles','data bundles must be classified as outgoing data expenses');

assert.equal(engine.extractMomoFid('TO ACCT 39011161 F_ID 93827415502 REF 12345678901'),'93827415502','explicit F_ID label must take precedence over a numeric reference');
assert.equal(engine.extractMomoFid('39011161 93827415502 REF 12345678901'),'93827415502','F_ID must be recovered from the TO-ACCT and F_ID column pair');
assert.equal(engine.extractMomoFid('87783496 | 94964894601 | TransFlow'),'94964894601','PDF column separators must not prevent recovery of the actual F_ID');
assert.equal(engine.extractMomoFid('TO ACCT | 60188049 | F_ID | 94964912432 | REF | Tradelive'),'94964912432','labelled F_ID and pipe-separated column values must be recognised');
const badMomoBalance=engine.reconcileMomoBalanceRow(100,0,0,71.26,0);
assert.equal(badMomoBalance.mismatch,true,'the actual 2-Nov GH₵100 transfer row must be flagged when its balance changes by only GH₵71.26');
assert.equal(badMomoBalance.expectedDelta,-100);
assert.equal(badMomoBalance.actualDelta,-71.26);
const goodMomoBalance=engine.reconcileMomoBalanceRow(150,1.5,0,179.36,27.86);
assert.equal(goodMomoBalance.mismatch,false,'valid cash-out amount plus fee must reconcile to the statement balance movement');
const sequenceGap=engine.reconcileMomoBalanceSequence(324.53,355);
assert.equal(sequenceGap.mismatch,true,'adjacent 4-Nov statement rows must expose the GH₵30.47 balance continuity gap');
assert.ok(Math.abs(sequenceGap.difference+30.47)<0.001,'balance sequence difference must be accurate to the pesewa');


assert.equal(engine.extractMomoFid('no transaction identifier present'),'','missing F_ID must remain empty rather than being invented');
assert.equal(engine.extractMomoCounterparty('JOSHUA BADABO | 233597201824','233547003347 | 60188049 | 94648096081 | Internal','94648096081','in'),'JOSHUA BADABO','incoming MoMo rows must use the sender name, not the wallet holder in recipient columns');
assert.equal(engine.extractMomoCounterparty('0','233547003347 | 60188049 | 94964912432 | Tradelive | Internal','94964912432','in'),'TradeLive','incoming own-wallet transfers must use the statement reference when the sender-name field is empty');
assert.equal(engine.extractMomoCounterparty('233547003347','233547719261 | MANYIOBAYATE BINDITIM | 95421653 | 94885746174 | Internal','94885746174','out'),'MANYIOBAYATE BINDITIM','outgoing MoMo rows must use the recipient name before the recipient account and F_ID');
assert.equal(engine.extractMomoCounterparty('233547003347','IC Liquidity Fund | 0 | 0','', 'out'),'IC Liquidity Fund','outgoing MoMo rows without an F_ID must retain the available recipient description');
assert.equal(engine.extractMomoCounterparty('233547003347','0 | 47941167 | 92917900303 | QWIKLOAN-PERSONAL | Powered by MTNGH','92917900303','out'),'QWIKLOAN-PERSONAL','outgoing payment rows must use the reference field when recipient-name columns are blank');
assert.equal(engine.extractMomoCounterparty('0','Internal | KWABENASAAH | STEPHENKWABENA','92820654974','in','','47941167'),'QWIKLOAN-PERSONAL','incoming transfers from the known Qwikloan source account must not be grouped under the wallet holder name');
assert.equal(engine.extractMomoCounterparty('Internal AWUKU','1 | Internal\nAWUKU | KWABENASAAH\nSTEPHENKWABENA | JOSEPHALBERT','93308843864','in','SAAH | ANDOH-HAGAN\nKWABENA JERRY | STEPHEN','59461697'),'KWABENA JERRY AWUKU','wrapped incoming sender names must be reconstructed from the sender-name column');
assert.equal(engine.extractMomoCounterparty('233547003347','233597842909 | 68188803 | 93220677046 | NationalId-- | Internal\nSAAH | JOSEPH ALBERT AYIM\nSTEPHEN KWABENA | JACOB YAW','93220677046','out',''),'JOSEPH ALBERT AYIM','a neighbouring transaction name must not be appended to the current cash-out recipient');
assert.equal(engine.extractMomoCounterparty('233547003347','233593833804 | 72128710 | 94582043896 | gift from dk | Internal\nSAAH | AFFUM','94582043896','out','STEPHEN KWABENA | AARON BAAH'),'AARON BAAH AFFUM','wrapped recipient first and last names must be joined without using the REF memo');
assert.equal(engine.extractMomoCounterparty('233547003347','233257007950 | 69611345 | 93199363568 | sj | Internal\nSAAH | ANDOH-HAGAN\nSTEPHENKWABENA | MTNONLINEAIRTIMEVENDOR','93199363568','out','STEPHEN KWABENA | JACOB YAW'),'JACOB YAW ANDOH-HAGAN','wrapped recipient names must be recovered from the continuation rows rather than the REF memo');
assert.equal(engine.extractMomoCounterparty('233547003347','0 |  | 39011161 | 93162757509 | MTNONLINEAIRTIMEVEND OR |','93162757509','out',''),'MTN Online Airtime Vendor','a payment with no named recipient must retain its MTN airtime vendor from the same reconstructed row');
assert.equal(engine.extractMomoCounterparty('0','Internal | KWABENASAAH','93599905903','in','','93454149'),'REBECCA KPELI','incoming counterparty account mapping must recover Rebecca Kpeli');
assert.equal(engine.extractMomoCounterparty('0','Internal | KWABENASAAH','92917810349','in','','69898461'),'GIFTY FOSUA','incoming counterparty account mapping must recover Gifty Fosua');
assert.equal(engine.extractMomoCounterparty('0','Internal | KWABENASAAH','94248331418','in','','69967672'),'BEATRICE BASIWA SAAH','incoming counterparty account mapping must recover Beatrice Basiwa Saah');
assert.equal(engine.extractMomoCounterparty('233547003347','0 | 51240438 | 93935966681 | Internal','93935966681','out','','','51240438'),'NANCY NYAMEWAH','outgoing counterparty account mapping must recover Nancy Nyamewah');
assert.equal(engine.extractMomoCounterparty('233547003347','0 | 81649663 | 94397531669 | Internal','94397531669','out','','','81649663'),'HANNAH BINDITIM','outgoing counterparty account mapping must recover Hannah Binditim');
assert.equal(engine.classifyMomo('DEBIT','out','a neighbouring row mentions MTNONLINEAIRTIMEVENDOR','Joshua Badabo'),'Joshua Badabo','an adjacent row vendor must not classify an unrelated debit as airtime; preserve the actual named counterparty');
assert.equal(engine.classifyMomo('DEBIT','out','IC Securities ICS3.sp','IC Securities (ICS3)'),'Savings and investment','IC Securities 3 movements must remain in the MoMo register');
assert.equal(engine.classifyMomo('DEBIT','out','MoMo debit: MTNONLINEAIRTIMEVENDOR','MTN Online Airtime Vendor'),'Airtime','a debit to the identified MTN airtime vendor must remain an expense category');




assert.equal(engine.extractBareNotebookAmount('Coconut cash sales 120'),120,'whole-cedi amounts without decimal places must import as 120 cedis');
assert.equal(engine.extractBareNotebookAmount('Cash received GH₵1,2'),0,'malformed thousands grouping must not be silently converted into a different amount');
assert.equal(engine.extractBareNotebookAmount('Amount 12,34'),0,'malformed grouping must be reviewed rather than reinterpreted');
assert.equal(engine.parseCoconutCashAmount('Cash sales GH₵1,2'),0,'coconut cash parser must reject malformed currency grouping');
assert.equal(engine.extractPaidNotebookAmount('GH₵1,2 paid'),0,'paid amount parser must reject malformed grouping');

assert.equal(engine.extractBareNotebookAmount('Coconut 5 baskets and 2 bags'),0,'quantities without a monetary amount must not be treated as cash');
assert.equal(engine.extractBareNotebookAmount('12/11/2026 Coconut sales 240'),240,'DD/MM/YYYY date components must not be mistaken for the amount');
assert.equal(engine.extractBareNotebookAmount('2026-11-12 coconut sales 240'),240,'ISO date components must not be be mistaken for the amount');
assert.equal(engine.extractBareNotebookAmount('Nov 12 coconut sales 240'),240,'month-name date components must not be mistaken for the amount');
assert.equal(engine.extractBareNotebookAmount('12 Nov 2026 coconut sales 240'),240,'day-month date components must not be mistaken for the amount');

assert.equal(engine.extractPaidNotebookAmount('Batch 3: GH₵100 (40 food/water paid, 60 processing unpaid)'),40);
assert.equal(engine.extractPaidNotebookAmount('Batch 6: GH₵50 (30 food/water paid, 20 production unpaid)'),30);
assert.equal(engine.extractPaidNotebookAmount('GH₵85 (25 food/water paid, 60 processing unpaid)'),25);
const palmCostComponents=[
  {part:'Milling GH₵25 paid',amount:25},
  {part:'Processing GH₵60 unpaid',amount:60}
];
assert.deepEqual(engine.allocatePalmCostPayments(palmCostComponents,25,false),[
  {paid:25,paymentStatus:'Paid',needsReview:false},
  {paid:0,paymentStatus:'Unpaid',needsReview:false}
],'explicit paid and unpaid palm cost components must retain their own payment statuses without a false review flag');
assert.deepEqual(engine.allocatePalmCostPayments([...palmCostComponents].reverse(),25,false),[
  {paid:0,paymentStatus:'Unpaid',needsReview:false},
  {paid:25,paymentStatus:'Paid',needsReview:false}
],'component payment allocation must not depend on the order of paid and unpaid components');
assert.deepEqual(engine.allocatePalmCostPayments(palmCostComponents,0,false),[
  {paid:25,paymentStatus:'Paid',needsReview:false},
  {paid:0,paymentStatus:'Unpaid',needsReview:false}
],'explicit per-component payment labels must be sufficient when no aggregate payment total is stated');
assert.deepEqual(engine.allocatePalmCostPayments([{part:'Milling GH₵25',amount:25},{part:'Processing GH₵60',amount:60}],25,false),[
  {paid:25,paymentStatus:'Paid',needsReview:true},
  {paid:0,paymentStatus:'Unspecified',needsReview:true}
],'ambiguous aggregate partial payments must remain flagged for review rather than guessed');
assert.deepEqual(engine.allocatePalmCostPayments([{part:'Milling GH₵25 paid',amount:25},{part:'Processing GH₵60 unpaid',amount:60}],40,false).map(x=>x.needsReview),[true,true],'conflicting explicit component labels and payment totals must be flagged');
assert.deepEqual(engine.allocatePalmCostPayments([{part:'Milling GH₵25 paid',amount:25},{part:'Processing GH₵60 unpaid',amount:60},{part:'Freight GH₵10',amount:10}],0,true),[
  {paid:25,paymentStatus:'Paid',needsReview:false},
  {paid:0,paymentStatus:'Unpaid',needsReview:false},
  {paid:0,paymentStatus:'Unspecified',needsReview:false}
],'a general paid word must not mark explicitly unpaid or unlabelled cost components as paid');
assert.ok(engine.allocatePalmCostPayments([{part:'Milling GH₵25',amount:25},{part:'Processing GH₵60',amount:60}],100,false).every(x=>x.needsReview),'aggregate palm cost payments above the component total must be flagged, not silently capped');
assert.ok(engine.allocatePalmCostPayments([{part:'Milling GH₵25 paid',amount:25},{part:'Processing GH₵60 unpaid',amount:60}],40,false).every(x=>x.needsReview),'aggregate payment that conflicts with explicit paid/unpaid components must be flagged');

assert.equal(engine.extractPaidNotebookAmount('GH₵110 (25 food/water paid, 85 processing unpaid)'),25,'outer purchase total must not be counted as an additional paid component');
assert.equal(engine.extractPaidNotebookAmount('GH₵60 processing paid'),60);
assert.equal(engine.extractPaidNotebookAmount('GH₵60 processing unpaid'),0);
assert.equal(engine.extractPaidNotebookAmount("Oct 10, 2026 — Sofo Kwansah: Bought 76 buckets/baskets; GH₵1,600.00 paid"),1600,"currency-before-amount palm supplier payments must be recognised in the notebook format");
assert.equal(engine.parseCoconutCashAmount('Cash sales Dec 7 — 40'),40);
assert.equal(engine.parseCoconutCashAmount('Cash sales Nov 26 GH₵250'),250);

assert.equal(engine.parseCoconutCashAmount('Nov 12 — cash/direct sales 30'),30);
assert.equal(engine.parseCoconutCashAmount('12/11/2026 coconut cash sales 240'),240,'DD/MM/YYYY date must not be read as cash');
assert.equal(engine.parseCoconutCashAmount('2026-11-12 coconut cash sales 240'),240,'ISO date must not be read as cash');
assert.equal(engine.parseCoconutCashAmount('12 Nov 2026 coconut cash sales 240'),240,'day-month-year date must not be read as cash');
assert.equal(engine.parseCoconutCashAmount('Nov 12, 2026 coconut cash sales 240'),240,'month-day-year date must not be read as cash');

// Only explicit repayments (or paid entries under an active-credit heading) reduce customer balances.
assert.equal(engine.isCoconutRepayment('Kofi payment for 2 baskets GH₵100'),false);
assert.equal(engine.isCoconutRepayment('Kofi payment pending GH₵100'),false);
assert.equal(engine.isCoconutRepayment('Kofi payment received GH₵50'),true);
assert.equal(engine.isCoconutRepayment('Kofi repaid GH₵50'),true);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50 toward outstanding balance'),true);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50'),false);
assert.equal(engine.isCoconutRepayment('Kofi paid GH₵50',true),true);
assert.equal(engine.extractNamedCounterparty('2026-10-03 Ama Mensah bought 10 coconuts on credit GH₵50','coconut'),'Ama Mensah','titleless customer names must be extracted from dated coconut credit entries');
assert.equal(engine.extractNamedCounterparty('Kwame owes GH₵25','coconut'),'Kwame','single-name coconut customers must be recognised');
assert.equal(engine.extractNamedCounterparty('Customer: Akosua Boateng paid GH₵20','palm'),'Akosua Boateng','explicit customer labels must be recognised in business records');
assert.equal(engine.extractNamedCounterparty('Maa Zalia — Current Balance: GH₵55','coconut'),'Maa Zalia','existing honorific-based names must remain supported');
assert.equal(engine.extractNamedCounterparty('Ama Mensah paid GH₵20','personal'),'','generic counterparty extraction must not affect personal transaction descriptions');
assert.ok(html.includes('statement-import-engine.js?v='+require('./package.json').version+'&rev=databank-pdf-recovery-v22'),'updated importer logic must bypass previously cached script assets');
assert.match(html,/palmCustomerPayment:'Palm customer repayment'/,'palm customer repayments must have a readable staged-preview label rather than exposing an internal kind name');
const incomingCounterparties=[
 ['47941167','QWIKLOAN-PERSONAL'],['65077476','TradeLive'],['91326085','The Blue Penguin Company Limited'],
 ['59461697','KWABENA JERRY AWUKU'],['67912231','JOSHUA BADABO'],['66642403','SHADRACK ANNOH KUSI BIO'],
 ['53288186','DERRICK SAAH'],['91836282','NS PAYOUTS'],['135459092','AccessPay'],
 ['72638305','Fidelity Bosea Loan'],['93454149','REBECCA KPELI'],['69967672','BEATRICE BASIWA SAAH'],['69898461','GIFTY FOSUA']
];
for(const [account,name] of incomingCounterparties)assert.equal(engine.extractMomoCounterparty('0','Internal','12345678901','in','',account),name,'incoming source account '+account+' must resolve to '+name);
const outgoingCounterparties=[
 ['69611345','JACOB YAW ANDOH-HAGAN'],['72128710','AARON BAAH AFFUM'],['68188803','JOSEPH ALBERT AYIM'],
 ['67912231','JOSHUA BADABO'],['95421653','ELIEZER MANYIOBAYATE BINDITIM'],['87783496','TransFlow'],
 ['39011161','MTN Online Airtime Vendor'],['95526182','IC Liquidity Fund'],['57452770','NS MOMO'],
 ['77698654','MojoPay'],['68688529','VPOS'],['96510781','CISNG.sp'],['47941167','QWIKLOAN-PERSONAL'],
 ['51240438','NANCY NYAMEWAH'],['85771948','PRISCILLA ASARE'],['66462911','SAMUEL NUAMAH'],
 ['81649663','HANNAH BINDITIM'],['65077476','IC Securities (ICS3)']
];
for(const [account,name] of outgoingCounterparties)assert.equal(engine.extractMomoCounterparty('233547003347','0 | '+account+' | 12345678901 | REF | Internal','12345678901','out','','',account),name,'outgoing recipient account '+account+' must resolve to '+name);
console.log('statement-import-engine tests passed');

assert.equal(engine.parseMomoStatementAmount('120'),120,'whole-cedi statement amounts must be accepted');
assert.match(html,/function withImportTimeout\(task,ms,label\)/,'file extraction must fail with a bounded timeout instead of remaining on Reading indefinitely');
assert.match(html,/activeFileImportDeadline=Date\.now\(\)\+120000/,'a multi-page statement import must have a hard two-minute processing deadline');
assert.match(html,/complete file import exceeded its 120-second processing limit/,'the import must explain when the overall processing deadline is reached');
assert.match(html,/activeFileImportDeadline=0/,'the import deadline must be cleared after success or failure');
assert.match(html,/PDF document opening/,'PDF loading must have a finite timeout');
assert.match(html,/PDF page '\+i\+' OCR/,'OCR recognition must have a finite per-page timeout');
assert.match(html,/Document reader download/,'external OCR/XLSX reader downloads must have a finite timeout');
const mockItems=Array.from({length:20},()=>({str:'statement header'}));
assert.equal(engine.shouldOcrPdfPage('MOBILE MONEY TRANSACTION HISTORY',mockItems),true,'MoMo heading without rows must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('ICLF Transactions',mockItems),true,'ICLF heading without dated transactions must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('TradeLive Transactions',mockItems),true,'TradeLive heading without dated transactions must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('ICLF Transactions 1 02/11/2026 Contribution GH₵352.95',mockItems),true,'a single extracted ICLF row must trigger OCR because the rest of the transaction table may have been lost');
assert.equal(engine.shouldOcrPdfPage('TradeLive Transactions 1 02/11/2026 Transfer 0.00 352.95 2 12/11/2026 Funding 50.00 0.00',mockItems),false,'two or more extracted TradeLive rows are sufficient to retain selectable text');
assert.equal(engine.shouldOcrPdfPage('MOBILE MONEY TRANSACTION HISTORY 24-Nov-2026 06:21:07 PM TRANSFER',mockItems),false,'a selectable MoMo transaction row should not force OCR');
assert.equal(engine.shouldOcrPdfPage('DATABANK ASSET MANAGEMENT SERVICES LTD Transaction Details: MFUND II 21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25',mockItems),true,'a single-row MFUND table must be OCR cross-checked because PDF.js can silently drop blank debit cells');
assert.equal(engine.selectPdfOcrText('DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II\\nTransaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027)\\n21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25','DATABANK ASSET MANAGEMENT'),'DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II\\nTransaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027)\\n21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25','OCR heading-only output must never replace selectable DataBank transaction rows');
assert.equal(engine.selectPdfOcrText('DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II','DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II\\nTransaction Details: MFUND II\\n21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25'),'DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II\\nTransaction Details: MFUND II\\n21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25','OCR with actual dated purchase-row evidence must supplement sparse selectable text');
assert.equal(engine.selectPdfOcrText('DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II','DATABANK ASSET MANAGEMENT'),'DATABANK ASSET MANAGEMENT SERVICES LTD\\nMFUND II','when DataBank evidence is tied, retain original selectable PDF text');

assert.equal(engine.shouldOcrPdfPage('DATABANK BROKERAGE LTD Date Transaction Type 01-Oct-2026 Deposit 22-Oct-2026 REG GHC 23-Oct-2026 REG GHC',mockItems),false,'two or more dated DataBank brokerage rows are sufficient to retain selectable text');
assert.equal(engine.shouldOcrPdfPage('DATABANK BROKERAGE LTD Date Transaction Type 01/10/2026 Deposit 22/10/2026 REG GHC 23/10/2026 REG GHC',mockItems),false,'two or more DD/MM/YYYY DataBank rows from the supplied brokerage PDF must not trigger unnecessary OCR');
assert.equal(engine.shouldOcrPdfPage('DATABANK BROKERAGE LTD Date Transaction Type 22/10/2026 REG GHC',mockItems),true,'a single DD/MM/YYYY DataBank row must still trigger OCR cross-checking');
assert.equal(engine.shouldOcrPdfPage('DATABANK ASSET MANAGEMENT SERVICES LTD MFUND II Total Investment Total Withdrawal Total Number of Shares Current Price Total Gain/Loss Current Value 50.00 0.00 29.42 1.7144 0.45 50.45',mockItems),true,'long MFUND II summary text without its dated Purchase row must trigger OCR');
assert.equal(engine.shouldOcrPdfPage('DATABANK ASSET MANAGEMENT SERVICES LTD MFUND II Transaction Details 21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25',mockItems),true,'a complete single-row MFUND II purchase table must still be OCR cross-checked for omitted blank cells');
assert.equal(engine.shouldOcrPdfPage('DATABANK ASSET MANAGEMENT SERVICES LTD MFUND II Transaction Details 21-Oct-2026',mockItems),true,'a DataBank statement date without a Purchase row is not sufficient extraction evidence');

assert.ok(html.includes('statement-import-engine.js?v='+require('./package.json').version+'&rev=databank-pdf-recovery-v22'),'recovery changes must bypass the cached importer');


const actualICWealthFixture = `
Account Portfolio
Report Date: 30th November 2026
MTNGH (TradeLive Portfolio) GHEMTN051541 138 6.62 6.51 651.00
CAL (TradeLive Portfolio) GH0000000649 158 0.81 0.74 116.92
GCB (TradeLive Portfolio) GH0000000094 3 39.42 39.78 79.56
ETI (TradeLive Portfolio) TG0000000132 65 2.16 1.22 79.30
GOIL (TradeLive Portfolio) GH0000000722 20 7.74 5.60 112.00
ADB (TradeLive Portfolio) GHEADB043726 4 5.05 5.30 21.20
SIC (TradeLive Portfolio) GH0000000730 39 5.33 4.13 161.07
IIL (TradeLive Portfolio) GH0000001258 143 0.65 0.53 75.79
KASA (TradeLive Portfolio) GHEKCPI00011 203 1.31 1.62 328.86
EGH (TradeLive Portfolio) GH0000000680 1 33.67 34.00 34.00
CLYD (TradeLive Portfolio) GH0000000573 4 3.47 3.57 14.28
ACCESS (TradeLive Portfolio) GHEABG043772 1 31.90 18.75 18.75
Portfolio Summary
ICLF 100.89 5.62%
Equities 1,692.73 94.34%
Cash 0.71 0.04%
ICLF Transactions
1 02/11/2026 Contribution Monday 2 November, 2026(Tradelive) 352.95 0.00
2 04/11/2026 Withdrawal Wednesday 4 November, 2026 0.00 355.00
3 09/11/2026 Contribution Monday 9 November, 2026(Momo) 2,000.00 0.00
4 13/11/2026 Withdrawal Friday 13 November, 2026 0.00 500.00
5 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 400.00
6 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 500.00
7 16/11/2026 Withdrawal Monday 16 November, 2026 0.00 350.00
8 18/11/2026 Contribution Wednesday 18 November, 2026(Momo) 500.00 0.00
9 18/11/2026 Withdrawal Wednesday 18 November, 2026 0.00 250.00
10 20/11/2026 Contribution Friday 20 November, 2026(Tradelive) 219.82 0.00
11 23/11/2026 Contribution Monday 23 November, 2026(Momo) 70.00 0.00
12 23/11/2026 Withdrawal Monday 23 November, 2026 0.00 250.00
13 24/11/2026 Withdrawal Tuesday 24 November, 2026 0.00 72.87
14 24/11/2026 Contribution Tuesday 24 November, 2026(Momo) 500.00 0.00
15 24/11/2026 Withdrawal Tuesday 24 November, 2026 0.00 400.00
16 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 200.00
17 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 70.00
18 30/11/2026 Withdrawal Monday 30 November, 2026 0.00 200.00
TradeLive Transactions
1 02/11/2026 Transfer of Funds to ICLF 0.00 352.95
2 12/11/2026 Funding for Purchase of shares 50.00 0.00
3 17/11/2026 Funding for Purchase of shares 150.00 0.00
4 20/11/2026 Funding for IC Liquidity Fund - MemoPost 0.00 219.82
5 23/11/2026 Bought 2 GOIL at 5.72 for a consideration of 11.44 and total charges of 0.30 0.00 11.74
6 24/11/2026 Bought 3 KASA at 1.67 for a consideration of 5.01 and total charges of 0.13 0.00 5.14
7 30/11/2026 Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of
6.18
241.20 0.00
`;
const actualICWealth = engine.normalizeICWealthStatementText(actualICWealthFixture);
assert.equal(actualICWealth.matched,true,'actual IC Wealth statement layout must be recognized');
assert.equal(actualICWealth.diagnostics.holdings,12,'all 12 equity holdings in the actual November statement must be retained');
assert.equal(actualICWealth.diagnostics.contributions,6,'all 6 ICLF contributions must be retained');
assert.equal(actualICWealth.diagnostics.withdrawals,12,'all 12 ICLF withdrawals must be retained');
assert.equal(actualICWealth.diagnostics.contributionTotal,3642.77,'ICLF credits must reconcile to statement total');
assert.equal(actualICWealth.diagnostics.withdrawalTotal,3547.87,'ICLF debits must reconcile to statement total');
assert.equal(actualICWealth.diagnostics.tradeLiveDeposits,2,'both TradeLive cash funding credits must be retained');
assert.equal(actualICWealth.diagnostics.tradeLiveWithdrawals,2,'both TradeLive cash debits must be retained');
assert.equal(actualICWealth.diagnostics.tradeLiveTrades,3,'both share purchases and the share sale must be retained');
assert.equal(actualICWealth.diagnostics.tradeLiveDepositTotal,200,'TradeLive cash credits must reconcile');
assert.equal(actualICWealth.diagnostics.tradeLiveWithdrawalTotal,572.77,'TradeLive cash debits must reconcile');
assert.match(actualICWealth.text,/Sold 38 MTNGH at 6\.51 for a consideration of 247\.38 and total charges of 6\.18; cash credited GH₵241\.2/,'wrapped MTNGH sale charges and net settlement must be reconstructed');
assert.match(actualICWealth.text,/IC TradeLive Equities market value GH₵1692\.73/,'equity snapshot must be preserved as a snapshot');
assert.match(actualICWealth.text,/2026-11-30 MTNGH ISIN GHEMTN051541 qty 138 average cost GH₵6\.62 market price GH₵6\.51 market value GH₵651/,'the MTNGH holding must preserve its report date, ISIN, quantity and valuation');
assert.match(actualICWealth.text,/2026-11-30 ACCESS ISIN GHEABG043772 qty 1/,'the final ACCESS holding must not be dropped from the report');
assert.doesNotMatch(actualICWealth.text,/IC Wealth portfolio value GH₵1794\.33/,'aggregate portfolio value must not be emitted again when component snapshots exist');
const repeatedICLFRefs=[...actualICWealth.text.matchAll(/Ref: (ICW-20261130-ICLF-\d{3})/g)].map(match=>match[1]).filter(ref=>ref==='ICW-20261130-ICLF-016'||ref==='ICW-20261130-ICLF-018');
assert.deepEqual(repeatedICLFRefs,['ICW-20261130-ICLF-016','ICW-20261130-ICLF-018'],'both separate 30 November GH₵200 ICLF withdrawals must retain their distinct printed-row references');

assert.match(html,/const statementOwnerNumber=/,'MoMo parser must read the statement MSISDN to identify the balance-owning account');
assert.match(html,/momoBalanceAccountNumber\?\./,'MoMo balance continuity must follow the statement holder account across incoming and outgoing rows');
assert.match(html,/const txType=isIncome\?'Income':'Expense'/,'MoMo movement direction must follow the wallet balance direction, not a neighbouring-row category label');
assert.ok(html.includes("isOutgoingPurchase=!inc&&(/^(?:PAYMENT|CUSTOM_PAYMENT)$/.test(momoType)"),'PAYMENT and CUSTOM_PAYMENT rows must be treated as outgoing purchases');
assert.ok(html.includes("momoType==='DEBIT'&&/airtime|data bundle/i.test(String(merchantName||''))"),'DEBIT rows must only be treated as airtime/data purchases when the merchant identifies one');
assert.match(html,/sourceAccountNumber:balanceAccountKey/,'each imported MoMo movement must retain the account-holder wallet, not an external sender FROM-ACCT');
assert.match(html,/isDuplicateStatement\(balanceAccountKey,date,m\[4\],txType,amount,description,txId\)/,'MoMo duplicate identity must use the account-holder wallet for incoming and outgoing rows');
assert.match(html,/isDuplicateStatement\(balanceAccountKey,date,'TRANSACTION_FEE'/,'MoMo fee identity must remain scoped to the account-holder wallet');
assert.match(html,/isDuplicateStatement\(balanceAccountKey,date,'E_LEVY'/,'MoMo levy identity must remain scoped to the account-holder wallet');
assert.match(html,/momoMovementIdentity\?\.\(sourceAccount,txId\)/,'MoMo duplicate identity must be scoped to source account and F_ID');
assert.match(html,/const prevMomoByAccount=new Map\(\)/,'MoMo balance continuity must maintain independent state for each source wallet');
assert.match(html,/const balanceAccountKey=window\.PocketFinanceStatementEngine\?\.momoBalanceAccountNumber/,'MoMo balance continuity must identify the statement-holder account on either side of a movement');
assert.match(html,/prevMomoByAccount\.set\(balanceAccountKey/,'MoMo balance continuity must update the account-holder wallet balance chain');


// Sanitised regression fixtures transcribed from the user's actual IC Wealth
// statement layouts dated 21 Aug 2026 and 17 Jul 2026. Client identifiers omitted.
const legacyICAugust = [
  'IC Securities (Ghana) LTD','Account Portfolio','Report Date:','Report Currency:','21st August 2026',
  'Funds','IC Liquidity 1,239.77 -1,237.39 1.63 2.2195 4.01',
  'Fixed Income','91 DAY BILL_ACTUAL_364 GHGGOGI01792 1,012 - 1.00 1,012.00',
  'Equities',
  'MTNGH GHEMTN051541 377 6.58 6.99 2,635.23',
  'CAL GH0000000649 156 0.81 0.76 118.56',
  'GCB GH0000000094 16 39.47 39.04 624.64',
  'ETI TG0000000132 50 2.22 1.82 91.00',
  'GOIL GH0000000722 18 7.97 7.50 135.00',
  'ADB GHEADB043726 4 5.05 5.30 21.20',
  'SIC GH0000000730 24 5.36 5.50 132.00',
  'IIL GH0000001258 23 0.12 0.65 14.95',
  'KASA GHEKCPI00011 1,413 1.31 1.99 2,811.87',
  'EGH GH0000000680 1 33.67 39.02 39.02',
  'CLYD GH0000000573 4 3.47 6.52 26.08',
  'SOGEGH GH0000000201 2 6.96 5.44 10.88',
  'ACCESS GHEABG043772 1 31.90 30.95 30.95',
  'Cash','GHS Cash 5.22 5.22',
  'Portfolio Summary','Funds 4.01 0.05','Fixed Income 1,012.00 13.12',
  'Equities 6,691.38 86.76','Cash 5.22 0.07','Total 7,712.61 100.00',
  'Transaction History',
  '14/08/2026 Bought 35 MTNGH at 7.05 for a consideration of 246.75 and total charges of 6.16 0.00 -252.91',
  '14/08/2026 Funding for Purchase of shares 175.43 0.00',
  '18/08/2026 Contribution Tuesday 18 August, 2026(Momo) 2.00 0.00',
  '20/08/2026 Bought 3 ETI at 1.87 for a consideration of 5.61 and total charges of 0.14 0.00 -5.75'
].join('\n');
const legacyICAugustResult=engine.normalizeICWealthStatementText(legacyICAugust);
assert.equal(legacyICAugustResult.matched,true,'the Aug 2026 IC Wealth Account Portfolio / Transaction History layout must be recognized');
assert.equal(legacyICAugustResult.diagnostics.reportDate,'2026-08-21');
assert.equal(legacyICAugustResult.diagnostics.holdings,14,'all 13 equities and the 91-day bill must be retained');
assert.equal(legacyICAugustResult.diagnostics.equityHoldings,13);
assert.equal(legacyICAugustResult.diagnostics.fixedIncomeHoldings,1);
assert.equal(legacyICAugustResult.diagnostics.aggregatePortfolioValue,7712.61);
assert.equal(legacyICAugustResult.diagnostics.aggregateIgnored,true,'component snapshots must prevent a duplicate aggregate portfolio value');
assert.match(legacyICAugustResult.text,/SOGEGH ISIN GH0000000201/,'SOGEGH must not be dropped from the equity holdings');
assert.match(legacyICAugustResult.text,/91 DAY BILL_ACTUAL_364 ISIN GHGGOGI01792 nominal 1012/,'fixed-income holdings must preserve nominal value and ISIN');
assert.match(legacyICAugustResult.text,/cash debited GH₵252\.91/,'negative debit settlements must be converted to positive debit amounts without losing direction');
assert.match(legacyICAugustResult.text,/IC TradeLive Cash Deposit GH₵175\.43/,'funding for share purchases must be retained as TradeLive cash funding');
assert.match(legacyICAugustResult.text,/IC Wealth Liquidity Fund Contribution GH₵2/,'MoMo contributions must remain in the liquidity-fund ledger');

const legacyICJuly = [
  'IC Securities (Ghana) LTD','Account Portfolio','Report Date:','Report Currency:','17th July 2026',
  'Funds','IC Liquidity 1,121.77 -1,123.28 1.51 2.2032 0.00',
  'Fixed Income','91 DAY BILL_ACTUAL_364 GHGGOGI01792 1,012 - 1.00 1,012.00',
  'Equities','MTNGH GHEMTN051541 160 6.35 6.59 1,054.40',
  'Cash','GHS Cash 147.77 147.77',
  'Portfolio Summary','Funds 0.00 0.00','Fixed Income 1,012.00 18.22',
  'Equities 4,395.56 79.12','Cash 147.77 2.66','Total 5,555.33 100.00',
  'Transaction History',
  '02/07/2026 Sold 6 GCB at 40.00 for a consideration of 240.00 and total charges of 6.00 234.00 0.00',
  '08/07/2026 Transfer/Payout to client payment account. 0.00 -234.00',
  '16/07/2026 Funding for Purchase of shares From IC Liquidity Fund 20.03 0.00'
].join('\n');
const legacyICJulyResult=engine.normalizeICWealthStatementText(legacyICJuly);
assert.equal(legacyICJulyResult.matched,true,'the Jul 2026 IC Wealth Account Portfolio / Transaction History layout must be recognized');
assert.equal(legacyICJulyResult.diagnostics.reportDate,'2026-07-17');
assert.equal(legacyICJulyResult.diagnostics.aggregatePortfolioValue,5555.33);
assert.equal(legacyICJulyResult.diagnostics.tradeLiveTrades,1);
assert.equal(legacyICJulyResult.diagnostics.tradeLiveWithdrawals,1);
assert.equal(legacyICJulyResult.diagnostics.tradeLiveDeposits,1);
assert.match(legacyICJulyResult.text,/cash credited GH₵234/,'share-sale net proceeds must preserve the actual credit');
assert.match(legacyICJulyResult.text,/IC TradeLive Cash Withdrawal GH₵234/,'client payouts must be classified as TradeLive cash withdrawals');
assert.match(legacyICJulyResult.text,/IC TradeLive Cash Deposit GH₵20\.03/,'funding from the liquidity fund must be retained in the TradeLive cash history');

const legacyICJulyPositiveDebits = legacyICJuly.replace('0.00 -234.00','0.00 234.00');
const legacyICJulyPositiveResult = engine.normalizeICWealthStatementText(legacyICJulyPositiveDebits);
assert.equal(legacyICJulyPositiveResult.matched,true,'legacy IC statements with positive debit-column values must be imported');
assert.equal(legacyICJulyPositiveResult.diagnostics.tradeLiveWithdrawals,1,'positive debit client payouts must be counted as TradeLive withdrawals');
assert.match(legacyICJulyPositiveResult.text,/IC TradeLive Cash Withdrawal GH₵234/,'positive debit client payouts must retain their withdrawal direction and amount');
const legacyICPositiveWithdrawal = legacyICJuly.replace('08/07/2026 Transfer/Payout to client payment account. 0.00 -234.00','08/07/2026 Withdrawal 0.00 234.00');
const legacyICPositiveWithdrawalResult = engine.normalizeICWealthStatementText(legacyICPositiveWithdrawal);
assert.equal(legacyICPositiveWithdrawalResult.diagnostics.withdrawals,1,'positive debit IC Wealth withdrawals must be counted');
assert.match(legacyICPositiveWithdrawalResult.text,/IC Wealth Withdrawal GH₵234/,'positive debit IC Wealth withdrawals must not disappear');


assert.match(html,/const fixedIncomeHolding=line\.match/,'fixed income statement holdings must have a dedicated parser');

assert.match(html,/averageCostProvided===false/,'a source statement dash for weighted average cost must not be invented as zero cost');

assert.match(html,/canonicalInvestmentPlatform\(x\.platform\|\|'IC TradeLive Equities'\)/,'fixed-income holdings must be stored in their own investment portfolio');


// Sanitised CSV export rows from the user's actual IC Wealth 17 Jul 2026 statement.
// Identical SIC executions are separate source rows and must retain separate row references.
const legacyICCsvFixture = [
  'index,Date,Description,Credit,Debit',
  '0,19/06/2026,Bought 52 MTNGH at 6.45 for a consideration of 335.40 and total charges of 8.38,0.0,-343.78',
  '1,19/06/2026,Bought 1 SIC at 5.60 for a consideration of 5.60 and total charges of 0.14,0.0,-5.74',
  '2,19/06/2026,Bought 1 SIC at 5.60 for a consideration of 5.60 and total charges of 0.14,0.0,-5.74',
  '3,19/06/2026,Funding for Purchase of shares,60.0,0.0',
  '4,22/06/2026,"Contribution Monday, 22 June, 2026(Momo)",20.0,0.0',
  '5,26/06/2026,Transfer/Payout to client payment account.,0.0,-150.0'
].join('\n');
const legacyICCsvResult=engine.normalizeICWealthStatementText(legacyICCsvFixture);
assert.equal(legacyICCsvResult.matched,true,'IC Wealth CSV transaction exports must be recognized');
assert.equal(legacyICCsvResult.diagnostics.transactionRows,6);
assert.equal(legacyICCsvResult.diagnostics.tradeLiveTrades,3);
assert.equal(legacyICCsvResult.diagnostics.tradeLiveDeposits,1);
assert.equal(legacyICCsvResult.diagnostics.contributions,1);
assert.equal(legacyICCsvResult.diagnostics.tradeLiveWithdrawals,1);
assert.equal(legacyICCsvResult.diagnostics.creditTotal,80);
assert.equal(legacyICCsvResult.diagnostics.debitTotal,505.26);
assert.match(legacyICCsvResult.text,/IC TradeLive Cash Withdrawal GH₵150/);
assert.match(legacyICCsvResult.text,/IC Wealth Liquidity Fund Contribution GH₵20/);
assert.match(legacyICCsvResult.text,/Ref: ICWCSV-20260619-0002/);
assert.match(legacyICCsvResult.text,/Ref: ICWCSV-20260619-0003/);

const icContributionOnlyCsv=[
  'index,Date,Description,Credit,Debit',
  '0,02/11/2026,"Contribution Monday, 2 November 2026(Momo)",100.00,0.00',
  '1,03/11/2026,"Contribution Tuesday, 3 November 2026(Tradelive)",200.00,0.00'
].join('\n');
const singleICContributionCsv=[
  'index,Date,Description,Credit,Debit',
  '0,02/11/2026,"Contribution Monday, 2 November 2026(Momo)",100.00,0.00'
].join('\n');
const singleICContributionResult=engine.normalizeICWealthStatementText(singleICContributionCsv);
assert.equal(singleICContributionResult.matched,true,'a valid one-row IC Wealth export must not be rejected merely because it contains fewer than two transactions');
assert.equal(singleICContributionResult.diagnostics.contributions,1);
assert.equal(singleICContributionResult.diagnostics.contributionTotal,100);

const icContributionOnlyResult=engine.normalizeICWealthStatementText(icContributionOnlyCsv);
assert.equal(icContributionOnlyResult.matched,true,'IC Wealth CSV exports containing only dated contribution rows with commas must still be recognized');
assert.equal(icContributionOnlyResult.diagnostics.contributions,2);
assert.equal(icContributionOnlyResult.diagnostics.contributionTotal,300);


const positiveDebitICCsvFixture = [
  'index,Date,Description,Credit,Debit',
  '0,02/11/2026,Contribution Monday 2 November 2026(Momo),352.95,0.00',
  '1,04/11/2026,Transfer/Payout to client payment account.,0.00,355.00',
  '2,05/11/2026,Withdrawal,0.00,70.00',
  '3,06/11/2026,Funding for Purchase of shares,50.00,0.00'
].join('\n');
const positiveDebitICCsvResult=engine.normalizeICWealthStatementText(positiveDebitICCsvFixture);
assert.equal(positiveDebitICCsvResult.matched,true,'IC Wealth CSV exports with positive debit-column values must be recognized');
assert.equal(positiveDebitICCsvResult.diagnostics.transactionRows,4);
assert.equal(positiveDebitICCsvResult.diagnostics.debitTotal,425,'positive debit values must contribute to debit totals');
assert.equal(positiveDebitICCsvResult.diagnostics.tradeLiveWithdrawals,1);
assert.equal(positiveDebitICCsvResult.diagnostics.tradeLiveWithdrawalTotal,355);
assert.equal(positiveDebitICCsvResult.diagnostics.withdrawals,1);
assert.equal(positiveDebitICCsvResult.diagnostics.withdrawalTotal,70);
assert.match(positiveDebitICCsvResult.text,/IC TradeLive Cash Withdrawal GH₵355/,'positive payout debits must be imported');
assert.match(positiveDebitICCsvResult.text,/IC Wealth Withdrawal GH₵70/,'positive withdrawal debits must be imported');

assert.equal(engine.normalizeICWealthStatementText('Date,Description,Credit,Debit\n01/01/2026,Salary,100.00,0.00').detected,false,'ordinary bank CSVs must not be mistaken for IC Wealth statements');

const actualICNovember2026 = [
  'Account Portfolio','Client Name: Stephen Kwabena Saah Report Date: 30th November 2026',
  'Period: 01/11/2026 – 30/11/2026','ICLF',
  'IC Liquidity (IC Liquidity Fund) 5,744.54 5,649.51 5.86 2.2688 100.89',
  'Equities',
  'MTNGH (TradeLive Portfolio) GHEMTN051541 138 6.62 6.51 651.00',
  'CAL (TradeLive Portfolio) GH0000000649 158 0.81 0.74 116.92',
  'GCB (TradeLive Portfolio) GH0000000094 3 39.42 39.78 79.56',
  'ETI (TradeLive Portfolio) TG0000000132 65 2.16 1.22 79.30',
  'GOIL (TradeLive Portfolio) GH0000000722 20 7.74 5.60 112.00',
  'ADB (TradeLive Portfolio) GHEADB043726 4 5.05 5.30 21.20',
  'SIC (TradeLive Portfolio) GH0000000730 39 5.33 4.13 161.07',
  'IIL (TradeLive Portfolio) GH0000001258 143 0.65 0.53 75.79',
  'KASA (TradeLive Portfolio) GHEKCPI00011 203 1.31 1.62 328.86',
  'EGH (TradeLive Portfolio) GH0000000680 1 33.67 34.00 34.00',
  'CLYD (TradeLive Portfolio) GH0000000573 4 3.47 3.57 14.28',
  'ACCESS (TradeLive Portfolio) GHEABG043772 1 31.90 18.75 18.75',
  'Portfolio Summary','ICLF 100.89 5.62%','Equities 1,692.73 94.34%','Cash 0.71 0.04%',
  'Total portfolio value GHS 1,794.33',
  'ICLF Transactions',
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
  'TradeLive Transactions','# Date Description Credit Debit',
  '1 02/11/2026 Transfer of Funds to ICLF 0.00 352.95',
  '2 12/11/2026 Funding for Purchase of shares 50.00 0.00',
  '3 17/11/2026 Funding for Purchase of shares 150.00 0.00',
  '4 20/11/2026 Funding for IC Liquidity Fund - MemoPost 0.00 219.82',
  '5 23/11/2026 Bought 2 GOIL at 5.72 for a consideration of 11.44 and total charges of 0.30 0.00 11.74',
  '6 24/11/2026 Bought 3 KASA at 1.67 for a consideration of 5.01 and total charges of 0.13 0.00 5.14',
  '7 30/11/2026 Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of 6.18 241.20 0.00'
].join('\n');
const actualICNovemberResult=engine.normalizeICWealthStatementText(actualICNovember2026);
assert.equal(actualICNovemberResult.matched,true,'the full November 2026 IC Wealth statement layout must be recognised');
assert.equal(actualICNovemberResult.diagnostics.reportDate,'2026-11-30');
assert.equal(actualICNovemberResult.diagnostics.holdings,12,'all 12 portfolio holdings must be extracted');
assert.equal(actualICNovemberResult.diagnostics.contributions,6);
assert.equal(actualICNovemberResult.diagnostics.withdrawals,12);
assert.equal(actualICNovemberResult.diagnostics.contributionTotal,3642.77);
assert.equal(actualICNovemberResult.diagnostics.withdrawalTotal,3547.87);
assert.equal(actualICNovemberResult.diagnostics.tradeLiveDeposits,2);
assert.equal(actualICNovemberResult.diagnostics.tradeLiveWithdrawals,2);
assert.equal(actualICNovemberResult.diagnostics.tradeLiveTrades,3,'all three executed TradeLive share trades must be extracted');
assert.equal(actualICNovemberResult.diagnostics.partialExtraction,false,'a complete IC Wealth statement must pass the row-completeness guard');
assert.equal(actualICNovemberResult.diagnostics.sourceTransactionRows,actualICNovemberResult.diagnostics.recognizedTransactionRows,'every numbered IC Wealth transaction row must be recognised before import');
assert.equal(actualICNovemberResult.diagnostics.aggregatePortfolioValue,1794.33);
assert.equal(actualICNovemberResult.diagnostics.holdingsValueTotal,1692.73,'sum of extracted share holdings must be reconciled');
assert.equal(actualICNovemberResult.diagnostics.equitySummaryValue,1692.73,'equity summary value must be retained for comparison');
assert.equal(actualICNovemberResult.diagnostics.equityHoldingsDifference,0,'share holdings must reconcile to the Equities summary');
assert.equal(actualICNovemberResult.diagnostics.componentSummaryTotal,1794.33,'ICLF, Equities and Cash summaries must add to total portfolio value');
assert.equal(actualICNovemberResult.diagnostics.portfolioComponentsDifference,0,'portfolio component summaries must reconcile to aggregate portfolio value');
assert.deepEqual(actualICNovemberResult.diagnostics.reconciliationWarnings,[],'a reconciled IC Wealth statement must have no reconciliation warnings');
const partialICNovember=engine.normalizeICWealthStatementText(actualICNovember2026.replace('6 24/11/2026 Bought 3 KASA at 1.67 for a consideration of 5.01 and total charges of 0.13 0.00 5.14','6 24/11/2026 Bought 3 KASA at 1.67 for a consideration of 5.01 and total charges of 0.13'));
assert.equal(partialICNovember.detected,true,'a damaged IC Wealth statement must still be recognised as IC Wealth');
assert.equal(partialICNovember.matched,false,'a partially extracted IC Wealth statement must be blocked instead of importing an incomplete ledger');
assert.equal(partialICNovember.diagnostics.partialExtraction,true);
assert.match(actualICNovemberResult.text,/2026-11-30 MTNGH ISIN GHEMTN051541/,'holdings must inherit the portfolio report date');
assert.match(actualICNovemberResult.text,/2026-11-24 IC Wealth Liquidity Fund Withdrawal GH₵72.87/,'dated ICLF withdrawals must retain their exact dates and values');
assert.match(actualICNovemberResult.text,/2026-11-30 Sold 38 MTNGH at 6.51/,'the MTNGH sale and settlement must be retained');
assert.match(actualICNovemberResult.text,/cash credited GH₵241.2/,'TradeLive sale proceeds must retain the net settlement amount');

const wrappedICNovember2026=actualICNovember2026.replace(
  '7 30/11/2026 Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of 6.18 241.20 0.00',
  '7 30/11/2026 Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of 241.20 0.00\n6.18'
);
const wrappedICNovemberResult=engine.normalizeICWealthStatementText(wrappedICNovember2026);
assert.equal(wrappedICNovemberResult.matched,true,'the actual IC Wealth PDF line-wrap layout must still import: '+JSON.stringify(wrappedICNovemberResult.diagnostics));
assert.equal(wrappedICNovemberResult.diagnostics.partialExtraction,false,'a wrapped TradeLive fee must not trigger a false partial-extraction block');
assert.equal(wrappedICNovemberResult.diagnostics.sourceTransactionRows,25,'all 18 ICLF and 7 TradeLive source rows must be counted');
assert.equal(wrappedICNovemberResult.diagnostics.recognizedTransactionRows,25,'all 25 numbered source rows must be recognized');
assert.match(wrappedICNovemberResult.text,/Sold 38 MTNGH at 6.51 for a consideration of 247.38 and total charges of 6.18; cash credited GH₵241.2/,'wrapped fee, share quantity, gross consideration and net proceeds must remain intact');



// Downstream import fingerprints must retain the MoMo source-wallet scope,
// not collapse valid transactions that share an F_ID across different wallets.
assert.ok(html.includes("return 'momo:'+wallet+'|'+id+'|'+sourceType+'|'+time;"),'MoMo transaction identity must include source wallet, F_ID, source event type and statement time');
assert.match(html,/function importRecordFingerprint\(x\)[\s\S]*?if\(x\.txId\)return sourceTransactionIdentity\(x\)/);
assert.match(html,/function dedupeStagedRecords\(records\)[\s\S]*?const k=sourceTransactionIdentity\(x\)/);
assert.match(html,/function reviewStagedImportDuplicates\(records,isDuplicate\)[\s\S]*?const key=sourceTransactionIdentity\(x\)/);
assert.match(html,/function isDuplicateBusinessRecord\(x\)[\s\S]*?const isMomoSource=String\(x\.sourceEngine\|\|''\)\.trim\(\)==='MTN MoMo';[\s\S]*?if\(x\.txId&&!isMomoSource&&isDuplicateTxId\(x\.txId\)\)return true;/,'MoMo business-record duplicate checks must not use a globally unique F_ID lookup');
assert.match(html,/const sameExecution=String\(t\.tradeDate\|\|''\)===String\(x\.tradeDate\|\|x\.date\|\|''\)[\s\S]*?String\(t\.symbol\|\|''\)\.toUpperCase\(\)===String\(x\.symbol\|\|''\)\.toUpperCase\(\)[\s\S]*?Number\(t\.fees\|\|0\)===Number\(x\.fees\|\|0\)[\s\S]*?return samePlatform&&sameExecution&&\(!x\.reference\|\|String\(t\.reference\|\|''\)\.trim\(\)===String\(x\.reference\)\.trim\(\)\);/,'IC Wealth trade duplicate detection must compare the full execution as well as a shared contract-note reference');

/*
 * User-provided Cedi Ledger Pro notebook-ledger acceptance examples.
 * These are exact known examples from the user's earlier records; they are
 * regression fixtures, not a replacement for the complete historical ledgers.
 */
assert.equal(engine.extractBareNotebookAmount('Oct 10, 2026 — Sofo Kwansah: Bought 76 buckets/baskets; GH₵ 1,600.00 paid'),1600,'palm supplier purchase accepts a whole-cedi / currency amount without requiring decimal formatting');
assert.equal(engine.extractPaidNotebookAmount('Oct 10, 2026 — Sofo Kwansah: Bought 76 buckets/baskets; GH₵ 1,600.00 paid'),1600,'palm purchase payment is extracted separately from its quantity');
assert.equal(engine.extractBareNotebookAmount('Dec 8, 2026 — Worked on palm fruit for Maa Madina — 20 cedis'),20,'personal income amount is extracted without confusing the date or work description');
assert.equal(engine.parseCoconutCashAmount('Dec 8, 2026 — Coconut cash sale GH₵40'),40,'coconut cash sale accepts integer cedis');
assert.equal(engine.extractNamedCounterparty('Oct 10, 2026 — Sofo Kwansah: Bought 76 buckets/baskets; GH₵ 1,600.00 paid','palm'),'Sofo Kwansah','palm supplier name is preserved');
assert.equal(engine.extractNamedCounterparty('Maa Zalia owes GH₵55','coconut'),'Maa Zalia','coconut customer name is preserved');
assert.equal(engine.isCoconutRepayment('Maa Zalia paid GH₵10 towards outstanding balance'),true,'a payment against an existing coconut debt is a repayment');
assert.equal(engine.isCoconutRepayment('Maa Zalia bought coconuts GH₵10 on credit'),false,'a new coconut credit purchase is not misclassified as repayment');
assert.equal(engine.extractBareNotebookAmount('Nov 25, 2026 — Sent Kobi for sister graduation GH₵230'),230,'personal expense amount is preserved');
assert.equal(engine.extractBareNotebookAmount('Dec 1, 2026 — Nose mask GH₵1 + tissue GH₵2.50 + food GH₵20'),20,'multi-item personal expense fallback returns the final total candidate; component parser handles itemised entries');
const itemizedExpense=engine.parseItemizedNotebookExpenses('Dec 1, 2026 Nose mask 1 + tissue 2.50 + food 20');
assert.deepEqual(itemizedExpense.map(x=>[x.description,x.amount]),[['Nose mask',1],['tissue',2.5],['food',20]],'personal expenses with whole-cedi and decimal amounts must be split without requiring GH₵ before every amount');
assert.equal(itemizedExpense.reduce((n,x)=>n+x.amount,0),23.5,'itemised personal expense components must preserve the exact GH₵23.50 total');
const notebookWithRunningTotal=engine.parseItemizedNotebookExpenses('Nov 25, 2026 — yam 5 + gave Kobi 150 (155 total)');
assert.deepEqual(notebookWithRunningTotal.map(x=>[x.description,x.amount]),[['yam',5],['gave Kobi',150]],'a parenthetical notebook total must not be attached to the last expense description');
assert.equal(notebookWithRunningTotal.reduce((sum,item)=>sum+item.amount,0),155,'the itemised entries must reconcile to the stated notebook total');
assert.deepEqual(engine.parseItemizedNotebookExpenses('Nov 25, 2026 — yam 5 + gave Kobi 150 (156 total)'),[],'itemised entries with a conflicting stated total must be held for review rather than silently posted');
assert.deepEqual(engine.parseItemizedNotebookExpenses('Bought 4 gallons + sold 2 gallons'),[],'quantity-only plus expressions must not be misclassified as itemised expenses');
assert.deepEqual(engine.parseItemizedNotebookExpenses('Food 20 + tissue'),[],'incomplete component lists must not be partially posted');

/*
 * Sanitised reconciliation acceptance cases from the user's actual Nov 2026
 * MTN statement. Amounts/balances are unchanged; names and phone numbers are
 * intentionally omitted from this source-controlled regression test.
 */
// 02-Nov 17:30:25 TRANSFER: statement amount GH₵100, but balance moved
// only GH₵71.26 (GH₵71.26 -> GH₵0.00). Preserve the source and flag it.
const actualNovAmountMismatch=engine.reconcileMomoBalanceRow(100,0,0,71.26,0);
assert.equal(actualNovAmountMismatch.isIncome,false);
assert.equal(actualNovAmountMismatch.actualDelta,-71.26);
assert.equal(actualNovAmountMismatch.expectedDelta,-100);
assert.equal(actualNovAmountMismatch.mismatch,true,'the actual Nov 2 GH₵100 transfer must remain visible as a GH₵28.74 source discrepancy');
// 04-Nov 12:45:29 incoming TradeLive movement and the later 14:13:21 debit.
// The newer row starts at GH₵324.53, while the older row ended at GH₵355.00.
const actualNovSequenceGap=engine.reconcileMomoBalanceSequence(324.53,355);
assert.equal(Math.round(actualNovSequenceGap.difference*100)/100,-30.47);
assert.equal(actualNovSequenceGap.mismatch,true,'the actual Nov 4 adjacent MoMo balance chain must flag its GH₵30.47 gap');
// The same F_ID is printed on a zero-value DEBT_REPAYMENT event and the
// positive GH₵355 TradeLive transfer. Zero-value event is audit metadata,
// not a second cash movement or a duplicate of the positive row.
assert.equal(engine.parseMomoStatementAmount('0'),0);
assert.equal(engine.momoMovementIdentity('60188049','93066068099'),'60188049|93066068099');
assert.equal(engine.momoMovementIdentity('65077476','93066068099'),'65077476|93066068099');

// IC Wealth statement market values are authoritative source figures; discrepancies must be flagged, not cause the holding to be discarded.
assert.deepEqual(engine.reconcileICWealthHolding(138,6.51,651),{calculatedValue:898.38,statedValue:651,difference:-247.38,mismatch:true});
assert.deepEqual(engine.reconcileICWealthHolding(3,39.78,79.56),{calculatedValue:119.34,statedValue:79.56,difference:-39.78,mismatch:true});
assert.deepEqual(engine.reconcileICWealthHolding(158,0.74,116.92),{calculatedValue:116.92,statedValue:116.92,difference:0,mismatch:false});

assert.match(html,/valuationMismatch:!!x\.valuationMismatch/,'IC Wealth valuation discrepancy flags and both source/calculated values must survive import into the saved holdings record');


// TradeLive cash movements can mention ICLF as their destination/purpose.
// The source account/section must win over a liquidity-fund memo so that
// cash transfers are not misfiled in the ICLF portfolio.
const platformLine=html.match(/const platform=(\/\^DataBank\/\.test\(investmentSection\|\|''\)[^;]+);/);
assert.ok(platformLine,'the IC Wealth movement platform resolver must remain present');
const resolveICPlatform=new Function('lower','investmentSection','return '+platformLine[1].replace(/^const platform=/,'')+';');
assert.equal(resolveICPlatform('ic tradelive cash withdrawal - transfer of funds to iclf','IC TradeLive Cash'),'IC TradeLive Cash');
assert.equal(resolveICPlatform('ic tradelive cash withdrawal - funding for ic liquidity fund - memopost','IC TradeLive Cash'),'IC TradeLive Cash');
assert.equal(resolveICPlatform('ic wealth liquidity fund withdrawal','IC Wealth Liquidity Fund'),'IC Wealth Liquidity Fund');
assert.equal(resolveICPlatform('ic wealth liquidity fund contribution (tradelive)','IC Wealth Liquidity Fund'),'IC Wealth Liquidity Fund');


// Palm production cost totals must not be counted again as a component when a
// parenthesized breakdown is supplied in the notebook.
const batchOneCosts=engine.parsePalmCostBreakdown('Production Batch 1: GH₵60 paid (GH₵30 milling + GH₵30 labour)');
assert.deepEqual(batchOneCosts,[{part:'GH₵30 milling',amount:30},{part:'GH₵30 labour',amount:30}]);
assert.deepEqual(engine.allocatePalmCostPayments(batchOneCosts,60,true),[
  {paid:30,paymentStatus:'Paid',needsReview:false},
  {paid:30,paymentStatus:'Paid',needsReview:false}
]);
const batchTwoCosts=engine.parsePalmCostBreakdown('Production Batch 2: GH₵190 paid (GH₵70 oil making + GH₵120 food & water)');
assert.deepEqual(batchTwoCosts,[{part:'GH₵70 oil making',amount:70},{part:'GH₵120 food & water',amount:120}]);
assert.deepEqual(engine.allocatePalmCostPayments(batchTwoCosts,190,true),[
  {paid:70,paymentStatus:'Paid',needsReview:false},
  {paid:120,paymentStatus:'Paid',needsReview:false}
]);
const unbracketedCosts=engine.parsePalmCostBreakdown('Milling GH₵30 + labour GH₵30 paid GH₵60');
assert.deepEqual(unbracketedCosts,[{part:'Milling GH₵30',amount:30},{part:'labour GH₵30',amount:30}]);
console.log('Palm production cost breakdown tests passed: aggregate totals are excluded from component costs and payment allocation reconciles.');


assert.equal(engine.isCoconutRepayment('Maa Example paid GH₵10',true),true,'a simple named payment in the coconut credit section must reduce customer debt');
assert.equal(engine.isCoconutRepayment('Maa Example bought 2 coconuts; GH₵30 paid',true),false,'payment for a new purchase must not reduce an earlier debt');
assert.equal(engine.isCoconutRepayment('Cash sale of coconuts; GH₵30 paid',true),false,'cash-sale receipts must not be classified as customer-debt repayments');
assert.equal(engine.isCoconutRepayment('Maa Example paid GH₵10 towards balance',false),true,'explicit debt repayment wording must work even outside a credit-section heading');
console.log('Coconut repayment classification tests passed: customer repayments, new purchases and cash sales remain distinct.');

assert.equal(engine.reconcileInvestmentTradeSettlement(38,241.20,'Sold 38 MTNGH at 6.51; cash credited GH₵241.20',241.20).status,'Partially Settled','cash proceeds alone must not prove share delivery');
assert.equal(engine.reconcileInvestmentTradeSettlement(2,11.74,'2 shares credited; cash debited GH₵11.74',11.74).status,'Fully Settled','full share and cash confirmation should settle the trade');


// DataBank fixtures use the exact column layout extracted from the two supplied PDFs.
const dataBankMFUND=[
  'DATABANK ASSET MANAGEMENT SERVICES LTD',
  'STEPHEN SAAH 5000197182274 01 Jan 2026 - 01 Jan 2027',
  'MFUND II 50.00 0.00 29.42 1.7144 0.45 50.45',
  'Transaction Details: MFUND II',
  '21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25'
].join('\n');
// Exact extracted text from the supplied downloadfile(2).PDF, including its
// blank DR cell and the PDF reader's wide column spacing.
const suppliedMfundPdfText=`DATABANK ASSET MANAGEMENT SERVICES LTD
ACCOUNT NAME ACCOUNT NUMBER INVESTMENT SUMMARY
STEPHEN SAAH 5000197182274 01 Jan 2026 - 01 Jan 2027
Fund Total Investment Total Withdrawal Total Number of Shares Current Price Total Gain/Loss Current Value
MFUND II 50.00 0.00 29.42 1.7144 0.45 50.45
Transaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027)
Date Transaction Type DR CR Bid/Offer Price Shares Movement Shares Balance Load Amount
21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25
Legend / Key — what the columns mean`;
const columnShapeAcceptanceResult_newfix=engine.normalizeDataBankStatementText(suppliedMfundPdfText);
assert.equal(columnShapeAcceptanceResult_newfix.matched,true,'the supplied MFUND PDF text must parse');
assert.equal(columnShapeAcceptanceResult_newfix.diagnostics.mfundRows,1);
assert.match(columnShapeAcceptanceResult_newfix.text,/DR GH₵50\\.00; CR GH₵0\\.00/,'the populated DR column must be retained as a debit and CR as zero');
assert.match(columnShapeAcceptanceResult_newfix.text,/purchase unit price GH₵1\\.6993/,'both cash columns must not shift the unit price index');

// PDF.js may omit a blank CR cell. A five-number purchase row still means
// the amount is DR, followed by bid/offer, movement, balance and load.
const blankCreditMfundPdfText=`DATABANK ASSET MANAGEMENT SERVICES LTD
MFUND II
50.00 0.00 29.42 1.7144 0.45 50.45
Transaction Details: MFUND II
21-Oct-2026 Purchase 50.00 1.6993 29.42 29.42 0.25
Legend / Key — what the columns mean`;
const blankCreditMfundResult=engine.normalizeDataBankStatementText(blankCreditMfundPdfText);
assert.equal(blankCreditMfundResult.diagnostics.mfundRows,1,'a purchase with an omitted blank CR cell must parse');
assert.match(blankCreditMfundResult.text,/DR GH₵50\\.00; CR GH₵0\\.00/);
assert.match(blankCreditMfundResult.text,/purchase unit price GH₵1\\.6993/);
assert.match(columnShapeAcceptanceResult_newfix.text,/2026-10-21 DataBank MFUND II Contribution GH₵50\.00/);

 // Real PDF.js may flatten a rotated page into one continuous text run. In the
 // supplied PDF, the transaction table is followed by the repeated "Total
 // Investment / Total Withdrawal" legend row before the explanatory legend.
 // That row is a valid boundary after the six purchase columns, not a reason
 // to reject the safely extracted purchase.
 const flattenedSuppliedPdfText='DATABANK ASSET MANAGEMENT SERVICES LTD ACCOUNT NAME ACCOUNT NUMBER INVESTMENT SUMMARY STEPHEN SAAH 5000197182274 01 Jan 2026 - 01 Jan 2027 Fund Total Investment Total Withdrawal Total Number of Shares Current Price Total Gain/Loss Current Value MFUND II 50.00 0.00 29.42 1.7144 0.45 50.45 Transaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027) Date Transaction Type DR CR Bid/Offer Price Shares Movement Shares Balance Load Amount 21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25 Total Investment Total amount deposited. Total Withdrawal Total amount withdrawn. Total Number of Shares Units / shares you currently hold in the fund. Current Price Latest price per share (NAV) of the fund. Total Gain/Loss Current value minus your net invested amount. Current Value Value of your holding today (shares x current price).';
 const flattenedMfundResult=engine.normalizeDataBankStatementText(flattenedSuppliedPdfText);
 assert.equal(flattenedMfundResult.matched,true,'the exact supplied MFUND statement must parse when PDF.js flattens the rotated page into one continuous text block');
 assert.equal(flattenedMfundResult.diagnostics.mfundRows,1);
 assert.match(flattenedMfundResult.text,/2026-10-21 DataBank MFUND II Contribution GH₵50\.00/);
 assert.match(flattenedMfundResult.text,/load amount GH₵0\.25/);
 assert.match(flattenedMfundResult.text,/MFUNDII quantity 29\.42 average cost 1\.6993 market price 1\.7144 market value 50\.45/);


// PDF.js can split the date, transaction type, and numeric cells over separate
// lines. Reassemble this visual row before applying the strict column parser.
const splitCellMfundPdfText=`DATABANK ASSET MANAGEMENT SERVICES LTD
MFUND II
50.00
0.00
29.42
1.7144
0.45
50.45
Transaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027)
21-Oct-2026
Purchase
50.00
0.00
1.6993
29.42
29.42
0.25
Legend / Key — what the columns mean`;
const splitCellMfundResult=engine.normalizeDataBankStatementText(splitCellMfundPdfText);
assert.equal(splitCellMfundResult.matched,true,'split-cell MFUND PDF extraction must be reassembled before parsing');
assert.equal(splitCellMfundResult.diagnostics.mfundRows,1);
const mfundResult=engine.normalizeDataBankStatementText(dataBankMFUND);
assert.equal(mfundResult.detected,true);
assert.equal(mfundResult.matched,true);
assert.equal(mfundResult.diagnostics.mfundRows,1);
assert.match(mfundResult.text,/2026-10-21 DataBank MFUND II Contribution GH₵50\.00/);
assert.match(mfundResult.text,/load amount GH₵0\.25/);
assert.match(mfundResult.text,/DataBank MFUND II Load Fee GH₵0\.25/);
assert.match(mfundResult.text,/purchase unit price GH₵1\.6993/);
assert.match(mfundResult.text,/units acquired 29\.42/);
assert.match(mfundResult.text,/MFUNDII quantity 29\.42 average cost 1\.6993 market price 1\.7144 market value 50\.45/);

const dataBankBrokerage=[
  'DATABANK BROKERAGE LTD',
  'STEPHEN KWABENA SAAH 011117-131130 01 Jan 2026 - 01 Jan 2027',
  '01-Oct-2026 GBR002-3074 GHC Deposit For Investment 20.00 1.00 -20.00 20.00 CR',
  '22-Oct-2026 REG GHC 2.00 6.50 MTNGH Mtn Ghana 13.23 0.10 0.23 1.00 13.33 6.67 CR',
  '23-Oct-2026 REG GHC 3.00 1.55 ETI Ecobank Transnational Inc. 4.73 0.04 0.08 1.00 4.77 1.90 CR',
  'Custody Position',
  'Security Name Custody Balance Registered Un registered Net Close Rate Market Value',
  'ECOBANK TRANSNATIONAL INC. 3.00 3.00 1.49 4.47',
  'MTN GHANA 2.00 2.00 6.57 13.14',
  'Total: 17.61'
].join('\n');
// Regression: PDF.js can put the custody heading before transaction rows in reading order.
const brokeragePdfJsReadingOrder=`Custody Position
Legend / Key — what the columns mean
DATABANK BROKERAGE LTD
ACCOUNT NAME
STEPHEN KWABENA SAAH
ACCOUNT NUMBER
011117-131130
STATEMENT OF ACCOUNT
01 Jan 2026 - 01 Jan 2027
Date Trade/Vouch# Type Cur Purchase Sale Rate Symbol Description Debit Credit Levies Comm. Conv Txn Amt Base Balance
01/01/2026 99-9999999 Opening Balance 0.00
01/10/2026 GBR002-3074 GHC Deposit For Investment 20.00 1.00 -20.00 20.00 CR
22/10/2026 REG GHC 2.00 6.50 MTNGH Mtn Ghana 13.23 0.10 0.23 1.00 13.33 6.67 CR
23/10/2026 REG GHC 3.00 1.55 ETI Ecobank Transnational Inc. 4.73 0.04 0.08 1.00 4.77 1.90 CR
Security Name Custody Balance Registered Un registered Net Close Rate Market Value
ECOBANK TRANSNATIONAL INC. 3.00 3.00 1.49 4.47
MTN GHANA 2.00 2.00 6.57 13.14
Total: 17.61`;
const brokeragePdfJsResult=engine.normalizeDataBankStatementText(brokeragePdfJsReadingOrder);
assert.equal(brokeragePdfJsResult.matched,true,'PDF.js reading-order brokerage statement must parse');
assert.equal(brokeragePdfJsResult.diagnostics.brokerageTrades,2,'both brokerage trades must be retained');
assert.equal(brokeragePdfJsResult.diagnostics.depositRows,1,'investment deposit must be retained');
assert.equal(brokeragePdfJsResult.diagnostics.custodyRows,2,'both custody holdings must be recovered');
assert.match(brokeragePdfJsResult.text,/ETI quantity 3\.00 market price 1\.49 market value 4\.47/);
assert.match(brokeragePdfJsResult.text,/MTNGH quantity 2\.00 market price 6\.57 market value 13\.14/);

// PDF.js may emit every transaction and custody cell on a separate line.
const brokerageSplitCells=`Custody Position
DATABANK BROKERAGE LTD
22/10/2026
REG
GHC
2.00
6.50
MTNGH
Mtn Ghana
13.23
0.10
0.23
1.00
13.33
6.67 CR
Security Name Custody Balance Registered Un registered Net Close Rate Market Value
ECOBANK TRANSNATIONAL INC.
3.00
3.00
1.49
4.47
Total: 4.47`;
const brokerageSplitResult=engine.normalizeDataBankStatementText(brokerageSplitCells);
assert.equal(brokerageSplitResult.diagnostics.brokerageTrades,1,'split-cell brokerage trade must be reconstructed');
assert.equal(brokerageSplitResult.diagnostics.custodyRows,1,'split-cell custody holding must be reconstructed');

const brokerageResult=engine.normalizeDataBankStatementText(dataBankBrokerage);
assert.equal(brokerageResult.detected,true);
assert.equal(brokerageResult.matched,true);
assert.equal(brokerageResult.diagnostics.depositRows,1);
assert.equal(brokerageResult.diagnostics.brokerageTrades,2);
assert.equal(brokerageResult.diagnostics.custodyRows,2);
assert.match(brokerageResult.text,/2026-10-01 DataBank Brokerage Cash Deposit GH₵20\.00/);
assert.match(brokerageResult.text,/2026-10-22 Bought 2 shares MTNGH at 6.50; purchase value GH₵13.00; debit before levies GH₵13.23/);
assert.match(brokerageResult.text,/total fees GH₵0\.33; cash debited GH₵13\.33; levy GH₵0\.10; commission GH₵0\.23/);
assert.match(brokerageResult.text,/2026-10-23 Bought 3 shares ETI at 1.55; purchase value GH₵4.65; debit before levies GH₵4.73/);
assert.match(brokerageResult.text,/2027-01-01 ETI quantity 3\.00 market price 1\.49 market value 4\.47/);
assert.match(brokerageResult.text,/2027-01-01 MTNGH quantity 2\.00 market price 6\.57 market value 13\.14/);
assert.equal(brokerageResult.diagnostics.warnings.length,0,'transaction amounts must reconcile when commission is already included in debit and levies are added to transaction amount');
assert.equal(engine.normalizeDataBankStatementText('Ordinary bank statement with a deposit').detected,false);
 
// PDF.js reconstructs table columns with vertical-bar separators. DataBank's
// MFUND and brokerage parsers must normalize those separators before matching
// dated rows; test the same visual column boundaries emitted by PDF extraction.




// Actual DataBank PDF date format uses DD/MM/YYYY, not only DD-Mon-YYYY.
// Keep these fixtures aligned with the extracted statement text.
const actualBrokeragePdf=[
  'DATABANK BROKERAGE LTD',
  'STEPHEN KWABENA SAAH 011117-131130 01 Jan 2026 - 01 Jan 2027',
  '01/10/2026 GBR002-3074 GHC Deposit For Investment 20.00 1.00 -20.00 20.00 CR',
  '22/10/2026 REG GHC 2.00 6.50 MTNGH Mtn Ghana 13.23 0.10 0.23 1.00 13.33 6.67 CR',
  '23/10/2026 REG GHC 3.00 1.55 ETI Ecobank Transnational Inc. 4.73 0.04 0.08 1.00 4.77 1.90 CR',
  'Custody Position',
  'Security Name Custody Balance Registered Un registered Net Close Rate Market Value',
  'ECOBANK TRANSNATIONAL INC. 3.00 3.00 1.49 4.47',
  'MTN GHANA 2.00 2.00 6.57 13.14',
  'Total: 17.61'
].join('\n');
// Regression for the exact failure mode: a PDF/OCR text layer that returns
// the complete brokerage page as one continuous line rather than physical rows.
const flattenedActualBrokeragePdf=actualBrokeragePdf.replace(/\r?\n/g,' ');
const flattenedActualBrokerageResult=engine.normalizeDataBankStatementText(flattenedActualBrokeragePdf);
assert.equal(flattenedActualBrokerageResult.matched,true,'flattened real DataBank brokerage PDF text must still parse');
assert.equal(flattenedActualBrokerageResult.diagnostics.depositRows,1);
assert.equal(flattenedActualBrokerageResult.diagnostics.brokerageTrades,2);
assert.equal(flattenedActualBrokerageResult.diagnostics.custodyRows,2,JSON.stringify({diagnostics:flattenedActualBrokerageResult.diagnostics,text:flattenedActualBrokerageResult.text}));
assert.match(flattenedActualBrokerageResult.text,/2026-10-22 Bought 2 shares MTNGH/);
assert.match(flattenedActualBrokerageResult.text,/2026-10-23 Bought 3 shares ETI/);
assert.match(flattenedActualBrokerageResult.text,/2027-01-01 MTNGH quantity 2.00/);

// Sanitized layout-preserving extraction of the supplied brokerage PDF.
// Keep the original column spacing and page sections, but mask personal identifiers.
const layoutPreservedBrokeragePdf=[
  'DATABANK BROKERAGE LTD',
  'ACCOUNT NAME                                                                   ACCOUNT NUMBER                                                                  STATEMENT OF ACCOUNT',
  'TEST CLIENT                                                                      000000-000000                                                                   01 Jan 2026 - 01 Jan 2027',
  'Date               Trade/Vouch#       Type         Cur        Purchase       Sale         Rate        Symbol        Description                    Debit           Credit            Levies          Comm.          Conv          Txn Amt            Base Balance',
  '01/01/2026         99-9999999                                                                                       Opening Balance                                                                                                                            0.00',
  '01/10/2026         GBR002-3074                     GHC                                                              Deposit For Investment                                   20.00                                        1.00              -20.00         20.00 CR',
  '22/10/2026                            REG          GHC                2.00                       6.50 MTNGH         Mtn Ghana                              13.23                              0.10           0.23         1.00              13.33           6.67 CR',
  '23/10/2026                            REG          GHC                3.00                       1.55 ETI           Ecobank Transnational Inc.              4.73                              0.04           0.08         1.00               4.77           1.90 CR',
  'Custody Position',
  'Security Name                                                              Custody Balance                  Registered                   Un registered             Net                               Close Rate                   Market Value',
  'ECOBANK TRANSNATIONAL INC.                                                                          3.00                                                                                    3.00                           1.49                                4.47',
  'MTN GHANA                                                                                           2.00                                                                                    2.00                           6.57                               13.14',
  '                                                                                                                                                                                                                         Total:                               17.61',
  'Legend / Key — what the columns mean'
].join('\n');
const layoutPreservedBrokerageResult=engine.normalizeDataBankStatementText(layoutPreservedBrokeragePdf);
assert.equal(layoutPreservedBrokerageResult.matched,true,'layout-preserving text extracted from the original brokerage PDF must parse');
assert.equal(layoutPreservedBrokerageResult.diagnostics.depositRows,1);
assert.equal(layoutPreservedBrokerageResult.diagnostics.brokerageTrades,2);
assert.equal(layoutPreservedBrokerageResult.diagnostics.custodyRows,2);
assert.match(layoutPreservedBrokerageResult.text,/2026-10-22 Bought 2 shares MTNGH/);
assert.match(layoutPreservedBrokerageResult.text,/2026-10-23 Bought 3 shares ETI/);
assert.match(layoutPreservedBrokerageResult.text,/2027-01-01 MTNGH quantity 2.00/);

const actualBrokerageResult=engine.normalizeDataBankStatementText(actualBrokeragePdf);
assert.equal(actualBrokerageResult.matched,true);
assert.equal(actualBrokerageResult.diagnostics.depositRows,1);
assert.equal(actualBrokerageResult.diagnostics.brokerageTrades,2,'DD/MM/YYYY trade rows from the actual PDF must be parsed');

const pipeDelimitedMfund=dataBankMFUND.split(/\r?\n/).map(line=>{
  if(/^21-Oct-2026\s+Purchase\b/.test(line))return line.replace(/^21-Oct-2026\s+Purchase/, '21-Oct-2026 | Purchase |');
  if(/^MFUND II\b/.test(line))return line.replace(/\s{2,}/g,' | ');
  return line;
}).join('\n');
assert.match(pipeDelimitedMfund,/21-Oct-2026 \| Purchase \|/,'fixture must reproduce PDF table separators');
const pipeMfundResult=engine.normalizeDataBankStatementText(pipeDelimitedMfund);
assert.equal(pipeMfundResult.matched,true,'MFUND II PDF rows separated into reconstructed columns must import');
assert.equal(pipeMfundResult.diagnostics.mfundRows,1);
assert.match(pipeMfundResult.text,/2026-10-21 DataBank MFUND II Contribution GH₵50\.00/);

const pipeDelimitedBrokerage=actualBrokeragePdf.split(/\r?\n/).map(line=>{
  if(/^01\/10\/2026\s+.*Deposit For Investment/i.test(line))return line.replace(/\s{2,}/g,' | ');
  if((line.startsWith('22/10/2026')||line.startsWith('23/10/2026'))&&line.includes('REG GHC'))return line.replace(/^(\d{2}\/\d{2}\/\d{4})\s+/, '$1 | ').replace(/\s{2,}/g,' | ');
  return line;
}).join('\n');
assert.match(pipeDelimitedBrokerage,/22\/10\/2026 \|/,'brokerage fixture must reproduce PDF table separators');
const pipeBrokerageResult=engine.normalizeDataBankStatementText(pipeDelimitedBrokerage);
assert.equal(pipeBrokerageResult.matched,true,'brokerage PDF rows separated into reconstructed columns must import');
assert.equal(pipeBrokerageResult.diagnostics.depositRows,1);
assert.equal(pipeBrokerageResult.diagnostics.brokerageTrades,2);
assert.equal(pipeBrokerageResult.diagnostics.custodyRows,2);
assert.equal(actualBrokerageResult.diagnostics.custodyRows,2);
assert.match(actualBrokerageResult.text,/2026-10-22 Bought 2 shares MTNGH/);
assert.match(actualBrokerageResult.text,/2026-10-23 Bought 3 shares ETI/);
assert.match(actualBrokerageResult.text,/2027-01-01 MTNGH quantity 2.00/);

const variableMfund=engine.normalizeDataBankStatementText(dataBankMFUND.replace('21-Oct-2026 Purchase 50.00 0.00 1.6993 29.42 29.42 0.25','21-Oct-2026 Purchase 50.00 0.00 1.6993 12.34 12.34 0.25'));
assert.equal(variableMfund.diagnostics.mfundRows,1,'MFUND parser must not depend on a hard-coded 29.42 unit count');
assert.match(variableMfund.text,/units acquired 12.34/);

const actualJanuary2027IC=[
 'IC Securities (Ghana) LTD','Account Portfolio',
 'Report Date: 01st January 2027','ICLF','IC Liquidity 6,263.75 5,908.25 6.81 2.2816 362.31',
 'Equities',
 'MTNGH (TradeLive Portfolio) GHEMTN051541 120 6.63 6.57 788.40',
 'CAL (TradeLive Portfolio) GH0000000649 158 0.81 0.78 123.24',
 'GCB (TradeLive Portfolio) GH0000000094 2 39.42 44.99 89.98',
 'ETI (TradeLive Portfolio) TG0000000132 100 1.79 1.49 149.00',
 'GOIL (TradeLive Portfolio) GH0000000722 20 7.74 5.17 103.40',
 'ADB (TradeLive Portfolio) GHEADB043726 4 5.05 5.30 21.20',
 'SIC (TradeLive Portfolio) GH0000000730 39 5.33 4.21 164.19',
 'IIL (TradeLive Portfolio) GH0000001258 144 0.65 0.68 97.92',
 'KASA (TradeLive Portfolio) GHEKCPI00011 203 1.34 1.72 349.16',
 'EGH (TradeLive Portfolio) GH0000000680 1 33.67 35.00 35.00',
 'CLYD (TradeLive Portfolio) GH0000000573 4 3.47 2.90 11.60',
 'ACCESS (TradeLive Portfolio) GHEABG043772 1 31.90 15.30 15.30',
 'Fidelity Bank Ghana (TradeLive',
 'Portfolio) GHEFBLI00020 100 10.00 9.54 954.00',
 'Portfolio Summary','ICLF 362.31 10.51%','Equities 2,902.39 84.16%','Cash 184.04 5.34%',
 'ICLF Transactions','1 05/01/2026 Contribution Monday, 5 January, 2026(MTN Mobile Money) 20.00 0.00',
 'TradeLive Transactions','1 22/12/2026 Sold 100 FBG at 10.11 for a consideration of 1,011.00 and total charges of 22.76 988.24 0.00','274 23/12/2026 Deposited 200 of FID 0.00 0.00'
].join('\n');
const januaryIC=engine.normalizeICWealthStatementText(actualJanuary2027IC);
assert.equal(januaryIC.matched,true);
assert.equal(januaryIC.diagnostics.holdings,13,'all thirteen equity holdings including wrapped Fidelity Bank Ghana must be extracted');
assert.equal(januaryIC.diagnostics.holdingsValueTotal,2902.39);
assert.equal(januaryIC.diagnostics.equitySummaryValue,2902.39);
assert.equal(januaryIC.diagnostics.equityHoldingsDifference,0);
assert.equal(januaryIC.diagnostics.reconciliationWarnings.length,1,'non-cash FID share deposit must be surfaced for manual review');
assert.match(januaryIC.diagnostics.reconciliationWarnings[0],/Deposited 200 of FID/);
assert.match(januaryIC.text,/FBG ISIN GHEFBLI00020 qty 100 average cost GH₵10 market price GH₵9.54 market value GH₵954/);
assert.equal(januaryIC.diagnostics.reportDate,'2027-01-01');

const completeICTransactionRows=[
  'Account Portfolio','Report Date: 01st January 2027','Portfolio Summary',
  'ICLF 362.31 10.51%','Equities 2,902.39 84.16%','Cash 184.04 5.34%',
  'ICLF Transactions',
  ...Array.from({length:73},(_,i)=>{const n=i+1;return n+' 05/01/2026 '+(n%2?'Contribution Monday, 5 January, 2026(MOMO) 20.00 0.00':'Withdrawal Monday, 5 January, 2026 0.00 20.00');}),
  'TradeLive Transactions',
  ...Array.from({length:289},(_,i)=>{
    const n=i+1;
    if(n===274)return '274 18/12/2026 Deposited 200 of FID 0.00 0.00';
    if(n===276)return '276 22/12/2026 Sold 100 FBG at 10.11 for a consideration of 1,011.00 and total charges of 22.76 988.24 0.00';
    if(n===284)return '284 29/12/2026 Bought 20 FBG at 10.00 for a consideration of 200.00 and total charges of 5.00 0.00 205.00';
    return n+' 30/12/2026 Funding for Purchase of shares '+(n%2?'20.00 0.00':'0.00 20.00');
  })
].join('\n');
const completeIC=engine.normalizeICWealthStatementText(completeICTransactionRows);
assert.equal(completeIC.matched,true);
assert.equal(completeIC.diagnostics.sourceTransactionRows,362,'the complete IC Wealth statement contains 73 ICLF and 289 TradeLive rows');
assert.equal(completeIC.diagnostics.recognizedTransactionRows,362,'every numbered IC Wealth statement row must be recognized');
assert.equal(completeIC.diagnostics.partialExtraction,false,'the full statement must not be staged when any transaction row is missing');
assert.equal(completeIC.diagnostics.tradeLiveTrades,2,'both FBG sale and purchase rows must remain equity trades');
assert.equal(completeIC.diagnostics.reconciliationWarnings.length,2,'the non-cash FID movement and intentionally omitted holdings must be surfaced as reconciliation warnings');
assert.match(completeIC.diagnostics.reconciliationWarnings.join(' '),/Deposited 200 of FID/);

assert.match(html,/const symbolMatch=line\.match\(\/\\b\(MTNGH\|GCB\|GOIL\|ETI\|ADB\|IIL\|EGH\|ACCESS\|CLYD\|KASA\|SIC\|SOGEGH\|FML\|TOTAL\|CAL\|BOPP\|UNIL\|CMLT\|GGBL\|FBG\)\\b\/i\)/,'IC Wealth FBG sales must be recognized as equity trades, not generic cash deposits');


// PDF.js sometimes emits custody security names and numeric columns as
// separate text items/lines. The parser must still recover both holdings.
const splitCustodyPdf=[
 'DATABANK BROKERAGE LTD',
 'STEPHEN KWABENA SAAH 011117-131130 01 Jan 2026 - 01 Jan 2027',
 '01/10/2026 Deposit For Investment 20.00',
 '22/10/2026 REG GHC 2.00 6.50 MTNGH Mtn Ghana 13.23 0.10 0.23 1.00 13.33 6.67 CR',
 '23/10/2026 REG GHC 3.00 1.55 ETI Ecobank Transnational Inc. 4.73 0.04 0.08 1.00 4.77 1.90 CR',
 'Custody Position',
 'Security Name',
 'Custody Balance Registered Un registered Net Close Rate Market Value',
 'ECOBANK TRANSNATIONAL INC.',
 '3.00 3.00 1.49 4.47',
 'MTN GHANA',
 '2.00 2.00 6.57 13.14',
 'Total: 17.61'
].join('\n');
const splitCustodyResult=engine.normalizeDataBankStatementText(splitCustodyPdf);
assert.equal(splitCustodyResult.matched,true);
assert.equal(splitCustodyResult.diagnostics.custodyRows,2,'split custody rows must recover both ETI and MTNGH holdings');
assert.match(splitCustodyResult.text,/ETI quantity 3\.00 market price 1\.49 market value 4\.47/);
assert.match(splitCustodyResult.text,/MTNGH quantity 2\.00 market price 6\.57 market value 13\.14/);



{
  const pdfColumnFixture = [
    'DATABANK ASSET MANAGEMENT SERVICES LTD',
    'ACCOUNT NAME ACCOUNT NUMBER INVESTMENT SUMMARY',
    'STEPHEN SAAH 5000197182274 01 Jan 2026 - 01 Jan 2027',
    'Fund Total Investment Total Withdrawal Total Number of Shares Current Price Total Gain/Loss Current Value',
    'MFUND II 50.00 0.00 29.42 1.7144 0.45 50.45',
    'Transaction Details: MFUND II (From 01 Jan 2026 to 01 Jan 2027)',
    'Date Transaction Type DR CR Bid/Offer Price Shares Movement Shares Balance Load Amount',
    '21-Oct-2026 Purchase 0.00 50.00 0.00 1.6993 29.42 29.42 0.25',
    'Legend / Key — what the columns mean'
  ].join('\n');
  const parsedColumnFixture = engine.normalizeDataBankStatementText(pdfColumnFixture);
  assert.equal(parsedColumnFixture.matched, true, 'seven-value DataBank rows with explicit zero DR must parse');
  assert.equal(parsedColumnFixture.diagnostics.mfundRows, 1);
  assert.match(parsedColumnFixture.text, /Contribution GH₵50\.00/);
  assert.match(parsedColumnFixture.text, /purchase unit price GH₵1\.6993/);
  assert.match(parsedColumnFixture.text, /units acquired 29\.42/);
}


// DataBank portfolio/holdings statement is a distinct document type and must
// import even when it contains no transaction-history rows.
const dataBankPortfolioOnly=[
  'DATABANK ASSET MANAGEMENT SERVICES LTD',
  'ACCOUNT NAME ACCOUNT NUMBER INVESTMENT SUMMARY',
  'STEPHEN SAAH 5000197182274 01 Jan 2026 - 01 Jan 2027',
  'Fund Total Investment Total Withdrawal Total Number of Shares Current Price Total Gain/Loss Current Value',
  'MFUND II 50.00 0.00 29.42 1.7144 0.45 50.45'
].join('\n');
const portfolioOnlyResult=engine.normalizeDataBankStatementText(dataBankPortfolioOnly);
assert.equal(portfolioOnlyResult.detected,true,'DataBank portfolio-only PDF must be detected');
assert.equal(portfolioOnlyResult.matched,true,'DataBank holdings must import without transaction rows');
assert.equal(portfolioOnlyResult.diagnostics.mfundRows,0,'holdings-only statement must not invent transactions');
assert.equal(portfolioOnlyResult.diagnostics.mfundHoldings,1,'portfolio summary must be staged independently');
assert.match(portfolioOnlyResult.text,/total investment GH₵50\.00/);
assert.match(portfolioOnlyResult.text,/total withdrawals GH₵0\.00/);
assert.match(portfolioOnlyResult.text,/units 29\.42/);
assert.match(portfolioOnlyResult.text,/current unit price GH₵1\.7144/);
assert.match(portfolioOnlyResult.text,/total gain\/loss GH₵0\.45/);
assert.match(portfolioOnlyResult.text,/current value GH₵50\.45/);
