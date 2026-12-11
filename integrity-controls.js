/* Cedi Ledger Pro 2.23 — read-only accounting integrity controls. Accessible labels are provided for review actions.
   This module flags records for human review. It never edits balances or transactions. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=v=>Number.isFinite(Number(v))?Number(v):0;
  const r2=v=>Math.round((n(v)+Number.EPSILON)*100)/100;
  const close=(a,b)=>Math.abs(r2(a)-r2(b))<=0.02;
  const rows=(a)=>Array.isArray(a)?a:[];
  function runAudit(){
    const findings=[],summary={critical:0,warning:0,info:0};
    const add=(level,area,record,message)=>{findings.push({level,area,record,message});summary[level]++;};
    const txs=rows(db.transactions),accounts=rows(db.accounts),accountIds=new Set(accounts.map(a=>a.id));
    const txIds=new Set();
    txs.forEach(t=>{
      const ref=t.description||t.id||'Transaction';
      if(!Number.isFinite(Number(t.amount))||n(t.amount)<0)add('critical','Personal / MoMo',''+ref,'Amount is negative or not numeric.');
      if(!t.account||!accountIds.has(t.account))add('critical','Personal / MoMo',''+ref,'Transaction refers to a missing wallet/account.');
      if(t.id&&txIds.has(t.id))add('critical','Personal / MoMo',''+ref,'Duplicate transaction ID detected.');
      if(t.id)txIds.add(t.id);
    });
    ['palm','coconut'].forEach(kind=>{
      const label=kind==='palm'?'Palm oil':'Coconut farm',b=db.business&&db.business[kind]||{};
      rows(b.sales).forEach(s=>{
        const ref=(s.customer||'Unnamed customer')+' · '+(s.date||'No date');
        const total=n(s.total),paid=n(s.paid),qty=n(s.quantity),unit=n(s.unitPrice);
        if(!s.customer||!s.date)add('warning',label,ref,'Customer or sale date is missing.');
        if(total<0||paid<0||qty<0)add('critical',label,ref,'Sale contains a negative amount or quantity.');
        if(paid>total+0.02)add('critical',label,ref,'Payments exceed the recorded sale total.');
        if(qty>0&&unit>0&&!close(total,qty*unit))add('warning',label,ref,'Sale total differs from quantity × unit price. Review the original receipt.');
        const balance=n(s.balance??(total-paid));
        if(!close(balance,Math.max(0,total-paid)))add('warning',label,ref,'Outstanding balance differs from total less payments.');
      });
      if(kind==='palm'){
        rows(b.purchases).forEach(p=>{
          const total=n(p.total),paid=n(p.paid),advance=n(p.advanceUsed),qty=n(p.quantity),unit=n(p.unit);
          const ref=(p.supplier||'Unknown supplier')+' · '+(p.date||'No date');
          if(total<0||paid<0||advance<0||qty<0)add('critical',label+' purchases',ref,'Purchase has a negative value.');
          if(paid+advance>total+0.02)add('critical',label+' purchases',ref,'Cash paid plus advance applied exceeds purchase total.');
          if(qty>0&&unit>0&&!close(total,qty*unit))add('warning',label+' purchases',ref,'Purchase total differs from quantity × unit price.');
          if(p.balance!==undefined&&!close(p.balance,Math.max(0,total-paid-advance)))add('warning',label+' purchases',ref,'Supplier balance differs from total less cash paid and advance applied.');
        });
      }else if(rows(b.purchases).length){
        add('warning',label,'Coconut purchase records','Coconuts are recorded as farm harvests, not purchased stock. Review these entries; no records were changed.');
      }
      rows(b.harvests).forEach(h=>{
        if(n(h.quantity)<0||n(h.spoiled)<0||n(h.spoiled)>n(h.quantity))add('critical',label+' harvest',h.date||h.id||'Harvest','Harvest quantity or spoiled quantity is invalid.');
      });
    });
    rows(db.debts).forEach(d=>{
      if(n(d.balance)<-0.02||n(d.principal)<0)add('critical','Loans & debts',d.person||d.id||'Debt','Loan principal or outstanding balance is negative.');
      if(d.balance!==undefined&&d.principal!==undefined&&n(d.balance)>n(d.principal)+0.02)add('warning','Loans & debts',d.person||d.id||'Debt','Outstanding balance exceeds original principal. Check whether additional lending was recorded.');
    });
    const storage=db.storageMeta||{};
    if(storage.vaultStatus==='failed')add('critical','Backup & recovery','Local recovery copy','The secondary local recovery copy is marked as failed. Download and verify a separate backup.');
    if(!db.lastBackup)add('warning','Backup & recovery','Backup history','No manual backup is recorded on this device.');

    // Read-only business subledger controls. Keep cash receipts, receivables,
    // supplier payables and supplier prepayments as separate measures.
    const palm=db.business&&db.business.palm||{},coconut=db.business&&db.business.coconut||{};
    const sumBy=(list,fn)=>r2(rows(list).reduce((a,x)=>a+(Number(fn(x))||0),0));
    const saleDue=s=>Math.max(0,n(s.balance!==undefined&&s.balance!==null?s.balance:n(s.total)-n(s.paid)));
    const businessSnapshot={};
    ['palm','coconut'].forEach(kind=>{
      const b=kind==='palm'?palm:coconut,label=kind==='palm'?'Palm oil':'Coconut farm';
      const sales=rows(b.sales),costs=rows(b.costs);
      businessSnapshot[kind]={
        salesValue:sumBy(sales,s=>s.total),
        cashCollected:sumBy(sales,s=>s.paid),
        customerReceivables:sumBy(sales,s=>saleDue(s)),
        operatingCosts:sumBy(costs,c=>c.amount),
        costsPaid:sumBy(costs,c=>c.paid),
        costsPayable:sumBy(costs,c=>Math.max(0,n(c.amount)-n(c.paid)))
      };
      costs.forEach(x=>{
        const ref=(x.description||x.category||'Business cost')+' · '+(x.date||'No date');
        if(n(x.amount)<0||n(x.paid)<0)add('critical',label+' costs',ref,'Cost amount or paid amount is negative.');
        if(n(x.paid)>n(x.amount)+0.02)add('critical',label+' costs',ref,'Payments exceed the recorded cost.');
      });
      sales.forEach(x=>{
        const delivered=n(x.containersDelivered),returned=n(x.containersReturned),owed=n(x.containersOwed);
        if(delivered<0||returned<0||!Number.isInteger(delivered)||!Number.isInteger(returned))add('critical',label+' containers',x.customer||x.id||'Sale','Container counts must be non-negative whole numbers.');
        if(returned>delivered)add('warning',label+' containers',x.customer||x.id||'Sale','Returned containers exceed the number recorded as delivered. Verify whether earlier containers were returned.');
        if(x.containersOwed!==undefined&&n(x.containersOwed)!==Math.max(0,delivered-returned))add('warning',label+' containers',x.customer||x.id||'Sale','Outstanding container count differs from delivered less returned.');
      });
    });
    const advances=rows(palm.supplierAdvances);
    advances.forEach(x=>{
      if(!x.supplier)add('warning','Palm oil supplier advances',x.date||x.id||'Advance','Supplier name is missing.');
      if(n(x.amount)<=0)add('critical','Palm oil supplier advances',x.supplier||x.id||'Advance','Prepayment must be a positive amount.');
    });
    rows(db.suppliers).forEach(x=>{
      if(n(x.advanceBalance)<-0.02)add('critical','Palm oil supplier advances',x.name||x.id||'Supplier','Supplier advance credit cannot be negative.');
    });
    rows(palm.production).forEach(x=>{
      const edible=n(x.edible),nonEdible=n(x.nonEdible),litres=n(x.litres),baskets=n(x.baskets);
      const ref=(x.name||'Production batch')+' · '+(x.date||'No date');
      if(edible<0||nonEdible<0||baskets<0)add('critical','Palm oil production',ref,'Batch output or basket usage is negative.');
      if(litres>0&&!close(litres,edible+nonEdible))add('warning','Palm oil production',ref,'Total litres differ from edible plus non-edible output.');
      if(!x.date)add('warning','Palm oil production',ref,'Production date is missing.');
    });
    const purchaseValue=sumBy(palm.purchases,x=>x.total);
    const purchasePaid=sumBy(palm.purchases,x=>x.paid);
    const advanceApplied=sumBy(palm.purchases,x=>x.advanceUsed);
    const supplierPayable=sumBy(palm.purchases,x=>Math.max(0,n(x.total)-n(x.paid)-n(x.advanceUsed)));
    const productionLitres=sumBy(palm.production,x=>n(x.edible)+n(x.nonEdible));
    const palmSold=sumBy(palm.sales,x=>x.quantity);
    const palmContainersDelivered=sumBy(palm.sales,x=>x.containersDelivered);
    const palmContainersReturned=sumBy(palm.sales,x=>x.containersReturned);
    businessSnapshot.palm.rawFruitPurchases=purchaseValue;
    businessSnapshot.palm.cashPaidToSuppliers=purchasePaid;
    businessSnapshot.palm.prepaymentsApplied=advanceApplied;
    businessSnapshot.palm.supplierPayables=supplierPayable;
    businessSnapshot.palm.supplierPrepaymentsRecorded=sumBy(advances,x=>x.amount);
    businessSnapshot.palm.productionLitres=productionLitres;
    businessSnapshot.palm.gallonsSold=palmSold;
    businessSnapshot.palm.estimatedFinishedOilRemaining=Math.max(0,productionLitres-palmSold);
    businessSnapshot.palm.emptyContainersOutstanding=Math.max(0,palmContainersDelivered-palmContainersReturned);
    businessSnapshot.coconut.farmHarvested=sumBy(coconut.harvests,x=>Math.max(0,n(x.quantity)-n(x.spoiled)));
    businessSnapshot.coconut.nutsSold=sumBy(coconut.sales,x=>x.quantity);
    businessSnapshot.coconut.estimatedHarvestRemaining=Math.max(0,businessSnapshot.coconut.farmHarvested-businessSnapshot.coconut.nutsSold);
    businessSnapshot.separationNote='Palm oil and coconut business subledgers are reported separately. Personal MoMo transactions are not included. Supplier prepayments are shown separately from fruit purchase expense; customer receivables and cost payables are not netted.';
    if(!findings.length)add('info','Overall','No rule violations found','Automated checks found no obvious inconsistencies. This does not prove that source documents or omitted transactions are complete.');
    return {at:new Date().toISOString(),summary,findings,businessSnapshot};
  }
  function htmlReport(result){
    const s=result.summary,bs=result.businessSnapshot||{},fmt=v=>'GH₵ '+Number(v||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2});
    const metric=(label,value)=>'<div class="clp-audit-metric"><small>'+esc(label)+'</small><b>'+fmt(value)+'</b></div>';
    const section=(title,obj,fields)=>'<section class="clp-audit-ledger"><h4>'+esc(title)+'</h4><div class="clp-audit-metrics">'+fields.map(k=>metric(k[0],obj[k[1]])).join('')+'</div></section>';
    const snapshot='<div class="clp-audit-ledgers">'
      +section('Palm oil ledger',bs.palm||{},[['Sales value','salesValue'],['Cash collected','cashCollected'],['Customer receivables','customerReceivables'],['Raw fruit purchases','rawFruitPurchases'],['Supplier cash paid','cashPaidToSuppliers'],['Prepayments applied','prepaymentsApplied'],['Supplier payables','supplierPayables'],['Prepayments recorded (separate)','supplierPrepaymentsRecorded'],['Processing & operating costs','operatingCosts'],['Costs payable','costsPayable'],['Production (litres)','productionLitres'],['Gallons sold','gallonsSold'],['Estimated oil remaining','estimatedFinishedOilRemaining'],['Empty containers outstanding','emptyContainersOutstanding']])
      +section('Coconut farm ledger',bs.coconut||{},[['Sales value','salesValue'],['Cash collected','cashCollected'],['Customer receivables','customerReceivables'],['Farm harvest usable','farmHarvested'],['Nuts sold','nutsSold'],['Estimated harvest remaining','estimatedHarvestRemaining'],['Farm operating costs','operatingCosts'],['Costs payable','costsPayable']])
      +'<p class="clp-audit-note">'+esc(bs.separationNote||'Separate business ledgers; no cross-netting.')+'</p></div>';
    let extended='';
    if(typeof window.calculatePocketFinanceIntegrity==='function'){
      const x=window.calculatePocketFinanceIntegrity(db);
      const xfind=x.findings.map(f=>'<article class="clp-audit-row '+esc(f.severity)+'"><div><b>'+esc(f.area)+'</b><small>'+esc(f.reference)+'</small><p>'+esc(f.message)+'</p></div><span>'+esc(f.severity.toUpperCase())+'</span></article>').join('');
      const xs=x.summary;
      extended='<section class="clp-audit-ledger"><h4>MoMo, investment & settlement reconciliation</h4><div class="clp-audit-metrics">'+metric('Duplicate / critical findings',xs.critical)+metric('Review warnings',xs.warning)+metric('Investment match candidates',xs.investmentMatchCandidates)+metric('Matched wallet/investment links',xs.walletInvestmentLinks)+'</div><p class="clp-audit-note">Coconut cash sales (explicitly marked): '+fmt(xs.coconutCashSales)+' · Credit sales (explicitly marked): '+fmt(xs.coconutCreditSales)+' · Payment terms not recorded: '+fmt(xs.coconutUnclassifiedSales)+'.</p></section><h4>Extended reconciliation findings</h4>'+(xfind||'<p class="clp-audit-note">No additional findings in this review.</p>');
    }
    return snapshot+extended+'<div class="clp-audit-summary">'
      +'<div><b>'+s.critical+'</b><small>Critical</small></div><div><b>'+s.warning+'</b><small>Review</small></div><div><b>'+s.info+'</b><small>Info</small></div></div>'
      +'<p class="clp-audit-note">Read-only checks. Nothing has been corrected or deleted. Open each source record and verify it against the receipt, statement or physical count.</p>'
      +(result.findings.length?result.findings.map(f=>'<article class="clp-audit-row '+esc(f.level)+'"><div><b>'+esc(f.area)+'</b><small>'+esc(f.record)+'</small><p>'+esc(f.message)+'</p></div><span>'+esc(f.level.toUpperCase())+'</span></article>').join(''):'');
  }
  function downloadReport(){
    const result=runAudit();
    const report={application:'Cedi Ledger Pro',reportType:'Read-only accounting integrity review',generatedAt:result.at,summary:result.summary,findings:result.findings,disclaimer:'This automated review flags possible inconsistencies only. It is not an audit opinion and does not alter records.'};
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='cedi-ledger-integrity-review-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    if(typeof audit==='function'){audit('Accounting integrity report exported',{critical:result.summary.critical,warning:result.summary.warning,info:result.summary.info});persist();}
    if(typeof notify==='function')notify('Integrity review exported. No ledger records were changed.');
  }
  const style=document.createElement('style');
  style.textContent='.clp-audit-ledgers{display:grid;gap:12px;margin:14px 0}.clp-audit-ledger{border:1px solid var(--line);border-radius:10px;padding:12px}.clp-audit-ledger h4{margin:0 0 10px;font-size:13px}.clp-audit-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.clp-audit-metric{padding:9px;background:var(--bg);border-radius:8px;min-width:0}.clp-audit-metric small{display:block;color:var(--muted);font-size:10px}.clp-audit-metric b{display:block;font-size:13px;overflow-wrap:anywhere}.clp-audit-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.clp-audit-summary>div{padding:10px;border-radius:9px;background:var(--bg)}.clp-audit-summary b{display:block;font-size:20px}.clp-audit-summary small{color:var(--muted)}.clp-audit-row{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--line)}.clp-audit-row small{display:block;color:var(--muted)}.clp-audit-row p{margin:4px 0 0;font-size:12px}.clp-audit-row>span{font-size:10px;font-weight:800}.clp-audit-row.critical>span{color:var(--red)}.clp-audit-row.warning>span{color:var(--amber)}@media(max-width:420px){.clp-audit-metrics{grid-template-columns:1fr}}';
  document.head.appendChild(style);
  function mount(){
    if(typeof db==='undefined'||!db||!$('view'))return;
    const title=$('topTitle'),view=$('view');
    if(!title||!/^Settings/.test(title.textContent||'')||$('clpIntegrityPanel'))return;
    const anchor=$('cediNotificationSettings')||view.querySelector('.grid.two')||view;
    const card=document.createElement('section');card.className='card clp-integrity';card.id='clpIntegrityPanel';
    card.innerHTML='<div class="cardtitle"><div><h3>Accounting integrity & controls</h3><small class="muted">Separate personal, MoMo, palm oil and coconut checks</small></div><span class="pill">Read-only</span></div>'
      +'<p class="small muted">Run consistency checks on transaction amounts, wallet links, sale totals, customer balances, supplier balances, harvest quantities and local backup status. Findings require your review; the app will not silently change financial records.</p>'
      +'<div class="actions"><button class="btn primary" id="clpRunAudit">Run integrity review</button><button class="btn" id="clpExportAudit">Export review (JSON)</button></div><div id="clpAuditResults" aria-live="polite"><div class="empty">Run a review to check the saved ledger.</div></div>';
    if(anchor.id==='cediNotificationSettings')anchor.insertAdjacentElement('afterend',card);else anchor.appendChild(card);
    $('clpRunAudit').addEventListener('click',()=>{$('clpAuditResults').innerHTML=htmlReport(runAudit());});
    $('clpExportAudit').addEventListener('click',downloadReport);
  }
  window.runCediIntegrityReview=runAudit;
  setTimeout(mount,1800);const view=$('view');if(view&&'MutationObserver'in window)new MutationObserver(()=>mount()).observe(view,{childList:true});
})();