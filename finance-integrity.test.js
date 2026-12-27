const assert=require('node:assert/strict');
const {calculate}=require('./finance-integrity.js');
const db={
 accounts:[{id:'wallet'}],
 transactions:[
  {id:'m1',account:'wallet',date:'2026-11-07',type:'Expense',amount:2000,description:'IC Liquidity Fund contribution',txId:'F001'},
  {id:'m2',account:'wallet',date:'2026-11-07',type:'Income',amount:241.20,description:'MTNGH sale proceeds',txId:'F002'},
  {id:'m3',account:'wallet',date:'2026-11-08',type:'Expense',amount:20,description:'Duplicate',txId:'F001'},
  {id:'m4',account:'wallet',date:'2026-11-09',type:'Income',amount:100,description:'IC Wealth Liquidity Fund withdrawal',txId:'F003'}
 ],
 investmentTxs:[
  {id:'i1',portfolioId:'p1',kind:'Deposit',date:'2026-11-07',amount:2000,accountId:'wallet'},
  {id:'i2',portfolioId:'p1',kind:'Withdrawal',date:'2026-11-09',amount:100,accountId:'',platform:'IC Wealth',notes:'IC Liquidity Fund statement withdrawal'}
 ],
 savings:[{id:'p1',name:'IC Liquidity Fund',holdings:[{sym:'MTNGH',qty:138,cost:6.51,price:6.51,reportedValue:651},{sym:'GCB',qty:3,cost:39.78,price:39.78,reportedValue:79.56}]}],
 investmentTrades:[{id:'t1',symbol:'MTNGH',side:'Sell',quantity:38,unitPrice:6.51,fees:6.18,settledQty:38,settledCash:241.20}],
 business:{coconut:{purchases:[],sales:[
  {id:'c1',date:'2026-11-01',customer:'Daniel',total:250,paid:250,balance:0,saleType:'cash'},
  {id:'c2',date:'2026-11-02',customer:'Maa Zalia',total:55,paid:0,balance:55,saleType:'credit'},
  {id:'c3',date:'2026-11-03',customer:'Sis Amata',total:55,paid:0,balance:55,saleType:'credit'},
  {id:'c4',date:'2026-11-04',customer:'Maa Afeluwa',total:35,paid:0,balance:35,saleType:'credit'}
 ]}},
 recon:{statementReports:[]}
};
const report=calculate(db);
assert.equal(report.readOnly,true);
assert.equal(report.summary.critical,1,'duplicate F_ID should be critical');

const pairedMomoReferences=calculate({transactions:[
 {id:'paired-a',date:'2026-11-04',type:'Expense',amount:0,txId:'93066068099',sourceEngine:'MTN MoMo',sourceAccountNumber:'source-wallet-A'},
 {id:'paired-b',date:'2026-11-04',type:'Income',amount:355,txId:'93066068099',sourceEngine:'MTN MoMo',sourceAccountNumber:'source-wallet-B'}
]});
assert.equal(pairedMomoReferences.summary.critical,0,'the same F_ID on two different MoMo source accounts is a valid paired movement, not a duplicate');
const sameAccountDuplicate=calculate({transactions:[
 {id:'same-a',date:'2026-11-04',type:'Expense',amount:10,txId:'93066068099',sourceEngine:'MTN MoMo',sourceAccountNumber:'source-wallet-A'},
 {id:'same-b',date:'2026-11-04',type:'Expense',amount:10,txId:'93066068099',sourceEngine:'MTN MoMo',sourceAccountNumber:'source-wallet-A'}
]});
assert.equal(sameAccountDuplicate.summary.critical,1,'repeated F_IDs within one MoMo source account must remain critical');
assert.equal(report.summary.coconutCashSales,250);
assert.equal(report.summary.coconutCreditSales,145);
assert.equal(report.summary.coconutUnclassifiedSales,0);
assert.equal(report.summary.coconutReceivables,145);
assert.equal(report.coconutCustomerBalances.length,3);
assert.equal(report.investmentMatches.length,2,'investment movements should match MoMo by wallet reference or clear counterparty/date/amount');
assert.equal(report.investmentDiscrepancies.length,2,'both holding value discrepancies must be surfaced');
assert.equal(report.investmentTradeCalculations[0].gross,247.38);
assert.equal(report.investmentTradeCalculations[0].fees,6.18);
assert.equal(report.investmentTradeCalculations[0].netCash,241.20,'sale proceeds must be gross less charges');
const holdingDiffs=report.investmentDiscrepancies.filter(x=>x.reportedValue!==undefined);
assert.equal(Math.round(holdingDiffs.reduce((sum,x)=>sum+x.difference,0)*100)/100,287.16,'MTNGH and GCB reported values must be flagged against quantity × price');
assert.equal(report.walletInvestmentLinks.length,2,'wallet movements with account or clear counterparty evidence are linked');
assert.equal(db.transactions.length,4,'review must not mutate wallet rows');
assert.equal(db.business.coconut.sales.length,4,'review must not mutate coconut sales');
const before=JSON.stringify(db);
calculate(db);
assert.equal(JSON.stringify(db),before,'integrity calculation must be read-only');
console.log('Pocket Finance financial integrity engine tests passed.');


const weakInvestmentLink=calculate({
 accounts:[{id:'wallet'}],
 transactions:[{id:'unrelated',account:'wallet',date:'2026-11-10',type:'Expense',amount:75,description:'Payment to Yaw Mensah'}],
 investmentTxs:[{id:'ic-out',portfolioId:'ic',kind:'Deposit',date:'2026-11-10',amount:75,platform:'IC Wealth',notes:'Liquidity Fund contribution'}],
 savings:[{id:'ic',name:'IC Wealth Liquidity Fund'}]
});
assert.equal(weakInvestmentLink.walletInvestmentLinks.length,0,'matching amount, date and direction without account or counterparty evidence must not create an IC Wealth link');
assert.ok(weakInvestmentLink.findings.some(x=>x.area==='Investment reconciliation'&&x.message.includes('no matching MoMo wallet transaction')),'unverified IC Wealth movement must remain unmatched for review');

const cumulativeNotes=calculate({business:{coconut:{sales:[{id:'summary-coconut',date:'2026-11-16',customer:'Maa Afeluwa',total:25,paid:0,balance:25,saleType:'credit',notes:'Maa Afeluwa total credit now GH₵25'}]},palm:{sales:[{id:'summary-palm',date:'2026-11-16',customer:'Sis Hannah',total:960,paid:0,balance:960,notes:'Sis Hannah total outstanding now GH₵960'}]}}});
assert.equal(cumulativeNotes.summary.cumulativeBalanceRows,2,'cumulative customer balance summaries must be flagged, not silently counted as new sales');
assert.equal(cumulativeNotes.findings.filter(f=>f.message.includes('cumulative customer-balance summary')).length,2);

const portfolioSnapshotMismatch=calculate({savings:[{id:'ic-equities',name:'IC TradeLive Equities',marketValue:100,date:'2026-11-30',holdings:[{sym:'MTNGH',qty:10,cost:5,price:6}]}]});
assert.ok(portfolioSnapshotMismatch.findings.some(f=>f.area==='Investment portfolio snapshot'&&f.message.includes('sum of imported security holdings')),'portfolio snapshot must be checked against imported holding values');



const unknownTerms=calculate({business:{coconut:{sales:[{id:'c5',date:'2026-11-05',customer:'Late payer',total:40,paid:40,balance:0}]}}});
assert.equal(unknownTerms.summary.coconutCashSales,0,'fully settled credit must not be assumed to be a cash sale');
assert.equal(unknownTerms.summary.coconutUnclassifiedSales,40,'sales without original payment terms remain unclassified');
const invalidDate=calculate({transactions:[{id:'bad-date',date:'2026-99-40',type:'Income',amount:1}]});
assert.ok(invalidDate.findings.some(f=>f.area==='MoMo data quality'&&f.message.includes('date')),'impossible calendar dates must be rejected');
const unmatched=calculate({investmentTxs:[{id:'unmatched',kind:'Deposit',date:'2026-11-01',amount:50,accountId:''}]});
assert.ok(unmatched.findings.some(f=>f.area==='Investment reconciliation'&&f.reference==='unmatched'),'unmatched movements without account IDs must be flagged');

const tradeReview=calculate({savings:[{id:'portfolio',name:'IC Wealth'}],investmentTrades:[
 {id:'trade-open',portfolioId:'missing',side:'Sell',symbol:'GCB',tradeDate:'2026-11-10',quantity:10,unitPrice:5,fees:1,status:'Executed - Unsettled',settledQty:10,settledCash:0,settlements:[{date:'2026-11-11',quantity:9,cash:0}],sourceSettlement:{reportedSettledQty:10,reportedSettledCash:49}}
]});
assert.ok(tradeReview.findings.some(f=>f.area==='Investment trades'&&f.message.includes('portfolio that does not exist')));
assert.ok(tradeReview.findings.some(f=>f.area==='Investment settlement'&&f.message.includes('Shares are fully settled')));
assert.ok(tradeReview.findings.some(f=>f.area==='Investment settlement'&&f.message.includes('history share total differs')));
assert.ok(tradeReview.findings.some(f=>f.area==='Investment settlement'&&f.message.includes('Broker statement reports settlement amounts')));
const zeroPrice=calculate({investmentTrades:[{id:'zero-price',portfolioId:'p',side:'Buy',symbol:'GCB',tradeDate:'2026-11-10',quantity:2,unitPrice:0,fees:0,status:'Pending'}]});
assert.ok(zeroPrice.findings.some(f=>f.severity==='critical'&&f.area==='Investment trades'&&f.message.includes('quantity, price')));

const falseFullySettled=calculate({savings:[{id:'p'}],investmentTrades:[
 {id:'false-full',portfolioId:'p',side:'Sell',symbol:'MTNGH',tradeDate:'2026-11-10',quantity:10,unitPrice:5,fees:0,status:'Fully Settled',settledQty:10,settledCash:0}
]});
assert.ok(falseFullySettled.findings.some(f=>f.area==='Investment settlement'&&f.message.includes('labelled fully settled')));

const businessAudit=calculate({business:{
 palm:{
  purchases:[{id:'p1',quantity:10,total:100}],
  production:[{id:'b1',date:'2026-11-01',baskets:8,litres:4,edible:3,nonEdible:1}],
  sales:[
   {id:'ps1',date:'2026-11-02',customer:'Buyer A',product:'Edible oil',quantity:4,total:140,paid:40,balance:90},
   {id:'ps2',date:'2026-11-03',customer:'Buyer B',product:'Non-edible oil',quantity:1,total:50,balance:10}
  ]
 },
 coconut:{
  harvests:[{id:'h1',date:'2026-11-01',quantity:20,spoiled:2}],
  sales:[{id:'cs1',date:'2026-11-02',customer:'Buyer C',quantity:25,total:50,balance:20}]
 }
}});
assert.ok(businessAudit.findings.some(x=>x.area==='Palm oil ledger'&&x.message.includes('Sale balance differs')),'palm sale balance conflicts must be audited');
assert.ok(businessAudit.findings.some(x=>x.area==='Palm oil stock'&&x.reference==='Edible oil'),'edible oil over-selling must be flagged independently');
assert.ok(businessAudit.findings.some(x=>x.area==='Coconut farm stock'),'coconut sales beyond recorded harvest must be reviewed');
assert.equal(businessAudit.summary.palmSalesIssues,1,'only the inconsistent palm sale is counted as a sale issue');
assert.equal(businessAudit.summary.palmStockAlerts,1);
assert.equal(businessAudit.summary.coconutHarvestAlerts,1);
const missingPaid=calculate({business:{coconut:{sales:[{id:'c-missing-paid',date:'2026-11-01',customer:'Customer',total:100,balance:40}]}}});
assert.equal(missingPaid.summary.coconutReceivables,40,'missing paid field is derived from a saved balance rather than treated as zero');
assert.equal(missingPaid.findings.some(x=>x.message.includes('Sale balance differs')),false,'one missing payment field does not create a false reconciliation warning');

const unconfirmedCustomerAudit=calculate({business:{
 palm:{sales:[{id:'bad-palm',date:'2026-11-01',customer:'Maa Zalia',total:100,paid:40,balance:30}]},
 coconut:{sales:[{id:'bad-coconut',date:'2026-11-01',customer:'Sis Amata',total:50,paid:10,balance:5}]}
}});
assert.equal(unconfirmedCustomerAudit.palmCustomerBalances[0].confirmed,false,'palm customer totals are withheld when any sale does not reconcile');
assert.equal(unconfirmedCustomerAudit.palmCustomerBalances[0].balance,null,'unreconciled palm balance is not presented as a confirmed amount');
assert.equal(unconfirmedCustomerAudit.coconutCustomerBalances[0].confirmed,false,'coconut customer totals are withheld when any sale does not reconcile');
assert.equal(unconfirmedCustomerAudit.coconutCustomerBalances[0].balance,null,'unreconciled coconut balance is not presented as a confirmed amount');


const providerStatementRows=calculate({investmentTxs:[
 {id:'icw-statement-row',portfolioId:'icw',kind:'Deposit',date:'2026-11-01',amount:200,sourceEngine:'IC Wealth statement',statementReference:'ICW-001'},
 {id:'databank-statement-row',portfolioId:'db',kind:'Withdrawal',date:'2026-11-02',amount:50,sourceEngine:'Databank statement',statementReference:'DB-001'}
]});
assert.equal(providerStatementRows.findings.filter(x=>x.area==='Investment reconciliation').length,0,'IC Wealth and Databank statement movements are independent investment records, not missing MoMo wallet transfers');
const duplicatedMomoInvestment=calculate({investmentTxs:[
 {id:'momo-copy',portfolioId:'p',kind:'Deposit',date:'2026-11-01',amount:200,sourceEngine:'MTN MoMo'}
]});
assert.ok(duplicatedMomoInvestment.findings.some(x=>x.area==='MoMo isolation'&&x.message.includes('duplicated in Investments')),'MoMo investment copies must be flagged as a ledger-isolation violation');
console.log('Independent IC Wealth/Databank statement movements are excluded from MoMo matching; active MoMo copies are flagged.');
