'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const start=html.indexOf('function renderStagedPreview(){');
const end=html.indexOf('function importRecordSignature(',start);
assert.ok(start>=0&&end>start,'Staged import review renderer must exist');
const preview=html.slice(start,end);
assert.match(preview,/removeStagedImportEntry\(\$\{i\}\)/,'Every staged entry must have an individual remove action');
assert.match(preview,/aria-label="Remove staged entry/,'Remove action must be accessible');
assert.match(html,/function removeStagedImportEntry\(index\)/,'Staged entry removal handler must exist');
const handlerStart=html.indexOf('function removeStagedImportEntry(index)');
const handler=html.slice(handlerStart,html.indexOf('function importRecordSignature(',handlerStart));
assert.match(handler,/stagedTextRecords\.splice\(index,1\)/,'Handler must remove only the selected staged entry');
assert.doesNotMatch(handler,/db\.|persist\(|localStorage/,'Removing a preview row must not modify saved ledger data');
assert.match(preview,/confirmBulkText\(\)/,'Import confirmation must remain available after review');
assert.match(html,/async function handleUniversalFile\(e\)/,'Statement file reader must support asynchronous extraction');
const settingsStart=html.indexOf('function settings(v){');
const settingsEnd=html.indexOf('async function verifyStorage',settingsStart);
assert.ok(settingsStart>=0&&settingsEnd>settingsStart,'Settings screen must exist');
const settings=html.slice(settingsStart,settingsEnd);
const declared=new Set([...html.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]));
const handlers=[...settings.matchAll(/(?:onclick|onchange)="[^"]*?\b([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]);
for(const name of new Set(handlers))assert.ok(declared.has(name),'Settings action must resolve to a handler: '+name);
assert.match(settings,/onclick="clearAll\(\)"/,'Financial reset must remain an explicit, deliberate action');
assert.match(settings,/onclick="backup\(\)"/,'Backup action must remain available');

const interactions=fs.readFileSync(path.join(__dirname,'../public/global-interactions.js'),'utf8');
assert.match(html,/global-interactions\.js/,'Main app must load the global interaction controller');
assert.match(interactions,/document\.addEventListener\('click'/,'Pointer taps must activate record rows');
assert.match(interactions,/document\.addEventListener\('keydown'/,'Keyboard activation must be supported');
assert.match(interactions,/event\.key!=='Enter'&&event\.key!==' '/,'Enter and Space must activate records');
assert.match(interactions,/actionControl&&actionControl!==el/,'Nested buttons and links must retain their own actions');
assert.match(interactions,/window\.openRecordDetail\(type,id\)/,'Record taps must open the corresponding record details');
const detailStart=html.indexOf('function recordDetail(v){');
const detailEnd=html.indexOf('\nfunction ',detailStart+20);
const detail=html.slice(detailStart,detailEnd);
for(const type of ['transaction','portfolio','account','debt','customer','business-cost','business-purchase','production','harvest','stock','investment-tx','share-trade','business-sale']){
 assert.ok(detail.includes("x.type==='"+type+"'"),'Record detail screen must support '+type);
}
assert.match(interactions,/\[data-clp-record-type\]\[data-clp-record-id\]/,'Record cards and rows must receive touch styling');

console.log('staged import, settings and global record interaction tests passed');
