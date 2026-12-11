(function(){
  'use strict';
  if(window.__cediGlobalInteractionsInstalled)return;
  window.__cediGlobalInteractionsInstalled=true;

  const closest=(target,selector)=>target&&target.closest?target.closest(selector):null;
  const isInteractive=el=>!!closest(el,'button,a,input,select,textarea,summary,[contenteditable="true"]');
  const isActionControl=el=>!!closest(el,'button,a,input,select,textarea,summary,[contenteditable="true"]');
  const route=(el)=>{
    if(el.hasAttribute('data-clp-tx-month')&&typeof window.openTxTypeFilter==='function'){
      window.openTxTypeFilter(el.getAttribute('data-clp-tx-type')||'',el.getAttribute('data-clp-tx-month'));
      return true;
    }
    const page=el.getAttribute('data-clp-go');
    if(page&&typeof window.go==='function'){window.go(page);return true;}
    const typeFilter=el.getAttribute('data-clp-tx-type');
    if(typeFilter!==null&&typeof window.openTxTypeFilter==='function'){window.openTxTypeFilter(typeFilter);return true;}
    const filter=el.getAttribute('data-clp-tx-filter');
    if(filter!==null&&typeof window.openTxQuickFilter==='function'){window.openTxQuickFilter(filter);return true;}
    const type=el.getAttribute('data-clp-record-type'),id=el.getAttribute('data-clp-record-id');
    if(type&&id&&typeof window.openRecordDetail==='function'){window.openRecordDetail(type,id);return true;}
    return false;
  };

  document.addEventListener('click',event=>{
    const el=closest(event.target,'[data-clp-go],[data-clp-tx-filter],[data-clp-tx-type],[data-clp-tx-month],[data-clp-record-type][data-clp-record-id]');
    if(!el||event.defaultPrevented)return;
    const actionControl=closest(event.target,'button,a,input,select,textarea,summary,[contenteditable="true"]');
    if(actionControl&&actionControl!==el)return;
    if(el!==event.target&&isInteractive(event.target)&&!el.matches('button,a,[role="button"]'))return;
    if(route(el)){event.preventDefault();}
  });

  document.addEventListener('keydown',event=>{
    if(event.key!=='Enter'&&event.key!==' ')return;
    const el=closest(event.target,'[data-clp-go],[data-clp-tx-filter],[data-clp-tx-type],[data-clp-tx-month],[data-clp-record-type][data-clp-record-id]');
    if(!el||isActionControl(event.target)||isInteractive(el)||el.tagName==='BUTTON'||el.tagName==='A')return;
    if(route(el)){event.preventDefault();}
  });

  const style=document.createElement('style');
  style.id='cedi-global-drilldown-style';
  style.textContent=[
    '[data-clp-go],[data-clp-tx-filter],[data-clp-tx-type],[data-clp-tx-month],[data-clp-record-type][data-clp-record-id]{cursor:pointer;touch-action:manipulation}',
    '[data-clp-go]:focus-visible,[data-clp-tx-filter]:focus-visible,[data-clp-tx-type]:focus-visible,[data-clp-record-type][data-clp-record-id]:focus-visible{outline:3px solid #d6a72c;outline-offset:2px}',
    '.personal-hero-stats>button,.biz-compact-metrics>button,.biz-ledger-metrics>button{font:inherit;color:inherit;text-align:left;cursor:pointer;touch-action:manipulation}',
    '.personal-hero-stats>button{border:0;background:transparent;padding:0;min-width:0}',
    '.biz-compact-metrics>button,.biz-ledger-metrics>button{border:0;background:transparent;padding:0;min-width:0}',
    '@media(max-width:700px){.personal-hero-stats>button,.biz-compact-metrics>button,.biz-ledger-metrics>button{min-height:48px}}'
  ].join('\n');
  document.head.appendChild(style);
})();