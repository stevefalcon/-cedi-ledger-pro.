/* Pocket Finance Financial Planning Suite v2.23.0.
   Additive planning tools. Existing ledger entries are read-only inputs; schedules,
   budget suggestions and forecasts never post or rewrite financial transactions. */
(function(root){
  'use strict';
  const EXCLUDED=new Set(['Internal Transfer','Savings / investments','Loan received','Debt repayment','Loan receivable','Loan repayment received']);
  const round=n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100;
  const num=n=>Number.isFinite(Number(n))?Number(n):0;
  const arr=x=>Array.isArray(x)?x:[];
  const validDate=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(s||'')))return false;const d=new Date(String(s)+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;};
  const dateAdd=(s,n)=>{const d=new Date(String(s)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+Number(n||0));return d.toISOString().slice(0,10);};
  const monthAdd=(s,n)=>{const d=new Date(String(s).slice(0,7)+'-01T00:00:00Z');const day=Number(String(s).slice(8,10))||1;d.setUTCMonth(d.getUTCMonth()+Number(n||0));const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10);};
  const dayDiff=(a,b)=>Math.max(0,Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000));
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  function computeSafeToSpend(input){
    input=input||{};
    const days=Math.max(1,Math.floor(num(input.days)||30));
    const cash=num(input.cash),bills=Math.max(0,num(input.bills)),debts=Math.max(0,num(input.debts)),susu=Math.max(0,num(input.susu)),goals=Math.max(0,num(input.goals));
    const reserve=round(cash-bills-debts-susu-goals),daily=Math.max(0,round(reserve/days)),spent=Math.max(0,num(input.spent));
    return {cash:round(cash),bills:round(bills),debts:round(debts),susu:round(susu),goals:round(goals),days,reserve,daily,spent:round(spent),left:daily,shortfall:round(Math.max(0,-reserve))};
  }
  function buildBudgetSuggestions(transactions,currentMonth,categories){
    const parts=String(currentMonth||'').split('-').map(Number);
    if(parts.length!==2||parts[0]<2000||parts[1]<1||parts[1]>12)return [];
    const months=[];
    for(let i=3;i>=1;i--){const d=new Date(Date.UTC(parts[0],parts[1]-1-i,1));months.push(d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0'));}
    const excluded=EXCLUDED;
    const tx=arr(transactions).filter(t=>t&&t.type==='Expense'&&!excluded.has(t.category)&&validDate(t.date)&&months.includes(String(t.date).slice(0,7))&&num(t.amount)>0);
    const cats=Array.from(new Set((categories||[]).concat(tx.map(t=>t.category||'Unclassified — review'))));
    return cats.map(category=>{
      const totals=months.map(m=>round(tx.filter(t=>String(t.date).slice(0,7)===m&&(t.category||'Unclassified — review')===category).reduce((n,t)=>n+num(t.amount),0)));
      const sorted=totals.slice().sort((a,b)=>a-b),median=sorted[1]||0;
      const average=round(totals.reduce((a,b)=>a+b,0)/3);return {category,months:months.slice(),monthlyTotals:totals,median:round(median),average,suggested:average};
    }).filter(x=>x.average>0).sort((a,b)=>b.average-a.average);
  }
  function recurrenceNext(current,frequency,anchorDay){
    if(frequency==='weekly')return dateAdd(current,7);
    const offset=frequency==='yearly'?12:1,d=new Date(String(current).slice(0,7)+'-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth()+offset);
    const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
    d.setUTCDate(Math.min(Number(anchorDay)||Number(String(current).slice(8,10))||1,last));
    return d.toISOString().slice(0,10);
  }
  function recurringOccurrences(plans,start,end){
    const out=[];
    arr(plans).forEach(p=>{
      if(!p||p.active===false||!validDate(p.nextDue)||!num(p.amount)||num(p.amount)<=0)return;
      let due=p.nextDue,guard=0;const anchor=Number(p.anchorDay)||Number(due.slice(8,10));
      while(due<start&&guard++<240)due=recurrenceNext(due,p.frequency,anchor);
      guard=0;
      while(due<=end&&guard++<120){
        out.push({id:p.id,date:due,name:p.name,amount:round(p.amount),kind:p.kind||'bill',frequency:p.frequency||'monthly'});
        due=recurrenceNext(due,p.frequency,anchor);
      }
    });
    return out.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
  }
  root.PocketFinancePlanningCore={computeSafeToSpend,buildBudgetSuggestions,recurringOccurrences};
  function ensureStore(){
    if(!Array.isArray(db.recurringPlans))db.recurringPlans=[];
  }
  function personalRows(){
    const momoIds=new Set(arr(db.accounts).filter(a=>/mtn|momo/i.test(String(a.name||''))).map(a=>a.id));
    const isMomoTransaction=t=>String(t&&t.sourceEngine||'').trim().toLowerCase()==='mtn momo'||momoIds.has(t&&t.account);
    const accounts=arr(db.accounts).filter(a=>(typeof wsOf==='function'?wsOf(a):(a.ws||(/business/i.test(a.name)?'business':'personal'))) === 'personal'&&!momoIds.has(a.id));
    const ids=new Set(accounts.map(a=>a.id));
    const transactions=arr(db.transactions).filter(t=>!isMomoTransaction(t)&&(t.ws==='personal'||(!t.ws&&ids.has(t.account))));
    // Never turn an invalid wallet balance (null) into zero: doing so would
    // make the safe-to-spend estimate look valid while silently omitting cash.
    const balances=accounts.map(account=>({account,value:typeof balance==='function'?balance(account):account.balance}));
    const invalidAccounts=balances.filter(row=>row.value===null||row.value===undefined||!Number.isFinite(Number(row.value))).map(row=>({id:row.account.id,name:row.account.name||'',balance:row.value}));
    const verified=invalidAccounts.length===0;
    const cash=verified?round(balances.reduce((n,row)=>n+Number(row.value),0)):null;
    return {accounts,transactions,cash,verified,invalidAccounts};
  }
  root.personalBudgetTransactions=function(){return personalRows().transactions;};
  function legacyBillOccurrences(transactions,start,end){
    const latest=new Map();
    arr(transactions).filter(t=>t.bill&&t.type==='Expense'&&validDate(t.date)&&num(t.amount)>0).forEach(t=>{
      const key=norm(t.description)+'|'+norm(t.category),old=latest.get(key);
      if(!old||t.date>old.date)latest.set(key,{name:t.description||t.category||'Regular bill',amount:num(t.amount),date:t.date});
    });
    const out=[];
    latest.forEach(b=>{
      const anchor=Number(b.date.slice(8,10));let due=recurrenceNext(b.date,'monthly',anchor),guard=0;
      while(due<start&&guard++<240)due=recurrenceNext(due,'monthly',anchor);
      guard=0;
      while(due<=end&&guard++<60){out.push({date:due,name:b.name,amount:round(b.amount),kind:'bill',legacy:true});due=recurrenceNext(due,'monthly',anchor);}
    });
    return out;
  }
  function planData(){
    ensureStore();
    const p=personalRows(),pd=typeof nextPayday==='function'?nextPayday():null,days=pd?Math.max(1,dayDiff(today,pd)):30,until=dateAdd(today,days);
    const legacy=legacyBillOccurrences(p.transactions,today,until);
    const recurring=recurringOccurrences(db.recurringPlans,today,until);
    const seen=new Set(),billRows=[];
    legacy.concat(recurring.map(x=>({date:x.date,name:x.name,amount:x.amount,kind:x.kind,planId:x.id}))).forEach(x=>{
      const key=norm(x.name)+'|'+x.date;
      if(!seen.has(key)){seen.add(key);billRows.push(x);}
    });
    const debts=arr(db.debts).filter(d=>d.direction==='I owe'&&num(d.balance)>0&&validDate(d.due)&&d.due<=until).map(d=>({date:d.due<today?today:d.due,name:'Repayment: '+(d.person||'Personal debt'),amount:num(d.balance)}));
    const susu=typeof susuDues==='function'?arr(susuDues(until)).filter(x=>x.kind==='out').map(x=>({date:x.date,name:x.t,amount:num(x.amt)})):[];
    const goalReserve=round(arr(db.nests).filter(n=>!n.portfolioId).reduce((n,x)=>n+Math.max(0,num(x.monthly)),0)*Math.min(1,days/30));
    const billsTotal=round(billRows.reduce((n,x)=>n+num(x.amount),0));
    const debtTotal=round(debts.reduce((n,x)=>n+num(x.amount),0));
    const susuTotal=round(susu.reduce((n,x)=>n+num(x.amount),0));
    const spent=round(p.transactions.filter(t=>t.type==='Expense'&&t.date===today&&!t.bill&&!EXCLUDED.has(t.category)).reduce((n,t)=>n+num(t.amount),0));
    const safe=p.verified
      ?computeSafeToSpend({cash:p.cash,bills:billsTotal,debts:debtTotal,susu:susuTotal,goals:goalReserve,days,spent})
      :{cash:null,bills:billsTotal,debts:debtTotal,susu:susuTotal,goals:goalReserve,days,reserve:null,daily:null,spent,left:null,shortfall:null};
    const forecastLegacy=legacyBillOccurrences(p.transactions,today,forecastUntil),forecastRecurring=recurringOccurrences(db.recurringPlans,today,forecastUntil).map(x=>({date:x.date,name:x.name,amount:x.amount}));
    const forecastDebts=arr(db.debts).filter(d=>d.direction==='I owe'&&num(d.balance)>0&&validDate(d.due)&&d.due<=forecastUntil).map(d=>({date:d.due<today?today:d.due,name:'Repayment: '+(d.person||'Personal debt'),amount:num(d.balance)}));
    const forecastSusu=typeof susuDues==='function'?arr(susuDues(forecastUntil)).filter(x=>x.kind==='out').map(x=>({date:x.date,name:x.t,amount:num(x.amt)})):[];
    const forecastSeen=new Set(),forecastBills=[];
    forecastLegacy.concat(forecastRecurring).forEach(x=>{const key=norm(x.name)+'|'+x.date;if(!forecastSeen.has(key)){forecastSeen.add(key);forecastBills.push(x);}});
    const forecastEvents=forecastBills.concat(forecastDebts,forecastSusu),events=forecastEvents.map(x=>({date:x.date,name:x.name,amount:x.amount,type:'out'}));
    const from=dateAdd(today,-30),daily=round(p.transactions.filter(t=>t.type==='Expense'&&!t.bill&&!EXCLUDED.has(t.category)&&validDate(t.date)&&t.date>=from&&t.date<=today).reduce((n,t)=>n+num(t.amount),0)/30);
    const out30=events.filter(x=>x.date<=forecastUntil).reduce((n,x)=>n+x.amount,0);
    const forecast=p.verified?round(p.cash-out30-daily*30):null;
    return {personal:p,payday:pd,days,until,billRows,debts,susu,safe,daily,out30,forecast};
  }
  root.safeToSpend=function(){
    const data=planData(),x=data.safe;
    if(!data.personal.verified)return {verified:false,invalidWallets:data.personal.invalidAccounts||[],pd:data.payday,dl:x.days,cash:null,bills:x.bills,debts:x.debts,susu:x.susu,goals:x.goals,pool:null,allow:null,spent:x.spent,left:null};
    return {verified:true,invalidWallets:[],pd:data.payday,dl:x.days,cash:x.cash,bills:x.bills,debts:x.debts,susu:x.susu,goals:x.goals,pool:x.reserve,allow:x.daily,spent:x.spent,left:x.left};
  };
  function budgetSuggestions(){
    const p=personalRows(),month=typeof monthKey==='function'?monthKey():today.slice(0,7);
    return buildBudgetSuggestions(p.transactions,month,[]);
  }
  root.buildBudgetsFromHistory=function(){
    const rows=budgetSuggestions(),month=typeof monthKey==='function'?monthKey():today.slice(0,7);
    if(!rows.length){notify('There is not enough completed personal spending history to suggest budgets.');return;}
    const missing=rows.filter(x=>!arr(db.budgets).some(b=>b.month===month&&b.category===x.category));
    const html='<p class="small muted">Suggestions use average spending in the three completed months before '+esc(month)+'. Existing budgets are never overwritten. Review the figures before applying.</p>'+
      '<div class="tablewrap"><table><thead><tr><th>Category</th><th>Monthly history</th><th>Suggested cap</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.category)+'</td><td>'+x.monthlyTotals.map(money).join(' / ')+'</td><td><b>'+money(x.suggested)+'</b></td></tr>').join('')+'</tbody></table></div>'+
      '<p class="small muted">'+missing.length+' new budget(s) can be added. Existing category budgets will be left unchanged.</p>';
    openModal('Build a budget from your history',html,()=>{
      let added=0;
      missing.forEach(x=>{if(!db.budgets.some(b=>b.month===month&&b.category===x.category)){db.budgets.push({id:id(),month,category:x.category,amount:x.suggested,source:'historical-average'});added++;}});
      notify(added+' historical budget suggestion(s) added. Review or edit them in Budgets.');
    });
    document.getElementById('saveModal').textContent='Apply missing budgets';
  };
  root.openRecurringPlan=function(idValue){
    ensureStore();
    const old=db.recurringPlans.find(x=>x.id===idValue)||{name:'',kind:'bill',amount:'',frequency:'monthly',nextDue:today,category:'Rent / utilities',notes:'',active:true};
    const html='<div class="formgrid">'+
      field('Name','rpName','text',old.name)+
      field('Type','rpKind','select',old.kind,'<option value="bill">Regular bill</option><option value="subscription">Subscription</option>')+
      field('Amount (GH₵)','rpAmount','number',old.amount)+
      field('Frequency','rpFrequency','select',old.frequency,'<option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>')+
      field('Next due date','rpDue','date',old.nextDue)+
      field('Category','rpCategory','text',old.category||'')+
      field('Notes','rpNotes','textarea',old.notes||'')+'</div>'+
      '<p class="small muted">This is a planning schedule only. It does not create a payment, expense or wallet movement. Record the actual payment separately when it happens.</p>';
    openModal(idValue?'Edit recurring obligation':'Add recurring obligation',html,()=>{
      const name=val('rpName'),amount=num('rpAmount'),due=val('rpDue');
      if(!name||amount<=0||!validDate(due)){notify('Enter a name, positive amount and valid next due date.');return false;}
      const record={id:idValue||id(),name,kind:val('rpKind'),amount,frequency:val('rpFrequency'),nextDue:due,anchorDay:old.anchorDay||Number(due.slice(8,10)),category:val('rpCategory'),notes:val('rpNotes'),active:true,createdAt:old.createdAt||new Date().toISOString()};
      if(idValue)Object.assign(db.recurringPlans.find(x=>x.id===idValue),record);else db.recurringPlans.push(record);
      notify('Recurring schedule saved. No financial transaction was posted.');
    });
    document.getElementById('rpKind').value=old.kind||'bill';
    document.getElementById('rpFrequency').value=old.frequency||'monthly';
  };
  root.markRecurringPaid=function(idValue){
    const p=db.recurringPlans.find(x=>x.id===idValue);if(!p)return;
    const oldDue=p.nextDue;
    p.paymentHistory=arr(p.paymentHistory);p.paymentHistory.push({date:today,dueDate:oldDue,amount:num(p.amount),status:'marked-paid'});
    p.anchorDay=Number(p.anchorDay)||Number(oldDue.slice(8,10));p.nextDue=recurrenceNext(oldDue,p.frequency,p.anchorDay);
    persist();render();notify('Schedule marked paid and next due date advanced. Record the actual payment separately in Transactions.');
  };
  root.removeRecurringPlan=function(idValue){
    openModal('Remove recurring schedule','<p>Remove this reminder schedule? Existing transactions and payment history will remain untouched.</p>',()=>{
      const plan=db.recurringPlans.find(x=>x.id===idValue);if(plan){plan.active=false;plan.removedAt=new Date().toISOString();}
      notify('Reminder schedule archived. Its schedule and payment history remain available; financial transactions were not changed.');
    });
  };
  function yearSummary(year){
    const p=personalRows(),start=year+'-01-01',end=year+'-12-31';
    const tx=p.transactions.filter(t=>validDate(t.date)&&t.date>=start&&t.date<=end&&!EXCLUDED.has(t.category));
    const income=round(tx.filter(t=>t.type==='Income').reduce((n,t)=>n+num(t.amount),0));
    const expenses=round(tx.filter(t=>t.type==='Expense').reduce((n,t)=>n+num(t.amount),0));
    const cats={};tx.filter(t=>t.type==='Expense').forEach(t=>{const k=t.category||'Unclassified';cats[k]=(cats[k]||0)+num(t.amount);});
    const top=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0]||['No recorded spending',0];
    const monthTotals=Array.from({length:12},(_,i)=>{const m=year+'-'+String(i+1).padStart(2,'0');return {month:m,income:round(tx.filter(t=>t.type==='Income'&&t.date.slice(0,7)===m).reduce((n,t)=>n+num(t.amount),0)),expenses:round(tx.filter(t=>t.type==='Expense'&&t.date.slice(0,7)===m).reduce((n,t)=>n+num(t.amount),0))};});
    const palm=arr(db.business&&db.business.palm&&db.business.palm.sales).filter(x=>String(x.date||'').startsWith(year+'-')).reduce((n,x)=>n+num(x.total),0);
    const coconut=arr(db.business&&db.business.coconut&&db.business.coconut.sales).filter(x=>String(x.date||'').startsWith(year+'-')).reduce((n,x)=>n+num(x.total),0);
    return {income,expenses,net:round(income-expenses),topCategory:top[0],topAmount:round(top[1]),months:monthTotals,palmSales:round(palm),coconutSales:round(coconut)};
  }
  root.setWrappedYear=function(y){root.__pfWrappedYear=String(y);const el=document.getElementById('pfWrapped');if(el)el.innerHTML=wrappedHtml(Number(y));};
  function wrappedHtml(year){
    const w=yearSummary(year);
    return '<div class="grid stats">'+
      stat('Personal income',money(w.income),'Recorded personal income','↗')+
      stat('Personal expenses',money(w.expenses),'Ordinary expenses; transfers and loan principal excluded','↘')+
      stat('Personal net cash flow',money(w.net),'Income less ordinary expenses','±')+
      stat('Largest expense category',esc(w.topCategory),money(w.topAmount),'▤')+'</div>'+
      '<div class="grid two"><section class="card"><h3>Business sales</h3><div class="histrow"><span>Palm oil</span><b>'+money(w.palmSales)+'</b></div><div class="histrow"><span>Own-farm coconut</span><b>'+money(w.coconutSales)+'</b></div><p class="small muted">Sales revenue is shown separately from personal income and is not added to personal cash flow.</p></section>'+
      '<section class="card"><h3>Monthly personal cash flow</h3>'+w.months.map(x=>'<div class="histrow"><span>'+esc(x.month)+'</span><b class="'+(x.income-x.expenses>=0?'positive':'negative')+'">'+money(x.income-x.expenses)+'</b></div>').join('')+'</section></div>'+
      '<button class="btn" onclick="shareMoneyWrapped('+year+')">Share year summary</button>';
  }
  root.shareMoneyWrapped=function(year){
    const w=yearSummary(Number(year)),txt='Pocket Finance · '+year+' Money Wrapped\nPersonal income: '+money(w.income)+'\nPersonal expenses: '+money(w.expenses)+'\nNet cash flow: '+money(w.net)+'\nLargest expense: '+w.topCategory+' ('+money(w.topAmount)+')\nPalm oil sales: '+money(w.palmSales)+'\nOwn-farm coconut sales: '+money(w.coconutSales);
    if(navigator.share){navigator.share({title:'Pocket Finance '+year+' Money Wrapped',text:txt}).catch(()=>{});}
    else if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).then(()=>notify('Year summary copied.')).catch(()=>notify('Could not copy the summary on this browser.'));}
    else notify('Sharing is not supported on this device.');
  };
  root.financialPlanning=function(v){
    const x=planData(),safe=x.safe,year=Number(root.__pfWrappedYear||today.slice(0,4)),wrapped=wrappedHtml(year);
    const plans=arr(db.recurringPlans).filter(p=>p.active!==false);
    const upcoming=x.billRows.concat(x.debts.map(d=>({date:d.date,name:d.name,amount:d.amount})),x.susu.map(d=>({date:d.date,name:d.name,amount:d.amount}))).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,12);
    v.innerHTML='<div class="pagehead"><div><h2>Financial plan</h2><div class="muted">Personal spending allowance, history-based budgets, recurring obligations and forecasts.</div></div><div class="actions"><button class="btn" onclick="openPayday()">Set payday</button><button class="btn primary" onclick="openRecurringPlan()">＋ Recurring item</button></div></div>'+
      '<section class="nesthero"><small>Personal safe-to-spend · '+(x.payday?'Until payday '+esc(x.payday):'30-day planning window')+'</small><h1>'+money(safe.daily)+' / day</h1><div class="nrow"><span>Personal cash in wallets</span><b>'+money(safe.cash)+'</b></div><div class="nrow"><span>Upcoming bills & subscriptions</span><b>'+money(safe.bills)+'</b></div><div class="nrow"><span>Personal debt repayments due</span><b>'+money(safe.debts)+'</b></div><div class="nrow"><span>Susu contributions due</span><b>'+money(safe.susu)+'</b></div><div class="nrow"><span>Planned savings commitments</span><b>'+money(safe.goals)+'</b></div><div class="nrow"><span>Available after commitments</span><b class="'+(safe.reserve>=0?'positive':'negative')+'">'+money(safe.reserve)+'</b></div><div class="nrow"><span>Spent today</span><b>'+money(safe.spent)+'</b></div><div class="nrow"><span>Daily allowance from current balance</span><b class="'+(safe.left>=0?'positive':'negative')+'">'+money(safe.left)+'</b></div><p class="small" style="margin:12px 0 0;opacity:.8">This calculation uses personal wallets only. Business cash, palm oil sales and coconut sales are excluded. Wallet balances already include posted transactions, so today’s spending is shown separately and is not deducted twice. If no payday is set, it uses a 30-day planning window. It is a planning estimate, not a guaranteed balance.</p></section>'+
      '<div class="grid two" style="margin-top:14px"><section class="card"><div class="cardtitle"><h3>Build a monthly budget</h3><button class="btn sm primary" onclick="buildBudgetsFromHistory()">Build from history</button></div><p class="small muted">Uses the median spend for each category across the three completed months before the selected month. Existing budgets are not overwritten.</p><button class="btn" onclick="go(\'budgets\')">Open budget tracker</button></section>'+
      '<section class="card"><div class="cardtitle"><h3>30-day cash forecast</h3><span class="pill '+(x.forecast>=0?'good':'bad')+'">'+(x.forecast>=0?'Estimated positive':'Possible shortfall')+'</span></div><div class="statvalue">'+money(x.forecast)+'</div><div class="small muted">Estimated personal cash after scheduled bills, debts, Susu contributions and 30 days of recent average spending.</div><div class="histrow"><span>Average daily personal spending</span><b>'+money(x.daily)+'</b></div><div class="histrow"><span>Scheduled outflows in 30 days</span><b>'+money(x.out30)+'</b></div></section></div>'+
      '<section class="card" style="margin-top:14px"><div class="cardtitle"><h3>Recurring bills & subscriptions</h3><button class="btn sm primary" onclick="openRecurringPlan()">＋ Add</button></div>'+
      (plans.map(p=>'<div class="histrow"><span><b>'+esc(p.name)+'</b><br><span class="small muted">'+esc(p.kind)+' · '+esc(p.frequency)+' · next '+esc(p.nextDue)+' · '+money(p.amount)+'</span></span><span class="actions"><button class="btn sm" onclick="openRecurringPlan(\''+p.id+'\')">Edit</button><button class="btn sm" onclick="markRecurringPaid(\''+p.id+'\')">Mark paid</button><button class="btn sm danger" onclick="removeRecurringPlan(\''+p.id+'\')">Remove</button></span></div>').join('')||'<div class="empty">No separately managed recurring schedules yet. Existing transactions marked Regular bill continue to appear in the forecast.</div>')+'</section>'+
      '<section class="card" style="margin-top:14px"><div class="cardtitle"><h3>Upcoming obligations</h3><span class="pill">Next '+x.days+' days</span></div>'+
      (upcoming.map(p=>'<div class="histrow"><span>'+esc(p.name)+'<br><span class="small muted">'+esc(p.date)+'</span></span><b>'+money(p.amount)+'</b></div>').join('')||'<div class="empty">No scheduled obligations in this period.</div>')+'</section>'+
      '<section class="card" style="margin-top:14px"><div class="cardtitle"><h3>Money Wrapped</h3><select id="pfWrappedYearSelect" onchange="setWrappedYear(this.value)">'+Array.from({length:6},(_,i)=>{const y=Number(today.slice(0,4))-i;return '<option value="'+y+'"'+(y===year?' selected':'')+'>'+y+'</option>';}).join('')+'</select></div><div id="pfWrapped">'+wrapped+'</div></section>'+
      '<p class="small muted" style="margin-top:12px">Forecasts and budget suggestions are estimates based on saved records. They do not create transactions, move money or calculate statutory tax liability.</p>';
  };
  
})(typeof window!=='undefined'?window:globalThis);
