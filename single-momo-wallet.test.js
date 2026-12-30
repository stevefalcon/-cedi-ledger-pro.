'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function migrateSingleMomoWallet(){');
const end=html.indexOf('\nfunction normalize(){',start);
assert.ok(start>=0&&end>start,'single-wallet migration must be defined before normalize');
const source=html.slice(start,end);
const run=(db)=>new Function('db','id',source+';return migrateSingleMomoWallet();')(db,()=> 'new-momo-id');
const db={
  accounts:[
    {id:'personal',name:'Personal MoMo',type:'Mobile Money',opening:10},
    {id:'business',name:'Business MoMo',type:'Mobile Money',opening:5},
    {id:'cash',name:'Cash Wallet',type:'Cash',opening:20}
  ],
  transactions:[
    {id:'momo-in',account:'business',sourceEngine:'MTN MoMo',type:'Income',amount:50},
    {id:'manual',account:'business',type:'Expense',amount:7},
    {id:'legacy-transfer-out',account:'personal',xfer:'transfer',type:'Expense',amount:5},
    {id:'legacy-transfer-in',account:'business',xfer:'transfer',type:'Income',amount:5}
  ],
  transfers:[{id:'transfer',from:'personal',to:'business'}],
  trash:[{col:'transactions',item:{id:'old',account:'business'}}],
  recon:{closingByAccount:{personal:100,business:55}},
  settings:{importDefaultAccount:'business'}
};
assert.equal(run(db),true,'legacy wallet accounts should be consolidated');
assert.equal(db.accounts.filter(a=>/mtn|momo/i.test(a.name)).length,1,'only one MTN MoMo wallet remains');
assert.equal(db.accounts.find(a=>a.id==='personal').name,'MTN MoMo');
assert.equal(db.accounts.find(a=>a.id==='personal').opening,10,'the chosen personal wallet opening balance is preserved without adding a duplicate legacy wallet balance');
assert.equal(db.accounts.some(a=>a.id==='business'),false,'duplicate business wallet is removed');
assert.deepEqual(db.transactions.map(t=>t.account),['personal','personal'],'all genuine wallet movements remain attached to the sole wallet');
assert.equal(db.transactions.some(t=>t.xfer==='transfer'),false,'legacy transfers between duplicate wallet IDs must not become a self-transfer or distort the balance');
assert.equal(db.transfers.length,0,'legacy transfers between duplicate wallet IDs must be removed after consolidation');
assert.equal(db.trash[0].item.account,'personal');
assert.equal(db.settings.importDefaultAccount,'personal');
assert.equal(db.recon.closingByAccount.business,undefined,'stale duplicate-wallet reconciliation is removed');
assert.equal(run(db),false,'migration is idempotent');
assert.equal(db.accounts.length,2,'repeat migration does not create or remove more accounts');
const previouslyMigratedButMissing={migrations:{singleMomoWalletV1:true},accounts:[{id:'cash',name:'Cash Wallet'}],transactions:[],transfers:[]};
assert.equal(run(previouslyMigratedButMissing),true,'a stale migration flag must not prevent recreation of a missing MTN MoMo wallet');
assert.equal(previouslyMigratedButMissing.accounts.filter(a=>a.name==='MTN MoMo').length,1,'exactly one canonical MTN MoMo wallet is restored');
const empty={accounts:[{id:'cash',name:'Cash Wallet',type:'Cash',opening:0}],transactions:[],transfers:[]};
assert.equal(run(empty),true,'a missing MTN wallet is created');
assert.equal(empty.accounts.filter(a=>a.name==='MTN MoMo').length,1);
assert.equal(empty.accounts.find(a=>a.name==='MTN MoMo').ws,'personal');
assert.ok(html.includes("{id:id(),name:'MTN MoMo',ws:'personal',type:'Mobile Money',opening:0}"),'new ledgers start with one MTN MoMo wallet');
const blankStart=html.indexOf('const blank=()=>({');
const blankEnd=html.indexOf('\n});',blankStart);
const blankSource=html.slice(blankStart,blankEnd);
assert.ok(blankSource.includes("name:'MTN MoMo'"),'new ledgers include the existing MTN MoMo wallet');
assert.ok(!blankSource.includes("name:'Cash Wallet'")&&!blankSource.includes("name:'Bank Account'"),'new ledgers must not invent cash or bank accounts');
assert.ok(!html.includes("{id:id(),name:'Business MoMo',type:'Mobile Money',opening:0}"),'new ledgers must not seed a business MoMo wallet');
console.log('Single MTN MoMo wallet migration tests passed.');
