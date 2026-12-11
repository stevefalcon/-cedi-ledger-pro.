'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const dashboard=fs.readFileSync(path.join(__dirname,'../public/personal-dashboard.js'),'utf8');

const start=html.indexOf('function smartCategory(');
const end=html.indexOf('function guessCategoryOffline(',start);
assert.ok(start>=0&&end>start,'smartCategory must exist');
const smart=html.slice(start,end);
const userRules=smart.indexOf("Object.entries(db.rules||{})");
const dataRule=smart.indexOf("return 'Data bundles'");
const airtimeRule=smart.indexOf("return 'Airtime'");
const specificClassifier=smart.indexOf('classifyPersonalTransaction(text');
assert.ok(userRules>=0&&dataRule>userRules&&airtimeRule>dataRule&&specificClassifier>airtimeRule,
  'manual merchant rules must win, then mobile data and airtime must be classified before broad utility rules');

assert.match(smart,/data\[ -\]\?\(\?:bundle\|package\|plan\)/);
assert.match(smart,/airtime\|mtnonlineairtimevendor\|airtimevendor\|top\[ -\]\?up/);
assert.match(dashboard,/Data bundle purchases/);
assert.match(html,/openTxQuickFilter\('data'\)/);
assert.match(html,/'Airtime',\s*'Data bundles'/);
assert.match(html,/function filterTx\(\)[\s\S]*?t\.description\+' '\+t\.category/);

const engine=require('../public/statement-import-engine');
assert.equal(engine.classifyMomo('PAYMENT','out','MTN data bundle purchase','MTN'),'Data bundles');
assert.equal(engine.classifyMomo('PAYMENT','out','MTNONLINEAIRTIMEVENDOR','MTN Airtime'),'Airtime');
console.log('mobile top-up tests passed: data bundles and airtime remain separately classifiable and searchable');
