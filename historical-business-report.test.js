'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=require('./ledger-core.js');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function periodRange(');
const end=html.indexOf('function flow(',start);
assert.ok(start>=0&&end>start,'business reporting helpers must exist');
const source=html.slice(start,end);
const db={business:{palm:{
 sales:[{date:'2026-12-02',total:200,quantity:1},{total:999,quantity:1}],
 purchases:[{date:'2026-12-01',total:100,quantity:2,inventoryValue:150},{total:500,quantity:10}],
 production:[],costs:[],harvests:[],supplierAdvances:[],stockMovements:[]
},coconut:{sales:[],costs:[],harvests:[],purchases:[],supplierAdvances:[]}}};
const context={
 db,globalThis:{PocketLedgerCore:core},
 businessMetrics:(kind)=>{
  const b=db.business[kind];
  return {inventoryValue:(b.purchases||[]).reduce((n,x)=>n+Number(x.inventoryValue||0),0),quality:'Estimated'};
 },
 addDays:(date,delta)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+delta);return d.toISOString().slice(0,10);},
 sum:(rows,fn)=>rows.reduce((n,x)=>n+Number(fn(x)||0),0),
 r2:x=>Math.round((Number(x)+Number.EPSILON)*100)/100,
 money:x=>'GH₵'+Number(x).toFixed(2),
 today:'2026-12-22'
};
vm.createContext(context);
vm.runInContext(source+';globalThis.__metricsAt=businessMetricsAt;globalThis.__statement=businessPeriodStatement;',context);
const cutoff=context.globalThis.__metricsAt('palm','2026-12-31');
assert.equal(db.business.palm.purchases.length,2,'historical calculation must not mutate saved business records');
assert.equal(cutoff.inventoryValue,150,'dated inventory is included while undated inventory is excluded');
assert.match(cutoff.quality,/2 undated business record/);
assert.equal(cutoff.historicalDataWarnings.length,1);
const report=context.globalThis.__statement('palm','2026-12-01','2026-12-31');
assert.equal(report.revenue,200,'undated sales must not inflate period revenue');
assert.equal(report.inputCost,100,'undated purchases must not inflate period costs');
assert.equal(report.closing,150,'undated inventory must not enter the closing stock calculation');
assert.equal(report.cogs,0,'negative calculated COGS must not be presented as a negative expense');
assert.equal(report.verified,false,'inconsistent inventory must be marked unverified');
assert.ok(report.warnings.some(x=>x.includes('closing inventory exceeds')));
assert.ok(report.quality.includes('undated business record'));
console.log('Historical business reporting tests passed: undated records excluded without deletion, historical inventory preserved, and impossible COGS flagged.');
