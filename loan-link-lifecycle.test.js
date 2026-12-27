'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function reverseLoanTransactionLink(t){');
const end=html.indexOf('function syncLoanTransaction(t){',start);
assert.ok(start>=0&&end>start,'loan link reversal helper must exist');
const helperSource=html.slice(start,end);
function run(db,t){
  const r2=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
  new Function('db','r2',helperSource+';return reverseLoanTransactionLink;')(db,r2)(t);
  return db;
}
// Reverse a loan disbursement: principal, outstanding balance and linked history.
let db={debts:[{id:'d1',principal:500,balance:350,history:[
 {transactionId:'loan-1',amount:200},{transactionId:'loan-2',amount:300}
]}]};
let tx={id:'loan-1',debtLink:{id:'d1',delta:200}};
run(db,tx);
assert.equal(db.debts[0].principal,300);
assert.equal(db.debts[0].balance,150);
assert.deepEqual(db.debts[0].history.map(x=>x.transactionId),['loan-2']);
assert.equal(tx.debtLink,undefined);
// Reverse a repayment: restore applied amount and remove payment/history.
db={debts:[{id:'d2',principal:500,balance:300,payments:[
 {id:'p1',appliedAmount:100,transactionId:'repay-1'},
 {id:'p2',appliedAmount:100,transactionId:'repay-2'}
],history:[{id:'p1',transactionId:'repay-1'},{id:'p2',transactionId:'repay-2'}]}]};
tx={id:'repay-1',debtLink:{id:'d2',delta:-100,repaymentId:'p1'}};
run(db,tx);
assert.equal(db.debts[0].balance,400);
assert.deepEqual(db.debts[0].payments.map(x=>x.id),['p2']);
assert.deepEqual(db.debts[0].history.map(x=>x.id),['p2']);
assert.equal(tx.debtLink,undefined);
// Unknown-principal repayment with zero applied amount must still be removed.
db={debts:[{id:'d3',principal:0,balance:0,principalUnknown:true,payments:[{id:'p3',appliedAmount:0}],history:[{id:'p3'}]}]};
tx={id:'repay-3',debtLink:{id:'d3',delta:0,repaymentId:'p3'}};
run(db,tx);
assert.equal(db.debts[0].payments.length,0);
assert.equal(db.debts[0].history.length,0);
// Ensure all lifecycle entry points use the shared reversal/rebuild path.
const edit=html.slice(html.indexOf('function openTxEdit(idv){'),html.indexOf('function openTransfer(){'));
assert.ok(edit.indexOf('reverseLoanTransactionLink(t)')<edit.indexOf('Object.assign(t,'),'edit must reverse the prior link before mutating the transaction');
assert.match(edit,/if\(t\.xfer\)\{notify\(/,'a linked transfer leg must be blocked from independent editing');
assert.ok(edit.indexOf('if(t.xfer)')<edit.indexOf('reverseLoanTransactionLink(t)'),'transfer protection must run before any linked transaction mutation');
assert.ok(edit.includes('afterTxSaved(t);'),'edit must rebuild the correct loan link');
const deletion=html.slice(html.indexOf('function deleteItem(col,idv){'),html.indexOf('function purgeOldTrash(){'));
assert.ok(deletion.includes('reverseLoanTransactionLink(item)'),'deleting a linked transaction must reverse its debt history');
const debtDelete=html.slice(html.indexOf('function deleteItem(col,idv){'),html.indexOf('function purgeOldTrash(){'));
assert.ok(debtDelete.includes("col==='debts'&&(db.transactions||[]).some(t=>t.debtLink&&t.debtLink.id===idv)"),'a debt with linked source transactions must not be deleted independently');
const restore=html.slice(html.indexOf('function restoreTrash(i){'),html.indexOf('function purgeTrashItem(i){'));
assert.ok(restore.includes("if(t.col==='transactions')afterTxSaved(t.item)"),'restoring a transaction must rebuild its loan link');
console.log('Loan transaction edit/delete/restore lifecycle regression tests passed.');
