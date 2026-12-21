'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function seedRecords(d){');
const end=html.indexOf('\nfunction ',start+10);
assert.ok(start>=0&&end>start,'seedRecords function must exist');
const source=html.slice(start,end);
const row=source.match(/buy\('2026-10-10',[^\n]+/);
assert.ok(row,'10 October 2026 palm purchase must be present');
assert.match(row[0],/buy\('2026-10-10','Sofo Kwansah',76,1600,1600,0,'76 buckets\/baskets of palm fruit'\)/,
  '10 October 2026 purchase must match the retained ledger: Sofo Kwansah, 76 buckets/baskets, GH₵1,600 fully paid');
assert.doesNotMatch(row[0],/Kansa/,'the conflicting Kansa supplier attribution must not remain on this purchase');
console.log('Historical palm supplier correction test passed.');
