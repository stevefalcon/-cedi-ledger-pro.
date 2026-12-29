/* Cedi Ledger Pro: mobile-first navigation and classification-led summaries.
   Presentation only: never edits, moves, or deletes financial records. */
(function(){
  'use strict';
  if(window.__cediUxUpgradeInstalled)return;
  window.__cediUxUpgradeInstalled=true;
  const style=`
    .ux-empty{padding:16px;border:1px dashed var(--line);border-radius:12px;background:var(--card);margin:10px 0}
    .ux-empty h3{margin:0 0 5px;font-size:15px}.ux-empty p{margin:4px 0 12px;color:var(--muted);font-size:12px}
    .ux-actions{display:flex;gap:8px;flex-wrap:wrap}.ux-actions .btn{min-height:40px}
    .ux-subtitle{color:var(--muted);font-size:12px;margin:4px 0 12px}
    .ux-category-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
    .ux-category{border:1px solid var(--line);border-radius:12px;padding:12px;min-width:0;background:var(--card)}
    .ux-category b{display:block;font-size:13px;overflow-wrap:anywhere}
    .ux-category small{display:block;color:var(--muted);font-size:11px;margin-top:3px}
    .ux-category .ux-flow{display:flex;justify-content:space-between;gap:8px;margin-top:8px;font-size:11px;flex-wrap:wrap}
    .ux-net-note{font-size:11px;color:var(--muted);margin-top:7px}
    .momo-party{overflow:hidden}.momo-party summary{gap:8px;align-items:flex-start}
    .momo-party .pname{min-width:0;overflow-wrap:anywhere}.momo-party .pamt{white-space:normal;min-width:115px}
    .momo-party .tablewrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}
    .momo-party table{min-width:690px}
    .ux-nav-label{display:flex;align-items:center;justify-content:space-between;cursor:pointer;user-select:none}
    .ux-nav-label:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
    .ux-nav-label .ux-chevron{font-size:12px;transition:transform .15s}
    .ux-nav-label[aria-expanded="false"] .ux-chevron{transform:rotate(-90deg)}
    .tabbar button[data-go="transactions"],.tabbar button[data-go="momo"]{display:grid}
    @media(max-width:700px){
      .ux-category-list{grid-template-columns:1fr}
      .ux-category{padding:13px}
      .momo-party{padding:12px}
      .momo-party summary{display:grid;grid-template-columns:minmax(0,1fr) auto}
      .momo-party .pamt{text-align:right;font-size:12px}
      .momo-party .grid.three{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .momo-party .grid.three>div{min-width:0;overflow-wrap:anywhere}
      .momo-party .tablewrap{margin:0 -2px}
      .ux-actions .btn{flex:1}
      .tabbar{grid-template-columns:repeat(5,minmax(0,1fr))}
    }
  `;
  function addStyle(){if(document.getElementById('cedi-ux-upgrade-style'))return;const el=document.createElement('style');el.id='cedi-ux-upgrade-style';el.textContent=style;document.head.appendChild(el);}
  function improveMobileNavigation(){
    const bar=document.getElementById('tabbar');if(!bar)return;
    if(bar.dataset.uxReady!=='1'){
    bar.dataset.uxReady='1';
    bar.innerHTML='<button data-go="dashboard" onclick="go(\'dashboard\')"><i>⌂</i>Home</button>'+
      '<button data-go="transactions" onclick="go(\'transactions\')"><i>⇄</i>Records</button>'+
      '<button class="fab" onclick="openQuickAdd()" aria-label="Add a record">+</button>'+
      '<button data-go="momo" onclick="go(\'momo\')"><i>↔</i>MoMo</button>'+
      '<button data-go="more" onclick="go(\'more\')"><i>▦</i>More</button>';
    }
    const page=document.body.dataset.page||'dashboard';
    bar.querySelectorAll('[data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===page||(b.dataset.go==='more'&&!['dashboard','transactions','momo'].includes(page))));
  }
  function improveSidebar(){
    document.querySelectorAll('.sidebar .navlabel').forEach((label,i)=>{
      if(label.dataset.uxReady==='1')return;
      const nav=label.nextElementSibling;if(!nav||!nav.classList.contains('nav'))return;
      label.dataset.uxReady='1';label.classList.add('ux-nav-label');label.tabIndex=0;label.setAttribute('role','button');label.setAttribute('aria-expanded','true');
      const chev=document.createElement('span');chev.className='ux-chevron';chev.textContent='⌄';label.appendChild(chev);
      const toggle=()=>{const open=label.getAttribute('aria-expanded')!=='true';label.setAttribute('aria-expanded',String(open));nav.hidden=!open;};
      label.addEventListener('click',toggle);label.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
      if(i>1&&window.matchMedia('(max-width:700px)').matches){label.setAttribute('aria-expanded','false');nav.hidden=true;}
    });
  }
  function enhanceTransactions(){
    const summary=document.getElementById('txSummary'),table=document.getElementById('txTable');
    if(!summary||!table||summary.dataset.uxEmptyReady==='1')return;
    const count=Number(summary.querySelector('.statvalue')?.textContent||0);
    if(count!==0)return;
    summary.dataset.uxEmptyReady='1';
    const note=document.createElement('section');note.className='ux-empty';
    note.innerHTML='<h3>No matching personal or business records</h3><p>MTN MoMo activity is intentionally kept in its separate register. Changing this filter will not move or duplicate wallet transactions.</p><div class="ux-actions"><button class="btn primary" type="button" onclick="openTx()">＋ Add a record</button><button class="btn" type="button" onclick="go(\'momo\')">Open MTN MoMo activity</button><button class="btn" type="button" onclick="go(\'import\')">Import a statement</button></div>';
    summary.appendChild(note);
  }
  const baseMomo=window.momoActivity;
  function enhanceMomo(v){
    if(!v)return;
    const all=typeof momoActivityTransactions==='function'?momoActivityTransactions():[];
    const range=typeof momoActivityRange!=='undefined'?momoActivityRange:{from:'',to:''},from=range.from||'',to=range.to||'';
    const rows=all.filter(t=>/^\d{4}-\d{2}-\d{2}$/.test(String(t.date||''))&&(!from||t.date>=from)&&(!to||t.date<=to));
    const main=rows.filter(t=>!/(?:-FEE|-ELEVY)$/i.test(String(t.txId||''))&&!/transaction fee|e-levy/i.test(String(t.sourceTransactionType||t.description||'')));
    const received=main.filter(t=>t.type==='Income').reduce((n,t)=>n+Number(t.amount||0),0);
    const sent=main.filter(t=>t.type==='Expense').reduce((n,t)=>n+Number(t.amount||0),0);
    const fees=rows.filter(t=>/(?:-FEE)$/i.test(String(t.txId||''))||/transaction fee/i.test(String(t.sourceTransactionType||t.description||''))).reduce((n,t)=>n+Number(t.amount||0),0);
    const levy=rows.filter(t=>/(?:-ELEVY)$/i.test(String(t.txId||''))||/e-levy/i.test(String(t.sourceTransactionType||t.description||''))).reduce((n,t)=>n+Number(t.amount||0),0);
    const net=Math.round((received-sent-fees-levy+Number.EPSILON)*100)/100;
    const stats=v.querySelector('.grid.stats');
    if(stats&&!v.querySelector('#uxMomoNet')){
      const card=document.createElement('div');card.id='uxMomoNet';card.className='card';
      card.innerHTML='<div class="stathead"><span>Net after charges</span><span class="staticon">∑</span></div><div class="statvalue '+(net>=0?'positive':'negative')+'">'+money(net)+'</div><div class="statnote">Received − sent − fees − E-Levy</div>';
      stats.appendChild(card);
      const note=document.createElement('p');note.className='ux-net-note';note.textContent='Net wallet movement is an activity measure, not profit or personal income. Fees and E-Levy are deducted separately from transfer amounts.';
      stats.insertAdjacentElement('afterend',note);
    }
    const categories=new Map();
    main.forEach(t=>{
      const context=String(t.transactionContext||'').trim();
      const category=context==='Forex'?'Forex':String(t.category||'').trim()||'Needs review';
      const key=category.toLowerCase();
      const item=categories.get(key)||{name:category,in:0,out:0,count:0};
      if(t.type==='Income')item.in+=Number(t.amount||0);else if(t.type==='Expense')item.out+=Number(t.amount||0);
      item.count++;categories.set(key,item);
    });
    if(!v.querySelector('#uxMomoClassificationSummary')){
      const section=document.createElement('section');section.id='uxMomoClassificationSummary';section.className='card';section.style.margin='14px 0';
      const list=[...categories.values()].sort((a,b)=>(b.in+b.out)-(a.in+a.out));
      section.innerHTML='<div class="cardtitle"><h3>Activity by your classifications</h3><span class="pill">'+list.length+' categories</span></div><p class="ux-subtitle">These totals describe MoMo transaction labels only. They do not post money into Personal, Business, Forex or Investment ledgers.</p>'+
        (list.length?'<div class="ux-category-list">'+list.map(x=>'<article class="ux-category"><b>'+esc(x.name)+'</b><small>'+x.count+' wallet movements</small><div class="ux-flow"><span class="positive">Received '+money(x.in)+'</span><span class="negative">Sent '+money(x.out)+'</span></div></article>').join('')+'</div>':'<div class="empty">No classified movements in this period.</div>');
      const people=v.querySelector('.momo-party')?.closest('section')||v.querySelectorAll('section.card')[v.querySelectorAll('section.card').length-1];
      if(people)people.insertAdjacentElement('beforebegin',section);else v.appendChild(section);
    }
    // Make counterparty names easier to scan and avoid clipped amounts on phones.
    v.querySelectorAll('.momo-party .pname').forEach(el=>{const name=el.childNodes[0];if(name&&name.nodeType===Node.TEXT_NODE)name.textContent=String(name.textContent||'').replace(/\s+/g,' ').trim();});
  }
  if(typeof baseMomo==='function'){
    window.momoActivity=function(v){baseMomo(v);enhanceMomo(v);};
  }
  function refresh(){
    addStyle();improveMobileNavigation();improveSidebar();enhanceTransactions();
    if(document.body.dataset.page==='momo')enhanceMomo(document.getElementById('view'));
  }
  document.addEventListener('DOMContentLoaded',refresh);
  const originalFilterTx=window.filterTx;
  if(typeof originalFilterTx==='function')window.filterTx=function(){const result=originalFilterTx.apply(this,arguments);setTimeout(enhanceTransactions,0);return result;};
  const originalGo=window.go;
  if(typeof originalGo==='function')window.go=function(){const result=originalGo.apply(this,arguments);setTimeout(refresh,0);return result;};
  const originalRender=window.render;
  if(typeof originalRender==='function')window.render=function(){const result=originalRender.apply(this,arguments);setTimeout(refresh,0);return result;};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh);else refresh();
})();
