'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');

function extract(startToken,endToken){
  const start=html.indexOf(startToken),end=html.indexOf(endToken,start);
  assert.ok(start>=0&&end>start,'Missing source block: '+startToken);
  return html.slice(start,end);
}

// Shared table helper must never throw when legacy or partially restored data
// omits a row/header collection.
const tableSource=extract('function table(headers,rows,empty=', '\n\nlet topupNormalizationDone');
const table=new Function(tableSource+';return table;')();
assert.match(table(['Name'],undefined),/No records yet\./);
assert.match(table(undefined,[]),/tablewrap/);

// The workspace selector is visible on Home only, including page transitions.
const goSource=extract('function go(p,trackHistory=true){','function goBack(){');
const bar={hidden:false};
const menu={setAttribute(){}};
const document={
  body:{dataset:{},classList:{remove(){}}},
  querySelectorAll(){return [{dataset:{page:'dashboard',go:'more'},classList:{toggle(){}}}];},
  getElementById(id){return id==='workspaceBar'?bar:id==='menuBtn'?menu:null}
};
const context={
  page:'dashboard',navigationHistory:[],window:{txQuickScope:'',scrollTo(){}},
  roleGuard:p=>p,updatePersonalQuickNav(){},titles:{dashboard:'Home',invest:'Invest'},
  document,render(){}
};
vm.runInNewContext(goSource+';go("invest");',context);
assert.equal(bar.hidden,true,'Workspace selector must be hidden outside Home');
vm.runInNewContext(goSource+';go("dashboard");',context);
assert.equal(bar.hidden,false,'Workspace selector must be visible on Home');

// More hub must remain renderable if optional collections and summary helpers
// are missing, as can happen with older or partial backups.
const moreSource=extract('function more(v){','function mrow(');
const view={innerHTML:''};
const moreContext={
  db:{},WS:'all',console:{warn(){}},
  netWorth(){throw new Error('legacy wallet shape');},
  coachData(){throw new Error('optional finance arrays missing');},
  comingList(){return undefined;},
  custRows(){throw new Error('missing customer ledger');},
  businessProfit(){throw new Error('missing business ledger');},
  money:x=>String(x??'—'),esc:x=>String(x??''),dayLabel:x=>String(x),
  mrow:(icon,title)=>'<button>'+title+'</button>',
  sum:()=>0
};
vm.runInNewContext(moreSource+';more(view);',Object.assign(moreContext,{view}));
assert.match(view.innerHTML,/Accounts/);
assert.match(view.innerHTML,/Reports/);
// Authentication must fail closed until Google ID tokens are verified by a
// trusted server. Decoding a JWT payload in the browser is not verification.
assert.ok(!html.includes('decodeJwt('),'Browser must not decode and trust Google JWT payloads.');
assert.match(html,/Google sign-in is temporarily unavailable until secure server-side token verification is configured/,'Unverified Google sign-in must be explicitly disabled.');
// Imported quantities and invoice identifiers are untrusted data and must be
// escaped before writing the generated invoice document.
const invoiceSource=extract('function invoiceHtml(title,name,lines,note){','function printDoc(html){');
assert.ok(invoiceSource.includes("esc(l.qty??'')"),'Invoice quantities must be HTML-escaped.');
assert.ok(invoiceSource.includes('esc(invoiceNumber)'),'Invoice number must be HTML-escaped.');
assert.ok(html.includes('w.opener=null'),'Print windows must not retain an opener reference.');
const invoiceEsc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const invoiceFn=new Function('db','persist','today','sum','money','esc',invoiceSource+';return invoiceHtml;')(
  {invNo:0,profile:{name:'<svg onload=alert(1)>'}},
  ()=>{},'2026-12-25',
  (rows,fn)=>rows.reduce((n,row)=>n+Number(fn(row)||0),0),
  n=>'GH₵ '+Number(n||0).toFixed(2),
  invoiceEsc
);
const hostileInvoice=invoiceFn('<img src=x onerror=alert(1)>','<svg onload=alert(2)>',[{date:'<script>alert(3)</script>',item:'<iframe src=javascript:alert(4)>',qty:'<img src=x onerror=alert(5)>',price:1,total:1,paid:0}],'<svg onload=alert(6)>');
for(const payload of ['<img src=x onerror=alert(1)>','<svg onload=alert(2)>','<script>alert(3)</script>','<iframe src=javascript:alert(4)>','<img src=x onerror=alert(5)>','<svg onload=alert(6)>']){
  assert.ok(!hostileInvoice.includes(payload),'Invoice output must not contain raw attacker-controlled markup: '+payload);
}
assert.ok(hostileInvoice.includes('&lt;img'),'Invoice output should retain escaped user content rather than silently dropping it.');
console.log('UI render safety and authentication/invoice injection regression checks passed.');
