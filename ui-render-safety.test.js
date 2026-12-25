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
assert.match(view.innerHTML,/Reports &amp; P&amp;L|Reports & P&amp;L/);
console.log('UI render safety: table fallbacks, dashboard-only workspace selector, and More hub legacy-data fallback passed.');
