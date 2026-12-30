'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const start=html.indexOf('function stockExpiryStatus(');
const end=html.indexOf('function stock(v)',start);
assert.ok(start>=0&&end>start,'stock expiry helper must be defined before the stock view');
const stockExpiryStatus=new Function('today',html.slice(start,end)+';return stockExpiryStatus;')('2026-12-08');
assert.equal(stockExpiryStatus('2026-12-07'),'expired','past expiry dates must be flagged as expired');
assert.equal(stockExpiryStatus('2026-12-08'),'soon','items expiring today must be flagged');
assert.equal(stockExpiryStatus('2026-12-20'),'soon','items expiring within 30 days must be flagged');
assert.equal(stockExpiryStatus('2027-01-10'),'ok','items more than 30 days away must not be flagged');
assert.equal(stockExpiryStatus('2026-02-30'),'none','impossible expiry dates must not be classified as valid');
assert.match(html,/Barcode is already assigned to/,'duplicate barcodes must be rejected before saving');
assert.match(html,/Stock quantity and low-stock threshold cannot be negative/,'negative stock and thresholds must be rejected');
assert.match(html,/Expired · /,'expired inventory must be visibly distinguished from upcoming expiry');
console.log('Cedi Ledger Pro stock-control tests passed: expiry status, invalid dates, duplicate barcode prevention and non-negative quantities.');

const batchStart=html.indexOf('function palmProductionFormValues()');
const batchEnd=html.indexOf('function deleteItem(',batchStart);
assert.ok(batchStart>=0&&batchEnd>batchStart,'palm production add/edit helpers must exist');
const batchSource=html.slice(batchStart,batchEnd);
assert.match(batchSource,/if\(!Number\.isInteger\(baskets\)\|\|baskets<0\)/,'production baskets must be whole and non-negative');
assert.match(batchSource,/if\(edible<0\|\|nonEdible<0\)/,'edible and non-edible outputs must be non-negative');
assert.equal((batchSource.match(/palmProductionFormValues\(\);if\(!batch\)return false/g)||[]).length,2,'both new and edited production batches must share the same validation');
let formValues={},saveBatch=null,lastNotice='';
const batchDb={business:{palm:{purchases:[{quantity:10}],production:[]}}};
const batchApi=new Function('field','today','db','openModal','val','num','notify','r2','sum','id','audit',batchSource+';return {openBatch,openBatchEdit};')(
 (...args)=>'', '2026-12-30', batchDb,
 (title,body,callback)=>{saveBatch=callback;},
 key=>formValues[key]??'', key=>Number(formValues[key])||0,
 message=>{lastNotice=message;},
 value=>Math.round((Number(value)+Number.EPSILON)*100)/100,
 (rows,fn)=>(rows||[]).reduce((n,row)=>n+Number(fn(row)||0),0),
 ()=> 'batch-test-id',()=>{}
);
const runBatch=(values,editId)=>{formValues=values;saveBatch=null;if(editId)batchApi.openBatchEdit(editId);else batchApi.openBatch();assert.equal(typeof saveBatch,'function','production save callback must be registered');return saveBatch();};
const invalidBaskets=runBatch({pName:'Invalid negative baskets',pBaskets:'-1',pLitres:'4',pEdible:'2',pNonEdible:'2',pDate:'2026-12-30'});
assert.equal(invalidBaskets,false,'negative raw-fruit basket usage must be rejected');
assert.match(lastNotice,/whole number and cannot be negative/);
assert.equal(batchDb.business.palm.production.length,0,'invalid production must not be saved');
const fractionalBaskets=runBatch({pName:'Fractional baskets',pBaskets:'1.5',pLitres:'4',pEdible:'2',pNonEdible:'2'});
assert.equal(fractionalBaskets,false,'fractional basket counts must be rejected');
const negativeOutput=runBatch({pName:'Negative edible output',pBaskets:'1',pLitres:'4',pEdible:'-1',pNonEdible:'5'});
assert.equal(negativeOutput,false,'negative product output must be rejected even when the sum equals total gallons');
const validBatch=runBatch({pName:'Valid batch',pBaskets:'2',pLitres:'4',pEdible:'2',pNonEdible:'2',pDate:'2026-12-30'});
assert.notEqual(validBatch,false,'valid batch quantities must be accepted');
assert.deepEqual(batchDb.business.palm.production[0],{id:'batch-test-id',date:'2026-12-30',name:'Valid batch',baskets:2,litres:4,edible:2,nonEdible:2,notes:''});
const beforeEdit={...batchDb.business.palm.production[0]};
const invalidEdit=runBatch({pName:'Invalid edited batch',pBaskets:'1',pLitres:'4',pEdible:'3',pNonEdible:'-1',pDate:'2026-12-30'},'batch-test-id');
assert.equal(invalidEdit,false,'editing a production batch must apply the same non-negative output validation');
assert.deepEqual(batchDb.business.palm.production[0],beforeEdit,'invalid batch edits must not mutate the saved production record');
console.log('Palm production runtime tests passed: negative/fractional baskets and negative oil outputs rejected; valid batches saved; invalid edits leave records unchanged.');

const core=require('./ledger-core.js');
const metricsStart=html.indexOf('function businessMetrics(k){');
const metricsEnd=html.indexOf('function businessProfit(k)',metricsStart);
assert.ok(metricsStart>=0&&metricsEnd>metricsStart,'business inventory metrics must be testable');
const metricsSource=html.slice(metricsStart,metricsEnd);
const metricsDb={business:{palm:{
 purchases:[],production:[{baskets:0,litres:10,edible:8,nonEdible:2}],
 sales:[{quantity:5,product:'Non-edible oil',total:100,paid:0}],costs:[],stockMovements:[]
}}};
const businessMetrics=new Function('db','globalThis','sum','r2',metricsSource+';return businessMetrics;')(
 metricsDb,{PocketLedgerCore:core},
 (rows,fn)=>(rows||[]).reduce((n,row)=>n+Number(fn(row)||0),0),
 value=>Math.round((Number(value)+Number.EPSILON)*100)/100
);
const categoryDeficitMetrics=businessMetrics('palm');
assert.equal(categoryDeficitMetrics.stockShortfall,0,'aggregate stock can remain positive when one oil category is oversold');
assert.equal(categoryDeficitMetrics.stockUnitWarning,true,'product-specific deficits must still mark stock as unverified');
assert.ok(categoryDeficitMetrics.stockWarnings.some(w=>w.message.includes('nonEdible oil sales exceed recorded production by 3 gallons')),'the business ledger must identify the oversold oil category and deficit');
assert.match(categoryDeficitMetrics.quality,/nonEdible oil sales exceed recorded production/,'stock status must not claim a clean estimate when a product category is oversold');
const pageStart=html.indexOf('function businessPage(k)');
const pageEnd=html.indexOf('function openCoconutHarvest()',pageStart);
assert.ok(pageStart>=0&&pageEnd>pageStart,'business ledger page must exist');
const businessPageSource=html.slice(pageStart,pageEnd);
assert.match(businessPageSource,/stockMetrics\.stockWarnings/,'business reconciliation UI must display product-specific stock warnings');
const reportStart2=html.indexOf('function businessPeriodStatement(');
const reportEnd2=html.indexOf('function flow(',reportStart2);
assert.ok(reportStart2>=0&&reportEnd2>reportStart2,'period business report must exist');
assert.match(html.slice(reportStart2,reportEnd2),/closingMetrics\.stockWarnings/,'period reports must carry product-specific stock warnings into verification');
console.log('Palm inventory reconciliation tests passed: category-specific overselling is visible even when total physical stock remains positive.');

const paymentStart=html.indexOf('function businessPaymentInRange(');
const paymentEnd=html.indexOf('function openBiz(',paymentStart);
assert.ok(paymentStart>=0&&paymentEnd>paymentStart,'business payment validation helper must exist');
const paymentCheck=new Function('notify',html.slice(paymentStart,paymentEnd)+';return businessPaymentInRange;')(message=>{lastNotice=message;});
assert.equal(paymentCheck(-1,100,'Amount received'),false,'negative customer receipts must be rejected');
assert.equal(paymentCheck(101,100,'Amount paid'),false,'payments above the recorded amount must be rejected');
assert.equal(paymentCheck(50,100,'Amount received'),true,'valid partial business payments must be accepted');
assert.match(html,/businessPaymentInRange\(paid,total,'Amount received'\)/,'business sales must validate non-negative payments');
assert.match(html,/businessPaymentInRange\(paid,amt,'Amount paid'\)/,'business costs must validate non-negative payments');
console.log('Business payment validation tests passed: negative receipts and costs rejected; valid partial payments accepted.');

const coreForContainers=require('./ledger-core.js');
const sampleContainerSales=[
 {id:'a',date:'2026-10-01',customer:'Maa Zalia',containersDelivered:2,containersReturned:0,containersOwed:2},
 {id:'b',date:'2026-10-03',customer:'Maa Zalia',containersDelivered:3,containersReturned:1,containersOwed:2}
];
const returnPlan=coreForContainers.allocateContainerReturns(sampleContainerSales,'Maa Zalia',3);
assert.equal(returnPlan.ok,true);
assert.deepEqual(returnPlan.allocations,[{saleId:'a',quantity:2},{saleId:'b',quantity:1}]);
assert.equal(coreForContainers.allocateContainerReturns(sampleContainerSales,'Maa Zalia',5).ok,false);
assert.match(html,/containerReturnHistory\.push/);
assert.match(html,/allocateContainerReturns\(db\.business\.palm\.sales/);
assert.match(html,/Container totals must be non-negative whole numbers/);
console.log('Empty-container controls tests passed: whole-number totals, oldest-sale allocation, over-return prevention and return traceability.');

const payablesStart=html.indexOf('function supplierPayables()');
const payablesEnd=html.indexOf('function paySupplierBalance(',payablesStart);
assert.ok(payablesStart>=0&&payablesEnd>payablesStart,'supplier payables must be derived from purchase totals and settlements');
const supplierPayables=new Function('db','r2',html.slice(payablesStart,payablesEnd)+';return supplierPayables;')(
 {business:{palm:{purchases:[
  {id:'stale-zero',supplier:'Sofo',total:100,paid:20,advanceUsed:30,balance:0},
  {id:'stale-high',supplier:'Sofo',total:100,paid:100,advanceUsed:0,balance:80}
 ]}}},
 value=>Math.round((Number(value)+Number.EPSILON)*100)/100
);
assert.deepEqual(supplierPayables().map(x=>[x.id,x.balance]),[['stale-zero',50]],'supplier payables must not trust stale saved balances');
assert.match(html,/Recorded available advance/,'supplier statement must flag differences between advance events and the saved available balance');
assert.match(html,/Purchase payment allocated/,'supplier advance reconciliation must distinguish cash settlement allocations from prepayments');

const returnStart=html.indexOf('function logReturnedContainers(saleId){');
const returnEnd=html.indexOf('\n}\n',returnStart)+2;
assert.ok(returnStart>=0&&returnEnd>returnStart,'manual empty-container return workflow must exist');
let returnCallback=null,returnNotice='';
const returnDb={business:{palm:{sales:[
 {id:'a',date:'2026-10-01',customer:'Maa Zalia',containersDelivered:2,containersReturned:0,containersOwed:2},
 {id:'b',date:'2026-10-03',customer:'Maa Zalia',containersDelivered:3,containersReturned:0,containersOwed:3}
 ]}},containers:{purchasedCount:10,returnedCount:0}};
const runReturn=new Function('db','today','openModal','field','esc','num','notify','audit','id','globalThis',
 html.slice(returnStart,returnEnd)+';return logReturnedContainers;')(
 returnDb,'2026-12-30',(title,body,callback)=>{returnCallback=callback;},
 (label,id,type,value)=>'',value=>String(value),()=>3,message=>{returnNotice=message;},()=>{},()=> 'return-id',{PocketLedgerCore:coreForContainers}
);
runReturn('a');
assert.equal(typeof returnCallback,'function');
assert.notEqual(returnCallback(),false,'valid customer return must save');
assert.deepEqual(returnDb.business.palm.sales.map(x=>x.containersOwed),[0,2],'manual return must allocate across the customer oldest sales first');
assert.equal(returnDb.business.palm.sales[0].containerReturnHistory[0].quantity,2);
assert.equal(returnDb.business.palm.sales[1].containerReturnHistory[0].quantity,1);
assert.equal(returnDb.containers.returnedCount,3);
runReturn('b');
assert.equal(returnCallback(),false,'over-return must be rejected without partial updates');
assert.equal(returnDb.containers.returnedCount,3,'rejected over-return must not change aggregate returned count');
console.log('Supplier payable and manual container-return runtime tests passed.');

const staleBalanceStart=html.indexOf("}else if(x.kind==='palmSupplierPayment'){");
const staleBalanceEnd=html.indexOf("}else if(x.kind==='palmCost'){",staleBalanceStart);
assert.ok(staleBalanceStart>=0&&staleBalanceEnd>staleBalanceStart,'supplier settlement import branch must exist');
const supplierSettlementBranch=html.slice(staleBalanceStart,staleBalanceEnd);
assert.match(supplierSettlementBranch,/Math\.max\(0,Number\(p\.total\|\|0\)-Number\(p\.paid\|\|0\)-Number\(p\.advanceUsed\|\|0\)\)/,'supplier payment import must derive due from source amounts instead of stale balance');
assert.match(supplierSettlementBranch,/const due=Math\.max\(0,Number\(purchase\.total\|\|0\)-Number\(purchase\.paid\|\|0\)-Number\(purchase\.advanceUsed\|\|0\)\)/,'supplier payment allocation must use recalculated due');
assert.match(html,/x\.type!=='Purchase payment allocated'/,'supplier statement must avoid duplicating settlement history as an advance deposit');
assert.match(html,/Recorded advance applications/,'supplier statement must flag advance applications exceeding deposits');
console.log('Supplier settlement reconciliation tests passed: stale balances ignored, payment timeline deduplicated and advance over-application flagged.');

const supplierPaymentMarker="}else if(x.kind==='palmSupplierPayment'){";
const supplierPaymentStart=html.indexOf(supplierPaymentMarker)+supplierPaymentMarker.length;
const supplierPaymentEnd=html.indexOf("}else if(x.kind==='palmCost'){",supplierPaymentStart);
assert.ok(supplierPaymentStart>=supplierPaymentMarker.length&&supplierPaymentEnd>supplierPaymentStart,'supplier payment importer branch must exist');
const supplierPaymentImporter=new Function('x','db','canon','r2','sum','stagedImportDiagnostics','money','rejected','n','id',html.slice(supplierPaymentStart,supplierPaymentEnd)+';return {db,rejected,n,stagedImportDiagnostics};');
const settlementDb={business:{palm:{purchases:[
 {id:'first',date:'2026-10-01',supplier:'Sofo Kwansah',total:100,paid:20,advanceUsed:10,balance:0,paymentHistory:[]},
 {id:'second',date:'2026-10-02',supplier:'Sofo Kwansah',total:80,paid:0,advanceUsed:0,balance:999,paymentHistory:[]}
],supplierAdvances:[]}}};
const settlementResult=supplierPaymentImporter(
 {supplier:'Sofo Kwansah',amount:50,date:'2026-10-03',notes:'statement payment'},
 settlementDb,
 value=>String(value||'').toLowerCase().trim(),
 value=>Math.round((Number(value)+Number.EPSILON)*100)/100,
 (rows,fn)=>(rows||[]).reduce((sum,row)=>sum+Number(fn(row)||0),0),
 {warnings:[]},value=>'GH₵'+value,0,0,()=>'supplier-payment-id'
);
assert.equal(settlementResult.n,1,'valid supplier payment should be accepted');
assert.equal(settlementDb.business.palm.purchases[0].paid,70,'imported supplier payment must settle the oldest outstanding purchase even when its saved balance is stale zero');
assert.equal(settlementDb.business.palm.purchases[0].balance,20,'recomputed remaining balance must be persisted');
assert.equal(settlementDb.business.palm.purchases[1].paid,0,'payment must not spill into later purchases after the oldest due is settled');
assert.equal(settlementDb.business.palm.purchases[1].balance,999,'untouched legacy balance must not be rewritten');
assert.equal(settlementDb.business.palm.supplierAdvances[0].type,'Purchase payment allocated','cash settlement must not be misclassified as a supplier prepayment');
console.log('Supplier payment importer runtime test passed: stale balances ignored and payment allocated oldest-first without creating a prepayment.');

const supplierStatementStart=html.indexOf('function supplierStatement(name){');
const supplierStatementEnd=html.indexOf('function supplierPayables(){',supplierStatementStart);
assert.ok(supplierStatementStart>=0&&supplierStatementEnd>supplierStatementStart,'supplier statement renderer must exist');
let supplierStatementHtml='';
const supplierStatementDb={suppliers:[{name:'Sofo Kwansah',advanceBalance:160}],business:{palm:{
 supplierAdvances:[
  {date:'2026-10-01',supplier:'Sofo Kwansah',amount:500,type:'Advance deposited'},
  {date:'2026-10-02',supplier:'Sofo Kwansah',amount:340,type:'Applied to purchase',purchaseRef:'purchase-1'},
  {date:'2026-10-03',supplier:'Sofo Kwansah',amount:100,type:'Purchase payment allocated'}
 ],
 purchases:[{id:'purchase-1',date:'2026-10-01',supplier:'Sofo Kwansah',quantity:10,total:1000,paid:500,advanceUsed:340,balance:0,paymentHistory:[{date:'2026-10-03',amount:100,method:'Cash — imported supplier settlement'}]}]
}}};
const supplierStatementRunner=new Function('db','sum','r2','money','esc','table','openModal',
 html.slice(supplierStatementStart,supplierStatementEnd)+';return supplierStatement;')(
 supplierStatementDb,
 (rows,fn)=>(rows||[]).reduce((sum,row)=>sum+Number(fn(row)||0),0),
 value=>Math.round((Number(value)+Number.EPSILON)*100)/100,
 value=>'GH₵'+Number(value||0).toFixed(2),
 value=>String(value??''),
 (headers,rows,empty)=>'<table>'+rows.join('')+'</table>',
 (title,body)=>{supplierStatementHtml=body;}
);
supplierStatementRunner('Sofo Kwansah');
assert.match(supplierStatementHtml,/balance GH₵160\.00/,'supplier statement must calculate the purchase due instead of displaying a stale saved balance');
assert.equal((supplierStatementHtml.match(/Purchase balance\/payment/g)||[]).length,1,'cash settlement must appear once in the statement timeline');
assert.equal((supplierStatementHtml.match(/Advance deposits recorded/g)||[]).length,1,'advance deposit summary must be present');
assert.match(supplierStatementHtml,/Available advance balance/,'supplier statement must show available prepayment balance');
console.log('Supplier statement runtime test passed: calculated purchase due and no duplicate cash settlement event.');
