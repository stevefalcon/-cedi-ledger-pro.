'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const start=html.indexOf('function reportStat(');
const end=html.indexOf('function ensureReportStatStyles()',start);
assert.ok(start>=0&&end>start,'Report stat drill-down helper must exist');
const helper=html.slice(start,end);
assert.match(helper,/class="card report-stat-link"/);
assert.match(helper,/onclick=/);
assert.match(helper,/aria-label="Open/);
const reportStart=html.indexOf('function reports(v)');
const reportEnd=html.indexOf('function businessPage(k)',reportStart);
assert.ok(reportStart>=0&&reportEnd>reportStart,'Financial reports renderer must exist');
const reports=html.slice(reportStart,reportEnd);
for(const label of ['Personal wallet balances','Personal income','Personal expenses','Personal net cash flow','Business sales revenue','Business operating costs','Estimated business result','Customer receivables']){
 assert.ok(reports.includes("reportStat('"+label+"'"),'Report figure must be actionable: '+label);
}
for(const action of ["go('accounts')","openTxTypeFilter('Income')","openTxTypeFilter('Expense')","go('transactions')","setWS('business');go('palm')","setWS('business');go('customers')"]){
 assert.ok(reports.includes(action),'Report figure action must be wired: '+action);
}
assert.ok(html.includes('ensureReportStatStyles();'),'Report drill-down controls must receive focus and touch styling');
const statementStart=html.indexOf('function statements(v)');
const statementEnd=html.indexOf("let insP='month';",statementStart);
assert.ok(statementStart>=0&&statementEnd>statementStart,'Statements renderer must exist');
const statements=html.slice(statementStart,statementEnd);
assert.match(statements,/class="histrow statement-drilldown"/,'Statement amount rows must be actionable');
for(const action of ["openTxTypeFilter('Income')","openTxTypeFilter('Expense')","openTxQuickFilter('Debt repayment')","go('accounts')","go('savings')","go('customers')","go('stock')","go('debts')","go('ledgers')"]){
 assert.ok(statements.includes(action),'Statement amount must route to '+action);
}
assert.ok(statements.includes("bizCard('Palm oil',p,'palm')")&&statements.includes("bizCard('Coconut',c,'coconut')"),'Palm Oil and Coconut statements must drill down to their own ledgers');
assert.ok(html.includes('ensureStatementDrilldownStyles();'),'Statement drill-down controls must receive touch and focus styling');
console.log('financial report and statement drill-down tests passed');
