'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const start=html.indexOf('function momoActivityTransactions(){');
const end=html.indexOf("let partyFilter='All',partyQ='';",start);
assert.ok(start>=0&&end>start,'MoMo activity analytics must be installed before the existing people directory');
const source=html.slice(start,end);
const round=n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100;
const pName=n=>String(n||'').trim();
const pKey=n=>String(n||'').toLowerCase().replace(/[^a-z]/g,'');
const db={accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'},{id:'cash',name:'Personal cash',ws:'personal'}],transactions:[
 {id:'a',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-03',type:'Expense',amount:100,description:'MoMo transfer: Yaw Mensah (ID: 111)',sourceCounterparty:'Yaw Mensah',txId:'111',statementTime:'10:00:00'},
 {id:'b',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-04',type:'Income',amount:250,description:'MoMo cash in: Yaw Mensah (ID: 222)',sourceCounterparty:'Yaw Mensah',txId:'222',statementTime:'11:00:00'},
 {id:'c',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-04',type:'Expense',amount:2,description:'MoMo transaction fee (ID: 111)',sourceTransactionType:'TRANSACTION_FEE',txId:'111-FEE'},
 {id:'d',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-04',type:'Expense',amount:1,description:'MoMo E-Levy (ID: 111)',sourceTransactionType:'E_LEVY',txId:'111-ELEVY'},
 {id:'e',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-12-01',type:'Expense',amount:50,description:'MoMo transfer: Yaw Mensah (ID: 333)',sourceCounterparty:'Yaw Mensah',txId:'333'},
 {id:'f',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-08',type:'Expense',amount:30,description:'MoMo cash out: Ama Owusu (ID: 444)',sourceCounterparty:'Ama Owusu',txId:'444'},
 {id:'g',sourceEngine:'Manual import',src:'',date:'2026-11-08',type:'Expense',amount:999,description:'Not a MoMo movement'},
 {id:'h',src:'stmt',account:'cash',date:'2026-11-09',type:'Expense',amount:40,description:'MoMo transfer: Wrong wallet',sourceTransactionType:'BANK_TRANSFER'},
 {id:'i',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-05',type:'Income',amount:300,description:'MoMo transfer: TradeLive (ID: 555)',sourceCounterparty:'Tradelive',sourceTransactionType:'TRANSFER',category:'Airtime',statementRaw:'2026-11-05 | 65077476 | 0 | TRANSFER | 300 | 0 | 0 | 0 | 300 | 233547003347 | 60188049 | 555 | Tradelive | Internal',txId:'555'},
 {id:'j',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-06',type:'Expense',amount:100,description:'MoMo transfer: TradeLive (ID: 666)',sourceCounterparty:'Tradelive',sourceTransactionType:'TRANSFER',category:'Airtime',statementRaw:'2026-11-06 | 65077476 | 0 | TRANSFER | 100 | 0 | 0 | 300 | 200 | 233547003347 | 60188049 | 666 | Tradelive | Internal',txId:'666'},
 {id:'k',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-07',type:'Expense',amount:20,category:'Airtime',description:'MoMo debit: MTN Online Airtime Vendor',sourceCounterparty:'MTN Online Airtime Vendor',sourceTransactionType:'PAYMENT',statementRaw:'2026-11-07 | 60188049 | 233547003347 | PAYMENT | 20 | 0 | 0 | 100 | 80 | 0 | 39011161 | 777 | MTNONLINEAIRTIMEVENDOR',txId:'777'}
]};
const api=new Function('db','pName','pKey','r2','money','esc','today','download','notify',source+';return {momoActivityTransactions,momoActivityCounterparty,momoActivityData};')(db,pName,pKey,round,()=>'',String, '2026-12-20',()=>{},()=>{});
const rows=api.momoActivityTransactions();
assert.equal(rows.length,9,'Only MTN MoMo transactions and their charges should be included');
const nov=api.momoActivityData('2026-11-01','2026-11-30');
assert.equal(nov.length,4,'November should group counterparties by canonical name');
const yaw=nov.find(x=>x.name==='Yaw Mensah');
assert.ok(yaw,'The same person should have one combined group');
assert.equal(yaw.in,250,'All receipts from the person should be totalled');
assert.equal(yaw.out,100,'All sent payments to the person should be totalled');
assert.equal(yaw.fees,2,'Transaction fees should be linked to the original transfer');
assert.equal(yaw.levy,1,'E-Levy should be linked separately');
assert.equal(yaw.count,2,'Charge rows must not inflate transaction count');
assert.equal(yaw.net,147,'Net after charges should be computed separately');
assert.equal(yaw.rows.length,2,'Each main movement should appear once');
assert.equal(api.momoActivityData('2026-12-01','2026-12-31')[0].out,50,'Date filters must isolate the selected period');
const ama=api.momoActivityData('2026-11-01','2026-11-30').find(x=>x.name==='Ama Owusu');
assert.equal(ama.out,30);
assert.equal(ama.group,'Agents (cash in/out)','Cash-in/cash-out counterparties must be grouped as agents');
const trade=api.momoActivityData('2026-11-01','2026-11-30').find(x=>x.name==='TradeLive');
assert.equal(trade.in,300,'Organisation receipts must be grouped together');
assert.equal(trade.out,100,'Organisation payments must be grouped together');
assert.equal(trade.group,'Organisations','Company and service counterparties must have their own group');
assert.equal(api.momoActivityCounterparty({type:'Expense',sourceDirection:'out',sourceTransactionType:'TRANSFER',sourceCounterparty:'sj',txId:'93199363568',statementRaw:'2026-11-06 | 60188049 | 233547003347 | TRANSFER | 650 | 0 | 0 | 1000 | 350 | 233257007950 | 69611345 | 93199363568 | sj | Internal'}),'JACOB YAW ANDOH-HAGAN','legacy counterparty labels must be repaired from the statement recipient account');
assert.equal(api.momoActivityCounterparty({type:'Expense',sourceDirection:'out',sourceTransactionType:'DEBIT',sourceCounterparty:'yourRequested',txId:'93368036670',statementRaw:'2026-11-08 | 60188049 | 233547003347 | DEBIT | 399 | 0 | 0 | 568.35 | 169.35 | 0 | 96510781 | 93368036670 yourRequested | CISNG.sp'}),'CISNG.sp','F_ID and REF text sharing one PDF cell must still preserve the recipient account mapping');
assert.equal(api.momoActivityCounterparty({type:'Expense',sourceDirection:'out',sourceTransactionType:'DEBIT',sourceCounterparty:'ICLiquidityFund',txId:'93318489742',statementRaw:'2026-11-07 | 60188049 | 233547003347 | DEBIT | 2000 | 0 | 0 | 2568.35 | 568.35 | 0 | 65077476 | 93318489742 ICLiquidityFund | ICS3.sp'}),'IC Securities (ICS3)','ICS3 account mapping must survive a wrapped F_ID/REF field');
assert.equal(api.momoActivityCounterparty({type:'Expense',sourceDirection:'out',sourceTransactionType:'PAYMENT',sourceCounterparty:'SAAH',txId:'93162757509',statementRaw:'05-Nov-202604:25:37PM | 60188049 | 233547003347 | PAYMENT | 1 | 0 | 0 | 3.03 | 2.03 | 0 | 39011161 | 93162757509'}),'MTN Online Airtime Vendor','the last statement row field must still map when the F_ID is the final text token');
db.transactions.push({id:'legacy-jacob',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-10',type:'Expense',amount:100,description:'MoMo transfer: sj (ID: 93199363568)',sourceCounterparty:'sj',sourceTransactionType:'TRANSFER',sourceDirection:'out',txId:'93199363568',statementRaw:'2026-11-06 | 60188049 | 233547003347 | TRANSFER | 650 | 0 | 0 | 817.03 | 162.16 | 233257007950 | 69611345 | 93199363568 | sj | Internal'});
const legacyGroup=api.momoActivityData('2026-11-01','2026-11-30').find(x=>x.name==='JACOB YAW ANDOH-HAGAN');
assert.ok(legacyGroup,'legacy statement account mapping should recover the counterparty group');
assert.match(legacyGroup.rows[0].description,/MoMo transfer: JACOB YAW ANDOH-HAGAN/,'the grouped transaction detail must display the recovered counterparty instead of the stale source label');
assert.equal(legacyGroup.rows[0].sourceCounterparty,'JACOB YAW ANDOH-HAGAN','display rows must expose the same canonical counterparty as their group');

assert.equal(trade.group,'Organisations','legacy transfers with a stale Airtime category must not be grouped as top-ups');
const topup=nov.find(x=>x.name==='MTN Online Airtime Vendor');
assert.equal(topup.out,20,'Airtime purchases must remain outgoing expenses');
assert.equal(topup.in,0,'Airtime purchases must never be counted as income');
assert.equal(topup.group,'Airtime & data','Mobile top-ups must have a separate counterparty category');
db.transactions.push(
 {id:'distinct-spaced',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-09',type:'Expense',amount:5,description:'MoMo transfer: A B',sourceCounterparty:'A B',sourceTransactionType:'TRANSFER',txId:'distinct-1'},
 {id:'distinct-joined',sourceEngine:'MTN MoMo',src:'stmt',date:'2026-11-09',type:'Expense',amount:7,description:'MoMo transfer: AB',sourceCounterparty:'AB',sourceTransactionType:'TRANSFER',txId:'distinct-2'}
);
const distinctNames=api.momoActivityData('2026-11-01','2026-11-30').filter(x=>['A B','AB'].includes(x.name));
assert.equal(distinctNames.length,2,'different counterparties with and without word boundaries must never be merged into one person');
assert.equal(distinctNames.find(x=>x.name==='A B').out,5);
assert.equal(distinctNames.find(x=>x.name==='AB').out,7);
assert.match(html,/data-page="momo"/,'MoMo Activity must be reachable from the main navigation');
assert.match(html,/momo:momoActivity/,'MoMo Activity must be connected to the page renderer');
assert.match(html,/exportMomoActivity/,'The report must support CSV export');
assert.match(html,/Companies &amp; services/,'The report must expose an organisations filter');
assert.match(html,/Agents \/ cash-in &amp; cash-out/,'The report must expose an agent filter');
assert.match(html,/MTN &amp; charges/,'The report must expose an MTN charges filter');
assert.match(html,/Airtime &amp; data/,'The report must expose a separate mobile top-ups filter');
assert.match(html,/if\(topup&&t\.type!=='Expense'\)\{t\.type='Expense'/,'Airtime and data imports must be forced to outgoing expenses');
assert.ok(source.includes('const categoryTotals=new Map()'),'MoMo reports must total transactions by their saved classification');
assert.match(source,/momoActivityCategoryFilter/,'users must be able to filter by transaction classification');
assert.match(source,/momoActivityTransactionSearch/,'users must be able to search transaction descriptions, counterparties, merchants and references');
assert.match(source,/t\.statementRaw/,'merchant search must inspect the original imported statement text');
assert.match(source,/t\.sourceCounterparty/,'merchant search must inspect the original source counterparty field');
assert.match(source,/t\.sourceReference/,'merchant search must inspect source reference fields');
assert.match(source,/Transaction classifications/,'the report must show a classification breakdown');
assert.match(source,/Find a transaction/,'the report must provide a transaction-level search table');
console.log('MoMo counterparty analytics and date-filter regression tests passed.');
