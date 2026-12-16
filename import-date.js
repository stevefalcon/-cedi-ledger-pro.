(function(root){
  'use strict';
  const MONTHS={jan:1,january:1,feb:2,february:2,mar:3,march:3,apr:4,april:4,may:5,jun:6,june:6,jul:7,july:7,aug:8,august:8,sep:9,sept:9,september:9,oct:10,october:10,nov:11,november:11,dec:12,december:12};
  function build(y,m,d){
    y=Number(y);m=Number(m);d=Number(d);
    if(!Number.isInteger(y)||!Number.isInteger(m)||!Number.isInteger(d)||y<1900||y>2200)return '';
    const date=new Date(Date.UTC(y,m-1,d));
    if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)return '';
    return [String(y).padStart(4,'0'),String(m).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
  }
  function parse(value){
    let s=String(value||'').trim().replace(/^[,.;]+|[,.;]+$/g,'');
    if(!s)return '';
    s=s.replace(/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\\s+/i,'')
       .replace(/^(\\d{1,2})(?:st|nd|rd|th)\\b/i,'$1')
       .replace(/,(?=\\s*20\\d{2}\\b)/g,'')
       .replace(/\\s+/g,' ').trim();
    let m=s.match(/^(20\d{2})-(\d{1,2})-(\d{1,2})$/);
    if(m)return build(m[1],m[2],m[3]);
    m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](20\d{2})$/);
    if(m)return build(m[3],m[2],m[1]);
    m=s.match(/^(\d{1,2})[-\s]+([A-Za-z]+)[,\s-]+(20\d{2})$/);
    if(m){const month=MONTHS[m[2].toLowerCase()];return month?build(m[3],month,m[1]):'';}
    m=s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(20\d{2})$/);
    if(m){const month=MONTHS[m[1].toLowerCase()];return month?build(m[3],month,m[2]):'';}
    return '';
  }
  function parsePartial(value,referenceDate){
    const reference=parse(referenceDate);
    if(!reference)return '';
    const year=Number(reference.slice(0,4));
    const s=String(value||'').trim().replace(/^[,.;]+|[,.;]+$/g,'');
    let m=s.match(/^([A-Za-z]+)\s+(\d{1,2})$/);
    if(m){const month=MONTHS[m[1].toLowerCase()];return month?build(year,month,m[2]):'';}
    m=s.match(/^(\d{1,2})[-\s]+([A-Za-z]+)$/);
    if(m){const month=MONTHS[m[2].toLowerCase()];return month?build(year,month,m[1]):'';}
    return '';
  }
  const api={parse,parsePartial};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.PocketFinanceImportDate=api;
})(typeof window!=='undefined'?window:globalThis);
