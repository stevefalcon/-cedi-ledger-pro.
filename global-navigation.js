(function(){
  'use strict';
  if(window.__cediGlobalNavigationInstalled)return;
  window.__cediGlobalNavigationInstalled=true;

  const nativeGo=window.go;
  const nativeGoBack=window.goBack;
  const nativeSetWS=window.setWS;
  if(typeof nativeGo!=='function'||typeof nativeGoBack!=='function')return;

  let currentPage='dashboard';
  let sequence=0;
  const currentWorkspace=()=>document.querySelector('[data-workspace].on')?.dataset.workspace||'all';
  const makeState=(page,workspace,seq)=>({
    cediLedgerPro:true,
    page:page||currentPage,
    workspace:workspace||currentWorkspace(),
    txQuickSearch:String(window.txQuickSearch||''),
    seq:Number(seq||0)
  });
  const stateUrl=()=>window.location.pathname+window.location.search;
  const existing=window.history.state;
  if(existing&&existing.cediLedgerPro){
    currentPage=existing.page||'dashboard';
    sequence=Number(existing.seq||0);
  }else{
    window.history.replaceState(makeState(currentPage,currentWorkspace(),0),'',stateUrl());
  }

  window.go=function(nextPage,trackHistory=true){
    const next=String(nextPage||'dashboard');
    if(trackHistory&&next!==currentPage){
      sequence++;
      window.history.pushState(makeState(next,currentWorkspace(),sequence),'',stateUrl());
    }
    currentPage=next;
    return nativeGo(next,trackHistory);
  };

  if(typeof nativeSetWS==='function'){
    window.setWS=function(nextWorkspace){
      const next=String(nextWorkspace||'all');
      if(['all','personal','business'].includes(next)&&next!==currentWorkspace()){
        sequence++;
        window.history.pushState(makeState(currentPage,next,sequence),'',stateUrl());
      }
      return nativeSetWS(next);
    };
  }

  window.goBack=function(){
    if(window.history.state?.cediLedgerPro&&Number(window.history.state.seq||0)>0){
      window.history.back();
      return;
    }
    return nativeGoBack();
  };

  window.addEventListener('popstate',function(event){
    const state=event.state;
    if(!state||!state.cediLedgerPro)return;
    const targetPage=state.page||'dashboard';
    const targetSequence=Number(state.seq||0);
    if(targetPage!==currentPage&&typeof navigationHistory!=='undefined'&&Array.isArray(navigationHistory)){
      if(targetSequence>sequence)navigationHistory.push(currentPage);
      else navigationHistory.pop();
    }
    const targetWorkspace=['all','personal','business'].includes(state.workspace)?state.workspace:'all';
    window.txQuickSearch=String(state.txQuickSearch||'');
    if(targetWorkspace!==currentWorkspace()&&typeof nativeSetWS==='function'){
      nativeSetWS(targetWorkspace);
    }
    currentPage=targetPage;
    nativeGo(targetPage,false);
    sequence=targetSequence;
  });

  if(currentPage!=='dashboard'){
    const savedWorkspace=existing&&existing.cediLedgerPro?existing.workspace:currentWorkspace();
    if(['all','personal','business'].includes(savedWorkspace)&&savedWorkspace!==currentWorkspace()&&typeof nativeSetWS==='function')nativeSetWS(savedWorkspace);
    nativeGo(currentPage,false);
  }

  document.addEventListener('keydown',function(event){
    const key=String(event.key||'').toLowerCase();
    if((event.ctrlKey||event.metaKey)&&key==='/'){
      event.preventDefault();
      const search=document.getElementById('globalSearch');
      if(search){search.focus();search.select();}
      return;
    }
    if(key==='escape'){
      const search=document.getElementById('globalSearch');
      if(search&&document.activeElement===search)search.blur();
      if(typeof window.closeGlobalSearch==='function')window.closeGlobalSearch();
    }
  });


  const sidebar=document.getElementById('sidebar');
  const navGroups=[];
  if(sidebar){
    Array.from(sidebar.querySelectorAll('.navlabel')).forEach((label,index)=>{
      const nav=label.nextElementSibling;
      if(!nav||!nav.classList.contains('nav'))return;
      const section=document.createElement('section');
      section.className='nav-section'+(index===0?' is-open':'');
      const heading=document.createElement('button');
      heading.type='button';
      heading.className='nav-section-toggle';
      heading.setAttribute('aria-expanded',index===0?'true':'false');
      heading.innerHTML='<span>'+label.textContent+'</span><span class="nav-section-chevron" aria-hidden="true">⌄</span>';
      label.replaceWith(section);
      section.append(heading,nav);
      navGroups.push({section,heading,nav});
      if(index!==0)nav.hidden=true;
      heading.addEventListener('click',()=>{
        const open=heading.getAttribute('aria-expanded')!=='true';
        heading.setAttribute('aria-expanded',String(open));
        section.classList.toggle('is-open',open);
        nav.hidden=!open;
      });
    });
  }
  const syncNavigationState=()=>{
    document.querySelectorAll('.sidebar [data-page]').forEach(button=>{
      const active=button.dataset.page===currentPage;
      button.classList.toggle('active',active);
      button.setAttribute('aria-current',active?'page':'false');
      if(active){
        const group=navGroups.find(x=>x.section===button.closest('.nav-section'));
        if(group){group.heading.setAttribute('aria-expanded','true');group.heading.classList.add('is-current');group.section.classList.add('is-open');group.nav.hidden=false;}
      }
    });
    document.querySelectorAll('#tabbar [data-go]').forEach(button=>{
      const active=button.dataset.go===currentPage||(button.dataset.go==='more'&&!['dashboard','debts','savings'].includes(currentPage));
      button.classList.toggle('on',active);
      button.setAttribute('aria-current',active?'page':'false');
    });
  };
  syncNavigationState();
  const nativeGoForSync=window.go;
  if(typeof nativeGoForSync==='function'&&!nativeGoForSync.__cediNavSync){
    const wrappedGo=function(){const result=nativeGoForSync.apply(this,arguments);syncNavigationState();return result;};
    wrappedGo.__cediNavSync=true;
    window.go=wrappedGo;
  }
  const navStyle=document.createElement('style');
  navStyle.textContent=`
    .nav-section{margin:0 0 7px}
    .nav-section-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;border:0;background:transparent;color:#91a9bc;padding:12px 12px 7px;font-size:10px;font-weight:850;letter-spacing:1.15px;text-align:left;text-transform:uppercase;cursor:pointer}
    .nav-section-toggle:hover,.nav-section-toggle:focus-visible{color:#fff}
    .nav-section-chevron{font-size:15px;transition:transform .16s}
    .nav-section-toggle[aria-expanded="true"] .nav-section-chevron{transform:rotate(180deg)}
    .nav-section-toggle.is-current{color:#e6c66a}
    .nav-section .nav[hidden]{display:none}
  `;
  document.head.appendChild(navStyle);

  const style=document.createElement('style');
  style.id='cedi-global-interaction-style';
  style.textContent=[
    'button,a,[role="button"]{touch-action:manipulation}',
    'button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,[role="button"]:focus-visible{outline:3px solid #d6a72c!important;outline-offset:2px}',
    '@media(max-width:700px){.nav button,.workspace-back,.workspace-modes button,.workspace-quick-nav button,.tabbar button,.btn,.btn.sm,.close,.personal-action-main,.personal-action-secondary,.personal-stat-card,.personal-tool,.personal-alert-row,.personal-activity-row,.personal-account,.biz-home-tile,.biz-action-main,.biz-action-secondary,.biz-compact-actions button,.biz-compact-links button,.biz-combined-card,.biz-alert-row,.biz-activity-row{min-height:44px}input,select,textarea{min-height:44px;font-size:16px}.workspace-quick-nav{scroll-behavior:smooth;overscroll-behavior-x:contain}.tablewrap{overscroll-behavior-x:contain}.topbar{padding-left:12px;padding-right:12px}.topbar h1{font-size:16px}}',
    '@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;transition-duration:.01ms!important}}'
  ].join('\n');
  document.head.appendChild(style);
})();