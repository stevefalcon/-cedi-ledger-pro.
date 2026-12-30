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
