'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),engine=require('./statement-import-engine'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j);};
const ui=slice('function momoCategory(type,inc,t,merchantName){','function resortTransactions'),classify=new Function('window','smartCategory',ui+';return momoCategory;')({PocketFinanceStatementEngine:engine},()=> 'Other');
const cases=[['TRANSFER','out','IC Liquidity Fund','Savings and investment'],['TRANSFER','out','TradeLive','Savings and investment'],['TRANSFER','out','Databank','Savings and investment'],['TRANSFER','in','Acces Pay','Income from (Dividend payment) from savings and investment'],['TRANSFER','out','Acces Pay','Savings & Investment — review'],['TRANSFER','out','NS Momo','Forex'],['TRANSFER','out','Blue Penguin Company Limited','Forex'],['TRANSFER','out','Company Limited Mobile Money','Forex'],['TRANSFER','in','Customer Mobile Money','Forex'],['TRANSFER','out','Vpos','Forex'],['TRANSFER','out','Cash out','Withdrawal cash'],['CASH_OUT','out','Cash out','Withdrawal cash'],['PAYMENT','out','Mojopay','Data bundles'],['PAYMENT','out','Motor pay','Data bundles'],['CUSTOM_PAYMENT','out','MotorPay','Data bundles'],['TRANSFER','out','Nancy Nyanewah','Nancy Nyanewah'],['TRANSFER','in','Nancy Nyamewah','Nancy Nyanewah'],['TRANSFER','out','Priscilla Asase','Priscilla Asase'],['TRANSFER','in','Priscilla Asare','Priscilla Asase']];
for(const [t,d,n,want] of cases){assert.equal(classify(t,d==='in',n,n),want,n+' UI');assert.equal(engine.classifyMomo(t,d,n,n),want,n+' importer');}
assert.equal(engine.classifyMomo('TRANSFER','in','', 'Derrick Saah'),'Derrick Saah','incoming sender name');
assert.equal(engine.classifyMomo('TRANSFER','out','', 'Jacob Yaw Andoh-Hagan'),'Jacob Yaw Andoh-Hagan','outgoing recipient name');
assert.equal(engine.classifyMomo('TRANSFER','out','', 'Internal SAAH'),'MoMo transfer sent — review','do not classify generic internal label as a person');
assert.equal(engine.classifyMomo('TRANSFER','in','', 'TransferPayment'),'MoMo transfer received — review','do not classify parser placeholder as a person');
const identity=slice('function isMomoLedgerTransaction(t){','function isLoanLedgerCategory(category){'),loan=slice('function isLoanLedgerCategory(category){','function normalizeMomoLedgerTransaction(t){'),norm=slice('function normalizeMomoLedgerTransaction(t){','function openTxQuickFilter'),mig=slice('function migrateLegacyMomoCategoriesV3(){','function normalize(){');
const db={migrations:{},transactions:cases.map((x,i)=>({id:String(i),sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:x[0],sourceDirection:x[1],type:x[1]==='in'?'Income':'Expense',sourceCounterparty:x[2],description:x[2],category:'MoMo transfer',amount:100,txId:'ID-'+i}))};
const run=new Function('db','window',identity+loan+norm+mig+';return migrateLegacyMomoCategoriesV3;')(db,{PocketFinanceStatementEngine:engine});
assert.equal(run(),true);for(let i=0;i<cases.length;i++)assert.equal(db.transactions[i].category,cases[i][3]);assert.equal(db.transactions.length,cases.length);assert.ok(db.transactions.every(x=>x.amount===100&&x.txId&&x.sourceEngine==='MTN MoMo'));const snapshot=JSON.stringify(db);assert.equal(run(),false);assert.equal(JSON.stringify(db),snapshot);console.log('MoMo user classification and migration tests passed.');

const topup=slice('function mobileTopupCategory(text,merchantName){','function smartCategory(');
const mobileTopup=new Function(topup+';return mobileTopupCategory;')();
assert.equal(mobileTopup('Motor Pay',''),'Data bundles','Motor Pay is a data purchase');
const motorHelper=slice('function isMomoMotorPayPurchase(t){','function render(){');
const motorMigration=slice('function migrateLegacyMotorPayDataBundlesV6(){','function normalize(){');
const motorDb={migrations:{momoMotorPayDataBundlesV5:true},transactions:[{id:'motor-399',sourceEngine:'MTN MoMo',src:'stmt',sourceTransactionType:'TRANSFER',sourceDirection:'out',type:'Transfer',description:'MoMo transfer: Motor Pay',sourceCounterparty:'Motor Pay',category:'MoMo transfer',suggestedCategory:'MoMo transfer',importStatus:'Needs review',amount:399,date:'2026-12-18',txId:'MOTOR-399',account:'momo-1'}],accounts:[{id:'momo-1',name:'MTN MoMo'}]};
const migrateMotor=new Function('db','window',identity+loan+norm+motorHelper+motorMigration+';return migrateLegacyMotorPayDataBundlesV6;')(motorDb,{PocketFinanceStatementEngine:engine});
assert.equal(migrateMotor(),true,'V6 must repair existing Motor Pay rows even when V5 already ran');
const repaired=motorDb.transactions[0];
assert.equal(repaired.category,'Data bundles');
assert.equal(repaired.suggestedCategory,'Data bundles');
assert.equal(repaired.type,'Expense');
assert.equal(repaired.sourceDirection,'out');
assert.equal(repaired.amount,399,'Migration must preserve amount');
assert.equal(repaired.date,'2026-12-18','Migration must preserve date');
assert.equal(repaired.txId,'MOTOR-399','Migration must preserve transaction reference');
assert.equal(migrateMotor(),false,'V6 migration must be idempotent');
console.log('Motor Pay data-purchase normalization tests passed.');

const normalizeBody=slice('function normalize(){','function openLedgerVault(){');
assert(normalizeBody.includes('legacyMotorPayDataBundlesV6Changed'),'Startup must treat the V6 Motor Pay correction as a data migration');
assert(normalizeBody.includes('legacyMomoNamedCounterpartiesV4Changed')&&normalizeBody.includes('legacyMotorPayDataBundlesV5Changed'),'Prior user-confirmed migrations must also trigger persistence');

assert.equal(classify('TRANSFER','out','IC Liquidity Fund','IC Liquidity Fund'),'Savings and investment','user-approved savings and investment label');
