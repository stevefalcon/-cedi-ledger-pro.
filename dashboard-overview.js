/* Read-only, classification-led dashboard for Cedi Ledger Pro. */
(function(){
'use strict';
if(window.__cediDashboardV1)return;window.__cediDashboardV1=true;
const excluded=['Internal Transfer','Savings / investments','Loan received','Debt repayment','Loan receivable','Loan repayment received'];
const eh=s=>typeof esc==='function'?esc(String(s==null?'':s)):String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cash=n=>typeof money==='function'?money(Number(n||0)):'GH₵ '+Number(n||0).toFixed(2);
const sumRows=(a,f)=>Array.isArray(a)?a.reduce((n,x)=>n+Number(f(x)||0),0):0;
const card=(label,value,note,icon,click)=>'<button class="card report-stat-link" type="button" '+(click?'onclick="'+click+'"':'disabled')+'><span class="stathead"><span>'+eh(label)+'</span><span class="staticon">'+(icon||'•')+'</span></span><span class="statvalue">'+value+'</span><span class="statnote">'+eh(note||'')+'</span></button>';
const section=(title,sub,body)=>'<section class="card ux-dash-section"><div class="cardtitle"><div><h3>'+eh(title)+'</h3><div class="ux-subtitle">'+eh(sub||'')+'</div></div></div>'+body+'</section>';
const action=(label,target,cls)=>'<button class="'+(cls||'btn')+'" type="button" onclick="go(\''+target+'\')">'+eh(label)+'</button>';
function ensureStyles(){
 if(document.getElementById('cedi-dashboard-overview-style'))return;
 const style=document.createElement('style');style.id='cedi-dashboard-overview-style';
 style.textContent='.dashboard-month-nav{display:flex;align-items:center;gap:6px}.dashboard-month-nav select{min-height:42px;min-width:190px;max-width:calc(100vw - 150px);padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:inherit;font:inherit}.dashboard-month-nav button{min-width:42px;min-height:42px;font-size:18px}.dashboard-month-nav button:disabled{opacity:.4;cursor:not-allowed}@media(max-width:480px){.dashboard-month-nav select{min-width:0;flex:1}.dashboard-month-nav{width:100%}}.ux-page-guide{margin:10px 0 14px;border-left:4px solid var(--gold)}.ux-page-guide .cardtitle{margin:0 0 8px}.ux-page-guide .ux-subtitle{line-height:1.55;margin-bottom:8px}.ux-dash-section{margin-top:16px}.ux-dash-section>.cardtitle{margin:0 0 12px}.ux-dash-section .report-stat-link{display:block;width:100%;text-align:left;color:inherit;cursor:pointer;font:inherit;touch-action:manipulation}.ux-dash-section .report-stat-link:focus-visible{outline:3px solid #d6a72c;outline-offset:2px}.ux-dash-section .report-stat-link:disabled{opacity:1;cursor:default}';
 document.head.appendChild(style);
}
function dash(v){
 ensureStyles();
 window.__cediDashboardRoot=v;
 if(!v||typeof db!=='object'){if(v)v.innerHTML='<section class="card notice">Dashboard data is unavailable. Refresh the app.</section>';return;}
 const scope=typeof WS==='string'?WS:'all',showP=scope!=='business',showB=scope!=='personal';
 const currentMonth=typeof monthKey==='function'?monthKey():new Date().toISOString().slice(0,7);
 let savedMonth='';
 try{savedMonth=window.localStorage?String(window.localStorage.getItem('cedi-dashboard-reporting-month-v1')||''):'';}catch(e){}
 const initialMonth=/^\d{4}-(0[1-9]|1[0-2])$/.test(window.__cediDashboardSelectedMonth||'')?window.__cediDashboardSelectedMonth:/^\d{4}-(0[1-9]|1[0-2])$/.test(savedMonth)&&savedMonth<=currentMonth?savedMonth:currentMonth;
 const month=initialMonth;
 window.__cediDashboardSelectedMonth=month;
 // Workspace ownership is authoritative. Never hide a personal transaction merely
 // because its free-text description mentions palm fruit, coconut or other business terms.
 const ptx=(db.transactions||[]).filter(t=>typeof resolveTransactionWorkspace==='function'&&resolveTransactionWorkspace(t)==='personal'&&!isMomoLedgerTransaction(t));
 const eligible=t=>!String(t.economicEventType||'').includes('transfer')&&!t.isInternalTransfer&&!excluded.includes(String(t.category||''))&&!['Transfer','Investment transfer','Internal transfer'].includes(String(t.type||''));
 const pMonth=ptx.filter(t=>String(t.date||'').startsWith(month)&&eligible(t));
 const income=sumRows(pMonth.filter(t=>t.type==='Income'),t=>t.amount),expense=sumRows(pMonth.filter(t=>t.type==='Expense'),t=>t.amount),net=income-expense;
 const cats={};pMonth.filter(t=>t.type==='Expense').forEach(t=>{const k=String(t.category||'Needs review');cats[k]=(cats[k]||0)+Number(t.amount||0);});
 const topCats=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,4);
 const pAccounts=(db.accounts||[]).filter(a=>typeof wsOf==='function'&&wsOf(a)==='personal'&&!/mtn|momo/i.test(String(a.name||'')));
 const balances=pAccounts.map(a=>({a,value:typeof balance==='function'?balance(a):null})).filter(x=>x.value!==null&&Number.isFinite(Number(x.value)));
 const pBalance=sumRows(balances,x=>x.value),unknown=pAccounts.length-balances.length;
 const pDue=sumRows((db.debts||[]).filter(x=>x.direction==='Owed to me'),x=>x.balance),pOwed=sumRows((db.debts||[]).filter(x=>x.direction==='I owe'),x=>x.balance);
 const portfolios=db.savings||[];
 const invValue=sumRows(portfolios,p=>typeof portfolioBalance==='function'?portfolioBalance(p):Number(p.marketValue??p.amount??0));
 const invBasis=sumRows(portfolios,p=>typeof portfolioCostBasis==='function'?portfolioCostBasis(p):Number(p.amount||0)),invGain=invValue-invBasis;
 const palm=showB&&typeof businessMetrics==='function'?businessMetrics('palm'):null,coconut=showB&&typeof businessMetrics==='function'?businessMetrics('coconut'):null;
 const bRevenue=(palm?palm.revenue:0)+(coconut?coconut.revenue:0),bDue=(palm?palm.receivables:0)+(coconut?coconut.receivables:0);
 const businessPeriod=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString('en-GH',{month:'long',year:'numeric'});
 const businessRows=[];
 const addBusinessRows=(workspace,kind,rows,label,amountField,detailFn)=>{
  (Array.isArray(rows)?rows:[]).forEach((row,index)=>{
   const date=String(row.date||row.transactionDate||row.createdAt||'');
   if(!date.startsWith(month))return;
   const amount=Number(row[amountField]||0);
   businessRows.push({workspace,kind,label,date,description:String(row.description||row.customer||row.supplier||row.name||label),amount:Number.isFinite(amount)?amount:0,paid:Number(row.paid||0),detail:detailFn?detailFn(row):'',id:String(row.id||workspace+'-'+kind+'-'+index)});
  });
 };
 const pb=(db.business||{}).palm||{},cb=(db.business||{}).coconut||{};
 addBusinessRows('Palm oil','Purchase',pb.purchases,'Fruit purchase','total',x=>String(x.quantity??'')+' baskets');
 addBusinessRows('Palm oil','Production',pb.production,'Production batch','amount',x=>[x.litres?x.litres+' litres':'',x.baskets?x.baskets+' baskets':''].filter(Boolean).join(' · '));
 addBusinessRows('Palm oil','Sale',pb.sales,'Oil sale','total',x=>[x.quantity?x.quantity+' gallons':'',x.paid!=null?'Paid '+cash(x.paid):''].filter(Boolean).join(' · '));
 addBusinessRows('Palm oil','Cost',pb.costs,'Operating cost','amount',x=>x.notes||'');
 addBusinessRows('Coconut','Harvest',cb.harvests,'Harvest','amount',x=>[x.quantity?x.quantity+' nuts':'',x.spoiled?x.spoiled+' spoiled':''].filter(Boolean).join(' · '));
 addBusinessRows('Coconut','Sale',cb.sales,'Coconut sale','total',x=>[x.quantity?x.quantity+' nuts':'',x.paid!=null?'Paid '+cash(x.paid):''].filter(Boolean).join(' · '));
 addBusinessRows('Coconut','Cost',cb.costs,'Operating cost','amount',x=>x.notes||'');
 businessRows.sort((a,b)=>b.date.localeCompare(a.date));
 const businessSales=businessRows.filter(x=>x.kind==='Sale').reduce((n,x)=>n+x.amount,0);
 const businessReceipts=businessRows.filter(x=>x.kind==='Sale').reduce((n,x)=>n+x.paid,0);
 const businessCosts=businessRows.filter(x=>['Purchase','Cost'].includes(x.kind)).reduce((n,x)=>n+x.amount,0);
 const businessRecordHtml=businessRows.length?'<div class="tablewrap"><table><thead><tr><th>Date</th><th>Business</th><th>Record</th><th>Type</th><th>Amount</th></tr></thead><tbody>'+businessRows.map(x=>'<tr><td>'+eh(x.date)+'</td><td>'+eh(x.workspace)+'</td><td>'+eh(x.description)+(x.detail?' · '+eh(x.detail):'')+'</td><td>'+eh(x.kind)+'</td><td class="amount">'+(x.amount?cash(x.amount):'—')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No palm oil or coconut business records were found for '+eh(businessPeriod)+'. Choose another month or add a business record.</div>';
 const payables=showB&&typeof supplierPayables==='function'?sumRows(supplierPayables(),x=>x.balance):0;
 const alerts=[];
 if(showP&&pDue>0)alerts.push(['Personal loans to collect',cash(pDue),'debts']);
 if(showP&&pOwed>0)alerts.push(['Personal debts to repay',cash(pOwed),'debts']);
 if(showB&&bDue>0)alerts.push(['Business customer balances',cash(bDue),'customers']);
 if(showB&&payables>0)alerts.push(['Supplier balances / payables',cash(payables),'palm']);
 const period=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).toLocaleDateString('en-GH',{month:'long',year:'numeric'});
 const optionDate=new Date(Number(currentMonth.slice(0,4)),Number(currentMonth.slice(5,7))-1,1);
 const businessCollections=['palm','coconut'].flatMap(k=>Object.values((db.business||{})[k]||{}).filter(Array.isArray).flat());
 const allRecordedDates=[...ptx,...businessCollections].map(t=>String(t.date||t.transactionDate||t.createdAt||'').slice(0,7)).filter(x=>/^\\d{4}-(0[1-9]|1[0-2])$/.test(x)).sort();
 const oldestRecorded=allRecordedDates[0]||'';
 const tenYearsAgo=new Date(optionDate.getFullYear()-10,optionDate.getMonth(),1);
 const oldestDate=oldestRecorded?new Date(Number(oldestRecorded.slice(0,4)),Number(oldestRecorded.slice(5,7))-1,1):tenYearsAgo;
 const startDate=oldestDate<tenYearsAgo?oldestDate:tenYearsAgo;
 const monthOptions=[];
 for(let cursor=new Date(optionDate);cursor>=startDate;cursor.setMonth(cursor.getMonth()-1)){
  const key=cursor.getFullYear()+'-'+String(cursor.getMonth()+1).padStart(2,'0');
  const label=cursor.toLocaleDateString('en-GH',{month:'long',year:'numeric'});
  monthOptions.push('<option value="'+key+'"'+(key===month?' selected':'')+'>'+label+'</option>');
 }
 const previousDate=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-2,1);
 const nextDate=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),1);
 const previousMonth=previousDate.getFullYear()+'-'+String(previousDate.getMonth()+1).padStart(2,'0');
 const nextMonth=nextDate.getFullYear()+'-'+String(nextDate.getMonth()+1).padStart(2,'0');
 const monthControl='<label class="small" for="personalReportingMonth">Reporting month</label><div class="dashboard-month-nav"><button type="button" class="btn sm" aria-label="Previous month" onclick="setDashboardReportingMonth(\''+previousMonth+'\')">‹</button><select id="personalReportingMonth" onchange="setDashboardReportingMonth(this.value)" aria-label="Select dashboard reporting month">'+monthOptions.join('')+'</select><button type="button" class="btn sm" aria-label="Next month" '+(nextMonth>currentMonth?'disabled':'')+' onclick="setDashboardReportingMonth(\''+nextMonth+'\')">›</button></div>';
 const scopeButtons=['all','personal','business'].map(x=>'<button class="btn '+(scope===x?'primary':'')+'" type="button" aria-pressed="'+(scope===x)+'" onclick="setWS(\''+x+'\')">'+(x==='all'?'Combined':x==='personal'?'Personal':'Business')+'</button>').join('');
 let html='<div class="pagehead"><div><h2>Financial overview</h2><div class="muted">A clear summary of your records, grouped by their correct financial purpose.</div></div><div class="actions">'+scopeButtons+'</div></div><div class="notice small">Reporting period: <b>'+eh(period)+'</b> for personal and business activity. Investment values show latest saved valuations. MTN MoMo stays in its own register and is not included below.<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px">'+monthControl+'</div></div>';
 if(showP){
  const topHtml=topCats.length?'<div class="ux-category-list">'+topCats.map(x=>'<div class="ux-category"><b>'+eh(x[0])+'</b><div class="ux-flow"><span>'+cash(x[1])+'</span><small>'+(expense>0?Math.round(x[1]/expense*100):0)+'% of spending</small></div></div>').join('')+'</div>':'<div class="empty">No personal expenses recorded for this month.</div>';
  const monthRecords=pMonth.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const monthRecordsHtml=monthRecords.length?'<div class="tablewrap"><table><thead><tr><th>Date</th><th>Record</th><th>Category</th><th>Type</th><th>Amount</th></tr></thead><tbody>'+monthRecords.map(t=>'<tr><td>'+eh(t.date||'—')+'</td><td>'+eh(t.description||'—')+'</td><td>'+eh(t.category||'Uncategorised')+'</td><td><span class="pill '+(t.type==='Income'?'good':'warn')+'">'+eh(t.type||'—')+'</span></td><td class="amount '+(t.type==='Income'?'positive':'negative')+'">'+(t.type==='Income'?'+':'−')+cash(t.amount)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No personal income or expense records were found for '+eh(period)+'. Choose another month or add a record.</div>';
  const loanHtml='<div class="detail-row"><span>Owed to you</span><b>'+cash(pDue)+'</b></div><div class="detail-row"><span>You owe</span><b>'+cash(pOwed)+'</b></div><button class="btn" onclick="go(\'debts\')">Open loans & debts ›</button>';
  html+='<section class="ux-dash-section"><div class="cardtitle"><div><h3>Personal finance</h3><div class="ux-subtitle">Genuine personal income and spending only · '+eh(period)+'</div></div><button class="btn sm" onclick="openTxQuickFilter(\'personal\',\''+month+'\')">View records</button></div><div class="grid stats">'+
   card('Personal income',cash(income),'Income records this month','↗',"openTxTypeFilter('Income','"+month+"')")+
   card('Personal expenses',cash(expense),'Expense records this month','↘',"openTxTypeFilter('Expense','"+month+"')")+
   card('Net personal cash flow',cash(net),net>=0?'Income less expenses':'Expenses exceed income','∑',"go('reports')")+
   card('Other personal accounts',cash(pBalance),unknown?unknown+' account balance(s) need review':'MTN MoMo is reported separately','▣',"go('accounts')")+
   '</div><div class="grid two" style="margin-top:12px">'+section('Spending by category','Personal expenses this month',topHtml)+section('Personal loans & debts','Separate from ordinary income and expenses',loanHtml)+'</div>'+section('Records for '+period,'All saved personal income and expenses in the selected month',monthRecordsHtml)+'<div class="actions" style="margin-top:12px"><button class="btn primary" onclick="openTxQuickFilter(\'personal\',\''+month+'\')">View selected-month records ›</button>'+action('Open budgets','budgets')+action('Savings & investments','savings')+'</div></section>';
  html+='<section class="ux-dash-section">'+section('Savings & investments','IC Wealth and Databank · portfolio values, not wallet cash','<div class="grid three">'+card('Portfolio value',cash(invValue),'Latest saved market values','◈',"go('savings')")+card('Net principal',cash(invBasis),'Contributions less withdrawals','↗',"go('savings')")+card('Gain / loss',cash(invGain),invGain>=0?'Above recorded principal':'Below recorded principal',invGain>=0?'＋':'−',"go('savings')")+'</div><div class="ux-subtitle">These are investment records, not MTN MoMo transfers or personal spending. No Susu account is assumed.</div><button class="btn" onclick="go(\'savings\')">View IC Wealth & Databank ›</button>')+'</section>';
 }
 if(showB){
  const palmBody=palm?'<div class="detail-row"><span>Sales revenue · all dates</span><b>'+cash(palm.revenue)+'</b></div><div class="detail-row"><span>Customer balances</span><b>'+cash(palm.receivables)+'</b></div><div class="detail-row"><span>Stock</span><b>'+eh(palm.inventoryLabel)+'</b></div><div class="ux-subtitle">'+eh(palm.quality)+'</div><button class="btn" onclick="go(\'palm\')">Open palm oil records ›</button>':'<div class="empty">Palm oil summary unavailable.</div>';
  const coconutBody=coconut?'<div class="detail-row"><span>Sales revenue · all dates</span><b>'+cash(coconut.revenue)+'</b></div><div class="detail-row"><span>Customer balances</span><b>'+cash(coconut.receivables)+'</b></div><div class="detail-row"><span>Stock estimate</span><b>'+eh(coconut.inventoryLabel)+'</b></div><div class="ux-subtitle">'+eh(coconut.quality)+'</div><button class="btn" onclick="go(\'coconut\')">Open coconut records ›</button>':'<div class="empty">Coconut summary unavailable.</div>';
  html+='<section class="ux-dash-section"><div class="cardtitle"><div><h3>Business performance</h3><div class="ux-subtitle">Palm oil and coconut activity · '+eh(period)+'</div></div><button class="btn sm" onclick="go(\'reports\')">Business reports</button></div><div class="grid stats">'+
   card('Business sales',cash(businessSales),'Sales recorded in '+period,'▤',"go('reports')")+card('Recorded business costs',cash(businessCosts),'Purchases and operating costs in '+period,'↘',"go('reports')")+card('Business receipts',cash(businessReceipts),'Payments recorded against sales in '+period,'↗',"go('customers')")+card('Customer balances',cash(bDue),'Current outstanding balances · all dates','◷',"go('customers')")+
   '</div><div class="grid two" style="margin-top:12px">'+section('Palm oil business','Stock and lifetime reconciliation',palmBody)+section('Coconut business','Stock and lifetime reconciliation',coconutBody)+'</div>'+section('Business records for '+period,'Palm oil and coconut records dated in the selected month',businessRecordHtml)+'<div class="actions" style="margin-top:12px">'+action('Palm oil records','palm','btn primary')+action('Coconut records','coconut')+action('Customer balances','customers')+action('Business reports','reports')+'</div><div class="notice small" style="margin-top:12px">Business sales and costs stay in Business Records. They are not added to Personal Income or Personal Expenses. Supplier advances are not treated as purchase costs until allocated.</div></section>';
 }
 if(alerts.length)html+=section('Needs attention','Outstanding balances worth reviewing',alerts.map(x=>'<button class="histrow" type="button" style="width:100%;border:0;background:transparent;text-align:left" onclick="go(\''+x[2]+'\')"><span>'+eh(x[0])+'</span><b>'+x[1]+' ›</b></button>').join(''));
 html+='<section class="card"><div class="cardtitle"><h3>Quick actions</h3><span class="ux-subtitle">Go straight to the task you need</span></div><div class="actions">'+action('Open transactions','transactions','btn primary')+action('Import statement','import')+action('MTN MoMo activity','momo')+action('Reports & summaries','reports')+action('Settings & backup','settings')+'</div></section>';
 v.innerHTML=html;
}
window.setDashboardReportingMonth=function(value){
 const selected=String(value||'').trim();
 const match=selected.match(/^(\d{4})-(\d{2})$/);
 if(!match||Number(match[2])<1||Number(match[2])>12)return false;
 const current=typeof monthKey==='function'?monthKey():new Date().toISOString().slice(0,7);
 if(selected>current)return false;
 window.__cediDashboardSelectedMonth=selected;
 try{if(window.localStorage)window.localStorage.setItem('cedi-dashboard-reporting-month-v1',selected);}catch(e){}
 if(window.__cediDashboardRoot)dash(window.__cediDashboardRoot);
 if(window.CediDashboardCharts&&typeof window.CediDashboardCharts.refresh==='function')window.CediDashboardCharts.refresh();
 return true;
};
window.dash=dash;
  const PAGE_GUIDES={
    accounts:{title:'One wallet only',text:'MTN MoMo is your only wallet. Palm oil and coconut are business ledgers, not bank or wallet accounts. IC Wealth and Databank are shown under Savings & Investments.',links:[['MTN MoMo activity','momo'],['Savings & investments','savings']]},
    budgets:{title:'Personal budgets only',text:'Budgets measure personal spending limits. Palm fruit, palm oil, coconut purchases, production costs and business sales belong in Business Records and must not reduce your personal budget.',links:[['Personal transactions','transactions'],['Business records','palm']]},
    debts:{title:'Keep debt balances separate',text:'Use this page for money you owe and money owed to you. A customer buying palm oil or coconuts on credit belongs in the Business customer book. A MoMo loan movement may be linked to a genuine loan without duplicating the wallet transaction.',links:[['Customer balances','customers'],['MTN MoMo activity','momo']]},
    savings:{title:'IC Wealth and Databank',text:'Record contributions, withdrawals, investment returns, holdings and valuations here. These are savings and investment records, not ordinary personal income, expenses or a second wallet.',links:[['Investment records','savings'],['Financial reports','reports']]},
    collections:{title:'Side projects are separate',text:'Track collections and genuine side-hustle projects here. Do not combine palm oil or coconut business revenue with side-hustle totals or personal income.',links:[['Personal transactions','transactions'],['Business records','palm']]},
    customers:{title:'Business customer balances',text:'Customer credit from palm oil and coconut sales is business receivables. A repayment reduces the customer balance; it is not a new sale or personal income.',links:[['Palm oil records','palm'],['Coconut records','coconut']]},
    stock:{title:'Business stock and inventory',text:'Keep quantities, purchases, production and stock adjustments consistent with the Palm Oil or Coconut business records. Do not treat stock value as cash in your MTN MoMo wallet.',links:[['Palm oil records','palm'],['Coconut records','coconut']]},
    workspaces:{title:'Two financial workspaces, one wallet',text:'Personal records and Business Records stay separate. The only wallet is MTN MoMo. Palm oil and coconut activity is recorded in business ledgers, not a business wallet.',links:[['Personal records','transactions'],['Business records','palm'],['MTN MoMo','momo']]},
    settings:{title:'Protect your financial records',text:'Back up your records before changing devices or clearing data. Clear only the intended category or workspace. Clearing records is permanent and should not be used to fix a classification or import warning.',links:[['Import statements','import']]}
  };
  function addPageGuide(v,key){
    const guide=PAGE_GUIDES[key];if(!guide||!v||v.querySelector('[data-ux-guide="'+key+'"]'))return;
    const head=v.querySelector('.pagehead');if(!head)return;
    const node=document.createElement('section');node.className='card ux-page-guide';node.dataset.uxGuide=key;
    node.innerHTML='<div class="cardtitle"><div><h3>'+eh(guide.title)+'</h3><div class="ux-subtitle">'+eh(guide.text)+'</div></div></div><div class="actions">'+guide.links.map(x=>'<button type="button" class="btn sm" data-go="'+eh(x[1])+'">'+eh(x[0])+' ›</button>').join('')+'</div>';
    node.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{if(typeof window.go==='function')window.go(b.dataset.go);}));
    head.insertAdjacentElement('afterend',node);
  }
  function wrapGuidance(name,key){
    const base=window[name];if(typeof base!=='function'||base.__uxGuided)return;
    const wrapped=function(v){const out=base.apply(this,arguments);addPageGuide(v,key);return out;};
    wrapped.__uxGuided=true;window[name]=wrapped;
  }
  ['accounts','budgets','debts','savings','collections','customers','stock','workspaces','settings'].forEach(name=>wrapGuidance(name,name));
  const baseReports=window.reports;
  if(typeof baseReports==='function'){
    window.reports=function(v){
      baseReports(v);
      if(!v||v.querySelector('#classification-guide'))return;
      const head=v.querySelector('.pagehead');
      if(!head)return;
      const guide=document.createElement('section');
      guide.id='classification-guide';
      guide.className='card';
      guide.innerHTML='<div class="cardtitle"><div><h3>How to read these reports</h3><div class="ux-subtitle">Each figure belongs to its correct financial register.</div></div></div>'+
        '<div class="ux-category-list">'+
        '<article class="ux-category"><b>Personal finance</b><small>Genuine personal income and spending only. Business sales and costs are excluded.</small></article>'+
        '<article class="ux-category"><b>Business records</b><small>Palm oil and coconut sales, purchases, production, stock, customer balances and operating costs.</small></article>'+
        '<article class="ux-category"><b>Savings & investments</b><small>IC Wealth and Databank contributions, holdings and valuations. Not ordinary cash income.</small></article>'+
        '<article class="ux-category"><b>MTN MoMo</b><small>One wallet and one register. Counterparty and category summaries are analysis only.</small></article>'+
        '<article class="ux-category"><b>Loans & debts</b><small>Outstanding amounts and repayments are tracked separately from ordinary income and expenses.</small></article>'+
        '<article class="ux-category"><b>Forex</b><small>A transaction context or counterparty label, not a separate wallet or business ledger.</small></article>'+
        '</div><p class="ux-net-note">Reconciliation warnings identify differences in source statements or saved records. The app must preserve original amounts and never invent balancing transactions.</p>';
      head.insertAdjacentElement('afterend',guide);
    };
  }
})();
