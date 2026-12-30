/* Pocket Finance ledger core: shared periods, unit-safe stock, exact balances,
   conservative customer matching, and non-destructive import/restore preflight. */
(function(root){
 'use strict';
 const arr=x=>Array.isArray(x)?x:[];
 const num=x=>Number.isFinite(Number(x))?Number(x):0;
 const r2=x=>Math.round((num(x)+Number.EPSILON)*100)/100;
 const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');

 // Monetary values are parsed and accumulated as integer pesewas. Invalid or
 // over-precision values return null rather than being silently rounded.
 function moneyToMinor(value){
  if(value===null||value===undefined||value==='')return null;
  if(typeof value==='number'){
   if(!Number.isFinite(value))return null;
   const scaled=value*100,rounded=Math.round(scaled);
   return Math.abs(scaled-rounded)<1e-7&&Number.isSafeInteger(rounded)?rounded:null;
  }
  const text=String(value).trim().replace(/^(?:GH₵|GHS|GHC|GH\s*₵?)\s*/i,'').replace(/\s+/g,'');
  // Commas are accepted only as conventional three-digit thousands separators.
  // Malformed grouping (for example 1,2 or 12,34) must never change value.
  const match=text.match(/^([+-]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/);
  if(!match)return null;
  const whole=Number(match[2].replace(/,/g,'')),fraction=Number((match[3]||'').padEnd(2,'0')||0);
  const minor=whole*100+fraction;
  if(!Number.isSafeInteger(minor))return null;
  return match[1]==='-'?-minor:minor;
 }
 function minorToMoney(minor){
  if(!Number.isSafeInteger(minor))return null;
  return Number((minor/100).toFixed(2));
 }
 function transactionNetMinor(transaction){
  const tx=transaction||{};
  if(tx.type!=='Income'&&tx.type!=='Expense')return 0;
  const amount=moneyToMinor(tx.amount);
  if(amount===null)return null;
  return tx.type==='Income'?amount:-amount;
 }
 function accountBalanceMinor(account,transactions){
  const opening=moneyToMinor(account&&account.opening!==undefined?account.opening:0);
  if(opening===null)return null;
  const owned=arr(transactions).filter(tx=>tx&&String(tx.account||'')===String(account&&account.id||''));
  let total=opening;
  for(const tx of owned){
   const net=transactionNetMinor(tx);
   if(net===null)return null;
   total+=net;
   if(!Number.isSafeInteger(total))return null;
  }
  return total;
 }
 function walletBalanceSummary(accounts,transactions){
  const rows=arr(accounts).map(account=>{
   const minor=accountBalanceMinor(account,transactions);
   return {accountId:String(account&&account.id||''),name:String(account&&account.name||''),balanceMinor:minor};
  });
  const invalid=rows.filter(row=>row.balanceMinor===null);
  if(invalid.length)return {verified:false,totalMinor:null,invalidAccounts:invalid,accounts:rows};
  let total=0;
  for(const row of rows){total+=row.balanceMinor;if(!Number.isSafeInteger(total))return {verified:false,totalMinor:null,invalidAccounts:rows,accounts:rows};}
  return {verified:true,totalMinor:total,invalidAccounts:[],accounts:rows};
 }
 function validISODate(value){
  const s=String(value||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const [year,month,day]=s.split('-').map(Number),date=new Date(Date.UTC(year,month-1,day));
  return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day;
 }
 // Historical reporting must never silently place undated or malformed records
 // into every prior period. Keep those records visible as exceptions instead.
 function recordsAtCutoff(rows,cutoff){
  const date=String(cutoff||'');
  if(!validISODate(date))throw new Error('A valid reporting cutoff date is required.');
  const included=[],undated=[],invalid=[];
  arr(rows).forEach((row,index)=>{
   const value=String(row&&row.date||'');
   if(!validISODate(value)){(value?invalid:undated).push({index,row});return;}
   if(value<=date)included.push(row);
  });
  return {records:included,undatedCount:undated.length,invalidDateCount:invalid.length,excludedCount:undated.length+invalid.length,mutates:false};
 }
 function createWalletTransfer(input){
  const x=input||{},from=String(x.from||''),to=String(x.to||''),date=String(x.date||'');
  const amountMinor=moneyToMinor(x.amount);
  if(!from||!to||from===to)throw new Error('A transfer requires two different wallet IDs.');
  if(!validISODate(date))throw new Error('A transfer requires a valid calendar date.');
  if(amountMinor===null||amountMinor<=0)throw new Error('Transfer amount must be a positive amount with no more than two decimal places.');
  if(typeof x.idFactory!=='function')throw new Error('A transfer ID generator is required.');
  const transferId=String(x.idFactory()||''),debitId=String(x.idFactory()||''),creditId=String(x.idFactory()||'');
  if(!transferId||!debitId||!creditId||new Set([transferId,debitId,creditId]).size!==3)throw new Error('Transfer IDs must be unique and non-empty.');
  const amount=minorToMoney(amountMinor),note=String(x.note||'');
  return {
   transfer:{id:transferId,date,from,to,amount,notes:note},
   transactions:[
    {id:debitId,xfer:transferId,type:'Expense',date,description:'Transfer to '+String(x.toName||to),category:'Internal Transfer',amount,account:from,notes:note},
    {id:creditId,xfer:transferId,type:'Income',date,description:'Transfer from '+String(x.fromName||from),category:'Internal Transfer',amount,account:to,notes:note}
   ]
  };
 }
 function validateImportBatch(records){
  const rows=arr(records),errors=[],warnings=[],seenIds=new Map();
  const monetary=['amount','total','paid','balance','marketValue','fees','advanceUsed'];
  const preciseNumeric=['unitPrice','averageCost'];
  const quantities=['quantity','qty','baskets','litres','edible','nonEdible','spoiled','delivered','returned'];
  const positiveMoneyKinds=new Set(['palmPurchase','palmSupplierAdvance','palmCost','palmSale','palmCustomerPayment','coconutCashSale','coconutCredit','coconutPayment','coconutCost','personalReceivable','investment']);
  const businessKinds=new Set([...positiveMoneyKinds,'coconutHarvest','palmProduction','palmStockMovement','palmContainerReturn','containerMovement']);
  const knownKinds=new Set(['transaction',...businessKinds,'investment','investmentTrade','investmentHolding','investmentPortfolioSnapshot']);
  const firstPositive=(row,fields)=>fields.map(field=>moneyToMinor(row[field])).find(value=>value!==null&&value>0)??null;
  rows.forEach((row,index)=>{
   const label='Entry '+(index+1);
   if(!row||typeof row!=='object'||Array.isArray(row)){errors.push({index,message:label+' must be a record object.'});return;}
   if(!String(row.kind||'').trim())errors.push({index,message:label+' is missing its record type. Choose a supported type before importing.'});
   else if(!knownKinds.has(String(row.kind)))errors.push({index,message:label+' has an unsupported record type ('+String(row.kind)+'). This record cannot be saved by the current import engine.'});
   if(row.kind==='investment'){
    if(!String(row.platform||'').trim())errors.push({index,message:label+' investment record needs a named platform or portfolio.'});
    if(!['Deposit','Withdrawal','Interest / Gain','Fee'].includes(String(row.invKind||'')))errors.push({index,message:label+' investment record needs a supported investment movement type.'});
   }
   if(row.kind==='transaction'){
    if(row.type!=='Income'&&row.type!=='Expense')errors.push({index,message:label+' wallet transaction must be Income or Expense.'});
    const amount=moneyToMinor(row.amount);
    if(amount===null||amount<=0)errors.push({index,message:label+' wallet transaction needs a positive amount in cedis.'});
    if(!String(row.description||'').trim())warnings.push({index,message:label+' wallet transaction has no description.'});
   }
   if(positiveMoneyKinds.has(row.kind)){
    const fields=row.kind==='palmSale'||row.kind==='coconutCredit'||row.kind==='coconutCashSale'||row.kind==='coconutPayment'||row.kind==='personalReceivable'||row.kind==='palmCustomerPayment'?['total','amount']:['amount','total'];
    if(firstPositive(row,fields)===null)errors.push({index,message:label+' '+row.kind+' record needs a positive cedi amount.'});
   }
   if(['palmPurchase','palmSale'].includes(row.kind)&&!(Number(row.quantity)>0))errors.push({index,message:label+' '+row.kind+' record needs a positive quantity.'});
   if(['palmSale','coconutCredit','coconutPayment','palmCustomerPayment'].includes(row.kind)&&!String(row.customer||row.person||'').trim())warnings.push({index,message:label+' has no customer name; confirm the customer before relying on receivables.'});
   if(['palmPurchase','palmSupplierAdvance'].includes(row.kind)&&!String(row.supplier||row.person||'').trim())warnings.push({index,message:label+' has no supplier name; confirm the source before relying on supplier balances.'});
   if(['palmCost','coconutCost'].includes(row.kind)&&!String(row.costCategory||row.category||'').trim())warnings.push({index,message:label+' has no cost purpose; classify it before using category-level reports.'});
   if(row.kind==='coconutHarvest'&&(!(Number(row.quantity)>0)||Number(row.spoiled||0)>Number(row.quantity)))errors.push({index,message:label+' coconut harvest needs a positive quantity and spoiled quantity cannot exceed the harvest.'});
   if(row.kind==='palmProduction'&&!(Number(row.litres)>0||Number(row.edible)>0||Number(row.nonEdible)>0))errors.push({index,message:label+' palm production record needs a positive production quantity.'});
   if(row.kind==='palmStockMovement'&&(!(Number(row.quantity)>0)||!['in','out'].includes(String(row.direction||''))))errors.push({index,message:label+' stock movement needs a positive quantity and an in/out direction.'});
   if(row.kind==='palmContainerReturn'&&(!String(row.customer||'').trim()||!Number.isSafeInteger(Number(row.quantity))||Number(row.quantity)<=0))errors.push({index,message:label+' container return needs a named customer and a positive whole-number quantity.'});
   if(row.kind==='containerMovement'&&(!Number.isSafeInteger(Number(row.delivered||0))||!Number.isSafeInteger(Number(row.returned||0))||Number(row.delivered||0)<0||Number(row.returned||0)<0||!(Number(row.delivered||0)>0||Number(row.returned||0)>0)))errors.push({index,message:label+' container movement needs non-negative whole-number delivered/returned counts, with at least one positive count.'});
   if(row.kind==='palmSale'){
    const delivered=Number(row.containersDelivered||0),returned=Number(row.containersReturned||0);
    if(!Number.isSafeInteger(delivered)||!Number.isSafeInteger(returned)||delivered<0||returned<0||returned>delivered)errors.push({index,message:label+' palm sale container counts must be whole, non-negative, and returned cannot exceed delivered.'});
   }
   if(!validISODate(row.date))errors.push({index,message:label+' needs a valid exact calendar date.'});
   monetary.forEach(field=>{
    if(row[field]===undefined||row[field]===null||row[field]==='')return;
    const parsed=moneyToMinor(row[field]);
    if(parsed===null||parsed<0)errors.push({index,message:label+' has an invalid '+field+' amount.'});
   });
   preciseNumeric.forEach(field=>{
    if(row[field]===undefined||row[field]===null||row[field]==='')return;
    const value=Number(row[field]);
    if(!Number.isFinite(value)||value<0)errors.push({index,message:label+' has an invalid '+field+' value.'});
   });
   quantities.forEach(field=>{
    if(row[field]===undefined||row[field]===null||row[field]==='')return;
    const value=Number(row[field]);
    if(!Number.isFinite(value)||value<0)errors.push({index,message:label+' has an invalid '+field+' quantity.'});
   });
   const total=moneyToMinor(row.total??row.amount),paid=moneyToMinor(row.paid);
   if(total!==null&&paid!==null&&paid>total)errors.push({index,message:label+' has payments greater than its stated total.'});
   const sourceId=String(row.txId||row.transactionId||row.sourceId||'').trim().toLowerCase();
   if(sourceId){
    if(seenIds.has(sourceId))warnings.push({index,firstIndex:seenIds.get(sourceId),message:label+' repeats source transaction ID '+sourceId+'. Keep it visible for review; do not silently discard it.'});
    else seenIds.set(sourceId,index);
   }
  });
  return {valid:errors.length===0,count:rows.length,errors,warnings,mutates:false};
 }

 function accountReconciliation(accounts,transactions,month){
  const period=/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(String(month||''))?String(month):new Date().toISOString().slice(0,7);
  const rows=arr(accounts).map(account=>{
   const opening=moneyToMinor(account&&account.opening!==undefined?account.opening:0);
   const id=String(account&&account.id||''),owned=arr(transactions).filter(tx=>tx&&String(tx.account||'')===id);
   let prior=0,income=0,expense=0,transferIn=0,transferOut=0,invalidDates=0,invalidAmounts=0;
   const isTransfer=tx=>!!(tx.xfer||tx.isInternalTransfer||String(tx.economicEventType||'').toLowerCase().includes('transfer')||['Internal Transfer','Investment transfer'].includes(String(tx.category||''))||['Transfer','Investment transfer','Internal transfer'].includes(String(tx.type||'')));
   owned.forEach(tx=>{
    const amount=moneyToMinor(tx.amount),date=String(tx.date||'');
    if(amount===null){invalidAmounts++;return;}
    if(!validISODate(date)){invalidDates++;return;}
    const net=transactionNetMinor(tx),transfer=isTransfer(tx);
    if(date.slice(0,7)<period){prior+=net;return;}
    if(date.slice(0,7)>period)return;
    if(transfer){if(tx.type==='Income')transferIn+=amount;else if(tx.type==='Expense')transferOut+=amount;}
    else if(tx.type==='Income')income+=amount;
    else if(tx.type==='Expense')expense+=amount;
   });
   const periodOpening=opening===null?null:opening+prior,movement=income-expense+transferIn-transferOut;
   const periodClosing=periodOpening===null?null:periodOpening+movement,allTime=accountBalanceMinor(account,owned),warnings=[];
   if(opening===null)warnings.push('Opening balance is invalid.');
   warnings.push('Opening balance date is not recorded; period opening assumes it was effective before the earliest transaction.');
   if(invalidDates)warnings.push(invalidDates+' transaction(s) have missing or invalid dates and cannot be placed in this month.');
   if(invalidAmounts)warnings.push(invalidAmounts+' transaction(s) have invalid amounts and are excluded from the reconciliation.');
   return {accountId:id,name:String(account&&account.name||'Unnamed wallet'),workspace:String(account&&account.ws||'personal'),opening:opening===null?null:minorToMoney(opening),periodOpening:periodOpening===null?null:minorToMoney(periodOpening),income:minorToMoney(income),expense:minorToMoney(expense),transferIn:minorToMoney(transferIn),transferOut:minorToMoney(transferOut),netMovement:minorToMoney(movement),periodClosing:periodClosing===null?null:minorToMoney(periodClosing),currentBalance:allTime===null?null:minorToMoney(allTime),invalidDates,invalidAmounts,warnings,assumption:'Opening balance treated as effective before the earliest dated transaction.'};
  });
  return {month:period,accounts:rows,mutates:false};
 }
 function periodState(){
  if(!root.PFReportingPeriod)root.PFReportingPeriod={offset:0};
  const state=root.PFReportingPeriod;
  state.selected=()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+state.offset);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');};
  state.step=delta=>{state.offset=Math.max(-24,Math.min(24,state.offset+Number(delta||0)));return state.selected();};
  state.set=ym=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym)))state.offset=(Number(ym.slice(0,4))-new Date().getFullYear())*12+(Number(ym.slice(5,7))-new Date().getMonth()-1);return state.selected();};
  return state;
 }
 function saleBalance(s){
  s=s||{};
  const totalMinor=Math.max(0,moneyToMinor(s.total)??0);
  const hasPaid=s.paid!==undefined&&s.paid!==null&&s.paid!=='';
  const hasBalance=s.balance!==undefined&&s.balance!==null&&s.balance!=='';
  const historyPaidMinor=arr(s.paymentHistory).reduce((total,payment)=>total+Math.max(0,moneyToMinor(payment&&payment.amount)??0),0);
  // Explicit running totals remain authoritative. Use the dated payment history
  // only for legacy/imported sales that have neither a paid total nor a balance.
  const hasHistory=arr(s.paymentHistory).length>0;
  const paidMinor=hasPaid?moneyToMinor(s.paid):(hasHistory?historyPaidMinor:(hasBalance?Math.max(0,totalMinor-(moneyToMinor(s.balance)??0)):0));
  const dueMinor=hasBalance?(moneyToMinor(s.balance)??0):totalMinor-paidMinor;
  const overpaidMinor=Math.max(0,paidMinor-totalMinor);
  const historyConflict=!hasPaid&&hasHistory&&hasBalance&&Math.abs((totalMinor-historyPaidMinor)-dueMinor)>2;
  const inconsistent=paidMinor>totalMinor+2||dueMinor< -2||Math.abs((totalMinor-paidMinor)-dueMinor)>2||historyConflict;
  return {total:minorToMoney(totalMinor),paid:minorToMoney(paidMinor),due:minorToMoney(Math.max(0,dueMinor)),overpaid:minorToMoney(overpaidMinor),inconsistent,confirmed:!inconsistent};
 }
 function palmStock(b){
  b=b||{};const purchases=arr(b.purchases),production=arr(b.production),sales=arr(b.sales),stockMovements=arr(b.stockMovements);
  const borrowedIn=stockMovements.filter(x=>x.direction?x.direction==='in':/borrowed|received/i.test(String(x.movement||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const borrowedReturned=stockMovements.filter(x=>x.direction?x.direction==='out':/returned|replaced|paid back/i.test(String(x.movement||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0);
  const borrowedOutstanding=Math.max(0,borrowedIn-borrowedReturned);
  const stockMovementWarnings=[];
  stockMovements.forEach((x,index)=>{
   const quantity=num(x&&x.quantity),direction=x&&x.direction;
   if(!Number.isFinite(quantity)||quantity<=0)stockMovementWarnings.push({index,message:'Stock movement has a missing, invalid, or non-positive quantity.'});
   if(direction&&!['in','out'].includes(direction))stockMovementWarnings.push({index,message:'Stock movement direction must be in or out.'});
  });
  if(borrowedReturned>borrowedIn+0.001)stockMovementWarnings.push({index:null,message:'Borrowed oil returns exceed recorded borrowed oil; verify the return entries.'});
  const borrowedReturnExcess=r2(Math.max(0,borrowedReturned-borrowedIn));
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
  return {rawFruitBaskets:r2(rawRemaining),basketsPurchased:r2(bought),basketsProcessed:r2(processed),edibleGallons:r2(edibleRemaining),nonEdibleGallons:r2(nonEdibleRemaining),unclassifiedGallons:r2(unclassifiedRemaining),edibleMade:r2(edibleMade),nonEdibleMade:r2(nonEdibleMade),edibleSold:r2(edibleSold),nonEdibleSold:r2(nonEdibleSold),unclassifiedSold:r2(unclassifiedSold),borrowedIn:r2(borrowedIn),borrowedReturned:r2(borrowedReturned),borrowedOutstanding:r2(borrowedOutstanding),borrowedReturnExcess,stockMovementWarnings,netPhysicalStock:stockNet,stockShortfall:r2(Math.max(0,-stockNet)),stockDeficits:{edible:r2(Math.max(0,edibleSold-edibleMade)),nonEdible:r2(Math.max(0,nonEdibleSold-nonEdibleMade)),unclassified:r2(Math.max(0,unclassifiedSold-unclassifiedMade))},unitWarning:stockMovementWarnings.length>0||processed>bought+0.001||edibleSold>edibleMade+0.001||nonEdibleSold>nonEdibleMade+0.001||unclassifiedSold>unclassifiedMade+0.001||allSold>edibleMade+nonEdibleMade+unclassifiedMade+borrowedIn-borrowedReturned+0.001||stockNet< -0.001};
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
  const sourceReference=row=>{
   const fields=['txId','transactionId','transaction_id','sourceId','source_id','fId','F_ID','f_id','fid','reference','referenceId','reference_id'];
   for(const field of fields){
    const value=String((row&&row[field])??'').trim().toLowerCase();
    if(value)return value;
   }
   return '';
  };
  arr(rows).forEach((x,i)=>{
   if(!x||typeof x!=='object'||Array.isArray(x))return;
   const ref=sourceReference(x);
   const date=String(x.date||x.tradeDate||'').trim();
   const kind=norm(x.kind||x.recordType||x.type||x.transactionType);
   const direction=norm(x.direction||x.side||(x.kind==='transaction'?x.type:''));
   const amountValue=x.amount??x.total??x.value;
   const parsedAmount=moneyToMinor(amountValue);
   const hasAmount=parsedAmount!==null;
   const party=norm(x.customer||x.person||x.supplier||x.counterparty||x.payee||x.payer);
   const description=norm(x.description||x.notes||x.memo);
   const account=norm(x.accountName||x.account||x.wallet);
   const category=norm(x.category||x.costCategory||x.product);
   const quantity=String(x.quantity??x.qty??'').trim();
   const key=[date,kind,direction,hasAmount?parsedAmount:'',party,description,account,category,quantity].join('|');
   // Only source IDs are authoritative. A content fingerprint is a review hint,
   // never grounds for automatically dropping a row.
   if(!ref&&(!date||!kind||!hasAmount||(!description&&!party)))return;
   const fingerprint=ref?'id:'+ref:'row:'+key;
   if(seen.has(fingerprint))out.push({index:i,firstIndex:seen.get(fingerprint),fingerprint,confidence:ref?'source-id':'same-date-type-amount-context'});
   else seen.set(fingerprint,i);
  });
  return out;
 }
 function restorePreflight(data,validate){
  const result=typeof validate==='function'?validate(data):{valid:!!data&&typeof data==='object'&&!Array.isArray(data),errors:[],warnings:[]};
  const safe=result.valid===true;
  return {safe,errors:arr(result.errors),warnings:arr(result.warnings),counts:{accounts:arr(data&&data.accounts).length,transactions:arr(data&&data.transactions).length,palmSales:arr(data&&data.business&&data.business.palm&&data.business.palm.sales).length,coconutSales:arr(data&&data.business&&data.business.coconut&&data.business.coconut.sales).length},mutates:false};
 }

 // Read-only reconciliation: keep revenue, cash collected, receivables, costs,
 // and supplier obligations separate. Never mutate imported source records.
 function allocateContainerReturns(sales,customer,quantity){
  const q=Number(quantity),key=norm(customer);
  if(!key)return {ok:false,error:'A customer name is required.',available:0,allocations:[],mutates:false};
  if(!Number.isSafeInteger(q)||q<=0)return {ok:false,error:'Returned empty containers must be a positive whole number.',available:0,allocations:[],mutates:false};
  const candidates=arr(sales).filter(s=>norm(s&&(s.customer||s.person))===key).map((sale,index)=>({
   sale,index,date:String(sale&&sale.date||''),owed:Math.max(0,num(sale&&sale.containersOwed!==undefined?sale.containersOwed:num(sale&&sale.containersDelivered)-num(sale&&sale.containersReturned)))
  })).filter(x=>x.owed>0).sort((a,b)=>a.date.localeCompare(b.date)||a.index-b.index);
  const available=candidates.reduce((n,x)=>n+x.owed,0);
  if(q>available)return {ok:false,error:'Returned containers exceed the customer\'s outstanding empty-container balance.',available,allocations:[],mutates:false};
  let left=q;const allocations=[];
  for(const row of candidates){if(left<=0)break;const amount=Math.min(left,row.owed);if(amount>0){allocations.push({saleId:String(row.sale.id||''),quantity:amount});left-=amount;}}
  return {ok:left===0,quantity:q,available,allocations,mutates:false};
 }
 function businessReconciliation(ledger){
  const b=ledger||{},warnings=[];
  const minor=value=>moneyToMinor(value)??0;
  const sumField=(rows,field)=>arr(rows).reduce((n,row)=>n+minor(row&&row[field]),0);
  const historyTotal=row=>arr(row&&row.paymentHistory).reduce((n,p)=>n+Math.max(0,minor(p&&p.amount)),0);
  const summarize=(rows,kind)=>{
   let gross=0,paid=0,due=0,historyMismatch=0,invalid=0;
   arr(rows).forEach((row,index)=>{
    const raw=kind==='cost'?row&&row.amount:row&&row.total;
    const parsed=moneyToMinor(raw),amount=parsed??0;
    const hasPaid=row&&row.paid!==undefined&&row.paid!==null&&row.paid!=='';
    const historyRows=arr(row&&row.paymentHistory);
    const historyPaid=historyTotal(row);
    const rawReceived=hasPaid?minor(row.paid):(historyRows.length?historyPaid:0);
    const received=Math.max(0,rawReceived);
    const rawAdvance=kind==='purchase'?minor(row&&row.advanceUsed):0;
    const advance=Math.max(0,rawAdvance);
    const saved=row&&row.balance!==undefined&&row.balance!==null&&row.balance!==''?moneyToMinor(row.balance):null;
    const computed=Math.max(0,amount-received-advance);
    gross+=amount;paid+=received;due+=computed;
    if(parsed===null){invalid++;warnings.push({kind,index,message:'Amount is missing or invalid; this record is excluded from the financial total.'});}
    if(rawReceived<0)warnings.push({kind,index,message:'Recorded payment is negative; it is excluded from collections until corrected.'});
    if(rawAdvance<0)warnings.push({kind,index,message:'Applied supplier advance is negative; it is excluded from the purchase reconciliation until corrected.'});
    if(historyRows.some(payment=>{const value=moneyToMinor(payment&&payment.amount);return value===null||value<0;}))warnings.push({kind,index,message:'Payment history contains a missing, invalid, or negative amount; verify the receipt entries.'});
    if(saved!==null&&Math.abs(saved-computed)>1)warnings.push({kind,index,message:'Saved balance differs from the amount less recorded payments'+(kind==='purchase'?' and applied advances':'')+'.'});
    if(received+advance>amount+1)warnings.push({kind,index,message:'Recorded payments and advances exceed the original amount.'});
    if(hasPaid&&historyRows.length&&Math.abs(historyPaid-received)>1){
     historyMismatch++;warnings.push({kind,index,message:'Payment history total does not match the saved paid amount.'});
    }
   });
   return {count:arr(rows).length,gross:minorToMoney(gross),paid:minorToMoney(paid),due:minorToMoney(due),historyMismatch,invalid};
  };
  const sales=summarize(b.sales,'sale'),costs=summarize(b.costs,'cost'),purchases=summarize(b.purchases,'purchase');
  const profit=minorToMoney((moneyToMinor(sales.gross)||0)-(moneyToMinor(costs.gross)||0));
  const report={sales,operatingCosts:costs,purchases,cashCollected:sales.paid,customerReceivables:sales.due,supplierAndPurchaseOutstanding:purchases.due,costsOutstanding:costs.due,grossProfitBeforeInventoryAndOtherAdjustments:profit,warnings,mutates:false};
  if(Array.isArray(b.production)||Array.isArray(b.stockMovements))report.stock=palmStock(b);
  if(arr(b.supplierAdvances).length){
   let advanceMinor=0,usedMinor=0,unusedMinor=0,overAppliedMinor=0,invalidAdvances=0,depositEvents=0,applicationEvents=0;
   arr(b.supplierAdvances).forEach((row,index)=>{
    const type=String(row&&row.type||'').trim();
    if(type==='Purchase payment allocated')return;
    const amount=moneyToMinor(row&&row.amount);
    if(amount===null||amount<0){invalidAdvances++;warnings.push({kind:'supplierAdvance',index,message:'Supplier advance amount is missing, invalid, or negative; verify this advance.'});return;}
    if(type==='Advance deposited'){advanceMinor+=amount;depositEvents++;return;}
    if(type==='Applied to purchase'){usedMinor+=amount;applicationEvents++;return;}
    if(!type){
     const used=row&&row.used!==undefined&&row.used!==null&&row.used!==''?moneyToMinor(row.used):0;
     if(used===null||used<0){invalidAdvances++;warnings.push({kind:'supplierAdvance',index,message:'Legacy supplier advance applied amount is invalid or negative.'});return;}
     advanceMinor+=amount;usedMinor+=used;unusedMinor+=Math.max(0,amount-used);overAppliedMinor+=Math.max(0,used-amount);
     if(used>amount+1)warnings.push({kind:'supplierAdvance',index,message:'Applied supplier advance exceeds the original prepayment.'});
     return;
    }
    warnings.push({kind:'supplierAdvance',index,message:'Unrecognised supplier advance event type: '+type+'.'});
   });
   const eventStyle=depositEvents+applicationEvents>0;
   if(eventStyle){
    unusedMinor=Math.max(0,advanceMinor-usedMinor);overAppliedMinor=Math.max(0,usedMinor-advanceMinor);
    if(overAppliedMinor>1)warnings.push({kind:'supplierAdvance',message:'Supplier advance applications exceed recorded deposits.'});
   }
   report.supplierAdvances={count:b.supplierAdvances.length,amount:minorToMoney(advanceMinor),used:minorToMoney(usedMinor),unused:minorToMoney(unusedMinor),overApplied:minorToMoney(overAppliedMinor),invalid:invalidAdvances};
   if(eventStyle){report.supplierAdvances.deposits=depositEvents;report.supplierAdvances.applications=applicationEvents;}
  }
  return report;
 }

 const api={norm,moneyToMinor,minorToMoney,transactionNetMinor,accountBalanceMinor,walletBalanceSummary,accountReconciliation,createWalletTransfer,validISODate,recordsAtCutoff,validateImportBatch,periodState,saleBalance,palmStock,allocateContainerReturns,businessReconciliation,matchCustomer,customerBalanceLookup,duplicateCandidates,restorePreflight};
 root.PocketLedgerCore=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
