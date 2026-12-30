/* Cedi Ledger Pro business intelligence: period P&L, configurable tax reserve and Gemini monthly review.
   Additive reporting only. Does not post, rewrite or combine ledger transactions. */
(function(root){
  'use strict';
  const arr=x=>Array.isArray(x)?x:[];
  const num=x=>Number.isFinite(Number(x))?Number(x):0;
  const round=x=>Math.round((num(x)+Number.EPSILON)*100)/100;
  const sum=(xs,fn)=>arr(xs).reduce((n,x)=>n+num(fn(x)),0);
  const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''));
  function monthBounds(month){
    if(!validMonth(month))throw new Error('A valid reporting month is required.');
    const [y,m]=month.split('-').map(Number);
    return {month,start:month+'-01',end:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
  }
  function reserveEstimate(profit,rate){
    if(rate===null||rate===undefined||rate==='')return null;
    const r=Number(rate);
    if(!Number.isFinite(r)||r<0||r>100)throw new Error('Planning reserve rate must be between 0 and 100%.');
    return round(Math.max(0,num(profit))*r/100);
  }
  function ledgerSummary(kind,ledger,statement,bounds,rate){
    const rows=arr(ledger&&ledger.sales).filter(x=>String(x.date||'')>=bounds.start&&String(x.date||'')<=bounds.end);
    const warnings=arr(statement&&statement.warnings).map(message=>({kind:'inventory',message:String(message)}));
    let revenueMinor=0,paidMinor=0,receivablesMinor=0;
    rows.forEach((row,index)=>{
      const total=Number(row&&row.total);
      const hasPaid=row&&row.paid!==undefined&&row.paid!==null&&row.paid!=='';
      const hasBalance=row&&row.balance!==undefined&&row.balance!==null&&row.balance!=='';
      const historyRows=arr(row&&row.paymentHistory);
      const historyPaid=historyRows.reduce((n,payment)=>n+num(payment&&payment.amount),0);
      const paid=hasPaid?Number(row.paid):(historyRows.length?historyPaid:(hasBalance?total-Number(row.balance):0));
      if(!Number.isFinite(total)||total<0){
        warnings.push({kind:'sale',index,message:'Sale total is missing or invalid; this sale is excluded from revenue, collections and receivables.'});
        return;
      }
      if(!Number.isFinite(paid)||paid<0){
        warnings.push({kind:'sale',index,message:'Recorded payment is invalid; this sale is excluded from collections and receivables until corrected.'});
        revenueMinor+=Math.round(total*100);
        return;
      }
      const totalMinor=Math.round(total*100),paidValueMinor=Math.round(paid*100);
      revenueMinor+=totalMinor;
      paidMinor+=paidValueMinor;
      receivablesMinor+=Math.max(0,totalMinor-paidValueMinor);
      if(paidValueMinor>totalMinor)warnings.push({kind:'sale',index,message:'Payments exceed the sale total; verify the overpayment before relying on this receivable.'});
      if(row.balance!==undefined&&row.balance!==null&&row.balance!==''){
        const saved=Number(row.balance);
        if(!Number.isFinite(saved)||saved<0||Math.abs(Math.round(saved*100)-Math.max(0,totalMinor-paidValueMinor))>1){
          warnings.push({kind:'sale',index,message:'Saved customer balance differs from sale total less recorded payments; the report uses the calculated balance.'});
        }
      }
    });
    const revenue=round(revenueMinor/100);
    const paidAgainstSales=round(paidMinor/100);
    const receivables=round(receivablesMinor/100);
    const costRows=arr(ledger&&ledger.costs).filter(x=>String(x.date||'')>=bounds.start&&String(x.date||'')<=bounds.end);
    const costByCategory={};
    costRows.forEach(x=>{const category=String(x.category||x.costType||'Unclassified — review');costByCategory[category]=round((costByCategory[category]||0)+num(x.amount));});
    const inputCost=kind==='palm'?round(sum(arr(ledger&&ledger.purchases).filter(x=>String(x.date||'')>=bounds.start&&String(x.date||'')<=bounds.end),x=>x.total)+sum(costRows,x=>x.amount)):round(sum(costRows,x=>x.amount));
    const profit=round(statement&&statement.profit);
    return {kind,month:bounds.month,revenue,paidAgainstSales,receivables,inputCost,openingInventory:round(statement&&statement.opening),closingInventory:round(statement&&statement.closing),costOfGoodsSold:round(statement&&statement.cogs),estimatedProfit:profit,quality:String(statement&&statement.quality||'Not available'),verified:!!(statement&&statement.verified===true&&warnings.length===0),taxReserveRate:rate===null||rate===undefined||rate===''?null:Number(rate),taxReserve:reserveEstimate(profit,rate),costByCategory,warnings};
  }
  root.CediBusinessIntelligenceCore={monthBounds,reserveEstimate,ledgerSummary};
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function moneySafe(n){return typeof money==='function'?money(num(n)):'GH₵ '+num(n).toFixed(2);}
  function selectedMonth(){
    const state=root.PocketLedgerCore&&root.PocketLedgerCore.periodState?root.PocketLedgerCore.periodState():null;
    if(state&&typeof state.selected==='function'&&validMonth(state.selected()))return state.selected();
    if(typeof monthKey==='function'&&validMonth(monthKey()))return monthKey();
    return String(today||new Date().toISOString().slice(0,10)).slice(0,7);
  }
  function summaries(){
    const bounds=monthBounds(selectedMonth()),settings=db.businessTaxSettings||{},out={bounds};
    ['palm','coconut'].forEach(kind=>{
      const ledger=db.business&&db.business[kind]||{};
      const statement=typeof businessPeriodStatement==='function'?businessPeriodStatement(kind,bounds.start,bounds.end):{};
      const rate=settings[kind]&&settings[kind].reserveRate!==undefined?settings[kind].reserveRate:null;
      out[kind]=ledgerSummary(kind,ledger,statement,bounds,rate);
    });
    return out;
  }
  function card(kind,x){
    const name=kind==='palm'?'Palm Oil':'Coconut Farm';
    const rate=x.taxReserveRate===null?'Not configured':x.taxReserveRate+'%';
    const reserve=x.taxReserve===null?'Set a planning rate':moneySafe(x.taxReserve);
    const categories=Object.entries(x.costByCategory).sort((a,b)=>b[1]-a[1]);
    return '<section class="card"><div class="cardtitle"><h3>'+name+'</h3><span class="pill">Separate ledger</span></div>'+
      '<div class="grid two">'+
      '<div class="stat"><span>Sales revenue</span><b>'+moneySafe(x.revenue)+'</b></div>'+
      '<div class="stat"><span>Estimated profit</span><b>'+moneySafe(x.estimatedProfit)+'</b></div>'+
      '<div class="stat"><span>Cost of goods sold</span><b>'+moneySafe(x.costOfGoodsSold)+'</b></div>'+
      '<div class="stat"><span>Closing inventory</span><b>'+moneySafe(x.closingInventory)+'</b></div>'+
      '<div class="stat"><span>Recorded paid against these sales</span><b>'+moneySafe(x.paidAgainstSales)+'</b></div>'+
      '<div class="stat"><span>Outstanding customer balances</span><b>'+moneySafe(x.receivables)+'</b></div>'+
      '<div class="stat"><span>Tax-reserve planning rate</span><b>'+esc(rate)+'</b></div>'+
      '<div class="stat"><span>Indicative reserve</span><b>'+esc(reserve)+'</b></div></div>'+
      '<p class="small muted">'+esc(x.quality)+'</p>'+
      '<div class="small muted"><b>Recorded operating costs</b>'+(categories.length?categories.map(([k,v])=>'<div class="histrow"><span>'+esc(k)+'</span><b>'+moneySafe(v)+'</b></div>').join(''):'<p>No operating costs recorded for this month.</p>')+'</div></section>';
  }
  function panel(){
    if(typeof db==='undefined'||!db||!db.business)return '';
    const x=summaries(),month=x.bounds.month;
    const saved=arr(db.businessMonthlyReviews).find(r=>r.month===month);
    return '<section class="card" id="cediBusinessIntelligence" style="margin-top:16px"><div class="pagehead"><div><h3>Business performance · '+esc(month)+'</h3><div class="muted">Period-based estimates. Palm Oil and Coconut remain separate.</div></div><div class="actions"><button class="btn sm" onclick="openBusinessTaxSettings()">Tax reserve settings</button><button class="btn sm primary" onclick="runBusinessMonthlyReview()">AI monthly review</button></div></div>'+
      '<div class="grid two">'+card('palm',x.palm)+card('coconut',x.coconut)+'</div>'+
      '<p class="small muted">Tax reserve is an optional planning estimate using a rate you enter, applied only to positive estimated profit. It is not a GRA tax rate, tax calculation, filing or tax advice. Inventory-based profit is approximate and depends on complete quantities and costs.</p>'+
      '<div class="card" style="margin-top:12px"><div class="cardtitle"><h3>Monthly business review</h3><span class="small muted">Gemini · uses this month’s business totals</span></div><div id="cediBusinessReviewOutput" style="white-space:pre-wrap;line-height:1.55">'+(saved?esc(saved.outputText):'Run a review to receive observations and practical actions for the two separate business ledgers.')+'</div>'+(saved?'<p class="small muted">Last generated '+esc(saved.generatedAt||'')+'</p>':'')+'</div></section>';
  }
  root.openBusinessTaxSettings=function(){
    const settings=db.businessTaxSettings||{},p=settings.palm&&settings.palm.reserveRate!==undefined?settings.palm.reserveRate:'',c=settings.coconut&&settings.coconut.reserveRate!==undefined?settings.coconut.reserveRate:'';
    const html='<p class="small muted">Enter your own planning percentages. These are not statutory Ghana tax rates and do not calculate your legal tax liability.</p><div class="formgrid">'+
      '<div class="field"><label for="bizTaxPalm">Palm Oil reserve rate (%)</label><input id="bizTaxPalm" type="number" min="0" max="100" step="0.1" value="'+esc(p)+'" placeholder="Not set"></div>'+
      '<div class="field"><label for="bizTaxCoconut">Coconut reserve rate (%)</label><input id="bizTaxCoconut" type="number" min="0" max="100" step="0.1" value="'+esc(c)+'" placeholder="Not set"></div></div>';
    openModal('Business tax-reserve planning',html,()=>{
      const read=id=>{const el=document.getElementById(id),v=el?el.value.trim():'';if(v==='')return null;const n=Number(v);if(!Number.isFinite(n)||n<0||n>100){notify('Enter a percentage between 0 and 100, or leave it blank.');return undefined;}return n;};
      const palm=read('bizTaxPalm'),coconut=read('bizTaxCoconut');if(palm===undefined||coconut===undefined)return false;
      db.businessTaxSettings={palm:{reserveRate:palm},coconut:{reserveRate:coconut}};
      persist();notify('Planning reserve settings saved.');render();
    });
  };
  root.runBusinessMonthlyReview=async function(){
    const out=document.getElementById('cediBusinessReviewOutput');
    if(out)out.textContent='Preparing the separate business figures…';
    try{
      if(typeof aiReady!=='function'||!aiReady())throw new Error('Connect the Gemini backend and enable AI data sharing in Settings first.');
      const x=summaries(),prevMonth=(()=>{const d=new Date(x.bounds.start+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7);})();
      const prevBounds=monthBounds(prevMonth),snapshot={currency:'GHS',month:x.bounds.month,previousMonth:prevMonth,
        palmOil:{current:x.palm,previous:ledgerSummary('palm',db.business.palm, businessPeriodStatement('palm',prevBounds.start,prevBounds.end),prevBounds,db.businessTaxSettings?.palm?.reserveRate??null)},
        coconutFarm:{current:x.coconut,previous:ledgerSummary('coconut',db.business.coconut,businessPeriodStatement('coconut',prevBounds.start,prevBounds.end),prevBounds,db.businessTaxSettings?.coconut?.reserveRate??null)},
        notes:['Palm Oil and Coconut are independent ledgers. Do not combine their records.','Recorded paid against sales is not necessarily cash collected in this month.','Estimated profit is inventory-based and may be incomplete.','Coconut harvests come from the owner’s farm; do not treat them as purchased stock.']};
      const result=await aiRequest('review',{snapshot});
      const outputText=String(result.output_text||'No review returned.');
      db.businessMonthlyReviews=arr(db.businessMonthlyReviews).filter(r=>r.month!==x.bounds.month);
      db.businessMonthlyReviews.unshift({month:x.bounds.month,generatedAt:new Date().toISOString(),outputText,snapshot});
      persist();
      const el=document.getElementById('cediBusinessReviewOutput');if(el)el.textContent=outputText;
      notify('Business monthly review saved.');
    }catch(e){const el=document.getElementById('cediBusinessReviewOutput');if(el)el.textContent='Review unavailable: '+e.message;notify('Business review could not be completed.');}
  };
  function append(){
    const v=document.getElementById('view');if(!v||typeof WS!=='undefined'&&WS==='personal')return;
    const title=document.getElementById('topTitle')?.textContent||'';
    if(title==='Dashboard'||title==='Financial reports'||title==='Reports & P&L'){
      if(!document.getElementById('cediBusinessIntelligence'))v.insertAdjacentHTML('beforeend',panel());
    }
  }
  const oldDash=root.dash,oldReports=root.reports;
  if(typeof oldDash==='function')root.dash=function(v){oldDash(v);append();};
  if(typeof oldReports==='function')root.reports=function(v){oldReports(v);append();};
  if(typeof document!=='undefined'){
    const view=document.getElementById('view');
    if(view&&'MutationObserver' in root)new MutationObserver(()=>append()).observe(view,{childList:true});
  }
})(typeof window!=='undefined'?window:globalThis);
