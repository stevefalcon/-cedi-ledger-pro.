/* Pocket Finance ledger core: shared periods, unit-safe stock, exact balances,
   conservative customer matching, and non-destructive import/restore preflight. */
(function(root){
 'use strict';
 const arr=x=>Array.isArray(x)?x:[];
 const num=x=>Number.isFinite(Number(x))?Number(x):0;
 const r2=x=>Math.round((num(x)+Number.EPSILON)*100)/100;
 const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
 function periodState(){
  if(!root.PFReportingPeriod)root.PFReportingPeriod={offset:0};
  const state=root.PFReportingPeriod;
  state.selected=()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+state.offset);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
  state.step=delta=>{state.offset=Math.max(-24,Math.min(24,state.offset+Number(delta||0)));return state.selected();};
  state.set=ym=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym)))state.offset=(Number(ym.slice(0,4))-new Date().getFullYear())*12+(Number(ym.slice(5,7))-new Date().getMonth()-1);return state.selected();};
  return state;
 }
 function saleBalance(s){
  s=s||{};const total=Math.max(0,num(s.total));
  const paidRaw=s.paid,balRaw=s.balance;
  const paid=paidRaw!==undefined&&paidRaw!==null&&paidRaw!==''?num(paidRaw):(balRaw!==undefined&&balRaw!==null&&balRaw!==''?Math.max(0,total-num(balRaw)):0);
  const due=balRaw!==undefined&&balRaw!==null&&balRaw!==''?num(balRaw):total-paid;
  const overpaid=r2(Math.max(0,paid-total));const inconsistent=paid>total+0.02||due< -0.02||Math.abs((total-paid)-due)>0.02;
  return {total:r2(total),paid:r2(paid),due:r2(Math.max(0,due)),overpaid,inconsistent,confirmed:!inconsistent};
 }
 function palmStock(b){
  b=b||{};const purchases=arr(b.purchases),production=arr(b.production),sales=arr(b.sales),stockMovements=arr(b.stockMovements);
  const borrowedIn=stockMovements.filter(x=>x.direction?x.direction==='in':/borrowed|received/i.test(String(x.movement||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const borrowedReturned=stockMovements.filter(x=>x.direction?x.direction==='out':/returned|replaced|paid back/i.test(String(x.movement||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const borrowedOutstanding=Math.max(0,borrowedIn-borrowedReturned);
  const stockNet=r2(production.reduce((n,x)=>n+Math.max(0,num(x.litres)||num(x.edible)+num(x.nonEdible)),0)+borrowedIn-borrowedReturned-sales.reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
  const bought=arr(purchases).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const processed=production.reduce((n,x)=>n+Math.max(0,num(x.baskets)),0);
  const edibleMade=production.reduce((n,x)=>n+Math.max(0,num(x.edible)),0);
  const nonEdibleMade=production.reduce((n,x)=>n+Math.max(0,num(x.nonEdible)),0);
  const classifiedMade=edibleMade+nonEdibleMade;
  const unclassifiedMade=production.reduce((n,x)=>n+Math.max(0,num(x.litres)),0)-classifiedMade;
  const edibleSold=sales.filter(x=>/edible/i.test(String(x.product||''))&&!/non.?edible/i.test(String(x.product||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const nonEdibleSold=sales.filter(x=>/non.?edible/i.test(String(x.product||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const allSold=sales.reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const unclassifiedSold=Math.max(0,allSold-edibleSold-nonEdibleSold);
  const rawRemaining=Math.max(0,bought-processed);
  const edibleRemaining=Math.max(0,edibleMade-edibleSold);
  const nonEdibleRemaining=Math.max(0,nonEdibleMade-nonEdibleSold);
  const unclassifiedRemaining=Math.max(0,unclassifiedMade-unclassifiedSold);
  return {rawFruitBaskets:r2(rawRemaining),basketsPurchased:r2(bought),basketsProcessed:r2(processed),edibleGallons:r2(edibleRemaining),nonEdibleGallons:r2(nonEdibleRemaining),unclassifiedGallons:r2(unclassifiedRemaining),edibleMade:r2(edibleMade),nonEdibleMade:r2(nonEdibleMade),edibleSold:r2(edibleSold),nonEdibleSold:r2(nonEdibleSold),unclassifiedSold:r2(unclassifiedSold),borrowedIn:r2(borrowedIn),borrowedReturned:r2(borrowedReturned),borrowedOutstanding:r2(borrowedOutstanding),netPhysicalStock:stockNet,stockShortfall:r2(Math.max(0,-stockNet)),stockDeficits:{edible:r2(Math.max(0,edibleSold-edibleMade)),nonEdible:r2(Math.max(0,nonEdibleSold-nonEdibleMade)),unclassified:r2(Math.max(0,unclassifiedSold-unclassifiedMade))},unitWarning:processed>bought+0.001||edibleSold>edibleMade+0.001||nonEdibleSold>nonEdibleMade+0.001||unclassifiedSold>unclassifiedMade+0.001||allSold>edibleMade+nonEdibleMade+unclassifiedMade+borrowedIn-borrowedReturned+0.001||stockNet< -0.001};
 }
 function matchCustomer(question,names,aliases){
  const q=norm(question),list=arr(names).map(name=>({name:String(name),key:norm(name)})).filter(x=>x.key);
  const exact=list.filter(x=>x.key&&q.includes(x.key));
  if(exact.length===1)return {status:'matched',name:exact[0].name,confidence:1};
  if(exact.length>1)return {status:'ambiguous',matches:exact.map(x=>x.name)};
  const aliasMap=aliases&&typeof aliases==='object'?aliases:{};
  const aliasMatches=[];
  Object.keys(aliasMap).forEach(canonical=>arr(aliasMap[canonical]).forEach(alias=>{const a=norm(alias);if(a&&q.includes(a)&&list.some(x=>x.key===norm(canonical)))aliasMatches.push(canonical);}));
  const unique=[...new Set(aliasMatches)];
  if(unique.length===1)return {status:'matched',name:list.find(x=>x.key===norm(unique[0]))?.name||unique[0],confidence:0.98};
  if(unique.length>1)return {status:'ambiguous',matches:unique};
  return {status:'not-found'};
 }
 function customerBalanceLookup(question,ledgers,aliases){
  const q=String(question||'').toLowerCase();
  if(!/\b(owe|owes|owing|owed|outstanding|balance)\b/.test(q))return {status:'not-a-balance-question'};
  const sources=arr(ledgers).map(x=>[String(x&&x[0]||''),arr(x&&x[1])]);
  const names=[...new Set(sources.flatMap(([,rows])=>rows.map(x=>String(x&&x.customer||'').trim()).filter(Boolean)))];
  const resolution=matchCustomer(q,names,aliases);
  const matches=resolution.status==='matched'?[resolution.name]:resolution.status==='ambiguous'?resolution.matches:[];
  if(matches.length>1)return {status:'ambiguous',matches};
  if(matches.length===1&&/\b(?:and|or)\s+(?:maa|maame|sis|sister|mr|mrs|ms|miss|uncle|auntie)\b/i.test(q))return {status:'ambiguous',matches};
  if(!matches.length){
   const candidate=(q.match(/(?:how much|what(?:'s| is)).*?\b(?:does|is)\s+(.+?)\s+(?:owe|owing|owed)\b/)||q.match(/\b([a-z][a-z .'-]+?)\s+(?:owes|is owing)\b/)||[])[1];
   return {status:'not-found',candidate:candidate?candidate.trim():''};
  }
  const name=matches[0],records=[],totals={};
  let unreconciled=0;
  sources.forEach(([ledger,rows])=>rows.filter(x=>norm(x&&x.customer)===norm(name)).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).forEach(x=>{
   const balance=saleBalance(x);
   const record={ledger,date:String(x.date||''),total:balance.total,paid:balance.paid,due:balance.due,savedBalance:x.balance===undefined||x.balance===null?'':r2(x.balance),inconsistent:balance.inconsistent,paymentHistory:arr(x.paymentHistory).map(p=>({date:String(p.date||''),amount:r2(p.amount),method:String(p.method||'')}))};
   records.push(record);
   if(balance.inconsistent)unreconciled++;else totals[ledger]=r2((totals[ledger]||0)+balance.due);
  }));
  const total=r2(Object.values(totals).reduce((a,x)=>a+x,0));
  return {status:unreconciled?'unreconciled':'matched',name,count:records.length,records,totals,total,unreconciled};
 }
 function duplicateCandidates(rows){
  const seen=new Map(),out=[];
  arr(rows).forEach((x,i)=>{
   const ref=String(x.txId||x.transactionId||x.sourceId||x.fId||x.F_ID||'').trim().toLowerCase();
   const date=String(x.date||'').trim(),type=norm(x.type||x.transactionType),hasAmount=x.amount!==undefined&&x.amount!==null&&x.amount!=='';
   const key=[date,type,hasAmount?r2(x.amount):'',norm(x.description)].join('|');
   if(!ref&&(!date||!type||!hasAmount))return;
   const fingerprint=ref?'id:'+ref:'row:'+key;
   if(seen.has(fingerprint))out.push({index:i,firstIndex:seen.get(fingerprint),fingerprint,confidence:ref?'source-id':'same-date-type-amount-description'});
   else seen.set(fingerprint,i);
  });
  return out;
 }
 function restorePreflight(data,validate){
  const result=typeof validate==='function'?validate(data):{valid:!!data&&typeof data==='object'&&!Array.isArray(data),errors:[],warnings:[]};
  const safe=result.valid===true;
  return {safe,errors:arr(result.errors),warnings:arr(result.warnings),counts:{accounts:arr(data&&data.accounts).length,transactions:arr(data&&data.transactions).length,palmSales:arr(data&&data.business&&data.business.palm&&data.business.palm.sales).length,coconutSales:arr(data&&data.business&&data.business.coconut&&data.business.coconut.sales).length},mutates:false};
 }
 const api={norm,periodState,saleBalance,palmStock,matchCustomer,customerBalanceLookup,duplicateCandidates,restorePreflight};
 root.PocketLedgerCore=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
