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
assert.equal(core.saleBalance({total:100,paid:110,balance:0}).overpaid,10);
assert.equal(core.matchCustomer('How much does Maa Zalia owe?', ['Maa Zalia','Sis Hannah']).name,'Maa Zalia');
assert.equal(core.matchCustomer('Maa Zalia and Sis Hannah', ['Maa Zalia','Sis Hannah']).status,'ambiguous');
assert.equal(core.matchCustomer('How much does Auntie Z owe?', ['Maa Zalia'], {'Maa Zalia':['Auntie Z']}).name,'Maa Zalia');
assert.equal(core.matchCustomer('Unknown person', ['Maa Zalia']).status,'not-found');
assert.equal(core.duplicateCandidates([{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'},{date:'2026-12-01',type:'Expense',amount:10,description:'Taxi'}]).length,1);
const report=core.restorePreflight({accounts:[{id:'w'}],transactions:[{id:'t'}],business:{palm:{sales:[{}]},coconut:{sales:[{},{}]}}},()=>({valid:true,errors:[],warnings:['legacy row']}));
assert.equal(report.safe,true);assert.equal(report.counts.coconutSales,2);assert.equal(report.mutates,false);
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
