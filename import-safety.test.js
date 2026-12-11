'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');

// Portfolio names are user data. Broad crypto/provider keyword filtering must never delete them.
assert.ok(!html.includes("!/crypto|binance|bybit|usdt|btc/i.test((s.name||'')+(s.provider||'')+(s.type||''))"));
assert.match(html,/db\.savings=Array\.isArray\(db\.savings\)\?db\.savings:\[\]/);

// Account assignment is workspace-aware. Unknown or cross-workspace accounts stay unassigned.
const accountStart=html.indexOf('function resolveAIImportAccount(');
const accountEnd=html.indexOf('function normalizeAISaleAmounts(',accountStart);
assert.ok(accountStart>=0&&accountEnd>accountStart);
const resolve=new Function('wsOf',html.slice(accountStart,accountEnd)+';return resolveAIImportAccount;')(
  a=>a.ws||(/business/i.test(a.name)?'business':'personal')
);
const accounts=[{id:'p',name:'Personal MoMo',ws:'personal'},{id:'b',name:'Palm Oil Cash',ws:'business'}];
assert.equal(resolve('transaction','b',accounts,'b',''),'','personal transaction must not be assigned to a business wallet');
assert.equal(resolve('transaction','p',accounts,'b',''),'p');
assert.equal(resolve('transaction','',accounts,'b',''),'','business default must not become a personal default');
assert.equal(resolve('personalReceivable','b',accounts,'b',''),'','personal receivable must not use a business wallet');
assert.equal(resolve('personalReceivable','',accounts,'','p'),'','personal receivable must remain unassigned without source account evidence');
assert.equal(resolve('palmSale','b',accounts,'b',''),'b','an explicitly source-identified business account may be retained');
assert.equal(resolve('palmSale','',accounts,'b',''),'','business ledger events must not inherit an unknown default wallet');

// Identical rows without unique source IDs are retained for human review, not discarded.
const dedupeStart=html.indexOf('function importRecordSignature(');
const dedupeEnd=html.indexOf('function isDuplicatePersonalReceivable(',dedupeStart);
assert.ok(dedupeStart>=0&&dedupeEnd>dedupeStart);
const helpers=new Function(html.slice(dedupeStart,dedupeEnd)+';return {importRecordSignature,dedupeStagedRecords};')();
const staged=helpers.dedupeStagedRecords([
  {kind:'transaction',date:'2026-11-01',type:'Income',amount:50,description:'Cash received'},
  {kind:'transaction',date:'2026-11-01',type:'Expense',amount:50,description:'Cash received'},
  {kind:'transaction',date:'2026-11-01',type:'Income',amount:50,description:'Cash received'}
]);
assert.equal(staged.length,3,'no source rows may be silently removed');
assert.equal(staged[0].needsReview,undefined);
assert.equal(staged[1].needsReview,undefined,'transaction direction must distinguish otherwise identical rows');
assert.equal(staged[2].needsReview,true,'same-direction identical rows without IDs must be marked for review');
assert.match(staged[2].duplicateWarning,/no unique source ID/);
const sameId=helpers.dedupeStagedRecords([{kind:'transaction',txId:'X1',date:'2026-11-01',type:'Income',amount:5},{kind:'transaction',txId:'X1',date:'2026-11-01',type:'Income',amount:5}]);
assert.equal(sameId.length,2,'duplicate source IDs remain visible for review');
assert.equal(sameId[1].needsReview,true);

// Both active business ledgers accept expenses, and palm costs require a specific purpose.
assert.match(html,/coconutCost:'Coconut farm operating cost'/);
assert.match(html,/const allowedKinds=new Set\([^;]*'coconutCost'/);
assert.ok(html.includes("if(x.kind==='palmCost')return amount>0&&!!String(x.costCategory||x.category||'').trim()"));
assert.match(html,/db\.business\.coconut\.costs\.push\(/);
assert.match(html,/db\.business\.palm\.costs\.push\([^\n]*category:x\.costCategory\|\|x\.category\|\|'Unclassified — review'/);
assert.match(html,/Blue Penguin is an ordinary personal transaction counterparty/);
assert.equal(html.includes("db.transactions=(db.transactions||[]).filter(t=>{if(isBluePenguinRecord(t))"),false);
console.log('Pocket Finance import safety tests passed: portfolio preservation, workspace-safe account assignment, duplicate review, and coconut/palm cost classification.');
