'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
assert.match(html,/<div class="workspace-bar" id="workspaceBar"/,'Persistent workspace navigation must be present');
for(const mode of ['all','personal','business']){
  assert.ok(html.includes('data-workspace="'+mode+'"'),'Workspace selector must expose '+mode);
}
assert.ok(html.includes('function goBack()'),'A back-navigation handler must exist');
assert.ok(html.includes('navigationHistory.push(page)'),'Navigation must retain the previous page');
assert.ok(html.includes('function go(p,trackHistory=true)'),'Navigation history must be controllable when returning');
assert.ok(html.includes('data-go="debts"')&&html.includes('data-go="savings"'),'Mobile navigation must expose loans and investments');
assert.ok(html.includes("WS=localStorage.getItem('cedi-ws:'+acc.id)||'all';"),'Workspace preference must remain account-scoped');
assert.ok(html.includes("document.querySelectorAll('[data-workspace]').forEach(button=>button.classList.toggle('on',button.dataset.workspace===WS));"),'Workspace selector must reflect the saved workspace');

assert.ok(html.includes('id="personalQuickNav"'),'Personal Finance must have a dedicated quick-navigation bar');
assert.ok(html.includes('.workspace-quick-nav.show{display:flex!important}'),'Workspace quick navigation must override its hidden state when shown');
for(const destination of ['dashboard','transactions','accounts','debts','savings','planning','budgets','ledgers','statements','momo','airtime','data']){
  assert.ok(html.includes('data-personal-go="'+destination+'"'),'Personal quick navigation must directly expose '+destination);
}
assert.ok(html.includes("const visible=WS==='personal';"),'Personal quick navigation must appear only in the Personal workspace');
assert.ok(html.includes("function openTxQuickFilter(term,month)"),'Quick transaction shortcuts must open the transaction list with a filter and optional month');
assert.ok(html.includes("window.txQuickSearch=String(term||'')"),'Quick transaction shortcuts must apply the selected search term');
assert.ok(html.includes('id="businessQuickNav"'),'Business Finance must have its own quick-navigation bar');
for(const destination of ['dashboard','palm','coconut','customers','stock','reports']){
  assert.ok(html.includes('data-business-go="'+destination+'"'),'Business quick navigation must directly expose '+destination);
}
const businessNav=html.slice(html.indexOf('id="businessQuickNav"'),html.indexOf('</nav>',html.indexOf('id="businessQuickNav"')));
assert.doesNotMatch(businessNav,/Wallet Transactions|data-business-go="accounts"/,'Business navigation must not imply a business wallet or route to wallet accounts');
assert.ok(html.includes("const visible=WS==='business';"),'Business quick navigation must appear only in the Business workspace');
assert.ok(html.includes('updatePersonalQuickNav();'),'Workspace and page changes must refresh shortcut visibility and active state');

const personalDashboard=fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8');
const businessDashboard=fs.readFileSync(path.join(__dirname,'./business-dashboard.js'),'utf8');
for(const destination of ["openTxQuickFilter(\\'personal\\')","openTxQuickFilter(\\'momo\\')","go(\\'savings\\')","go(\\'debts\\')"]){
  assert.ok(personalDashboard.includes(destination),'Personal dashboard shortcut must open '+destination);
}
for(const label of ['Income & expenses','MTN MoMo register','Savings & investments','Loans & repayments']){
  assert.ok(personalDashboard.toLowerCase().includes(label.toLowerCase()),'Personal dashboard must visibly label '+label);
}
assert.ok(personalDashboard.includes('personal-navigation-panel'),'Personal dashboard must have a dedicated quick access panel');
assert.ok(personalDashboard.includes('isInvestmentPortfolioDashboard'),'Personal dashboard must distinguish savings portfolios from investments');
assert.ok(personalDashboard.includes('<small>Savings</small>'),'Personal dashboard must show a separate savings total');
assert.ok(personalDashboard.includes('<small>Investments</small>'),'Personal dashboard must show a separate investment total');
assert.ok(personalDashboard.includes('.personal-hero-stats>button{padding:9px 8px'),'Mobile monthly summary styles must target the actual button controls');
assert.ok(personalDashboard.includes('openRecordDetail'),'Recent Personal transactions must retain exact-record drill-down');
assert.ok(personalDashboard.includes('<details class="personal-tools-details">'),'Secondary Personal tools must remain collapsible');
assert.ok(businessDashboard.includes('biz-compact-stack'),'Business dashboard must use compact Palm Oil and Coconut cards');
assert.ok(businessDashboard.includes('!isMomoLedgerTransaction(t)'),'Combined dashboard must not count MoMo statement movements as personal income or expenses');
assert.ok(businessDashboard.includes('isInvestmentPortfolio'),'Combined dashboard must distinguish savings from investments');
assert.ok(businessDashboard.includes('MTN MoMo balance'),'Combined dashboard must label the single personal wallet accurately');
assert.ok(businessDashboard.includes("t.type==='Income'&&!isTopup(t)&&!excluded.includes(t.category)"),'Combined dashboard must never classify airtime/data top-ups as income');
assert.ok(businessDashboard.includes("(t.type==='Expense'||isTopup(t))&&!excluded.includes(t.category)"),'Combined dashboard must count airtime/data top-ups as expenses');
assert.ok(businessDashboard.includes('.biz-compact-stack{grid-template-columns:1fr;gap:10px}'),'Business dashboard cards must stack on narrow mobile screens');
assert.ok(businessDashboard.includes('.biz-combined-stats{grid-template-columns:repeat(2,minmax(0,1fr))}'),'Combined dashboard metrics must use readable two-column mobile layout');
assert.ok(businessDashboard.includes("recordType:'business-sale'"),'Recent business sales must retain exact-record drill-down');
assert.ok(businessDashboard.includes('biz-combined-business-grid'),'Combined dashboard must show separate Palm Oil and Coconut summaries');
assert.ok(!businessDashboard.includes('const businessMarkup=v.innerHTML'),'Combined dashboard must not duplicate the full Business dashboard');

console.log('Cedi Ledger Pro navigation regression checks passed.');

assert.ok(html.includes("recordDetail:recordDetail"),'A reusable record detail route must be registered');
assert.ok(html.includes('function openRecordDetail(type,id)'),'Records must open a dedicated detail view');
assert.ok(html.includes('function recordDetail(v)'),'Record detail screens must render underlying record data');
assert.ok(html.includes("openRecordDetail('transaction'"),'Transaction rows must expose a detail action');
assert.ok(html.includes("openRecordDetail('portfolio'"),'Investment portfolios must expose drill-down details');
assert.ok(html.includes("openRecordDetail('debt'"),'Loan records must expose drill-down details');
assert.ok(html.includes("openRecordDetail('business-sale'"),'Business sales must expose drill-down details');
assert.ok(html.includes("function dash(v)" )&&html.includes('dash-grid'),'Dashboard must render compact workspace summary tiles');

assert.ok(html.includes("x.type==='business-cost'"),'Business expense details must be available');
assert.ok(html.includes("x.type==='business-purchase'"),'Supplier purchase details must be available');
assert.ok(html.includes("x.type==='production'"),'Palm Oil production batch details must be available');
assert.ok(html.includes("x.type==='harvest'"),'Coconut harvest details must be available');
assert.ok(html.includes("x.type==='stock'"),'Stock item details must be available');
assert.ok(html.includes("x.type==='investment-tx'"),'Investment transaction details must be available');
assert.ok(html.includes("x.type==='share-trade'"),'Share trade and settlement details must be available');
assert.ok(html.includes("openRecordDetail('production'"),'Production batches must open their details');
assert.ok(html.includes("openRecordDetail('harvest'"),'Farm harvests must open their details');
assert.ok(html.includes("openRecordDetail('stock'"),'Stock items must open their details');
assert.ok(html.includes("openRecordDetail('investment-tx'"),'Investment transactions must open their details');
assert.ok(html.includes("openRecordDetail('share-trade'"),'Share trades must open their details');

assert.ok(html.includes("x.type==='account'"),'Wallet account detail screens must be available');
assert.ok(html.includes("openRecordDetail('account'"),'Wallet cards must open their account details');
assert.ok(html.includes('Repayment / collection history'),'Loan details must show recorded repayments and collections');
assert.ok(html.includes("openTxQuickFilter('airtime')")&&html.includes("openTxQuickFilter('data')"),'Airtime and data shortcuts must open filtered transaction records');

const personalDashShortcutSource=fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8');
const businessDashShortcutSource=fs.readFileSync(path.join(__dirname,'./business-dashboard.js'),'utf8');
for(const marker of ['Income & expenses','MTN MoMo register','Savings & investments','Loans & repayments']){
  assert.ok(personalDashShortcutSource.includes(marker),'Personal dashboard must visibly expose '+marker);
}
for(const marker of ['openTxQuickFilter','savings','debts']){
  assert.ok(personalDashShortcutSource.includes(marker),'Personal dashboard shortcut must expose '+marker);
}
assert.ok(personalDashShortcutSource.includes('personal-navigation-panel'),'Personal dashboard must have a dedicated quick access panel');
assert.ok(personalDashShortcutSource.includes('personal-trend-chart'),'Personal dashboard must show a six-month income and expense trend');
assert.ok(personalDashShortcutSource.includes('Top spending categories'),'Personal dashboard must break down selected-month spending categories');
assert.ok(personalDashShortcutSource.includes('sourceTransactionType||t.sourceType'),'Personal dashboard top-up detection must read the importer transaction type field');
assert.ok(businessDashShortcutSource.includes('biz-combined-period-nav'),'Combined dashboard must allow changing the reporting month');
assert.ok(businessDashShortcutSource.includes('sourceTransactionType||t.sourceType'),'Combined dashboard top-up detection must read the importer transaction type field');
assert.ok(personalDashShortcutSource.includes('openRecordDetail'),'Recent Personal transactions must retain exact-record drill-down');
assert.ok(personalDashShortcutSource.includes('<details class="personal-tools-details">'),'Secondary Personal tools must remain collapsible');
assert.ok(businessDashShortcutSource.includes('biz-compact-stack'),'Business dashboard must use compact Palm Oil and Coconut cards');
assert.ok(businessDashShortcutSource.includes('businessTrend(\'palm\',p.sales,p.costs,m)'),'Business dashboard must show a separate six-month Palm Oil sales and cost trend');
assert.ok(businessDashShortcutSource.includes('businessTrend(\'coconut\',c.sales,c.costs,m)'),'Business dashboard must show a separate six-month Coconut sales and cost trend');
assert.ok(businessDashShortcutSource.includes('biz-business-trends'),'Business dashboard trends must have a responsive chart container');
assert.ok(businessDashShortcutSource.includes('Missing months are not estimated'),'Business dashboard charts must not fabricate values for missing months');
assert.ok(businessDashShortcutSource.includes("recordType:'business-sale'"),'Recent business sales must retain exact-record drill-down');
assert.ok(businessDashShortcutSource.includes('biz-combined-business-grid'),'Combined dashboard must show separate Palm Oil and Coconut summaries');
assert.ok(!businessDashShortcutSource.includes('const businessMarkup=v.innerHTML'),'Combined dashboard must not duplicate the full Business dashboard');

const globalNavigation=fs.readFileSync(path.join(__dirname,'./global-navigation.js'),'utf8');
assert.ok(html.includes('global-navigation.js?v='+require('./package.json').version),'Global interaction layer must load after dashboard modules');
assert.ok(globalNavigation.includes('history.pushState'),'In-app navigation must create browser history entries');
assert.ok(globalNavigation.includes("window.addEventListener('popstate'"),'Android/browser Back must restore the previous screen');
assert.ok(globalNavigation.includes('navigationHistory.pop()'),'Browser Back must keep the in-app route stack in sync');
assert.ok(globalNavigation.includes('globalSearch'),'Keyboard shortcut must focus global record search');
assert.ok(globalNavigation.includes('min-height:44px'),'Mobile navigation controls must meet minimum touch-target sizing');

assert.doesNotThrow(()=>new Function(globalNavigation),'Global navigation enhancement must remain valid JavaScript');

const globalInteractions=fs.readFileSync(path.join(__dirname,'./global-interactions.js'),'utf8');
assert.ok(html.includes('global-interactions.js?v=1.0.0'),'Global drill-down interaction layer must load after navigation');
assert.ok(globalInteractions.includes('data-clp-go'),'Global interaction layer must route tappable summary cards');
assert.ok(globalInteractions.includes('data-clp-tx-filter'),'Global interaction layer must open filtered transaction lists');
assert.ok(globalInteractions.includes('data-clp-record-type'),'Global interaction layer must open exact record details');
assert.ok(globalInteractions.includes("event.key!=='Enter'&&event.key!==' '"),'Non-button drill-down surfaces must support keyboard activation');
assert.ok(personalDashShortcutSource.includes('data-clp-tx-type="Income"'),'Personal income figure must open income transactions');
assert.ok(personalDashShortcutSource.includes('data-clp-tx-type="Expense"'),'Personal expense figure must open expense transactions');
assert.ok(businessDashShortcutSource.includes('data-clp-go="customers"'),'Business customer balance figures must open customer records');
assert.ok(businessDashShortcutSource.includes('data-clp-go="stock"'),'Business stock figures must open stock records');
assert.doesNotThrow(()=>new Function(globalInteractions),'Global interaction layer must remain valid JavaScript');

assert.ok(html.includes('function openTxTypeFilter(type,month)'),'Summary income and expense figures must open type- and month-filtered transaction records');
assert.ok(globalInteractions.includes('data-clp-tx-type'),'Global interaction layer must support transaction type drill-down');
assert.ok(globalInteractions.includes("!el.matches('button,a,[role=\"button\"]')"),'Taps on the label inside a summary button must still activate the summary');

assert.match(html,/data-clp-record-type="transaction" data-clp-record-id="\$\{esc\(t\.id\)\}" tabindex="0"/,'Tapping a transaction row must open its details');
assert.match(html,/data-clp-record-type="customer" data-clp-record-id="\$\{esc\(c\.name\)\}" tabindex="0"/,'Tapping a customer card must open its account history');
assert.match(html,/data-clp-record-type="stock" data-clp-record-id="\$\{esc\(x\.id\)\}" tabindex="0"/,'Tapping a stock card must open item details');
assert.ok(globalInteractions.includes('isActionControl(event.target)'),'Nested action buttons must not be swallowed by the card drill-down handler');
assert.ok(globalInteractions.includes('if(actionControl&&actionControl!==el)return;'),'A tappable button must activate itself while nested action controls remain independent');

assert.ok(html.includes('data-clp-record-type="investment-tx"'),'Investment transaction rows must open their details when tapped');
assert.ok(html.includes('if(tableEl) tableEl.innerHTML=table')&&html.includes('data-clp-record-type="transaction" data-clp-record-id="${esc(t.id)}"'),'Filtered transaction rows must remain tappable after filtering');

assert.ok(html.includes('data-clp-record-type="${x.kind===\'Cost\''),'Palm Oil and Coconut activity rows must use the global record drill-down');
assert.ok(html.includes('aria-label="Open ${x.kind} record"'),'Business ledger activity rows must be keyboard-accessible');

assert.ok(html.includes('data-clp-record-type="account" data-clp-record-id="${esc(a.id)}"'),'Wallet cards must open wallet activity');
assert.ok(html.includes('data-clp-record-type="portfolio" data-clp-record-id="${esc(s.id)}"'),'Investment cards must open portfolio details');
assert.ok(html.includes('data-clp-record-type="debt" data-clp-record-id="${esc(d.id)}"'),'Loan rows must open loan details');

assert.ok(globalInteractions.includes('data-clp-tx-month'),'Global drill-down must support a dashboard-selected month');
assert.ok(globalInteractions.includes('window.openTxTypeFilter(el.getAttribute(\'data-clp-tx-type\')||\'\',el.getAttribute(\'data-clp-tx-month\'))'),'Dashboard metric taps must pass their month and optional transaction type');
assert.ok(personalDashShortcutSource.includes('data-clp-tx-month="\'+m+\'"'),'Personal dashboard income, expense and net cash-flow metrics must pass the displayed month');
assert.ok(html.includes('function openTxTypeFilter(type,month)'),'Transaction drill-down must accept a month filter');
assert.ok(html.includes("quickMonth.value=window.txQuickMonth||''"),'Transaction list must apply the dashboard-selected month before filtering');
