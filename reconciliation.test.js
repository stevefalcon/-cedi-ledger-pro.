const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'./momo-reconciliation.js'),'utf8');
const context={window:{},document:{getElementById:()=>null},setTimeout:()=>{},console};
vm.runInNewContext(source,context);
const calculate=context.window.calculateMomoReconciliation;
assert.equal(typeof calculate,'function');
const rows=[
  {id:'s1',account:'wallet',date:'2026-11-01',src:'stmt',type:'Income',amount:50,category:'Income',description:'MoMo received from Ama (ID: 11111111111)',txId:'11111111111'},
  {id:'s2',account:'wallet',date:'2026-11-02',src:'stmt',type:'Expense',amount:20,category:'Charges & Fees',description:'MoMo fee (ID: 22222222222)',txId:'22222222222'},
  {id:'s3',account:'wallet',date:'2026-11-03',src:'stmt',type:'Expense',amount:5,category:'',description:'Unclassified payment (ID: 33333333333)',txId:'33333333333'},
  {id:'s4',account:'wallet',date:'2026-11-03',src:'stmt',type:'Expense',amount:5,category:'',description:'Duplicate transaction (ID: 33333333333)',txId:'33333333333'},
  {id:'m1',account:'wallet',date:'2026-11-01',src:'manual',type:'Income',amount:50,category:'Business income',description:'Ama payment'}
];
const report=calculate({transactions:rows,accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:120});
assert.equal(report.credits,50);
assert.equal(report.debits,30);
assert.equal(report.expectedClosing,120);
assert.equal(report.difference,0);
assert.equal(report.status,'review','duplicate statement IDs must require review even when arithmetic balances');
assert.equal(report.duplicateStatementIds.length,1);
assert.equal(report.duplicateStatementIds[0].count,2);
assert.equal(report.possibleDuplicates.length,1);
assert.equal(report.unclassifiedCount,2);
assert.equal(report.unmatchedManualCount,0);
const walletScopedIds=calculate({transactions:[
  ...rows.filter(t=>t.id!=='s3'&&t.id!=='s4'),
  {id:'wallet-a',account:'wallet',date:'2026-11-04',src:'stmt',type:'Expense',amount:10,category:'Other',description:'Transfer pair A',txId:'94964912432',sourceAccountNumber:'60188049'},
  {id:'wallet-b',account:'wallet',date:'2026-11-04',src:'stmt',type:'Income',amount:10,category:'Other',description:'Transfer pair B',txId:'94964912432',sourceAccountNumber:'65077476'}
],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:120});
assert.equal(walletScopedIds.duplicateStatementIds.length,0,'the same F_ID on different source wallets must not be reported as a duplicate');
const sameWalletDuplicate=calculate({transactions:[
  {id:'same-a',account:'wallet',date:'2026-11-04',src:'stmt',type:'Expense',amount:10,category:'Other',description:'Transfer A',txId:'94964912432',sourceAccountNumber:'60188049'},
  {id:'same-b',account:'wallet',date:'2026-11-04',src:'stmt',type:'Expense',amount:10,category:'Other',description:'Transfer B',txId:'94964912432',sourceAccountNumber:'60188049'}
],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:80});
assert.equal(sameWalletDuplicate.duplicateStatementIds.length,1,'the same F_ID repeated on the same source wallet must still be flagged');
assert.equal(sameWalletDuplicate.duplicateStatementIds[0].sourceAccountNumber,'60188049');
const other=calculate({transactions:rows,accountId:'other',from:'2026-11-01',to:'2026-11-30',opening:0,closing:0});
assert.equal(other.statementCount,0);
assert.equal(other.credits,0);
assert.equal(other.debits,0);
assert.equal(other.status,'balanced');
const impossibleRow=calculate({transactions:[
  {id:'bad-row',account:'wallet',date:'2026-11-01',src:'stmt',type:'Expense',amount:100,category:'Other',description:'Transfer to recipient',txId:'BAD-ROW',sourceDirection:'out',statementBalanceBefore:71.26,statementBalanceAfter:0,statementFee:0,statementLevy:0}
],accountId:'wallet',from:'2026-11-01',to:'2026-11-01',opening:100,closing:0});
assert.equal(impossibleRow.difference,0,'overall opening/closing arithmetic can balance while an individual source row is impossible');
assert.equal(impossibleRow.rowBalanceIssues.length,1,'individual transaction balance arithmetic must be checked');
assert.equal(impossibleRow.rowBalanceIssues[0].expectedBalanceAfter,-28.74);
assert.equal(impossibleRow.status,'review','an impossible individual transaction balance must prevent a balanced result');
const validIncomingFee=calculate({transactions:[
  {id:'credit-fee',account:'wallet',date:'2026-11-01',src:'stmt',type:'Income',amount:50,category:'Other',description:'Incoming transfer',txId:'IN-1',sourceDirection:'in',statementBalanceBefore:100,statementBalanceAfter:149.25,statementFee:0.5,statementLevy:0.25},
  {id:'credit-fee-child',account:'wallet',date:'2026-11-01',src:'stmt',type:'Expense',amount:0.75,category:'Charges & Fees',description:'MoMo fee',txId:'IN-1-FEE',sourceTransactionType:'TRANSACTION_FEE',statementBalanceBefore:100,statementBalanceAfter:149.25,statementFee:0.5,statementLevy:0.25}
],accountId:'wallet',from:'2026-11-01',to:'2026-11-01',opening:100,closing:149.25});
assert.equal(validIncomingFee.rowBalanceIssues.length,0,'incoming amounts must subtract the stated fee and levy from the balance increase');
assert.equal(validIncomingFee.status,'balanced','a valid incoming movement with separate fee entry must still reconcile');
console.log('Pocket Finance MoMo reconciliation calculation tests passed.');

const invalid=calculate({transactions:rows,accountId:'wallet',from:'2026-99-01',to:'2026-11-30',opening:100,closing:120});
assert.equal(invalid.status,'review','impossible statement dates must never produce a balanced result');
assert.ok(invalid.inputErrors.length>0);
const invalidRow=calculate({transactions:[...rows,{id:'bad',account:'wallet',date:'2026-11-31',src:'stmt',type:'Expense',amount:5,category:'Charges & Fees'}],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:120});
assert.equal(invalidRow.invalidStatementRows.length,1,'invalid imported statement dates must be detected');
const repeated=calculate({transactions:[...rows,{id:'m2',account:'wallet',date:'2026-11-01',src:'manual',type:'Income',amount:50,category:'Business income',description:'Ama payment'}],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:120});
assert.equal(repeated.possibleDuplicates.length,1,'one manual transaction must not match multiple statement rows');
const feeRows=calculate({transactions:[{id:'main',account:'wallet',date:'2026-11-01',src:'stmt',type:'Expense',amount:100,category:'Expense',description:'Purchase',txId:'A1'},{id:'fee',account:'wallet',date:'2026-11-01',src:'stmt',type:'Expense',amount:1.5,category:'Charges & Fees',description:'Fee',txId:'A1-FEE'}],accountId:'wallet',from:'2026-11-01',to:'2026-11-01',opening:200,closing:98.5});
assert.equal(feeRows.debits,101.5,'separately imported statement fees must be counted once as their own debit row');
assert.equal(feeRows.status,'balanced');
const excludedBluePenguin=calculate({transactions:[{id:'clean',account:'wallet',date:'2026-11-01',src:'stmt',type:'Income',amount:20,category:'Salary / wages',description:'Salary'}],excludedRecords:[{source:'statement',record:{account:'wallet',date:'2026-11-02',counterparty:'Blue Penguin',type:'Expense',amount:5,fee:0,levy:0,balanceBefore:100,balanceAfter:95,txId:'BP-1'}}],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:115});
assert.equal(excludedBluePenguin.excludedMovementCount,1,'excluded Blue Penguin statement rows must be visible to reconciliation only');
assert.equal(excludedBluePenguin.excludedMovementNet,-5,'excluded cash movements must adjust statement balance without becoming ledger expenses');
assert.equal(excludedBluePenguin.expectedClosing,115);
assert.equal(excludedBluePenguin.status,'balanced');
const chainGap=calculate({transactions:[{id:'c1',account:'wallet',date:'2026-11-01',src:'stmt',type:'Expense',amount:10,category:'Other',description:'First',txId:'C1',statementBalanceBefore:100,statementBalanceAfter:90,statementTime:'09:00:00'},{id:'c2',account:'wallet',date:'2026-11-02',src:'stmt',type:'Expense',amount:10,category:'Other',description:'Second',txId:'C2',statementBalanceBefore:80,statementBalanceAfter:70,statementTime:'10:00:00'}],accountId:'wallet',from:'2026-11-01',to:'2026-11-30',opening:100,closing:80});
assert.equal(chainGap.expectedClosing,80);
assert.equal(chainGap.balanceChainIssues.length,1,'missing or inconsistent transaction balance links must be detected');
assert.equal(chainGap.status,'review');

const oneToOne=calculate({transactions:[
 {id:'st-a',account:'wallet',date:'2026-11-01',src:'stmt',type:'Income',amount:50,category:'Income',description:'MoMo received from Ama',txId:'A-1'},
 {id:'st-b',account:'wallet',date:'2026-11-01',src:'stmt',type:'Income',amount:50,category:'Income',description:'MoMo received from Ama',txId:'A-2'},
 {id:'manual-a',account:'wallet',date:'2026-11-01',src:'manual',type:'Income',amount:50,category:'Business income',description:'Ama payment'}
],accountId:'wallet',from:'2026-11-01',to:'2026-11-01',opening:0,closing:100});
assert.equal(oneToOne.possibleDuplicates.length,1,'a manual transaction must be paired to at most one statement row');
assert.equal(oneToOne.unmatchedManualCount,0,'the single manual row must be consumed only once');
assert.equal(oneToOne.status,'review','a possible manual duplicate still requires human review');
