'use strict';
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
assert.match(layout,/Date \\| Description \\| Credit/);
assert.match(layout,/2026-11-01 \\| Contribution \\| 352\\.95/);
assert.match(layout,/2026-11-02 \\| Withdrawal \\| 125\\.00/);
\nconsole.log('statement-import-engine tests passed');
