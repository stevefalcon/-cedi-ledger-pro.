/* Pocket Finance MoMo statement reconciliation.
   Review-only: it never edits, classifies, or deletes financial records. */
(function(){
  'use strict';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const round=n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100;
  const amount=t=>Math.max(0,Number(t&&t.amount)||0);
  const validDate=v=>{const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const [y,m,d]=s.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;};
  const dayDiff=(a,b)=>{if(!validDate(a)||!validDate(b))return Infinity;const [ay,am,ad]=String(a).split('-').map(Number),[by,bm,bd]=String(b).split('-').map(Number);return Math.abs(Date.UTC(ay,am-1,ad)-Date.UTC(by,bm-1,bd))/86400000;};
  const norm=s=>String(s||'').toLowerCase().replace(/\(id:[^)]+\)/g,' ').replace(/^momo\s+[^:]+:\s*/,'').replace(/[^a-z0-9]+/g,' ').trim();
  function calculate(input){
    const txs=Array.isArray(input.transactions)?input.transactions:[];
    const excludedRecords=Array.isArray(input.excludedRecords)?input.excludedRecords:[];
    const accountId=String(input.accountId||''),from=String(input.from||''),to=String(input.to||'');
    const inputErrors=[];
    if(!accountId)inputErrors.push('Wallet is required.');
    if(!validDate(from)||!validDate(to)||from>to)inputErrors.push('Statement period must contain valid calendar dates in ascending order.');
    if(!Number.isFinite(Number(input.opening))||Number(input.opening)<0)inputErrors.push('Opening balance must be a non-negative number.');
    if(!Number.isFinite(Number(input.closing))||Number(input.closing)<0)inputErrors.push('Closing balance must be a non-negative number.');
    const inPeriod=t=>t.account===accountId&&validDate(t.date)&&validDate(from)&&validDate(to)&&String(t.date)>=from&&String(t.date)<=to;
    const statement=txs.filter(t=>inPeriod(t)&&t.src==='stmt');
    const manual=txs.filter(t=>inPeriod(t)&&t.src!=='stmt');
    const opening=Number(input.opening),closing=Number(input.closing);
    const credits=round(statement.filter(t=>t.type==='Income').reduce((a,t)=>a+amount(t),0));
    const debits=round(statement.filter(t=>t.type==='Expense').reduce((a,t)=>a+amount(t),0));
    const excludedMovements=excludedRecords.filter(x=>x&&x.source==='statement'&&x.record&&String(x.record.account||'')===accountId&&String(x.record.date||'')>=from&&String(x.record.date||'')<=to&&validDate(x.record.date)&&/blue\s*penguin/i.test([x.record.counterparty,x.record.description,x.record.notes,x.record.platform].filter(Boolean).join(' '))).map(x=>{const r=x.record;const before=Number(r.balanceBefore),after=Number(r.balanceAfter);const delta=Number.isFinite(before)&&Number.isFinite(after)?round(after-before):round((r.type==='Income'?amount(r):-amount(r)-Number(r.fee||0)-Number(r.levy||0)));return {date:r.date,time:r.time||'',description:'Excluded Blue Penguin movement',amount:amount(r),type:r.type||'',netMovement:delta,balanceBefore:before,balanceAfter:after,txId:r.txId||''};});
    const excludedMovementNet=round(excludedMovements.reduce((a,x)=>a+x.netMovement,0));
    const chainEvents=[...statement.filter(t=>!String(t.txId||'').endsWith('-FEE')&&!/^momo fee/i.test(String(t.description||''))&&Number.isFinite(Number(t.statementBalanceBefore))&&Number.isFinite(Number(t.statementBalanceAfter))).map(t=>({date:t.date,time:t.statementTime||'',description:t.description||'',balanceBefore:Number(t.statementBalanceBefore),balanceAfter:Number(t.statementBalanceAfter)})),...excludedMovements.map(x=>({date:x.date,time:x.time,description:x.description,balanceBefore:x.balanceBefore,balanceAfter:x.balanceAfter}))].sort((a,b)=>(String(a.date)+' '+String(a.time)).localeCompare(String(b.date)+' '+String(b.time)));
    const balanceChainIssues=[];
    for(let i=1;i<chainEvents.length;i++){const previous=chainEvents[i-1],current=chainEvents[i],gap=round(current.balanceBefore-previous.balanceAfter);if(Math.abs(gap)>0.02)balanceChainIssues.push({previousDate:previous.date,previousDescription:previous.description,currentDate:current.date,currentDescription:current.description,previousClosing:round(previous.balanceAfter),nextOpening:round(current.balanceBefore),difference:gap});}
    // A continuous chain can still contain an impossible individual movement.
    // Check each original statement row's before/after arithmetic as well as
    // the links between rows. Separate fee child records repeat the parent's
    // balances, so validate the fee once on its parent row only.
    const rowBalanceIssues=statement.filter(t=>{
      const sourceType=String(t.sourceTransactionType||'').toUpperCase();
      const feeRow=sourceType==='TRANSACTION_FEE'||String(t.txId||'').endsWith('-FEE')||/^momo fee/i.test(String(t.description||''));
      const hasBalances=t.statementBalanceBefore!==undefined&&t.statementBalanceBefore!==null&&String(t.statementBalanceBefore).trim()!==''&&t.statementBalanceAfter!==undefined&&t.statementBalanceAfter!==null&&String(t.statementBalanceAfter).trim()!=='';
      return !feeRow&&hasBalances&&Number.isFinite(Number(t.statementBalanceBefore))&&Number.isFinite(Number(t.statementBalanceAfter));
    }).map(t=>{
      const direction=t.sourceDirection==='in'||t.sourceDirection==='out'?t.sourceDirection:(t.type==='Income'?'in':t.type==='Expense'?'out':'');
      if(!direction)return null;
      const before=Number(t.statementBalanceBefore),after=Number(t.statementBalanceAfter);
      const fee=Math.max(0,Number(t.statementFee)||0),levy=Math.max(0,Number(t.statementLevy)||0);
      const movement=direction==='in'?amount(t)-fee-levy:-(amount(t)+fee+levy);
      const expectedBalanceAfter=round(before+movement),difference=round(after-expectedBalanceAfter);
      if(Math.abs(difference)<=0.02)return null;
      return {date:t.date,time:t.statementTime||'',description:t.description||'',txId:t.txId||'',direction,amount:amount(t),fee,levy,balanceBefore:round(before),balanceAfter:round(after),expectedBalanceAfter,expectedMovement:round(movement),actualMovement:round(after-before),difference};
    }).filter(Boolean);
    const expectedClosing=round(opening+credits-debits+excludedMovementNet);
    // MTN may reuse an F_ID on different source wallets for a linked transfer
    // pair. Scope duplicate detection to source wallet + F_ID, matching the
    // importer identity rule; legacy rows without a source account still group
    // together under the empty source-account key.
    const ids=new Map();
    statement.forEach(t=>{
      const match=String(t.txId||t.notes||'').match(/(?:TxID:\s*|ID:\s*)([A-Za-z0-9-]+)/i);
      const id=String(t.txId||match&&match[1]||'').trim();
      const sourceAccountNumber=String(t.sourceAccountNumber||'').trim();
      const identity=sourceAccountNumber+'|'+id;
      if(id){const list=ids.get(identity)||[];list.push(t);ids.set(identity,list);}
    });
    const duplicateStatementIds=[...ids.entries()].filter(([,list])=>list.length>1).map(([identity,list])=>({txId:String(list[0].txId||'').trim()||identity.slice(identity.indexOf('|')+1),sourceAccountNumber:String(list[0].sourceAccountNumber||'').trim(),count:list.length}));
    const possibleDuplicates=[],usedManual=new Set();
    statement.forEach(st=>{
      const tokens=norm(st.description).split(/\s+/).filter(x=>x.length>2&&!['payment','received','transfer','business','income','sale','from','momo'].includes(x));
      const candidateIndex=manual.findIndex((m,index)=>{
        if(usedManual.has(index)||m.type!==st.type||Math.abs(amount(m)-amount(st))>0.009)return false;
        if(dayDiff(m.date,st.date)>3)return false;
        const other=norm(m.description).split(/\s+/);
        return tokens.length>0&&tokens.some(x=>other.includes(x));
      });
      if(candidateIndex>=0){
        usedManual.add(candidateIndex);
        const candidate=manual[candidateIndex];
        possibleDuplicates.push({statement:{date:st.date,description:st.description,amount:amount(st),type:st.type},app:{date:candidate.date,description:candidate.description,amount:amount(candidate),type:candidate.type},transactionId:candidate.id||''});
      }
    });
    const unclassified=statement.filter(t=>!String(t.category||'').trim()||['needs review','unclassified — review'].includes(String(t.category).toLowerCase())||(typeof ledgerOf==='function'&&ledgerOf(t)==='review'));
    const unmatchedManual=manual.filter((m,index)=>!usedManual.has(index));
    const invalidStatementRows=txs.filter(t=>t.account===accountId&&t.src==='stmt'&&(!validDate(t.date)||!Number.isFinite(Number(t.amount))||Number(t.amount)<0||!['Income','Expense'].includes(t.type))).map(t=>({id:t.id||'',date:t.date||'',description:t.description||'',amount:t.amount}));
    return {
      accountId,from,to,opening:round(opening),closing:round(closing),credits,debits,excludedMovementNet,excludedMovementCount:excludedMovements.length,excludedMovements,expectedClosing,
      difference:round(expectedClosing-closing),statementCount:statement.length,manualCount:manual.length,inputErrors,invalidStatementRows,balanceChainIssues,rowBalanceIssues,
      duplicateStatementIds,possibleDuplicates,unclassifiedCount:unclassified.length,
      unclassified:unclassified.map(t=>({date:t.date,description:t.description,amount:amount(t),category:t.category||''})),
      unmatchedManualCount:unmatchedManual.length,
      unmatchedManual:unmatchedManual.map(t=>({date:t.date,description:t.description,amount:amount(t),category:t.category||''})),
      status:inputErrors.length===0&&invalidStatementRows.length===0&&balanceChainIssues.length===0&&rowBalanceIssues.length===0&&Math.abs(expectedClosing-closing)<=0.02&&duplicateStatementIds.length===0&&possibleDuplicates.length===0&&unclassified.length===0?'balanced':'review',
      generatedAt:new Date().toISOString()
    };
  }
  function renderReport(result){
    const fmt=v=>'GH₵ '+Number(v||0).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2});
    const list=(title,items,empty)=>'<h4 style="margin:12px 0 6px">'+title+' ('+items.length+')</h4>'+(items.length?items.map(x=>'<div class="notice small">'+esc(x.date||'')+' · '+esc(x.description||'')+' · '+fmt(x.amount||0)+(x.category?' · '+esc(x.category):'')+'</div>').join(''):'<p class="small muted">'+empty+'</p>');
    const out=document.getElementById('mrcResults');if(!out)return;
    out.innerHTML='<div class="grid stats">'+stat('Opening balance',fmt(result.opening),'Statement start','↗')+stat('Credits',fmt(result.credits),result.statementCount+' statement rows','+')+stat('Debits',fmt(result.debits),'Statement fee rows included separately','−')+stat('Expected closing',fmt(result.expectedClosing),'Opening + credits − debits + excluded movements','∑')+'</div>'
      +(result.excludedMovementCount?'<div class="notice small">Excluded Blue Penguin movements: '+result.excludedMovementCount+' · Net wallet adjustment '+fmt(result.excludedMovementNet)+'. These movements are not income, expenses or active ledger entries; they are included only to explain the statement balance.</div>':'')
      +'<div class="notice '+(result.status==='balanced'?'positive':'negative')+'"><b>'+(result.status==='balanced'?'Arithmetic balances':'Reconciliation needs review')+'</b><br>Statement closing: '+fmt(result.closing)+' · Difference: '+fmt(result.difference)+'<br>Arithmetic balance alone does not prove every source entry is present.</div>'+((result.inputErrors||[]).length?'<div class="notice negative"><b>Invalid reconciliation inputs</b><br>'+(result.inputErrors||[]).map(esc).join('<br>')+'</div>':'')+((result.invalidStatementRows||[]).length?'<div class="notice negative"><b>Invalid imported statement rows: '+result.invalidStatementRows.length+'</b></div>':'')
      +((result.balanceChainIssues||[]).length?'<div class="notice negative small"><b>Statement balance-chain gaps: '+result.balanceChainIssues.length+'</b><br>'+result.balanceChainIssues.map(x=>esc(x.previousDate)+' → '+esc(x.currentDate)+': '+fmt(x.previousClosing)+' does not match '+fmt(x.nextOpening)).join('<br>')+'</div>':'')
      +((result.rowBalanceIssues||[]).length?'<div class="notice negative small"><b>Transaction-level balance arithmetic issues: '+result.rowBalanceIssues.length+'</b><br>'+result.rowBalanceIssues.map(x=>esc(x.date)+' '+esc(x.time)+' · '+esc(x.description)+' · expected balance '+fmt(x.expectedBalanceAfter)+' but statement shows '+fmt(x.balanceAfter)+' (difference '+fmt(x.difference)+')').join('<br>')+'</div>':'')
      +'<p class="small muted">Imported statement rows: '+result.statementCount+' · Excluded Blue Penguin movements: '+(result.excludedMovementCount||0)+' · Balance-chain gaps: '+(result.balanceChainIssues||[]).length+' · Row arithmetic issues: '+(result.rowBalanceIssues||[]).length+' · Possible manual duplicates: '+result.possibleDuplicates.length+' · Duplicate IDs: '+result.duplicateStatementIds.length+' · Unclassified: '+result.unclassifiedCount+' · Unmatched manual: '+result.unmatchedManualCount+'</p>'
      +list('Unclassified statement entries',result.unclassified,'None found.')
      +list('Unmatched manual wallet entries',result.unmatchedManual,'None found.')
      +'<h4 style="margin:12px 0 6px">Possible duplicate manual entries ('+result.possibleDuplicates.length+')</h4>'
      +(result.possibleDuplicates.length?result.possibleDuplicates.map(x=>'<div class="notice small">Statement: '+esc(x.statement.date)+' · '+esc(x.statement.description)+' · '+fmt(x.statement.amount)+'<br>App record: '+esc(x.app.date)+' · '+esc(x.app.description)+' · '+fmt(x.app.amount)+'<br><span class="muted">Review manually. No record was deleted.</span></div>').join(''):'<p class="small muted">No likely duplicate pairs detected.</p>')
      +'<button class="btn" onclick="exportMomoReconciliation()">Export latest reconciliation (JSON)</button>';
  }
  window.runMomoReconciliation=function(){
    const accountId=document.getElementById('mrcAccount')?.value||'';
    const from=document.getElementById('mrcFrom')?.value||'',to=document.getElementById('mrcTo')?.value||'';
    const openingText=document.getElementById('mrcOpening')?.value||'',closingText=document.getElementById('mrcClosing')?.value||'';
    const opening=Number(openingText),closing=Number(closingText);
    if(!accountId||!from||!to||from>to||openingText.trim()===''||closingText.trim()===''||!Number.isFinite(opening)||!Number.isFinite(closing)||opening<0||closing<0){notify('Configure the MTN MoMo wallet and enter valid statement dates, opening balance and closing balance.');return;}
    const result=calculate({transactions:db.transactions,excludedRecords:db.excludedRecords,accountId,from,to,opening,closing});
    db.recon=db.recon||{};db.recon.statementReports=Array.isArray(db.recon.statementReports)?db.recon.statementReports:[];
    db.recon.statementReports.unshift(result);db.recon.statementReports=db.recon.statementReports.slice(0,20);
    audit('MoMo statement reconciliation completed',{accountId,from,to,opening,credits:result.credits,debits:result.debits,expectedClosing:result.expectedClosing,statementClosing:closing,difference:result.difference,status:result.status});
    persist();renderReport(result);notify('MoMo reconciliation report saved. No transactions were changed.');
  };
  window.exportMomoReconciliation=function(){
    const report=db.recon&&db.recon.statementReports&&db.recon.statementReports[0];
    if(!report){notify('Run a reconciliation first.');return;}
    download(new Blob([JSON.stringify({application:'Pocket Finance',reportType:'MoMo statement reconciliation',...report,disclaimer:'Automated comparison only. Review source statements and possible duplicates; no ledger records were changed.'},null,2)],{type:'application/json'}),'pocket-finance-momo-reconciliation-'+report.from+'-'+report.to+'.json');
    notify('Reconciliation report exported.');
  };
  function mount(){
    const view=document.getElementById('view'),title=document.getElementById('topTitle');
    if(!view||!title||!/^MoMo ledgers$/i.test((title.textContent||'').trim())||document.getElementById('momoStatementReconCard'))return;
    if(typeof db==='undefined'||!db||!Array.isArray(db.accounts))return;
    const options=db.accounts.filter(a=>/mtn|momo/i.test(String(a.name||''))&&String(a.ws||'personal')!=='business').map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('');
    const card=document.createElement('section');card.className='card';card.id='momoStatementReconCard';card.style.marginBottom='14px';
    card.innerHTML='<div class="cardtitle"><h3>Full MoMo statement reconciliation</h3><span class="pill">Review before correction</span></div>'
      +'<p class="small muted">Enter opening and closing balances for the same statement period. This checks imported statement credits and debits, duplicate IDs, possible double-entry with manual records, unclassified items and unmatched manual wallet entries. It does not change or delete transactions.</p>'
      +'<div class="formgrid"><div class="field"><label>MTN MoMo wallet</label><select id="mrcAccount">'+options+'</select></div>'
      +'<div class="field"><label>Statement start date</label><input id="mrcFrom" type="date"></div><div class="field"><label>Statement end date</label><input id="mrcTo" type="date"></div>'
      +'<div class="field"><label>Opening balance (GH₵)</label><input id="mrcOpening" type="number" min="0" step="0.01" placeholder="Statement opening balance"></div>'
      +'<div class="field"><label>Closing balance (GH₵)</label><input id="mrcClosing" type="number" min="0" step="0.01" placeholder="Statement closing balance"></div></div>'
      +'<button class="btn primary" id="mrcRun">Run and save reconciliation report</button><div id="mrcResults" style="margin-top:12px" aria-live="polite"><p class="small muted">Enter statement details to begin. No data will be changed.</p></div>';
    const anchor=[...view.querySelectorAll('.card')].find(x=>(x.textContent||'').includes('Reconcile each wallet to its statement'));
    if(anchor)anchor.parentNode.insertBefore(card,anchor);else view.prepend(card);
    document.getElementById('mrcRun').addEventListener('click',window.runMomoReconciliation);
    const saved=db.recon&&db.recon.statementReports&&db.recon.statementReports[0];
    if(saved){const out=document.getElementById('mrcResults');out.innerHTML='<p class="small muted">Last report: '+esc(saved.from)+' to '+esc(saved.to)+' · '+esc(saved.status)+' · difference GH₵ '+Number(saved.difference||0).toFixed(2)+'</p><button class="btn" id="mrcShowLast">Show last report</button>';document.getElementById('mrcShowLast').addEventListener('click',()=>renderReport(saved));}
  }
  window.calculateMomoReconciliation=calculate;
  if(typeof module!=='undefined'&&module.exports)module.exports={calculate,validDate};
  const view=document.getElementById('view');
  if(view&&'MutationObserver'in window)new MutationObserver(mount).observe(view,{childList:true,subtree:true});
  setTimeout(mount,500);
})();