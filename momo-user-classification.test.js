'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),engine=require('./statement-import-engine'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j);};
const ui=slice('function momoCategory(type,inc,t,merchantName){','function resortTransactions'),classify=new Function('window','smartCategory',ui+';return momoCategory;')({PocketFinanceStatementEngine:engine},()=> 'Other');
const cases=[['TRANSFER','out','IC Liquidity Fund','Savings and investment'],['TRANSFER','out','TradeLive','Savings and investment'],['TRANSFER','out','Databank','Savings and investment'],['TRANSFER','in','Acces Pay','Income from (Dividend payment) from savings and investment'],['TRANSFER','out','Acces Pay','Savings & Investment — review'],['TRANSFER','out','NS Momo','Forex'],['TRANSFER','out','Blue Penguin Company Limited','Forex'],['TRANSFER','out','Company Limited Mobile Money','Forex'],['TRANSFER','in','Customer Mobile Money','Forex'],['TRANSFER','out','Vpos','Forex'],['TRANSFER','out','Cash out','Withdrawal cash'],['DEBIT','out','TransFlow','Forex'],['TRANSFER','out','Mobile Money transfers','Forex'],['TRANSFER','out','Transaction Due Mobile Money transfers','Forex'],['PAYMENT','out','Mojopay','Data bundles'],['TRANSFER','out','Nancy Nyanewah','Family'],['TRANSFER','out','Priscilla Asase','Family']];
for(const [t,d,n,want] of cases){assert.equal(classify(t,d==='in',n,n),want,n+' UI');assert.equal(engine.classifyMomo(t,d,n,n),want,n+' importer');}
// Unmapped people must become the category; generic parser labels must not.
assert.equal(engine.classifyMomo('TRANSFER','in','', 'Derrick Saah'),'Derrick Saah','incoming sender name');
assert.equal(engine.classifyMomo('TRANSFER','out','', 'Jacob Yaw Andoh-Hagan'),'Jacob Yaw Andoh-Hagan','outgoing recipient name');
assert.equal(engine.classifyMomo('TRANSFER','out','', 'Internal SAAH'),'MoMo transfer sent — review','do not classify generic internal label as a person');
assert.equal(engine.classifyMomo('TRANSFER','in','', 'TransferPayment'),'MoMo transfer received — review','do not classify parser placeholder as a person');
const identity=slice('function isMomoLedgerTransaction(t){','function isLoanLedgerCategory(category){'),loan=slice('function isLoanLedgerCategory(category){','function normalizeMomoLedgerTransaction(t){'),norm=slice('function normalizeMomoLedgerTransaction(t){','function openTxQuickFilter'),mig=slice('function migrateLegacyMomoCategoriesV3(){','function normalize(){');
const db={migrations:{},transactions:cases.map((x,i)=>({id:String(i),sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:x[0],sourceDirection:x[1],type:x[1]==='in'?'Income':'Expense',sourceCounterparty:x[2],description:x[2],category:'MoMo transfer',amount:100,txId:'ID-'+i}))};
const run=new Function('db','window',identity+loan+norm+mig+';return migrateLegacyMomoCategoriesV3;')(db,{PocketFinanceStatementEngine:engine});
assert.equal(run(),true);for(let i=0;i<cases.length;i++)assert.equal(db.transactions[i].category,cases[i][3]);assert.equal(db.transactions.length,cases.length);assert.ok(db.transactions.every(x=>x.amount===100&&x.txId&&x.sourceEngine==='MTN MoMo'));const snapshot=JSON.stringify(db);assert.equal(run(),false);assert.equal(JSON.stringify(db),snapshot);
const resolve=slice('function resolveMomoMigrationCounterparty(tx){','function migrateLegacyMomoCategoriesV2(){');
const v4=slice('function migrateLegacyMomoUserClassificationsV4(){','function migrateLegacyMomoSourceAccountsV1(){');
const v4db={migrations:{momoCategoryUserRulesV3:true},transactions:[
 {id:'transflow',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Other MoMo debit',description:'MoMo debit: TransFlow',sourceCounterparty:'TransFlow',amount:122,txId:'TF-1'},
 {id:'ns',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Unclassified — review',description:'MoMo debit: NSMOMO',sourceCounterparty:'NSMOMO',amount:200,txId:'NS-1'},
 {id:'nancy',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'MoMo transfer sent',description:'MoMo transfer: Internal SAAH',sourceCounterparty:'Internal SAAH',amount:10,txId:'N-1',statementRaw:'01-Nov-2026 07:49:11PM | 60188049 | 233547003347 | TRANSFER | 10 | 0 | 0 | 121.26 | 111.26 | 233554446773 | 51240438 | 88888888888 | Internal'},
 {id:'blue',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',category:'Unclassified — review',description:'MoMo transfer: TransferPayment',sourceCounterparty:'TransferPayment',amount:405,txId:'B-1',statementRaw:'04-Nov-2026 08:53:02PM | 91326085 | 233256112318 | TRANSFER | 405 | 0 | 0 | 52.53 | 457.53 | 233547003347 | 60188049 | 88888888889 TransferPayment | Internal CompanyLimited'},
 {id:'unknown',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'MoMo transfer sent',description:'MoMo transfer: giftfromdk',sourceCounterparty:'giftfromdk',amount:100,txId:'U-1'},
 {id:'cashout',sourceEngine:'MTN MoMo',sourceTransactionType:'CASH_OUT',sourceDirection:'out',type:'Expense',category:'Cash withdrawal',description:'MoMo cash out',sourceCounterparty:'Joshua Badabo',amount:30,txId:'CO-1'},
 {id:'ic-legacy',sourceEngine:'MTN MoMo',sourceTransactionType:'DEBIT',sourceDirection:'out',type:'Expense',category:'Savings & Investment',description:'MoMo debit: IC Liquidity Fund',sourceCounterparty:'IC Liquidity Fund',amount:50,txId:'IC-OLD'},
 {id:'dividend-legacy',sourceEngine:'MTN MoMo',sourceTransactionType:'TRANSFER',sourceDirection:'in',type:'Income',category:'Dividend Income',description:'MoMo transfer: Acces Pay',sourceCounterparty:'Acces Pay',amount:5,txId:'DIV-OLD'},
 {id:'bank',sourceEngine:'Bank',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Expense',category:'Unclassified — review',description:'NSMOMO',amount:9,txId:'BANK-1'}
]};
const v4run=new Function('db','window',identity+loan+norm+resolve+v4+';return migrateLegacyMomoUserClassificationsV4;')(v4db,{PocketFinanceStatementEngine:engine});
assert.equal(v4run(),true);
assert.equal(v4db.transactions.find(x=>x.id==='transflow').category,'Forex');
assert.equal(v4db.transactions.find(x=>x.id==='ns').category,'Forex');
assert.equal(v4db.transactions.find(x=>x.id==='nancy').category,'Family');
assert.equal(v4db.transactions.find(x=>x.id==='blue').category,'Forex');
assert.equal(v4db.transactions.find(x=>x.id==='unknown').category,'MoMo transfer sent','unmapped person remains in a neutral MoMo category');
assert.equal(v4db.transactions.find(x=>x.id==='bank').category,'Unclassified — review','non-MoMo rows are not changed');
assert.equal(v4db.transactions.find(x=>x.id==='cashout').category,'Withdrawal cash','legacy cash-out wording is normalized to the approved label');
assert.equal(v4db.transactions.find(x=>x.id==='ic-legacy').category,'Savings and investment','legacy savings labels are migrated to the exact approved wording');
assert.equal(v4db.transactions.find(x=>x.id==='dividend-legacy').category,'Income from (Dividend payment) from savings and investment','legacy dividend labels are migrated to the exact approved wording');
assert.equal(v4db.transactions.length,9);
const v4snapshot=JSON.stringify(v4db);
assert.equal(v4run(),false);
assert.equal(JSON.stringify(v4db),v4snapshot);

console.log('MoMo user classification and V3/V4 migration tests passed.');
