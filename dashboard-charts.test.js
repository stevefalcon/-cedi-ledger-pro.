const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'dashboard-charts.js'),'utf8');
const context={globalThis:null,window:null,document:{createElement:()=>({}),head:{appendChild(){}},getElementById:()=>null},Date,Math,Number,String,Array,Set};
context.globalThis=context;context.window=context;context.money=n=>'GH₵ '+Number(n).toFixed(2);
vm.runInNewContext(source,context);
const core=context.CediDashboardChartsCore;
assert.deepEqual(Array.from(core.monthKeys('2026-01',3)),['2025-11','2025-12','2026-01']);
const personal=[
 {date:'2026-12-02',type:'Income',amount:50,category:'Side job'},
 {date:'2026-12-03',type:'Expense',amount:12,category:'Food'},
 {date:'2026-12-04',type:'Expense',amount:20,category:'Internal Transfer'},
 {date:'2026-12-05',type:'Expense',amount:4,category:'Food'}
];
const pm=core.personalMonthly(personal,'2026-12',1)[0];
assert.equal(pm.income,50);assert.equal(pm.expenses,16);
const flaggedTransfers=[{date:'2026-12-06',type:'Expense',amount:500,category:'Transfer',isInternalTransfer:true},{date:'2026-12-07',type:'Expense',amount:300,category:'Gift',economicEventType:'internal_transfer'},{date:'2026-12-08',type:'Expense',amount:300,category:'Transfer'},{date:'2026-12-09',type:'Expense',amount:25,category:'Food'}];
assert.equal(core.personalMonthly(flaggedTransfers,'2026-12',1)[0].expenses,25,'Flagged and typed internal transfers must not inflate personal cash-flow charts');
assert.deepEqual(Array.from(core.personalCategories(flaggedTransfers,'2026-12'),x=>[x.category,x.total]),[['Food',25]],'Expense mix must exclude internal transfers even when category text is misleading');
assert.deepEqual(Array.from(core.personalCategories(personal,'2026-12'),x=>[x.category,x.total]),[['Food',16]]);
const biz={palm:{sales:[{date:'2026-12-01',total:350}],costs:[{date:'2026-12-02',amount:30}],purchases:[{date:'2026-12-03',total:1600}]},coconut:{sales:[{date:'2026-12-01',total:100}],costs:[{date:'2026-12-04',amount:10}]}};
const bm=core.businessMonthly(biz,'2026-12',1)[0];
assert.equal(bm.palmSales,350);assert.equal(bm.palmOperatingCosts,30);assert.equal(bm.palmFruitPurchases,1600);assert.equal(bm.coconutSales,100);assert.equal(bm.coconutOperatingCosts,10);
const mm=core.momoMonthly([{date:'2026-12-01',type:'Income',amount:100},{date:'2026-12-02',type:'Expense',amount:20}],'2026-12',1)[0];
assert.equal(mm.incoming,100);assert.equal(mm.outgoing,20);
assert.ok(source.includes('root.__cediDashboardSelectedMonth'),'Chart display must read the dashboard reporting month');
assert.ok(source.includes("existing.dataset.reportMonth===month&&existing.dataset.reportWorkspace===ws"),'Chart refresh must be idempotent for the same month and workspace');
assert.ok(source.includes('data-report-month=')&&source.includes('data-report-workspace='),'Chart section must record the month and workspace used to render it');

const observerState={callback:null,insertions:0};
const chartView={insertAdjacentHTML(position,html){
  const match=html.match(/<section id="clpDashboardCharts"[^>]*data-report-month="([^"]+)" data-report-workspace="([^"]+)"/);
  if(match){
    this.chart={dataset:{reportMonth:match[1],reportWorkspace:match[2]},remove:()=>{this.chart=null;}};
    observerState.insertions++;
    if(observerState.callback)observerState.callback();
  }
}};
const titleNode={textContent:'Dashboard'};
const runtimeDocument={createElement:()=>({}),head:{appendChild(){}},getElementById:id=>id==='view'?chartView:id==='topTitle'?titleNode:id==='clpDashboardCharts'?chartView.chart:null};
const runtime={document:runtimeDocument,db:{transactions:[],accounts:[],savings:[],business:{}},WS:'personal',monthKey:()=>'2026-12',resolveTransactionWorkspace:()=>'personal',isMomoLedgerTransaction:()=>false,MutationObserver:class{constructor(cb){observerState.callback=cb;}observe(){}}};
runtime.window=runtime;runtime.globalThis=runtime;runtime.money=n=>'GH₵ '+Number(n).toFixed(2);
vm.runInNewContext(source,runtime);
runtime.CediDashboardCharts.refresh();
assert.equal(observerState.insertions,1,'Initial dashboard render should insert one chart section');
assert.equal(chartView.chart.dataset.reportMonth,'2026-12');
runtime.CediDashboardCharts.refresh();
assert.equal(observerState.insertions,1,'MutationObserver refresh with unchanged inputs must not rebuild the chart');
runtime.__cediDashboardSelectedMonth='2026-11';
runtime.CediDashboardCharts.refresh();
assert.equal(observerState.insertions,2,'Changing the reporting month should rebuild the chart exactly once');
assert.equal(chartView.chart.dataset.reportMonth,'2026-11');
runtime.WS='business';
runtime.CediDashboardCharts.refresh();
assert.equal(observerState.insertions,3,'Changing workspace should rebuild the chart exactly once');
assert.equal(chartView.chart.dataset.reportWorkspace,'business');

console.log('dashboard-charts.test.js: all chart aggregation and selected-month integration checks passed');

const mix=core.portfolioMix([{name:'IC Wealth Growth',balance:500},{name:'Emergency savings',balance:100},{name:'Databank MFund',currentValue:250}]);
assert.equal(mix.length,3);assert.equal(mix.filter(x=>x.investment).length,2);assert.equal(mix.reduce((n,x)=>n+x.total,0),850);
