'use strict';
const assert=require('node:assert/strict');
require('./business-intelligence.js');
const core=globalThis.CediBusinessIntelligenceCore;
assert.ok(core,'business intelligence calculation helpers must be exported');
assert.deepEqual(core.monthBounds('2026-12'),{month:'2026-12',start:'2026-12-01',end:'2026-12-31'});
assert.throws(()=>core.monthBounds('2026-13'),/valid reporting month/);
assert.equal(core.reserveEstimate(1000,5),50);
assert.equal(core.reserveEstimate(-100,5),0);
assert.equal(core.reserveEstimate(1000,null),null);
assert.throws(()=>core.reserveEstimate(100,101),/between 0 and 100/);
const bounds=core.monthBounds('2026-12');
const palm=core.ledgerSummary('palm',{
 sales:[{date:'2026-12-02',total:1400,paid:1000,balance:400},{date:'2026-11-30',total:900,paid:900,balance:0}],
 purchases:[{date:'2026-12-01',total:600}],
 costs:[{date:'2026-12-03',category:'Production',amount:100},{date:'2026-12-04',category:'Transport',amount:50}]
},{opening:200,closing:250,cogs:700,profit:700,quality:'Estimated'},bounds,5);
assert.equal(palm.revenue,1400);
assert.equal(palm.paidAgainstSales,1000);
assert.equal(palm.receivables,400);
assert.equal(palm.inputCost,750);
assert.equal(palm.taxReserve,35);
assert.deepEqual(palm.warnings,[],'consistent saved sale balances should not raise reconciliation warnings');
const staleBalance=core.ledgerSummary('palm',{
 sales:[{date:'2026-12-02',total:100,paid:40,balance:5},{date:'2026-12-03',total:50,paid:60,balance:0}],
 costs:[]
},{profit:20,quality:'Estimated'},bounds,null);
assert.equal(staleBalance.receivables,60,'receivables must be recalculated from sale total less actual payments, not trusted stale saved balances');
assert.equal(staleBalance.paidAgainstSales,100,'cash collected reflects recorded payments even where an overpayment needs review');
assert.ok(staleBalance.warnings.some(x=>x.message.includes('Saved customer balance')));
assert.ok(staleBalance.warnings.some(x=>x.message.includes('Payments exceed')));
assert.equal(palm.costByCategory.Production,100);
const coconut=core.ledgerSummary('coconut',{
 sales:[{date:'2026-12-05',total:300,paid:100}],
 purchases:[{date:'2026-12-05',total:9999}],
 costs:[{date:'2026-12-06',amount:80}]
},{opening:0,closing:20,cogs:60,profit:240,quality:'Estimated'},bounds,null);
assert.equal(coconut.inputCost,80,'own-farm coconut ledger must not treat coconut harvests or purchases as purchased inventory');
assert.equal(coconut.taxReserve,null);
assert.equal(coconut.receivables,200);
const historyOnly=core.ledgerSummary('palm',{
 sales:[{date:'2026-12-07',total:100,paymentHistory:[{date:'2026-12-08',amount:25},{date:'2026-12-09',amount:15}]}],
 costs:[]
},{profit:0,quality:'Estimated'},bounds,null);
assert.equal(historyOnly.paidAgainstSales,40,'monthly business reports must include payments from payment history when no paid total or balance is stored');
assert.equal(historyOnly.receivables,60,'monthly business reports must subtract history-only customer payments from sale totals');
const explicitPaid=core.ledgerSummary('palm',{
 sales:[{date:'2026-12-07',total:100,paid:30,paymentHistory:[{date:'2026-12-08',amount:25}]}],
 costs:[]
},{profit:0,quality:'Estimated'},bounds,null);
assert.equal(explicitPaid.paidAgainstSales,30,'monthly business reports must not double-count payment history when paid is already stored');
const conflictingLegacy=core.ledgerSummary('palm',{
 sales:[{date:'2026-12-07',total:100,balance:55,paymentHistory:[{date:'2026-12-08',amount:25}]}],
 costs:[]
},{profit:0,quality:'Estimated'},bounds,null);
assert.equal(conflictingLegacy.paidAgainstSales,25,'history-only receipts remain visible even when a saved legacy balance conflicts');
assert.equal(conflictingLegacy.receivables,75,'the report calculates outstanding from the recorded payment history and flags the conflicting saved balance');
assert.ok(conflictingLegacy.warnings.some(x=>x.message.includes('Saved customer balance')),'a conflicting history-only payment balance must be flagged, not silently trusted');
console.log('Cedi Ledger Pro business intelligence tests passed: monthly period bounds, separate ledger summaries, tax reserve validation and own-farm coconut cost treatment.');


const unverifiedInventory=core.ledgerSummary('palm',{sales:[],purchases:[],costs:[]},{
 opening:0,closing:1662.5,cogs:187.5,profit:1912.5,
 quality:'No baskets-per-batch usage recorded; raw fruit remains unallocated stock until batch usage is recorded.',
 warnings:['No baskets-per-batch usage recorded; raw fruit remains unallocated stock until batch usage is recorded.'],
 verified:false
},bounds,null);
assert.equal(unverifiedInventory.verified,false,'inventory-based profit must not be presented as verified when raw fruit usage is missing');
assert.ok(unverifiedInventory.warnings.some(x=>x.message.includes('baskets-per-batch usage')),'inventory warnings must flow into the business intelligence summary');
console.log('Business intelligence verification tests passed: incomplete inventory usage remains explicitly unverified.');
