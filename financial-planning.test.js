'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const appVersion=require('./package.json').version;
require('./financial-planning.js');
const core=globalThis.PocketFinancePlanningCore;
assert.ok(core,'planning calculation helpers must be exported for deterministic tests');

const safe=core.computeSafeToSpend({cash:1000,bills:200,debts:100,goals:100,days:10,spent:20});
assert.equal(safe.reserve,600,'safe-to-spend must reserve bills, debt repayments and planned savings without a Susu category');
assert.equal(safe.verified,true,'safe-to-spend calculations from verified wallet cash must be marked verified');
assert.equal(Object.prototype.hasOwnProperty.call(safe,'susu'),false,'the personal plan must not expose or calculate Susu commitments');
assert.equal(safe.daily,60,'daily allowance must divide the remaining personal cash by days to payday');
assert.equal(safe.left,60,'daily allowance must not deduct recorded expenses twice because current wallet balances already include them');
const short=core.computeSafeToSpend({cash:100,bills:150,days:5});
assert.equal(short.daily,0,'negative available cash must never create a positive allowance');
assert.equal(short.shortfall,50,'the uncovered commitment amount must be visible');

const tx=[
 {date:'2026-09-03',type:'Expense',category:'Food / household',amount:100},
 {date:'2026-10-03',type:'Expense',category:'Food / household',amount:200},
 {date:'2026-11-03',type:'Expense',category:'Food / household',amount:300},
 {date:'2026-09-05',type:'Expense',category:'Transport / fuel',amount:30},
 {date:'2026-11-05',type:'Expense',category:'Transport / fuel',amount:60},
 {date:'2026-10-08',type:'Expense',category:'Internal Transfer',amount:5000},
 {date:'2026-11-09',type:'Expense',category:'Debt repayment',amount:400}
];
const suggestions=core.buildBudgetSuggestions(tx,'2026-12',[]);
const food=suggestions.find(x=>x.category==='Food / household');
const transport=suggestions.find(x=>x.category==='Transport / fuel');
assert.equal(food.average,200,'budget suggestions must use the three completed months');
assert.equal(food.suggested,200,'suggested cap must use historical average spending');
assert.equal(transport.average,30,'months with no category spend must be included as zero in the average');
assert.equal(suggestions.some(x=>x.category==='Internal Transfer'),false,'transfers must not be budgeted as expenses');
assert.equal(suggestions.some(x=>x.category==='Debt repayment'),false,'loan principal repayments must not be treated as ordinary spending');

const monthly=core.recurringOccurrences([{id:'r1',name:'Monthly rent',amount:500,frequency:'monthly',nextDue:'2026-01-31',anchorDay:31}], '2026-02-01','2026-04-30');
assert.deepEqual(monthly.map(x=>x.date),['2026-02-28','2026-03-31','2026-04-30'],'monthly recurrence must retain the original day when months have different lengths');
const weekly=core.recurringOccurrences([{id:'r2',name:'Weekly dues',amount:20,frequency:'weekly',nextDue:'2026-12-01'}], '2026-12-01','2026-12-22');
assert.deepEqual(weekly.map(x=>x.date),['2026-12-01','2026-12-08','2026-12-15','2026-12-22']);
const yearly=core.recurringOccurrences([{id:'r3',name:'Annual renewal',amount:120,frequency:'yearly',nextDue:'2026-02-28',anchorDay:28}], '2026-01-01','2027-03-01');
assert.deepEqual(yearly.map(x=>x.date),['2026-02-28','2027-02-28']);

const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'./sw.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(__dirname,'package.json'),'utf8'));
const moduleSource=fs.readFileSync(path.join(__dirname,'./financial-planning.js'),'utf8');
assert.doesNotMatch(html,/data-page="susu"|Susu circles|susu dues/i,'the app must not expose a Susu feature or reminders');
assert.doesNotMatch(moduleSource,/susu/i,'personal planning must not contain Susu calculations or labels');
assert.match(html,/data-page="planning"/,'financial planning must be reachable from the navigation');
assert.match(html,/planning:financialPlanning/,'the planning page must be registered with the app router');
assert.match(html,/personalBudgetTransactions\(\)/,'budget calculations must use personal transactions, not mixed business wallet activity');
assert.match(html,/workspace:WS/,'daily cash-up records must retain the selected workspace');
assert.match(html,/const accounts=WS==='all'\?db\.accounts:db\.accounts\.filter\(a=>wsOf\(a\)===WS\)/,'daily cash-up must reconcile only the selected workspace unless Both is selected');
assert.ok(html.includes('financial-planning.js?v='+appVersion),'the planning module must load in the web and Android app');
assert.ok(html.includes("const APP_VERSION='"+appVersion+"';"),'release version must be aligned');
assert.ok(sw.includes('cedi-ledger-pro-shell-v'+appVersion.replace(/\./g,'-')),'offline shell cache must be bumped');
assert.match(sw,/financial-planning\.js/,'planning module must be precached for offline use');
assert.match(moduleSource,/root\.safeToSpend=function/,'safe-to-spend must use the corrected personal-only calculation');
assert.match(moduleSource,/const invalidAccounts=balances\.filter\(row=>row\.value===null\|\|row\.value===undefined\|\|row\.value===''\|\|!Number\.isFinite\(Number\(row\.value\)\)\)/,'invalid wallet balances must be retained as explicit safe-to-spend blockers, not converted to zero');
assert.match(moduleSource,/if\(!data\.personal\.verified\)return \{verified:false,invalidWallets:data\.personal\.invalidAccounts/,'safe-to-spend must fail closed and identify affected personal wallets');
assert.match(moduleSource,/const forecast=p\.verified\?round\(p\.cash-out30-daily\*30\):null/,'cash forecasts must be withheld when wallet balances are unverified');
assert.match(moduleSource,/personalRows\(\)/,'personal cash must be isolated from business wallets');
assert.match(moduleSource,/const accounts=arr\(db\.accounts\)\.filter\(a=>\(typeof wsOf==='function'\?wsOf\(a\):\(a\.ws\|\|\(\/business\/i\.test\(a\.name\)\?'business':'personal'\)\)\) === 'personal'\)/,'personal planning must include MTN MoMo in the personal wallet cash balance');
assert.match(moduleSource,/const transactions=arr\(db\.transactions\)\.filter\(t=>!isMomoTransaction\(t\)/,'MoMo wallet transactions must not enter personal budgets, safe-to-spend or forecasts');
assert.match(moduleSource,/forecastSeen=new Set\(\)/,'legacy bills and new recurring schedules must not be double-counted in forecasts');
assert.match(moduleSource,/today’s spending is shown separately and is not deducted twice/,'daily allowance must not double-count expenses already reflected in current wallet balances');
assert.match(moduleSource,/Existing budgets are never overwritten/,'budget builder must preserve existing monthly budgets');
assert.match(moduleSource,/Record the actual payment separately/,'marking a schedule paid must not fabricate a ledger transaction');
assert.ok(pkg.scripts.test.includes('node financial-planning.test.js'),'financial planning regression tests must run in npm test');
console.log('Financial planning tests passed.');
