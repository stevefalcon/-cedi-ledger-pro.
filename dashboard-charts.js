/* Cedi Ledger Pro dashboard charts v1.
   Read-only visual summaries. Charts are derived from saved ledger records and never post,
   rewrite, merge or duplicate transactions. */
(function(root){
  'use strict';
  const arr=x=>Array.isArray(x)?x:[];
  const num=x=>Number.isFinite(Number(x))?Number(x):0;
  const round=x=>Math.round((num(x)+Number.EPSILON)*100)/100;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const EXCLUDED=new Set(['Internal Transfer','Savings / investments','Cash deposit','Cash withdrawal','Loan received','Debt repayment','Loan receivable','Loan repayment received']);
  const COLORS=['#16845b','#d17a42','#3979a8','#b58a24','#8a69ad','#4c9b9b'];
  function validMonth(m){return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''));}
  function shiftMonth(month,delta){
    const d=new Date(String(month).slice(0,7)+'-01T12:00:00Z');
    d.setUTCMonth(d.getUTCMonth()+Number(delta||0));
    return d.toISOString().slice(0,7);
  }
  function monthKeys(month,count){
    if(!validMonth(month))return [];
    return Array.from({length:count},(_,i)=>shiftMonth(month,i-count+1));
  }
  function sumRows(rows){return round(arr(rows).reduce((n,x)=>n+num(x.amount??x.total),0));}
  function isTransfer(t){
    return !!t&&(t.isInternalTransfer===true||String(t.economicEventType||'').toLowerCase().includes('transfer')||['transfer','investment transfer','internal transfer'].includes(String(t.type||'').trim().toLowerCase())||['transfer','investment transfer','internal transfer'].includes(String(t.category||'').trim().toLowerCase()));
  }
  function personalMonthly(transactions,month,count){
    const months=monthKeys(month,count);
    return months.map(key=>{
      const rows=arr(transactions).filter(t=>String(t.date||'').slice(0,7)===key&&!isTransfer(t)&&!EXCLUDED.has(String(t.category||'')));
      return {month:key,income:sumRows(rows.filter(t=>t.type==='Income')),expenses:sumRows(rows.filter(t=>t.type==='Expense'))};
    });
  }
  function personalCategories(transactions,month){
    const totals={};
    arr(transactions).filter(t=>String(t.date||'').slice(0,7)===month&&t.type==='Expense'&&!isTransfer(t)&&!EXCLUDED.has(String(t.category||''))).forEach(t=>{
      const key=String(t.category||'Uncategorised').trim()||'Uncategorised';
      totals[key]=round((totals[key]||0)+num(t.amount));
    });
    return Object.keys(totals).map(category=>({category,total:totals[category]})).sort((a,b)=>b.total-a.total);
  }
  function businessMonthly(business,month,count){
    const months=monthKeys(month,count),b=business||{};
    const ledger=(key)=>b[key]||{};
    return months.map(key=>{
      const within=x=>String(x.date||'').slice(0,7)===key;
      const palm=ledger('palm'),coconut=ledger('coconut');
      return {month:key,
        palmSales:sumRows(arr(palm.sales).filter(within)),
        palmOperatingCosts:sumRows(arr(palm.costs).filter(within)),
        palmFruitPurchases:sumRows(arr(palm.purchases).filter(within)),
        coconutSales:sumRows(arr(coconut.sales).filter(within)),
        coconutOperatingCosts:sumRows(arr(coconut.costs).filter(within))};
    });
  }
  function momoMonthly(transactions,month,count){
    return monthKeys(month,count).map(key=>{
      const rows=arr(transactions).filter(t=>String(t.date||'').slice(0,7)===key);
      return {month:key,incoming:sumRows(rows.filter(t=>t.type==='Income')),outgoing:sumRows(rows.filter(t=>t.type==='Expense'))};
    });
  }
  function portfolioMix(portfolios){
    return arr(portfolios).map(x=>{
      const label=[x&&x.name,x&&x.provider,x&&x.platform,x&&x.type,x&&x.category].filter(Boolean).join(' ').toLowerCase();
      const investment=/ic wealth|ic securities|ics3|tradelive|liquidity fund|databank|mfund|equities|shares|stock|investment portfolio|investment account/.test(label)||(Array.isArray(x&&x.holdings)&&x.holdings.length>0)||!!(x&&x.holdingsAsOf)||!!(x&&x.snapshotDate);
      const value=typeof root.portfolioBalance==='function'?num(root.portfolioBalance(x)):num(x&& (x.balance??x.currentValue??x.value));
      return {category:(investment?'Investment · ':'Savings · ')+String(x&& (x.name||x.provider)||'Portfolio'),total:round(value),investment};
    }).filter(x=>x.total>0);
  }
  root.CediDashboardChartsCore={monthKeys,personalMonthly,personalCategories,businessMonthly,momoMonthly,portfolioMix};
  function money(n){return typeof root.money==='function'?root.money(n):'GH₵ '+num(n).toFixed(2);}
  function selectedMonth(){
    const dashboardMonth=String(root.__cediDashboardSelectedMonth||'');
    if(validMonth(dashboardMonth))return dashboardMonth;
    const p=root.PocketLedgerCore&&root.PocketLedgerCore.periodState?root.PocketLedgerCore.periodState():null;
    if(p&&typeof p.selected==='function'&&validMonth(p.selected()))return p.selected();
    if(typeof root.monthKey==='function'&&validMonth(root.monthKey()))return root.monthKey();
    return String(root.today||new Date().toISOString().slice(0,10)).slice(0,7);
  }
  function personalRows(){
    const tx=arr(root.db&&root.db.transactions);
    return tx.filter(t=>{
      const momo=typeof root.isMomoLedgerTransaction==='function'?root.isMomoLedgerTransaction(t):
        (String(t.sourceEngine||'').toLowerCase()==='mtn momo'||arr(root.db.accounts).some(a=>a.id===t.account&&/mtn|momo/i.test(a.name||'')));
      const ws=typeof root.resolveTransactionWorkspace==='function'?root.resolveTransactionWorkspace(t):String(t.ws||'');
      return !momo&&ws==='personal'&&!isTransfer(t)&&!EXCLUDED.has(String(t.category||''));
    });
  }
  function monthLabel(key){return new Date(key+'-02T12:00:00').toLocaleDateString('en-GH',{month:'short'});}
  function bars(rows,series){
    const max=Math.max(1,...rows.flatMap(r=>series.map(s=>num(r[s.key]))));
    return '<div class="clp-chart-bars" role="img" aria-label="'+esc(series.map(s=>s.label).join(' and '))+' by month">'+rows.map(r=>
      '<div class="clp-chart-month"><div class="clp-chart-columns">'+series.map(s=>{
        const value=num(r[s.key]),height=value>0?Math.max(2,Math.round(value/max*100)):0;
        return '<span class="clp-chart-bar" style="height:'+height+'%;background:'+s.color+'" title="'+esc(s.label)+': '+esc(money(value))+'"></span>';
      }).join('')+'</div><b>'+esc(monthLabel(r.month))+'</b></div>').join('')+'</div>'+
      '<div class="clp-chart-legend">'+series.map(s=>'<span><i style="background:'+s.color+'"></i>'+esc(s.label)+'</span>').join('')+'</div>';
  }
  function categoryDonut(rows){
    const total=rows.reduce((n,x)=>n+num(x.total),0);
    if(!rows.length||total<=0)return '<p class="clp-chart-empty">No everyday personal expenses recorded for this month.</p>';
    const shown=rows.slice(0,5),other=rows.slice(5).reduce((n,x)=>n+num(x.total),0);
    if(other>0)shown.push({category:'Other categories',total:round(other)});
    let cursor=0;
    const stops=shown.map((x,i)=>{const start=cursor;cursor+=num(x.total)/total*100;return COLORS[i%COLORS.length]+' '+start.toFixed(2)+'% '+cursor.toFixed(2)+'%';});
    return '<div class="clp-donut-layout"><div class="clp-donut" role="img" aria-label="Expense category breakdown" style="background:conic-gradient('+stops.join(',')+')"><span><b>'+esc(money(total))+'</b><small>Total expenses</small></span></div><div class="clp-donut-legend">'+shown.map((x,i)=>'<div><i style="background:'+COLORS[i%COLORS.length]+'"></i><span>'+esc(x.category)+'</span><b>'+esc(money(x.total))+'</b></div>').join('')+'</div></div>';
  }
  function card(title,subtitle,content,id){
    return '<section class="clp-chart-card" id="'+id+'"><div class="clp-chart-head"><div><h3>'+title+'</h3><p>'+subtitle+'</p></div></div>'+content+'</section>';
  }
  function personalPanel(month){
    const tx=personalRows(),categories=personalCategories(tx,month),trend=personalMonthly(tx,month,6);
    const portfolios=portfolioMix(root.db&&root.db.savings);
    return '<div class="clp-chart-grid">'+
      card('Personal expense mix','Selected month · personal expenses only',categoryDonut(categories),'clpPersonalCategoryChart')+
      card('Personal cash-flow comparison','Six months · ordinary personal income and expenses',bars(trend,[{key:'income',label:'Income',color:COLORS[0]},{key:'expenses',label:'Expenses',color:COLORS[1]}]),'clpPersonalFlowChart')+
      '</div>'+(portfolios.length?card('Current savings and investment positions','Current recorded portfolio values · not investment returns',categoryDonut(portfolios),'clpPortfolioMixChart'):'')+
      '<p class="clp-chart-foot">MTN MoMo wallet movements, transfers and loan principal are excluded from personal income and expense charts. Savings and investment balances are displayed separately from cash flow.</p>';
  }
  function businessPanel(month){
    const rows=businessMonthly(root.db&&root.db.business,month,6);
    const palm=bars(rows,[{key:'palmSales',label:'Sales',color:COLORS[0]},{key:'palmOperatingCosts',label:'Operating costs',color:COLORS[1]}]);
    const coconut=bars(rows,[{key:'coconutSales',label:'Sales',color:COLORS[0]},{key:'coconutOperatingCosts',label:'Operating costs',color:COLORS[1]}]);
    const purchases=round(rows.reduce((n,x)=>n+x.palmFruitPurchases,0));
    return '<div class="clp-chart-grid">'+
      card('Palm Oil · sales and operating costs','Six months · palm fruit purchases shown separately',palm,'clpPalmChart')+
      card('Coconut · sales and operating costs','Six months · own-farm coconut ledger',coconut,'clpCoconutChart')+
      '</div><p class="clp-chart-foot">Recorded palm fruit purchases for the same six-month period: <b>'+esc(money(purchases))+'</b>. Purchases are shown separately from operating costs because they may form stock/inventory; these charts do not calculate profit or cash collected.</p>';
  }
  function momoPanel(month){
    const accounts=arr(root.db&&root.db.accounts).filter(a=>/mtn|momo/i.test(String(a.name||'')));
    const ids=new Set(accounts.map(a=>a.id));
    const tx=arr(root.db&&root.db.transactions).filter(t=>ids.has(t.account)||String(t.sourceEngine||'').trim().toLowerCase()==='mtn momo');
    if(!tx.length)return '<section class="clp-chart-card"><h3>MTN MoMo activity chart</h3><p class="clp-chart-empty">No MTN MoMo transactions are available to chart.</p></section>';
    const rows=momoMonthly(tx,month,6);
    return card('MTN MoMo · incoming and outgoing','Six months · the single MTN MoMo wallet register',bars(rows,[{key:'incoming',label:'Money received',color:COLORS[0]},{key:'outgoing',label:'Money sent',color:COLORS[1]}]),'clpMomoChart')+
      '<p class="clp-chart-foot">This chart describes wallet movement, not business profit or personal income. MoMo records remain in the MoMo register.</p>';
  }
  function append(){
    const view=document.getElementById('view'),title=(document.getElementById('topTitle')?.textContent||'').trim();
    if(!view||!root.db)return;
    if(title==='Dashboard'){
      const month=selectedMonth(),ws=String(root.WS||'all');
      const existing=document.getElementById('clpDashboardCharts');
      // The view has a MutationObserver. Keep the existing chart when its inputs
      // are unchanged, otherwise the observer would repeatedly rebuild its own node.
      if(existing&&existing.dataset&&existing.dataset.reportMonth===month&&existing.dataset.reportWorkspace===ws)return;
      if(existing)existing.remove();
      let html='<section id="clpDashboardCharts" class="clp-chart-section" data-report-month="'+esc(month)+'" data-report-workspace="'+esc(ws)+'"><div class="clp-chart-section-head"><div><h2>Visual financial summaries</h2><p>Charts update from saved records and follow the selected reporting month.</p></div></div>';
      if(ws==='personal')html+=personalPanel(month);
      else if(ws==='business')html+=businessPanel(month);
      else html+='<h3 class="clp-chart-subhead">Personal finances</h3>'+personalPanel(month)+'<h3 class="clp-chart-subhead">Business records</h3>'+businessPanel(month);
      html+='</section>';view.insertAdjacentHTML('beforeend',html);
    }else if(/MoMo ledgers/i.test(title)&&!document.getElementById('clpMomoChartSection')){
      view.insertAdjacentHTML('beforeend','<section id="clpMomoChartSection" class="clp-chart-section">'+momoPanel(selectedMonth())+'</section>');
    }
  }
  const oldDash=root.dash;
  if(typeof oldDash==='function')root.dash=function(v){oldDash(v);append();};
  if(typeof document!=='undefined'&&'MutationObserver' in root){
    const view=document.getElementById('view');
    if(view)new MutationObserver(()=>append()).observe(view,{childList:true});
  }
  root.CediDashboardCharts={refresh:append};
  const style=document.createElement('style');
  style.id='clp-dashboard-chart-styles';
  style.textContent='.clp-chart-section{margin:18px 0 8px}.clp-chart-section-head{margin:0 0 12px}.clp-chart-section-head h2{font-size:17px;margin:0}.clp-chart-section-head p,.clp-chart-head p{font-size:11px;color:#78877e;margin:3px 0 0}.clp-chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:10px 0}.clp-chart-card{background:#fff;border:1px solid #e3ebe5;border-radius:16px;padding:15px;min-width:0;box-shadow:0 3px 10px #152a1d08}.clp-chart-head h3,.clp-chart-card h3{font-size:14px;margin:0;color:#20362b}.clp-chart-bars{height:150px;display:flex;align-items:stretch;justify-content:space-around;gap:8px;padding:12px 4px 0;border-bottom:1px solid #e8eee9}.clp-chart-month{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px}.clp-chart-columns{height:115px;width:100%;display:flex;align-items:flex-end;justify-content:center;gap:4px}.clp-chart-bar{display:block;width:min(27px,38%);min-height:0;border-radius:5px 5px 0 0;opacity:.9}.clp-chart-month>b{font-size:10px;color:#748278}.clp-chart-legend{display:flex;gap:12px;flex-wrap:wrap;margin-top:10px}.clp-chart-legend span{font-size:10px;color:#66766c;display:flex;align-items:center;gap:5px}.clp-chart-legend i,.clp-donut-legend i{display:inline-block;width:9px;height:9px;border-radius:3px;flex:none}.clp-donut-layout{display:flex;align-items:center;gap:16px;min-height:150px}.clp-donut{width:142px;height:142px;border-radius:50%;display:grid;place-items:center;flex:none}.clp-donut>span{width:91px;height:91px;background:#fff;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:5px}.clp-donut>span b{font-size:12px;overflow-wrap:anywhere}.clp-donut>span small{font-size:9px;color:#829087}.clp-donut-legend{display:grid;gap:8px;min-width:0;flex:1}.clp-donut-legend>div{display:grid;grid-template-columns:10px minmax(0,1fr) auto;gap:6px;align-items:center;font-size:10px}.clp-donut-legend span{overflow-wrap:anywhere;color:#66766c}.clp-donut-legend b{font-size:10px;white-space:nowrap}.clp-chart-foot{font-size:10px;line-height:1.5;color:#78877e;margin:8px 2px 14px}.clp-chart-subhead{font-size:13px;margin:16px 2px 8px;color:#315a46}.clp-chart-empty{font-size:11px;color:#829087;padding:16px 2px}.clp-chart-section #clpMomoChart{margin:0}@media(max-width:700px){.clp-chart-grid{grid-template-columns:1fr;gap:9px}.clp-chart-card{padding:12px}.clp-donut-layout{gap:12px}.clp-donut{width:118px;height:118px}.clp-donut>span{width:76px;height:76px}.clp-donut>span b{font-size:10px}.clp-chart-bars{height:135px}.clp-chart-columns{height:100px}}';
  document.head.appendChild(style);
})(typeof window!=='undefined'?window:globalThis);
