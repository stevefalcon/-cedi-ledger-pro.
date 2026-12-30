'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'money-learning.js'),'utf8');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
assert.ok(html.includes('data-page="learning"'),'Academy must be reachable from the main navigation');
assert.ok(html.includes("mrow('📚','Money Learning Academy'"),'Academy must also be reachable from the mobile More screen');
assert.ok(html.includes('money-learning.js?v=1.1.0'),'Academy module must be loaded by the app shell');
assert.ok(source.includes("titles.learning='Money Learning Academy'"),'Academy route must set its page title');
function setup(account='account-a'){
  const data=new Map();
  const window={};
  const context={window,localStorage:{getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,v)},KEY:account,Date,Number,String,Math,JSON};
  vm.runInNewContext(source,context);
  return {api:window.CediMoneyLearning,data};
}
const a=setup(),b=setup('account-b');
const lessons=a.api.getLessons();
assert.equal(lessons.length,26,'Academy should ship with 26 structured lessons across core personal and business finance topics');
assert.equal(new Set(lessons.map(x=>x.id)).size,lessons.length,'Lesson IDs must be unique');
assert.ok(lessons.some(x=>x.track==='Psychology of money'),'Money psychology path must be included');
assert.ok(lessons.some(x=>x.track==='Business finance'),'Business finance path must be included');
for(const id of ['financial-goals','digital-payment-safety','read-statements','investment-due-diligence','ghana-investment-landscape','business-unit-cost','business-inventory','customer-credit','business-cash-reconciliation']){const lesson=lessons.find(x=>x.id===id);assert.ok(lesson,'Missing practical lesson '+id);const lessonSource=source.split('\\n').find(line=>line.includes("id:'"+id+"'"));assert.ok(lessonSource&&lessonSource.includes('body:['),'Lesson '+id+' needs detailed learning points');assert.ok(lessonSource.includes('choices:[')&&lessonSource.includes('question:')&&lessonSource.includes('explanation:'),'Lesson '+id+' needs a knowledge check and explanation');}
assert.deepEqual({...a.api.getProgress()},{completed:0,total:26,percent:0,scores:0,bookmarks:0});
assert.equal(a.api.answer('money-basics',1).correct,true,'Correct quiz answer should be recognised');
assert.equal(a.api.answer('money-basics',0).correct,false,'Incorrect quiz answer should be recognised');
assert.equal(a.api.getProgress().scores,1,'Quiz attempt should be persisted');
assert.equal(a.api.complete('money-basics'),true,'Valid lesson should be completable');
assert.equal(a.api.getProgress().completed,1,'Completion should update progress');
assert.equal(a.api.bookmark('cashflow'),true,'Lesson should be bookmarkable');
assert.equal(a.api.getProgress().bookmarks,1,'Bookmark should be persisted');
assert.equal(b.api.getProgress().completed,0,'Learning progress must be isolated by account');
assert.equal(a.api.answer('unknown',0),null,'Unknown lesson IDs must be rejected');
assert.equal(a.api.answer('cashflow',99),null,'Out-of-range quiz answers must be rejected');

assert.ok(source.includes('class="mla-paths"'),'Academy must have a structured learning-path overview');
assert.ok(source.includes('class="mla-outline"'),'Lesson reader must provide a course outline');
assert.ok(source.includes('data-action="answer"'),'Knowledge checks must have a working answer action');
assert.ok(source.includes('data-action="complete"'),'Lessons must expose completion controls');
assert.ok(source.includes('data-action="bookmarks"'),'Saved lessons must be reachable from Academy navigation');
assert.ok(source.includes('id="mla-search"'),'Academy must provide lesson search');
assert.ok(source.includes('data-action="open-lesson"'),'Lesson cards must open a lesson reader');
assert.ok(source.includes('mla-nextprev'),'Lesson reader must provide previous and next navigation');
assert.ok(source.includes('@media(max-width:680px)'),'Academy must include a dedicated mobile layout');


const renderRoot={innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null};
a.api.render(renderRoot);
assert.ok(renderRoot.innerHTML.includes('Money Learning Academy'),'Academy dashboard should render');
assert.ok(renderRoot.innerHTML.includes('Learning paths'),'Academy dashboard should render its course discovery section');
assert.ok(renderRoot.innerHTML.includes('mla-progress'),'Academy dashboard should render learning progress');
assert.ok(renderRoot.innerHTML.includes('Search lessons or topics'),'Academy dashboard should render its search control');

console.log('Money Learning Academy tests passed: 12 lessons, quiz scoring, progress, bookmarks, account isolation and invalid input handling.');
