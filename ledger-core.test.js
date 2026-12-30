const assert=require('node:assert/strict');
const core=require('./ledger-core.js');
const stock=core.palmStock({
 purchases:[{quantity:128}],
 production:[{baskets:76,litres:4,edible:2,nonEdible:2},{baskets:0,litres:4,edible:4,nonEdible:0}],
 sales:[{quantity:3,product:'Edible oil'},{quantity:1,product:'Non-edible oil'}]
});
assert.equal(stock.rawFruitBaskets,52,'raw fruit baskets remain a separate unit');
assert.equal(stock.edibleGallons,3,'edible oil stock is calculated separately');
assert.equal(stock.nonEdibleGallons,1,'non-edible oil stock is calculated separately');
assert.equal(stock.rawFruitBaskets+stock.edibleGallons+stock.nonEdibleGallons,56,'different units are never added into a single stock quantity');
const balance=core.saleBalance({total:700,paid:650,balance:50});
assert.deepEqual([balance.total,balance.paid,balance.due,balance.inconsistent],[700,650,50,false]);
const historyOnlyBalance=core.saleBalance({total:100,paymentHistory:[{date:'2026-12-01',amount:25},{date:'2026-12-03',amount:15}]});
assert.deepEqual([historyOnlyBalance.total,historyOnlyBalance.paid,historyOnlyBalance.due,historyOnlyBalance.inconsistent],[100,40,60,false],'legacy sale payment history must be used when paid and balance totals are absent');
const explicitPaidWins=core.saleBalance({total:100,paid:30,paymentHistory:[{date:'2026-12-01',amount:25}]});
assert.deepEqual([explicitPaidWins.paid,explicitPaidWins.due],[30,70],'payment history must not be added again when a paid total is already stored');
const conflictingLegacyBalance=core.saleBalance({total:100,balance:55,paymentHistory:[{date:'2026-12-01',amount:25}]});
assert.deepEqual([conflictingLegacyBalance.paid,conflictingLegacyBalance.due,conflictingLegacyBalance.inconsistent],[25,55,true],'history-only payments must be surfaced and conflicting saved balances must be flagged for reconciliation');
assert.equal(core.saleBalance({total:100,paid:110,balance:0}).overpaid,10);
assert.equal(core.matchCustomer('How much does Maa Zalia owe?', ['Maa Zalia','Sis Hannah']).name,'Maa Zalia');
assert.equal(core.matchCustomer('Maa Zalia and Sis Hannah', ['Maa Zalia','Sis Hannah']).status,'ambiguous');
assert.equal(core.matchCustomer('How much does Auntie Z owe?', ['Maa Zalia'], {'Maa Zalia':['Auntie Z']}).name,'Maa Zalia');
assert.equal(core.matchCustomer('Unknown person', ['Maa Zalia']).status,'not-found');
assert.equal(core.duplicateCandidates([{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'},{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'}]).length,1);
const report=core.restorePreflight({accounts:[{id:'w'}],transactions:[{id:'t'}],business:{palm:{sales:[{}]},coconut:{sales:[{},{}]}}},()=>({valid:true,errors:[],warnings:['legacy row']}));
assert.equal(report.safe,true);assert.equal(report.counts.coconutSales,2);assert.equal(report.mutates,false);
const invalidCalendarReconciliation=core.accountReconciliation(
 [{id:'momo',name:'MTN MoMo',opening:100}],
 [
  {id:'valid',account:'momo',type:'Income',amount:25,date:'2026-02-28'},
  {id:'impossible',account:'momo',type:'Income',amount:900,date:'2026-02-30'}
 ],
 '2026-02'
);
assert.equal(invalidCalendarReconciliation.accounts[0].income,25,'impossible calendar dates must not enter monthly income');
assert.equal(invalidCalendarReconciliation.accounts[0].invalidDates,1,'impossible calendar dates are counted as reconciliation exceptions');
assert.equal(invalidCalendarReconciliation.accounts[0].currentBalance,1025,'all recorded cash movements remain in the all-time balance even when their date needs correction');

const walletSummary=core.walletBalanceSummary([{id:'a',name:'Personal',opening:100},{id:'b',name:'Business',opening:50}],[{id:'1',account:'a',type:'Income',amount:'25.50'},{id:'2',account:'b',type:'Expense',amount:'10'}]);
assert.equal(walletSummary.verified,true,'all wallet balances must be valid before a combined total is confirmed');
assert.equal(walletSummary.totalMinor,16550,'combined wallet summary adds exact integer pesewas');
const unverifiedWalletSummary=core.walletBalanceSummary([{id:'a',name:'Personal',opening:100},{id:'b',name:'Business',opening:50}],[{id:'1',account:'a',type:'Income',amount:'25.50'},{id:'2',account:'b',type:'Expense',amount:'bad'}]);
assert.equal(unverifiedWalletSummary.verified,false,'one invalid wallet makes the combined wallet total unverified');
assert.equal(unverifiedWalletSummary.totalMinor,null,'an unverified combined wallet total is never returned as zero or a partial amount');
assert.equal(unverifiedWalletSummary.invalidAccounts[0].accountId,'b','the invalid wallet is identified for review');
console.log('Pocket Finance ledger core tests passed.');

const period=core.periodState();
period.set('2026-11');assert.equal(period.selected(),'2026-11','shared reporting period can be set consistently');
period.step(1);assert.equal(period.selected(),'2026-12','shared period advances by one calendar month');
period.step(-1);assert.equal(period.selected(),'2026-11','shared period reverses by one calendar month');

const unprocessed=core.palmStock({purchases:[{quantity:12}],production:[],sales:[]});
assert.equal(unprocessed.rawFruitBaskets,12,'unprocessed purchased fruit remains raw stock when no production batch is recorded');
const borrowedStock=core.palmStock({
 production:[{litres:23,edible:16,nonEdible:7}],
 sales:[{quantity:28,product:'Edible oil'}],
 stockMovements:[
  {date:'2026-11-07',direction:'in',movement:'Oil borrowed',counterparty:'Yaw',quantity:7},
  {date:'2026-12-07',direction:'out',movement:'Borrowed oil returned',counterparty:'Yaw',quantity:5}
 ]
});
assert.equal(borrowedStock.borrowedIn,7,'borrowed oil is added to available physical stock');
assert.equal(borrowedStock.borrowedReturned,5,'oil returned to the lender is removed from physical stock');
assert.equal(borrowedStock.borrowedOutstanding,2,'outstanding borrowed oil remains a separate liability in gallons');
assert.equal(borrowedStock.netPhysicalStock,-3,'23 produced + 7 borrowed - 5 returned - 28 sold reconciles to a 3-gallon deficit');
assert.equal(borrowedStock.stockShortfall,3,'negative physical stock is reported as a shortfall, not silently clamped to zero');


const badBalance=core.saleBalance({total:350,paid:100,balance:200});
assert.equal(badBalance.inconsistent,true,'conflicting saved balances must not be treated as confirmed');
assert.equal(badBalance.confirmed,false,'only reconciled sale balances are confirmed');
const categoryDeficit=core.palmStock({production:[{litres:10,edible:8,nonEdible:2}],sales:[{quantity:5,product:'Non-edible oil'}]});
assert.equal(categoryDeficit.stockDeficits.nonEdible,3,'category-specific over-selling is detected even when total stock exists');
assert.equal(categoryDeficit.unitWarning,true,'category stock deficits raise a warning');
assert.equal(core.duplicateCandidates([{},{}]).length,0,'empty rows are not reported as duplicate transactions');
assert.equal(core.duplicateCandidates([{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'},{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'}]).length,1,'well-formed possible duplicates remain review candidates');
period.set('2026-13');assert.notEqual(period.selected(),'2026-13','invalid month values are rejected');

assert.equal(core.duplicateCandidates([{F_ID:'MoMo-001'},{F_ID:'MoMo-001'}]).length,1,'statement source IDs are recognised as duplicate review candidates');
assert.equal(core.duplicateCandidates([{f_id:'MoMo-002'},{f_id:'MoMo-002'}]).length,1,'lowercase f_id source references are recognised');
assert.equal(core.duplicateCandidates([{transaction_id:'bank-001'},{transaction_id:'bank-001'}]).length,1,'snake-case transaction IDs are recognised');
assert.equal(core.duplicateCandidates([
 {date:'2026-12-01',kind:'coconutCredit',amount:50,person:'Ama',notes:'Coconut credit'},
 {date:'2026-12-01',kind:'coconutCredit',amount:50,person:'Kojo',notes:'Coconut credit'}
]).length,0,'same-day equal-value credits for different people are not duplicate candidates');
assert.equal(core.duplicateCandidates([
 {date:'2026-12-01',kind:'transaction',type:'Income',amount:'50.00',description:'Cash received'},
 {date:'2026-12-01',kind:'transaction',type:'Expense',amount:'50.00',description:'Cash received'}
]).length,0,'opposite cash-flow directions are distinct');
assert.equal(core.duplicateCandidates([
 {date:'2026-12-01',kind:'palmSale',total:'150.00',quantity:3,customer:'Ama',product:'Edible oil',notes:'Sale'},
 {date:'2026-12-01',kind:'palmSale',total:'150.00',quantity:3,customer:'Ama',product:'Edible oil',notes:'Sale'}
]).length,1,'matching contextual business rows remain review candidates');
assert.equal(core.duplicateCandidates([{date:'2026-12-01',kind:'transaction',amount:'1,2',description:'Bad amount'}]).length,0,'invalid money cannot create a duplicate fingerprint');


const customerLedger=[
 ['Palm Oil',[
  {customer:'Maa Zalia',date:'2026-11-01',total:100,paid:40,balance:60,paymentHistory:[{date:'2026-11-03',amount:20,method:'MoMo'}]},
  {customer:'Sis Hannah',date:'2026-11-02',total:75,paid:0,balance:75}
 ]],
 ['Coconut',[
  {customer:'Maa Zalia',date:'2026-11-05',total:30,paid:10,balance:20}
 ]]
];
const zalia=core.customerBalanceLookup('How much does Maa Zalia owe?',customerLedger,{});
assert.equal(zalia.status,'matched');
assert.equal(zalia.total,80,'customer balance answer sums reconciled balances across both business ledgers');
assert.equal(zalia.totals['Palm Oil'],60);
assert.equal(zalia.totals.Coconut,20);
assert.equal(zalia.count,2);
assert.equal(zalia.records[0].paymentHistory[0].method,'MoMo');
assert.equal(core.customerBalanceLookup('How much do Maa Zalia and Sis Hannah owe?',customerLedger,{}).status,'ambiguous');
const conflict=core.customerBalanceLookup('How much does Maa Zalia owe?',[
 ['Palm Oil',[{customer:'Maa Zalia',total:100,paid:40,balance:50}]]
],{});
assert.equal(conflict.status,'unreconciled','conflicting saved totals must withhold a definitive AI answer');
assert.equal(conflict.unreconciled,1);
assert.equal(core.customerBalanceLookup('How much does Auntie Z owe?',customerLedger,{}).status,'not-found');
assert.equal(core.customerBalanceLookup('Explain my budget',customerLedger,{}).status,'not-a-balance-question');

const cents=core.moneyToMinor;
assert.equal(cents('GH₵1,234.56'),123456,'Ghana cedi strings convert exactly to pesewas');
assert.equal(cents('1,234,567.89'),123456789,'multiple correctly grouped thousands separators are accepted');
assert.equal(cents('1234.56'),123456,'ungrouped whole amounts remain valid');
assert.equal(cents('120'),12000,'whole cedi amounts without decimal places must convert to 12,000 pesewas');
for (const malformed of ['1,2','12,34','1,,000','1,23,456','12,3456']) assert.equal(cents(malformed),null,malformed+' must be rejected instead of silently changing the amount');
assert.equal(cents('0.01'),1);
assert.equal(cents('0.001'),null,'fractions of a pesewa are rejected, not rounded');
assert.equal(cents('not money'),null);
assert.equal(core.minorToMoney(123456),1234.56);
assert.equal(core.transactionNetMinor({type:'Income',amount:'10.25'}),1025);
assert.equal(core.transactionNetMinor({type:'Expense',amount:'3.10'}),-310);
assert.equal(core.transactionNetMinor({type:'Income',amount:'bad'}),null,'invalid income amounts must be visible to balance validation');
assert.equal(core.transactionNetMinor({type:'Expense',amount:'1,2'}),null,'invalid expense amounts must not be treated as zero');
assert.equal(core.transactionNetMinor({type:'Transfer',amount:'bad'}),0,'non-cash wallet event types do not affect wallet cash balance'); 
assert.equal(core.transactionNetMinor({type:'Transfer',amount:99}),0);
assert.equal(core.accountBalanceMinor({id:'wallet',opening:'10.10'},[
 {account:'wallet',type:'Income',amount:'5.25'},
 {account:'wallet',type:'Expense',amount:'2.35'},
 {account:'other',type:'Income',amount:'100'}
]),1300,'wallet balances add integer pesewas and ignore other wallets');
assert.equal(core.accountBalanceMinor({id:'wallet',opening:'10'},[
 {account:'wallet',type:'Income',amount:'5'},
 {account:'wallet',type:'Expense',amount:'1,2'}
]),null,'one malformed cash transaction makes the wallet balance unverified');
assert.equal(core.accountBalanceMinor({id:'wallet',opening:'bad'},[
 {account:'wallet',type:'Income',amount:'5'}
]),null,'invalid opening balance makes wallet balance unverified');
assert.equal(core.accountBalanceMinor({id:'wallet',opening:'10'},[
 {account:'wallet',type:'Transfer',amount:'bad'}
]),1000,'non-cash event types do not affect wallet cash balance');
let transferCounter=0;
const transfer=core.createWalletTransfer({from:'wallet-a',to:'wallet-b',fromName:'Cash',toName:'MoMo',amount:'12.34',date:'2026-12-13',note:'Top-up',idFactory:()=> 'transfer-'+(++transferCounter)});
assert.equal(transfer.transfer.amount,12.34);
assert.equal(transfer.transactions.length,2);
assert.equal(transfer.transactions[0].type,'Expense');
assert.equal(transfer.transactions[1].type,'Income');
assert.equal(transfer.transactions[0].xfer,transfer.transfer.id);
assert.equal(transfer.transactions[1].xfer,transfer.transfer.id);
assert.throws(()=>core.createWalletTransfer({from:'a',to:'a',amount:1,date:'2026-12-13',idFactory:()=> 'x'}),/different wallet IDs/);
assert.throws(()=>core.createWalletTransfer({from:'a',to:'b',amount:'1.001',date:'2026-12-13',idFactory:()=> 'x'}),/positive amount/);
const importAudit=core.validateImportBatch([
 {kind:'transaction',date:'2026-12-13',type:'Income',amount:'12.50',txId:'TX-1'},
 {kind:'palmSale',date:'2026-12-13',total:20,paid:25,quantity:2,txId:'TX-1'}
]);
assert.equal(importAudit.valid,false,'invalid staged rows block confirmation');
assert.ok(importAudit.errors.some(x=>x.index===1&&x.message.includes('payments greater')));
assert.ok(importAudit.warnings.some(x=>x.index===1&&x.message.includes('repeats source transaction ID')));
assert.equal(importAudit.mutates,false,'validation never mutates staged records');
const investmentCashImport=core.validateImportBatch([
 {kind:'investment',date:'2026-12-13',platform:'IC Wealth Liquidity Fund',invKind:'Deposit',amount:'250.00'},
 {kind:'investment',date:'2026-12-13',platform:'IC TradeLive Cash',invKind:'Withdrawal',amount:'50.00'},
 {kind:'investment',date:'2026-12-13',platform:'Databank MFund',invKind:'Interest / Gain',amount:'2.50'},
 {kind:'investment',date:'2026-12-13',platform:'IC TradeLive Cash',invKind:'Fee',amount:'1.00'}
]);
assert.equal(investmentCashImport.valid,true,'all supported investment cash movements emitted by the import engine pass common validation');
assert.equal(investmentCashImport.warnings.some(x=>x.message.includes('unrecognised record type')),false,'investment is a recognised import record kind');
const invalidInvestmentCash=core.validateImportBatch([{kind:'investment',date:'2026-12-13',platform:'IC Wealth Liquidity Fund',invKind:'Unknown',amount:0}]);
assert.equal(invalidInvestmentCash.valid,false,'investment movements with zero amount or unsupported movement type must be blocked');
const preciseImport=core.validateImportBatch([{kind:'investmentHolding',date:'2026-12-13',quantity:1.125,averageCost:2.3456,unitPrice:2.4567,marketValue:2.77}]);
assert.equal(preciseImport.valid,true,'share quantities and unit prices retain their required precision while cedi totals remain pesewa-safe');

// Import domain validation: preserve valid source examples and stop structurally unsafe rows.
const representativeImports=core.validateImportBatch([
 {kind:'coconutCashSale',date:'2026-12-07',amount:'40.00'},
 {kind:'coconutCredit',date:'2026-10-03',customer:'Maa Zalia',amount:'55.00'},
 {kind:'coconutHarvest',date:'2026-11-06',quantity:24,spoiled:2,plot:'North plot'},
 {kind:'palmProduction',date:'2026-11-07',baskets:10,litres:23,edible:16,nonEdible:7},
 {kind:'palmSale',date:'2026-11-08',customer:'Yaw',product:'Edible oil',quantity:2,total:'500.00',paid:'300.00'},
 {kind:'transaction',date:'2026-11-09',type:'Income',amount:'20.00',description:'Palm-fruit work'},
 {kind:'transaction',date:'2026-11-10',type:'Expense',amount:'23.50',description:'Medical expense'},
 {kind:'transaction',date:'2026-11-11',type:'Income',amount:'230.00',description:'Kobi graduation support'}
]);
assert.equal(representativeImports.valid,true,'valid coconut, palm production/sale, and personal records pass the common import preflight');
assert.equal(representativeImports.count,8);
assert.equal(representativeImports.warnings.some(x=>x.message.includes('unrecognised record type')),false,'coconut harvest is a supported import record kind and must not be marked unknown');
const unsupportedImport=core.validateImportBatch([{kind:'unsupportedRecordKind',date:'2026-12-13',amount:50}]);
assert.equal(unsupportedImport.valid,false,'unknown import kinds must be blocked rather than silently accepted with no save handler');
const invalidCoconutHarvest=core.validateImportBatch([{kind:'coconutHarvest',date:'2026-12-13',quantity:5,spoiled:6}]);
assert.equal(invalidCoconutHarvest.valid,false,'spoiled coconut quantity cannot exceed total harvest quantity');
const unsafeKinds=core.validateImportBatch([
 {kind:'transaction',date:'2026-11-09',type:'Transfer',amount:20},
 {kind:'palmSale',date:'2026-11-08',customer:'Yaw',quantity:0,total:500,paid:100},
 {kind:'palmStockMovement',date:'2026-11-10',quantity:5,direction:'sideways'},
 {kind:'palmProduction',date:'2026-11-07',baskets:0,litres:0}
]);
assert.equal(unsafeKinds.valid,false,'invalid direction, zero sale quantity, invalid stock direction and empty production must not be committed');
assert.ok(unsafeKinds.errors.length>=4);
const reviewWarnings=core.validateImportBatch([
 {kind:'coconutCredit',date:'2026-10-03',amount:55},
 {kind:'palmCost',date:'2026-10-04',amount:100}
]);
assert.equal(reviewWarnings.valid,true,'missing descriptive metadata is reviewable, not a destructive hard failure');
assert.ok(reviewWarnings.warnings.some(x=>x.message.includes('customer name')));
assert.ok(reviewWarnings.warnings.some(x=>x.message.includes('cost purpose')));


// Historical cutoffs include only valid dated records and expose excluded rows.
const datedCutoff=core.recordsAtCutoff([
 {id:'before',date:'2026-10-01'},
 {id:'on',date:'2026-10-31'},
 {id:'after',date:'2026-11-01'},
 {id:'missing'},
 {id:'bad',date:'2026-02-30'}
],'2026-10-31');
assert.deepEqual(datedCutoff.records.map(x=>x.id),['before','on']);
assert.equal(datedCutoff.undatedCount,1);
assert.equal(datedCutoff.invalidDateCount,1);
assert.equal(datedCutoff.excludedCount,2);
assert.equal(datedCutoff.mutates,false);
assert.throws(()=>core.recordsAtCutoff([],'2026-13-01'),/valid reporting cutoff/);

const reconciled=core.businessReconciliation({
 sales:[{total:'500.00',paid:'300.00',balance:'200.00',paymentHistory:[{amount:'300.00'}]},{total:'250.00',paid:'100.00',balance:'150.00',paymentHistory:[{amount:'100.00'}]}],
 costs:[{amount:'120.00',paid:'70.00',balance:'50.00',paymentHistory:[{amount:'70.00'}]}],
 purchases:[{total:'400.00',paid:'100.00',advanceUsed:'200.00',balance:'100.00',paymentHistory:[{amount:'100.00'}]}]
});
assert.equal(reconciled.sales.gross,750);
assert.equal(reconciled.cashCollected,400,'cash collected is distinct from sales revenue');
assert.equal(reconciled.customerReceivables,350);
assert.equal(reconciled.operatingCosts.gross,120);
assert.equal(reconciled.costsOutstanding,50);
assert.equal(reconciled.purchases.due,100,'supplier advance applied is deducted once');
assert.equal(reconciled.grossProfitBeforeInventoryAndOtherAdjustments,630);
assert.equal(reconciled.warnings.length,0);
assert.equal(reconciled.mutates,false,'reconciliation is read-only');
const mismatch=core.businessReconciliation({sales:[{total:100,paid:40,balance:60,paymentHistory:[{amount:30}]}],costs:[],purchases:[]});
assert.equal(mismatch.sales.historyMismatch,1);
assert.ok(mismatch.warnings.some(x=>x.message.includes('history total')));
const legacyHistoryOnly=core.businessReconciliation({
 sales:[{total:100,paymentHistory:[{amount:25},{amount:15}]}],
 costs:[],purchases:[]
});
assert.equal(legacyHistoryOnly.cashCollected,40,'read-only business reconciliation must include legacy sale payment history when the paid total is absent');
assert.equal(legacyHistoryOnly.customerReceivables,60,'legacy payment history must reduce dashboard customer receivables');
assert.equal(legacyHistoryOnly.warnings.length,0,'payment-history-only records are valid when no conflicting saved balance exists');
const legacyHistoryConflict=core.businessReconciliation({
 sales:[{total:100,balance:55,paymentHistory:[{amount:25}]}],
 costs:[],purchases:[]
});
assert.equal(legacyHistoryConflict.cashCollected,25,'legacy history remains the best available recorded collection');
assert.equal(legacyHistoryConflict.customerReceivables,75,'calculated receivables follow recorded payment history');
assert.ok(legacyHistoryConflict.warnings.some(x=>x.message.includes('Saved balance differs')),'a conflicting saved balance must be flagged for review');


const invalidAmountReport=core.businessReconciliation({sales:[{total:'not-a-number',paid:0}],costs:[],purchases:[]});
assert.equal(invalidAmountReport.sales.invalid,1);
assert.ok(invalidAmountReport.warnings.some(x=>x.message.includes('missing or invalid')));


const palmExampleStock=core.palmStock({
 production:[{baskets:0,litres:23,edible:23,nonEdible:0}],
 sales:[{quantity:28,product:'Edible oil'}],
 stockMovements:[{direction:'in',quantity:7,movement:'Oil borrowed'},{direction:'out',quantity:5,movement:'Borrowed oil returned'}]
});
assert.equal(palmExampleStock.borrowedOutstanding,2,'borrowed oil remaining must be tracked separately');
assert.equal(palmExampleStock.stockShortfall,3,'physical stock deficit must include sales beyond produced and borrowed oil');
assert.equal(palmExampleStock.netPhysicalStock,-3);
const excessBorrowReturn=core.palmStock({
 production:[],sales:[],
 stockMovements:[{direction:'in',quantity:2},{direction:'out',quantity:3}]
});
assert.equal(excessBorrowReturn.borrowedReturnExcess,1);
assert.ok(excessBorrowReturn.stockMovementWarnings.some(x=>x.message.includes('exceed recorded borrowed oil')));
const invalidMovement=core.palmStock({production:[],sales:[],stockMovements:[{direction:'sideways',quantity:0}]});
assert.ok(invalidMovement.stockMovementWarnings.length>=2);
assert.equal(invalidMovement.unitWarning,true);

const advanceCheck=core.businessReconciliation({sales:[],costs:[],purchases:[],supplierAdvances:[
 {amount:'500.00',used:'340.00'},
 {amount:'100.00',used:'120.00'},
 {amount:'bad',used:0}
]});
assert.deepEqual(advanceCheck.supplierAdvances,{count:3,amount:600,used:460,unused:160,overApplied:20,invalid:1});
assert.ok(advanceCheck.warnings.some(x=>x.message.includes('exceeds the original prepayment')));
assert.ok(advanceCheck.warnings.some(x=>x.message.includes('missing, invalid, or negative')));
const exactAdvance=core.businessReconciliation({sales:[],costs:[],purchases:[],supplierAdvances:[{amount:500,used:500}]});
assert.equal(exactAdvance.supplierAdvances.unused,0,'fully applied advances have no remaining prepayment asset');
assert.equal(exactAdvance.mutates,false,'supplier advance reconciliation is read-only');
const negativeBusinessPayment=core.businessReconciliation({
 sales:[{total:100,paid:-20,balance:120}],
 costs:[{amount:50,paid:-5,balance:55}],
 purchases:[{total:80,paid:0,advanceUsed:-10,balance:90}],
 supplierAdvances:[]
});
assert.equal(negativeBusinessPayment.cashCollected,0,'negative sale payments must not reduce reported collections');
assert.equal(negativeBusinessPayment.customerReceivables,100,'negative sale payments must not inflate receivables beyond the original sale total');
assert.equal(negativeBusinessPayment.operatingCosts.paid,0,'negative cost payments must not be reported as negative cash paid');
assert.equal(negativeBusinessPayment.costsOutstanding,50,'negative cost payments leave the full cost outstanding pending correction');
assert.equal(negativeBusinessPayment.purchases.due,80,'negative supplier advances must not inflate purchase balances beyond the purchase total');
assert.ok(negativeBusinessPayment.warnings.some(x=>x.message.includes('Recorded payment is negative')),'negative payment records must be flagged for review');
assert.ok(negativeBusinessPayment.warnings.some(x=>x.message.includes('Applied supplier advance is negative')),'negative applied advances must be flagged for review');
console.log('Supplier advance reconciliation tests passed.');

const supplierEventRecon=core.businessReconciliation({sales:[],costs:[],purchases:[],supplierAdvances:[
 {type:'Advance deposited',supplier:'Sofo Kwansah',amount:500},
 {type:'Applied to purchase',supplier:'Sofo Kwansah',amount:340},
 {type:'Purchase payment allocated',supplier:'Sofo Kwansah',amount:100}
]});
assert.equal(supplierEventRecon.supplierAdvances.amount,500);
assert.equal(supplierEventRecon.supplierAdvances.used,340);
assert.equal(supplierEventRecon.supplierAdvances.unused,160);
assert.equal(supplierEventRecon.supplierAdvances.overApplied,0);
assert.equal(supplierEventRecon.warnings.length,0);
const containerSales=[
 {id:'sale-1',date:'2026-10-15',customer:'Sis Yaa',containersDelivered:4,containersReturned:1,containersOwed:3},
 {id:'sale-2',date:'2026-10-20',customer:'Sis Yaa',containersDelivered:2,containersReturned:0,containersOwed:2},
 {id:'sale-3',date:'2026-10-21',customer:'Maa Zalia',containersDelivered:3,containersReturned:0,containersOwed:3}
];
const containerAllocation=core.allocateContainerReturns(containerSales,'sis yaa',4);
assert.equal(containerAllocation.ok,true);
assert.deepEqual(containerAllocation.allocations,[{saleId:'sale-1',quantity:3},{saleId:'sale-2',quantity:1}]);
assert.equal(containerAllocation.mutates,false);
const tooManyContainers=core.allocateContainerReturns(containerSales,'Sis Yaa',6);
assert.equal(tooManyContainers.ok,false);
assert.equal(tooManyContainers.available,5);
assert.deepEqual(containerSales.map(x=>x.containersOwed),[3,2,3]);
assert.equal(core.allocateContainerReturns(containerSales,'Unknown',1).ok,false);
assert.equal(core.allocateContainerReturns(containerSales,'Sis Yaa',1.5).ok,false);
console.log('Supplier event and customer container allocation tests passed.');
