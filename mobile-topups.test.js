'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const dashboard=fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8');

const start=html.indexOf('function smartCategory(');
const end=html.indexOf('function guessCategoryOffline(',start);
assert.ok(start>=0&&end>start,'smartCategory must exist');
const smart=html.slice(start,end);
const topupRule=smart.indexOf('const topupText=lower+');
const userRules=smart.indexOf("Object.entries(db.rules||{})");
const specificClassifier=smart.indexOf('classifyPersonalTransaction(text');
assert.ok(topupRule>=0&&userRules>topupRule&&specificClassifier>userRules,
  'airtime and data bundle semantics must outrank learned merchant and generic rules');
assert.match(html,/function mobileTopupCategory/);
assert.match(html,/type:mobileTopupCategory\(x\.description\|\|x\.notes\|\|''/);
assert.match(html,/if\(topup&&t\.type!=='Expense'\)\{t\.type='Expense'/);
assert.match(html,/function afterTxSaved\(t\)[\s\S]*?if\(topup\)\{t\.type='Expense';t\.category=topup;t\.suggestedCategory=topup;\}/,'newly saved airtime and data purchases must be forced to expenses');
assert.match(html,/let topupNormalizationDone=false;[\s\S]*?audit\('Mobile top-up direction\/category corrected'/,'existing saved top-up records must be corrected once at app startup and recorded in the audit trail');
assert.match(html,/Airtime\/data purchases are expenses/);
assert.match(html,/if\(!isOutgoingPurchase&&\(guess==='Airtime'\|\|guess==='Data bundles'\)\)return 'Unclassified — review'/,'a transfer row must not inherit an airtime/data label from an adjacent PDF continuation row');
assert.match(html,/id="txSummary"/);

assert.match(smart,/data\[ -\]\?\(\?:bundle\|package\|plan\)/);
assert.ok(smart.includes('airtime|mtnonlineairtimevendor|airtimevendor|buy airtime|airtime purchase|top[ -]?up'),'airtime must be recognized independently of learned merchant rules');
assert.match(dashboard,/Data bundle purchases/);
assert.match(dashboard,/var isTopup=function\(t\)/);
assert.match(dashboard,/source==='MTN MoMo'&&sourceType&&\(!\(\/\^\(\?:PAYMENT\|CUSTOM_PAYMENT\)\$\//,'legacy MoMo transfers must not be counted as airtime expenses');
assert.match(html,/const fixedType=sourceType==='CASH_IN'\?'Income'/,'statement transaction types must override misleading balance direction for cash-in/out and debit rows');
assert.match(html,/if\(\['Airtime','Data bundles'\]\.includes\(String\(t\.category\|\|''\)\)&&!isTopupType\)/,'stale Airtime labels on non-purchase MoMo transfers must be removed');
assert.match(dashboard,/!isTopup\(t\).*excluded/);
assert.match(dashboard,/t\.type==='Expense'\|\|isTopup\(t\)/);
assert.match(html,/openTxQuickFilter\('data'\)/);
assert.match(html,/'Airtime',\s*'Data bundles'/);
assert.match(html,/function filterTx\(\)[\s\S]*?t\.description\+' '\+t\.category/);

const engine=require('./statement-import-engine');
assert.equal(engine.classifyMomo('PAYMENT','out','MTN data bundle purchase','MTN'),'Data bundles');
assert.equal(engine.classifyMomo('PAYMENT','out','MTNONLINEAIRTIMEVENDOR','MTN Airtime'),'Airtime');
console.log('mobile top-up tests passed: data bundles and airtime remain separately classifiable and searchable');

assert.ok(html.includes('const topupCategory=t=>{')&&html.includes("return purchase&&typeof mobileTopupCategory==='function'?mobileTopupCategory"),'budget progress must count genuine airtime/data purchases under their expense category');
assert.match(dashboard,/var used=monthTx\.filter\(function\(t\)\{var topup=isTopup\(t\)\?/,'budget-exceeded alerts must include mobile top-ups');
assert.match(dashboard,/var inc=t\.type==='Income'&&!isTopup\(t\)/,'misclassified airtime/data purchases must display as outgoing expenses in recent activity');
