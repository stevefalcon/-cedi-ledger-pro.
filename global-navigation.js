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