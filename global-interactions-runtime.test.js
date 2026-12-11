'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/global-interactions.js'),'utf8');
const listeners={};
const opened=[];
const styles=[];
const window={
  __cediGlobalInteractionsInstalled:false,
  openRecordDetail:(type,id)=>opened.push({type,id}),
  go:page=>opened.push({page}),
  openTxTypeFilter:(type,month)=>opened.push({type,month}),
  openTxQuickFilter:filter=>opened.push({filter})
};
const document={
  addEventListener:(name,fn)=>{listeners[name]=fn;},
  createElement:()=>({id:'',textContent:''}),
  head:{appendChild:el=>styles.push(el)}
};
vm.runInNewContext(source,{window,document});
assert.equal(typeof listeners.click,'function','Global click listener must install');
assert.equal(typeof listeners.keydown,'function','Global keyboard listener must install');
assert.equal(styles.length,1,'Global interaction styles must install');
const record={
  tagName:'DIV',
  closest:selector=>selector.includes('[data-clp-record-type]')?record:null,
  matches:selector=>selector.includes('[role="button"]'),
  hasAttribute:()=>false,
  getAttribute:name=>({'data-clp-record-type':'investment-tx','data-clp-record-id':'inv-1'}[name]??null)
};
const span={closest:selector=>{
  if(selector.startsWith('button,a,input'))return null;
  if(selector.includes('[data-clp-record-type]'))return record;
  return null;
}};
let prevented=false;
listeners.click({target:span,defaultPrevented:false,button:0,preventDefault:()=>{prevented=true;}});
assert.deepEqual(opened[0],{type:'investment-tx',id:'inv-1'},'Tapping record text must open its detail');
assert.equal(prevented,true,'Handled taps must prevent default navigation');
let keyPrevented=false;
listeners.keydown({target:record,key:'Enter',preventDefault:()=>{keyPrevented=true;}});
assert.deepEqual(opened[1],{type:'investment-tx',id:'inv-1'},'Enter must open a focused record');
assert.equal(keyPrevented,true,'Handled keyboard activation must prevent default');
let spacePrevented=false;
listeners.keydown({target:record,key:' ',preventDefault:()=>{spacePrevented=true;}});
assert.deepEqual(opened[2],{type:'investment-tx',id:'inv-1'},'Space must open a focused record');
assert.equal(spacePrevented,true);
const button={closest:selector=>{
  if(selector.startsWith('button,a,input'))return button;
  if(selector.includes('[data-clp-record-type]'))return record;
  return null;
}};
listeners.click({target:button,defaultPrevented:false,button:0,preventDefault:()=>{}});
assert.equal(opened.length,3,'Nested action buttons must not trigger the parent record action');
listeners.keydown({target:button,key:'Enter',preventDefault:()=>{}});
assert.equal(opened.length,3,'Nested action buttons must keep their own keyboard behavior');
console.log('global interaction runtime tests passed: record tap, Enter, Space and nested controls');
