'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
function section(start,end,label){const a=html.indexOf(start),b=html.indexOf(end,a);assert.ok(a>=0&&b>a,label+' function boundaries must exist');return html.slice(a,b);}
for(const [label,src] of [
 ['general customer receipts',section('function receiveFromCustomer(name){','function invoiceHtml','general customer receipts')],
 ['coconut customer receipts',section('function payCustomer(name){','function customerStatement','coconut customer receipts')],
 ['business sale/cost entries',section('function openBiz(k,kind){','function openCoconutHarvest','business entry')],
 ['supplier balance payments',section('function paySupplierBalance(purchaseId){','function openContainerModal','supplier balance')]
]){
 assert.match(src,/db\.accounts\.filter\(a=>wsOf\(a\)==='business'&&!\/mtn\|momo\/i\.test\(String\(a\.name\|\|' '\)\)/,'business selector must be limited to non-MoMo business accounts: '+label);
 assert.doesNotMatch(src,/db\.accounts\.filter\(a=>wsOf\(a\)==='personal'&&\/mtn\|momo\/i/,'business payment must never select the personal MTN MoMo wallet: '+label);
}
console.log('Business wallet isolation regression tests passed.');
