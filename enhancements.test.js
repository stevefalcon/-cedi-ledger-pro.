'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const js=fs.readFileSync(path.join(__dirname,'./enhancements.js'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'./sw.js'),'utf8');
const appVersion=require('./package.json').version;
const version=appVersion.replace(/\./g,'-');
const integrity=fs.readFileSync(path.join(__dirname,'./integrity-controls.js'),'utf8');
const biz=fs.readFileSync(path.join(__dirname,'./business-dashboard.js'),'utf8');
const personal=fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8');
globalThis.PocketLedgerCore=require('./ledger-core.js');
assert.match(html,/<script src="enhancements\.js"><\/script>/,'enhancement script must load after the main app');
assert.match(html,/id="globalSearch"/,'global search control must be present');
assert.match(html,/id="notificationBadge"/,'notification control must be present');
const aiStart=html.indexOf('function isAndroidApk()');
const aiEnd=html.indexOf('function aiReady()',aiStart);
assert.ok(aiStart>=0&&aiEnd>aiStart,'Android-aware AI backend routing must exist');
const aiRouting=new Function('window','db',html.slice(aiStart,aiEnd)+'; return {isAndroidApk,aiBackendUrl};');
const androidRouting=aiRouting({Capacitor:{isNativePlatform:()=>true},location:{origin:'https://app.example'}},{settings:{}});
assert.equal(androidRouting.isAndroidApk(),true);
assert.equal(androidRouting.aiBackendUrl(),'','Android APK must not send Gemini requests to its local WebView origin');
const browserRouting=aiRouting({location:{origin:'https://app.example'}},{settings:{}});
assert.equal(browserRouting.aiBackendUrl(),'https://app.example','hosted browser can use its same-origin backend');
const configuredRouting=aiRouting({Capacitor:{isNativePlatform:()=>true},location:{origin:'https://localhost'}},{settings:{aiBackendUrl:'https://finance-api.example/'}});
assert.equal(configuredRouting.aiBackendUrl(),'https://finance-api.example','Android APK must use the explicitly configured HTTPS backend');
assert.match(html,/The Android APK needs the public HTTPS backend URL in Settings/,'Android AI requests must explain the required backend URL');
assert.match(html,/required in the Android APK/,'Android settings must clearly label the backend URL as required');
assert.match(js,/function candidates\(\)/,'smart notification candidate builder must exist');
assert.match(js,/function openCentre\(\)/,'notification centre must exist');
assert.match(js,/function search\(value\)/,'global search must exist');
assert.match(js,/customerDebts/,'customer overdue preference must exist');
assert.match(js,/lowStock/,'low stock preference must exist');
assert.match(js,/Notification\.requestPermission/,'browser notification permission must be requested explicitly');
assert.match(js,/dailySummary/,'daily summary preference must exist');
assert.match(js,/db\.transactions\.filter\(t=>t\.date===today&&!isMomoTransaction\(t\)\)/,'daily summaries must exclude the separate MoMo register');
assert.match(js,/const validReminderTime=value=>/,'reminder time validator must exist');
assert.match(js,/function pushNote\(/,'browser notification delivery helper must exist');
const validTimeLine=js.split('\n').find(line=>line.includes('const validReminderTime='));
const validReminderTime=new Function(validTimeLine+'; return validReminderTime;')();
assert.equal(validReminderTime('00:00'),true,'midnight must be a valid reminder time');
assert.equal(validReminderTime('23:59'),true,'last minute of the day must be valid');
assert.equal(validReminderTime('24:00'),false,'24:00 must be rejected');
assert.equal(validReminderTime('9:00'),false,'single-digit hours must be rejected');
assert.equal(validReminderTime('12:60'),false,'invalid minutes must be rejected');
const dateHelperLine=js.split('\n').find(line=>line.includes('const validReminderDate='));
const validReminderDate=new Function(dateHelperLine+'; return validReminderDate;')();
assert.equal(validReminderDate('2026-12-22'),true,'valid ISO calendar dates must be accepted');
assert.equal(validReminderDate('2026-02-29'),false,'non-leap February 29 must be rejected');
assert.equal(validReminderDate('2026-02-30'),false,'rolled-over calendar dates must be rejected');
assert.equal(validReminderDate('22-12-2026'),false,'non-ISO reminder dates must be rejected');
assert.match(js,/function reminderOccurrence\(/,'user reminder schedule calculator must exist');
assert.match(js,/function checkCustomReminders\(/,'custom reminder delivery engine must exist');
assert.match(js,/setInterval\(runForegroundChecks,30000\)/,'reminder checks must run periodically while the app is active');
assert.match(js,/addEventListener\('visibilitychange'/,'reminders must be rechecked when the app returns to the foreground');
assert.match(js,/addEventListener\('pageshow'/,'reminders must be rechecked when the app page is restored');
assert.match(js,/userReminderList/,'settings must expose the reminder manager');
assert.match(js,/data-reminder-toggle/,'reminders must be pausable and resumable');
assert.match(js,/custom-reminder:/,'each reminder occurrence must have a stable de-duplication key');
const occurrenceStart=js.indexOf('const localDay='),occurrenceEnd=js.indexOf('function candidates()',occurrenceStart);
const reminderOccurrence=new Function(js.slice(occurrenceStart,occurrenceEnd)+'; return reminderOccurrence;')();
const once=reminderOccurrence({date:'2026-12-22',time:'09:00',repeat:'none'},new Date('2026-12-22T10:00:00'));
assert.equal(once,'2026-12-22','one-time reminders must fire after their scheduled time');
assert.equal(reminderOccurrence({date:'2026-12-23',time:'09:00',repeat:'none'},new Date('2026-12-22T10:00:00')),null,'future reminders must not fire early');
assert.equal(reminderOccurrence({date:'2026-12-21',time:'09:00',repeat:'daily'},new Date('2026-12-22T10:00:00')),'2026-12-22','daily reminders must create a separate occurrence each day');
assert.equal(reminderOccurrence({date:'2026-12-21',time:'09:00',repeat:'weekly'},new Date('2026-12-22T10:00:00')),null,'weekly reminders must wait for the matching weekday');
assert.equal(reminderOccurrence({date:'2026-12-22',time:'09:00',repeat:'monthly'},new Date('2027-01-22T10:00:00')),'2027-01-22','monthly reminders must repeat on the selected day');
assert.equal(reminderOccurrence({date:'2026-12-22',time:'09:00',repeat:'weekly'},new Date('2026-12-29T10:00:00')),'2026-12-29','weekly reminders must fire on the matching weekday in later weeks');
assert.equal(reminderOccurrence({date:'2026-01-31',time:'09:00',repeat:'monthly'},new Date('2026-02-28T10:00:00')),'2026-02-28','monthly reminders created on the 31st must run on February’s final day');
assert.equal(reminderOccurrence({date:'2026-12-22',time:'09:00',repeat:'daily'},new Date('2026-12-22T08:59:00')) ,null,'daily reminders must not fire before their selected time');
assert.equal(reminderOccurrence({date:'2026-12-22',time:'09:00',repeat:'daily',active:false},new Date('2026-12-22T10:00:00')),null,'paused reminders must never be returned as due');
assert.equal(reminderOccurrence({date:'2026-02-30',time:'09:00',repeat:'daily'},new Date('2026-03-02T10:00:00')),null,'invalid rolled-over dates must never trigger reminders');
assert.match(js,/Notification\.permission==='granted'/,'browser delivery must respect granted notification permission');
assert.match(js,/dark-mode/,'dark theme support must exist');
assert.doesNotThrow(()=>new Function(js),'enhancement JavaScript must parse');
assert.ok(sw.includes('cedi-ledger-pro-shell-v'+version),'service worker cache must be versioned for this release');
assert.match(sw,/momo-reconciliation\.js/,'MoMo reconciliation module must be precached for offline use');
assert.match(sw,/enhancements\.js/,'offline shell must cache enhancements.js');

assert.match(html,/v2\.22 mobile stability and layout system/,'mobile stability overrides must be present');
assert.match(html,/translate3d\(-105%,0,0\)/,'mobile navigation drawer must use a stable transform');
assert.match(html,/nav-backdrop/,'mobile navigation must have a dismissible backdrop');
assert.match(html,/window\.scrollTo\(0,0\)/,'page navigation must reset scroll to prevent stale scroll offsets');
assert.ok(html.includes("const APP_VERSION='"+appVersion+"';"),'app version must match the refreshed UI');
assert.match(biz,/function combinedHome\(v\)/,'combined overview must use the redesigned dashboard instead of the legacy dashboard');
assert.match(biz,/dashboard-workspace-switch/,'business dashboard must expose the Personal / Business / Both selector');
assert.match(personal,/dashboard-workspace-switch/,'personal dashboard must expose the Personal / Business / Both selector');
assert.match(html,/function customerBalanceAnswer\(question\)/,'named customer debt questions must use deterministic ledger calculations');
const customerHelperStart=html.indexOf('function customerBalanceAnswer(question){');
const customerHelperEnd=html.indexOf('async function askCoach()',customerHelperStart);
assert.ok(customerHelperStart>=0&&customerHelperEnd>customerHelperStart,'customer balance helper must be extractable for regression tests');
const customerBalanceAnswer=new Function('db','canon','saleOutstanding','salePaid','money','r2',html.slice(customerHelperStart,customerHelperEnd)+'; return customerBalanceAnswer;')(
  {business:{palm:{sales:[{customer:'Maa Zalia',date:'2026-10-15',total:700,paid:200,balance:500,paymentHistory:[{date:'2026-10-16',amount:200,method:'MoMo'}]}]},coconut:{sales:[{customer:'Maa Zalia',date:'2026-11-13',total:30,paid:10,balance:20,paymentHistory:[{date:'2026-11-14',amount:10,method:'Cash'}]}]}}},
  n=>String(n||'').trim().replace(/\\s+/g,' ').toLowerCase().replace(/(^|\\s)\\S/g,c=>c.toUpperCase()),
  x=>Math.max(0,Number(x.balance??(Number(x.total||0)-Number(x.paid||0)))),
  x=>Number(x.paid||0),
  n=>'GH₵ '+Number(n||0).toFixed(2),
  n=>Math.round((Number(n)||0)*100)/100
);
const maaAnswer=customerBalanceAnswer('How much does Maa Zalia owe?');
assert.match(maaAnswer,/current outstanding balance: GH₵ 520\.00/,'customer answer must add current outstanding balances across both business ledgers');
assert.match(maaAnswer,/Palm Oil: GH₵ 500\.00/,'customer answer must show the palm oil balance separately');
assert.match(maaAnswer,/Coconut: GH₵ 20\.00/,'customer answer must show the coconut balance separately');
assert.match(maaAnswer,/2026-10-16 · GH₵ 200\.00 · MoMo/,'customer answer must include recorded payment history');
assert.match(customerBalanceAnswer('How much is Sis Hannah owing?'),/could not find a saved customer record/,'unknown named customers must not be assigned invented balances');
assert.match(customerBalanceAnswer('How much do Maa Zalia and Sis Hannah owe?'),/more than one customer/,'ambiguous multi-customer questions must request clarification');
assert.equal(customerBalanceAnswer('How can I save more money?'),null,'general financial questions must continue to the AI coach');
assert.match(html,/I will not estimate an amount/,'unknown named customers must not receive invented balances');
assert.match(biz,/filter\(x=>isMonth\(x,m\)\)\.map/,'business dashboard recent activity must be scoped to the selected month');
assert.match(biz,/Outstanding on selected-month sales/,'business receivables must be scoped to selected-month invoices');
assert.match(personal,/selected month filters income, expenses, net cash flow, budget progress and recent activity/,'personal dashboard must explain which figures follow the selected month');
assert.match(personal,/Current cash & wallet balances/,'personal dashboard must identify wallet balances as current');
assert.match(biz,/Current receivables \/ liabilities/,'combined dashboard must identify receivables and liabilities as current balances');
assert.match(biz,/currentLiabilities=owe\+businessPayables/,'combined liabilities must include personal debts and unpaid business obligations');
assert.match(biz,/supplierPayables\(\)/,'combined liabilities must include unpaid Palm Oil supplier balances');
assert.match(biz,/x\.amount\|\|0\)-Number\(x\.paid\|\|0\)/,'combined liabilities must include unpaid operating costs in both business ledgers');
assert.match(biz,/historical month-end balances/,'combined dashboard must explain that current balances are not historical month-end values');
assert.match(biz,/setWS\(/,'business dashboard selector must switch and persist workspace selection');
assert.match(personal,/setWS\(/,'personal dashboard selector must switch and persist workspace selection');

assert.ok(html.includes('business-dashboard.js?v='+appVersion),'business dashboard must use a cache-busted asset URL');
assert.ok(html.includes('personal-dashboard.js?v='+appVersion),'personal dashboard must use a cache-busted asset URL');
const capacitorConfig=JSON.parse(fs.readFileSync(path.join(__dirname,'capacitor.config.json'),'utf8'));
const androidWorkflow=fs.readFileSync(path.join(__dirname,'.github/workflows/android-apk.yml'),'utf8');
assert.equal(capacitorConfig.appId,'com.pocketfinance.app','new APK package ID must allow safe side-by-side installation beside the previous APK');
assert.match(androidWorkflow,/pocket-finance-android-debug-keystore-v1/,'Android builds must reuse a stable debug signing key for future updates');
assert.match(androidWorkflow,/keytool -genkeypair/,'the first APK build must create a stable debug signing key before Gradle runs');
assert.match(androidWorkflow,/versionCode/,'Android builds must receive an incrementing version code');

assert.doesNotThrow(()=>new Function(js),'enhancement JavaScript must parse');

console.log('Cedi Ledger Pro v2.22 enhancement checks passed: script integration, search, notification centre, configurable alerts, browser permission, daily summary, dark mode, syntax and offline cache.');

assert.match(js,/integrity-controls\.js/,'the main enhancement layer must load the read-only integrity module');
assert.match(sw,/integrity-controls\.js/,'the offline shell must cache the integrity review module');
console.log('Cedi Ledger Pro accounting integrity module integration checks passed.');

assert.doesNotThrow(()=>new Function(integrity),'accounting integrity module JavaScript must parse');
assert.ok(integrity.includes('function runAudit()'),'integrity module must expose its read-only audit engine');
assert.ok(integrity.includes('quantity × unit price'),'integrity module must validate sale arithmetic');
assert.ok(integrity.includes('function downloadReport()'),'integrity module must support report export');
console.log('Cedi Ledger Pro integrity engine syntax and rule checks passed.');

assert.ok(html.includes('function printFinancialReport()'),'reports must support print-to-PDF');
assert.ok(html.includes('function exportPersonalLedgerCSV()'),'personal ledger export must be separate');
assert.ok(html.includes('function exportBusinessLedgerCSV()'),'business ledger export must be separate');
assert.match(html,/Indicative total/,'import preview must show a staged summary');
assert.match(html,/mixed-entry reference only/,'import summary must explain that totals are not cash balances');
assert.match(html,/@media print/,'financial reports must have print-specific layouts');
const inlineStart=html.indexOf('<script>')+8;
const inlineEnd=html.indexOf('</script>',inlineStart);
assert.ok(inlineStart>=8&&inlineEnd>inlineStart,'main inline application script must be present');
assert.doesNotThrow(()=>new Function(html.slice(inlineStart,inlineEnd)),'main application script must parse');
console.log('Cedi Ledger Pro report export, print layout and import review checks passed.');

assert.ok(html.includes('validStageDate'),'import preview must validate calendar dates before confirmation');
assert.ok(html.includes("csvDownloadRows(rows,'cedi-ledger-business-'")&&!html.includes('businessWalletIds')&&!html.includes("rows.push(['Business wallet'"),'business CSV must export palm/coconut operational records without a separate business wallet');
console.log('Cedi Ledger Pro exact-date and single-wallet business export checks passed.');

assert.match(integrity,/businessSnapshot/,'integrity review must return separate business ledger summaries');
assert.match(integrity,/supplierPrepaymentsRecorded/,'supplier prepayments must be shown separately from purchase payments');
assert.match(integrity,/supplierPayables/,'supplier payables must be calculated independently');
assert.match(integrity,/emptyContainersOutstanding/,'empty containers outstanding must be reconciled');
assert.match(integrity,/productionLitres/,'palm production output must be included in the ledger review');
assert.match(integrity,/Returned containers exceed/,'container return anomalies must be flagged for review');
assert.match(integrity,/Payments exceed the recorded cost/,'overpaid business costs must be flagged');
assert.match(integrity,/Personal MoMo transactions are not included/,'business integrity summaries must state the personal/business boundary');
const auditStart=integrity.indexOf('function runAudit(){');
const auditEnd=integrity.indexOf('function htmlReport',auditStart);
assert.ok(auditStart>=0&&auditEnd>auditStart,'read-only audit engine must be extractable for regression tests');
const runAudit=new Function('db','n','r2','close','rows',integrity.slice(auditStart,auditEnd)+';return runAudit;')(
  {transactions:[],accounts:[],debts:[],suppliers:[{name:'Sofo Kwansah',advanceBalance:50}],storageMeta:{},business:{
    palm:{sales:[{customer:'Maa Zalia',date:'2026-12-01',quantity:2,unitPrice:350,total:700,paid:200,balance:500,containersDelivered:2,containersReturned:1,containersOwed:1}],purchases:[{supplier:'Sofo Kwansah',date:'2026-12-01',quantity:10,unit:20,total:200,paid:50,advanceUsed:50,balance:100}],supplierAdvances:[{supplier:'Sofo Kwansah',date:'2026-11-30',amount:50}],costs:[{description:'Milling',date:'2026-12-01',amount:100,paid:120}],production:[{name:'Batch A',date:'2026-12-01',litres:4,edible:3,nonEdible:1,baskets:10}]},
    coconut:{purchases:[],sales:[{customer:'Maa Afeluwa',date:'2026-12-01',total:25,paid:5,balance:20,quantity:5}],costs:[],harvests:[{date:'2026-11-30',quantity:10,spoiled:1}]}
  }},
  v=>Number.isFinite(Number(v))?Number(v):0,
  v=>Math.round((Number(v)||0)*100)/100,
  (a,b)=>Math.abs(Math.round((Number(a)||0)*100)/100-Math.round((Number(b)||0)*100)/100)<=0.02,
  a=>Array.isArray(a)?a:[]
);
const auditResult=runAudit();
assert.equal(auditResult.businessSnapshot.palm.salesValue,700);
assert.equal(auditResult.businessSnapshot.palm.cashCollected,200);
assert.equal(auditResult.businessSnapshot.palm.customerReceivables,500);
assert.equal(auditResult.businessSnapshot.palm.supplierPayables,100);
assert.equal(auditResult.businessSnapshot.palm.supplierPrepaymentsRecorded,50);
assert.equal(auditResult.businessSnapshot.palm.productionLitres,4);
assert.equal(auditResult.businessSnapshot.palm.emptyContainersOutstanding,1);
assert.equal(auditResult.businessSnapshot.coconut.farmHarvested,9);
assert.equal(auditResult.businessSnapshot.coconut.customerReceivables,20);
assert.ok(auditResult.findings.some(x=>x.message.includes('Payments exceed the recorded cost')));
assert.ok(auditResult.businessSnapshot.separationNote.includes('Personal MoMo'));
console.log('Pocket Finance v2.22.9 business ledger reconciliation regression checks passed.');

const classifyStart=html.indexOf('function classifyPersonalTransaction(');
const classifyEnd=html.indexOf('function smartCategory(',classifyStart);
assert.ok(classifyStart>=0&&classifyEnd>classifyStart,'personal transaction classifier must exist');
const classifyPersonalTransaction=new Function(html.slice(classifyStart,classifyEnd)+';return classifyPersonalTransaction;')();
assert.equal(classifyPersonalTransaction('Sent sister on credit GH₵500','out'),'Loan receivable');
assert.equal(classifyPersonalTransaction('Lent Maa Afeluwa GH₵100; ball bearing purchase','out'),'Loan receivable');
assert.equal(classifyPersonalTransaction('Maa Afeluwa borrowed GH₵100; ball bearing total GH₵300; contribution GH₵200','out'),'Loan receivable');
assert.equal(classifyPersonalTransaction('I borrowed GH₵100 from Ama','in'),'Loan received');
assert.equal(classifyPersonalTransaction('Gave Kobi GH₵150 for hospital dues','out'),'Health / medical');
assert.equal(classifyPersonalTransaction('Sent Kobi for his sister graduation GH₵230','out'),'Family support');
assert.equal(classifyPersonalTransaction('Received loan from Ama','in'),'Loan received');
assert.equal(classifyPersonalTransaction('Ama paid back loan','in'),'Loan repayment received');
assert.equal(classifyPersonalTransaction('Bought yam GH₵5','out'),null);

assert.equal(classifyPersonalTransaction('Repaid Ama GH₵50','out'),'Debt repayment');
assert.equal(classifyPersonalTransaction('Ama paid back GH₵50','in'),'Loan repayment received');
const debtOpsStart=html.indexOf('function recordPersonalBorrowing(');
const debtOpsEnd=html.indexOf('function quickParseNotebook(',debtOpsStart);
assert.ok(debtOpsStart>=0&&debtOpsEnd>debtOpsStart,'quick capture must use explicit borrowing and repayment operations');
const debtOps=new Function('db','id','r2','today','pKey','wsOf','audit','money',html.slice(debtOpsStart,debtOpsEnd)+';return {recordPersonalBorrowing,recordPersonalRepayment};');
const opsDb={debts:[],transactions:[],accounts:[{id:'personal',name:'Personal MoMo'}]};
const ops=debtOps(opsDb,()=> 'debt-id',v=>Math.round(Number(v)*100)/100,'2026-11-16',s=>String(s).toLowerCase(),a=>'personal',()=>{},v=>'GH₵'+v);
const borrowed=ops.recordPersonalBorrowing({date:'2026-11-16',person:'Ama',amount:200});
assert.equal(borrowed.direction,'I owe');
assert.equal(opsDb.transactions[0].category,'Loan received');
const paid=ops.recordPersonalRepayment({date:'2026-11-20',person:'Ama',amount:50},'out');
assert.equal(paid.debt.balance,150);
assert.equal(opsDb.transactions[1].category,'Debt repayment');
assert.equal(opsDb.transactions[1].type,'Expense');
ops.recordPersonalBorrowing({date:'2026-11-21',person:'Ama',amount:75});
const ambiguous=ops.recordPersonalRepayment({date:'2026-11-22',person:'Ama',amount:25},'out');
assert.match(ambiguous.error,/more than one outstanding loan/i,'repayments must not be assigned to an arbitrary loan when several are open');
assert.equal(opsDb.debts[0].balance,150,'an ambiguous repayment must not change any loan balance');


const personStart=html.indexOf('function extractPersonalLoanPerson(');
const personEnd=html.indexOf('function recordPersonalReceivable(',personStart);
assert.ok(personStart>=0&&personEnd>personStart,'quick capture must extract a borrower for personal loans');
const extractPersonalLoanPerson=new Function(html.slice(personStart,personEnd)+';return extractPersonalLoanPerson;')();
assert.equal(extractPersonalLoanPerson('Borrowed from Ama GH₵500'),'Ama');
assert.equal(extractPersonalLoanPerson('Ama paid back GH₵50'),'Ama');
assert.equal(extractPersonalLoanPerson('Sent sister on credit GH₵500'),'sister');
assert.equal(extractPersonalLoanPerson('Lent Maa Afeluwa GH₵100 for ball bearing'),'Maa Afeluwa');

assert.equal(extractPersonalLoanPerson('Maa Afeluwa borrowed GH₵100; ball bearing total GH₵300; her contribution GH₵200'),'Maa Afeluwa');
assert.equal(extractPersonalLoanPerson('I borrowed GH₵100 from Ama'),'Ama','the lender must be extracted when the user describes borrowing in first person');
assert.equal(extractPersonalLoanPerson('I borrowed GH₵100 from Ama to buy ball bearings'),'Ama','the purpose after the lender must not be included in the lender name');
const amountStart=html.indexOf('function extractPersonalLoanAmount(');
const amountEnd=html.indexOf('function recordPersonalReceivable(',amountStart);
assert.ok(amountStart>=0&&amountEnd>amountStart,'quick capture must extract the loan principal independently of explanatory amounts');
const extractPersonalLoanAmount=new Function('r2',html.slice(amountStart,amountEnd)+';return extractPersonalLoanAmount;')(v=>Math.round(Number(v)*100)/100);
assert.equal(extractPersonalLoanAmount('Maa Afeluwa borrowed GH₵100; ball bearing total GH₵300; her contribution GH₵200',200),100,'the explicit borrowed amount must take priority over later explanatory amounts');
assert.equal(extractPersonalLoanAmount('Lent Maa Afeluwa GH₵100; purchase total GH₵300; contribution GH₵200',200),100);
assert.equal(extractPersonalLoanAmount('Ama paid back GH₵50; other transfer GH₵200',200),50,'the repayment amount must take priority over later explanatory amounts');
assert.equal(extractPersonalLoanAmount('Repaid Ama GH₵50; purchase total GH₵300',300),50);


const recordStart=html.indexOf('function recordPersonalReceivable(');
const recordEnd=html.indexOf('function quickParseNotebook(',recordStart);
assert.ok(recordStart>=0&&recordEnd>recordStart,'quick capture and imports must share one receivable writer');
const recordPersonalReceivable=new Function('db','id','r2','today','pKey','wsOf',html.slice(recordStart,recordEnd)+';return recordPersonalReceivable;');
const mockDb={debts:[],transactions:[],accounts:[{id:'personal',name:'Personal MoMo'}]};
const record=recordPersonalReceivable(mockDb,()=> 'loan1',v=>Math.round(Number(v)*100)/100,'2026-11-14',s=>String(s).toLowerCase(),a=>'personal');
const created=record({date:'2026-11-14',person:'Maa Afeluwa',amount:100,notes:'Purchase total GH₵300; GH₵200 is explanatory only.'});
assert.equal(created.balance,100);
assert.equal(mockDb.debts.length,1);
assert.equal(mockDb.transactions.length,1);
assert.equal(mockDb.transactions[0].category,'Loan receivable');
assert.equal(mockDb.transactions[0].debtLink.id,'loan1');
record({date:'2026-11-14',person:'Maa Afeluwa',amount:100});
assert.equal(mockDb.debts.length,1,'identical personal receivables must not be added twice');
const migrationStart=html.indexOf('function migrateLegacyPersonalReceivables(');
const migrationEnd=html.indexOf('function normalize()',migrationStart);
assert.ok(migrationStart>=0&&migrationEnd>migrationStart,'legacy personal receivables need a safe one-time migration');
const migrate=new Function('db','today','r2','id',html.slice(migrationStart,migrationEnd)+';return migrateLegacyPersonalReceivables;');
const legacyDb={migrations:{},personalReceivables:[{id:'old1',date:'2026-11-14',person:'Maa Afeluwa',amount:100,paid:0,balance:100,notes:'GH₵200 was a comment'}],debts:[],transactions:[{category:'Loan receivable',date:'2026-11-14',amount:100,description:'Personal loan / receivable: Maa Afeluwa'}]};
migrate(legacyDb,'2026-12-01',v=>Math.round(Number(v)*100)/100,()=> 'newid')();
assert.equal(legacyDb.debts.length,1);
assert.equal(legacyDb.debts[0].balance,100);
assert.equal(legacyDb.transactions[0].debtLink.id,'old1');
const legacyDb2={migrations:{},personalReceivables:[{id:'old2',date:'2026-11-14',person:'Ama',amount:100,paid:0,balance:150}],debts:[],transactions:[]};
migrate(legacyDb2,'2026-12-01',v=>Math.round(Number(v)*100)/100,()=> 'newid')();
assert.equal(legacyDb2.debts[0].balance,100,'legacy balances above the original principal must be clamped during migration');


assert.match(html,/d\.payments\.push\(payment\)/,'loan repayments must retain a repayment history even without a wallet');
assert.match(html,/function viewDebtStatement\(/,'each debt must have a borrower statement view');
assert.match(html,/const rows=\(d\.payments\|\|\[\]\)\.map\(p=>/,'borrower statement payment rows must be passed to the table renderer as an array');
assert.doesNotMatch(html,/const rows=\(d\.payments\|\|\[\]\)\.map\(p=>[\s\S]{0,300}\.join\(''\)/,'borrower statement rows must not be flattened before the table helper');
assert.match(html,/Notes are explanatory only and never affect totals/,'loan notes must be explicitly non-transactional');
assert.match(html,/balance>principal/,'loan balances must not exceed original principal on creation');

assert.match(html,/function isDuplicatePersonalReceivable\(/,'personal loan imports must have a duplicate check');
assert.match(html,/db\.debts\.push\(debt\)/,'imported personal receivables must enter the common loan ledger');
assert.match(html,/debtLink:\{id:debt\.id,delta:amount\}/,'personal loan wallet movements must link to their receivable');
assert.doesNotMatch(html,/db\.personalReceivables\.push/,'new personal receivables must not be stored in a separate untracked ledger');

console.log('Pocket Finance personal transaction classification and loan repayment history checks passed.');

const smartStart=html.indexOf('function smartCategory(');
const smartEnd=html.indexOf('function guessCategoryOffline',smartStart);
const smartSource=html.slice(smartStart,smartEnd);
assert.ok(smartSource.indexOf('db.merchantMem')<smartSource.indexOf('classifyPersonalTransaction'),'user-learned merchant corrections must take priority over automatic classification');
assert.match(html,/Personal expenses by category/,'personal reports must show a category-level expense breakdown');
assert.match(html,/Personal loans outstanding/,'personal reports must list outstanding receivables separately');
assert.match(html,/Notes \(comment only\)/,'import preview must clearly mark loan notes as explanatory comments');
assert.match(html,/Purpose: /,'import preview must show the purpose of personal loans');
assert.match(html,/Clothing \/ personal items/,'clothing and footwear need a distinct personal expense category');
assert.match(html,/Personal purchases/,'small personal accessories need a dedicated expense category');




// Share-trade settlement controls: executed trades, cash and share settlement are tracked independently.
const tradeStart=html.indexOf('function investmentTradeExpectedCash(');
const tradeEnd=html.indexOf('function investmentTradesCard(',tradeStart);
assert.ok(tradeStart>=0&&tradeEnd>tradeStart,'share trade cash and settlement status helpers must exist');
const tradeHelpers=new Function('r2',html.slice(tradeStart,tradeEnd)+';return {investmentTradeExpectedCash,investmentTradeStatus};')(v=>Math.round((Number(v)||0)*100)/100);
const buyTrade={side:'Buy',quantity:3,unitPrice:10,fees:0.5,status:'Executed - Unsettled',settledQty:0,settledCash:0};
const sellTrade={side:'Sell',quantity:38,unitPrice:6.51,fees:6.18,status:'Executed - Unsettled',settledQty:0,settledCash:0};
assert.equal(tradeHelpers.investmentTradeExpectedCash(buyTrade),30.5,'buy cash due must include charges');
assert.equal(tradeHelpers.investmentTradeExpectedCash(sellTrade),241.2,'sale cash receivable must deduct charges');
assert.equal(tradeHelpers.investmentTradeStatus(buyTrade),'Executed - Unsettled');
assert.equal(tradeHelpers.investmentTradeStatus({...buyTrade,settledQty:1,settledCash:10.17}),'Partially Settled');
assert.equal(tradeHelpers.investmentTradeStatus({...buyTrade,settledQty:3,settledCash:30.5}),'Fully Settled');
assert.equal(tradeHelpers.investmentTradeStatus({...buyTrade,status:'Pending'}),'Pending');
assert.equal(tradeHelpers.investmentTradeStatus({...buyTrade,status:'Cancelled'}),'Cancelled');
assert.match(html,/function settleInvestmentTrade\(/,'the app must provide a settlement update action');
assert.match(html,/function markInvestmentTradeExecuted\(/,'pending orders must be confirmed executed before settlement');
assert.match(html,/Shares settled in this update/,'partial share settlement must be supported');
assert.match(html,/Cash settled in this update/,'partial cash settlement must be supported');
assert.match(html,/if\(acc&&cash>0\)/,'only cash actually settled may post to a wallet');
assert.match(html,/h\.qty=oldQty\+q/,'buy holdings quantities must increase only on share settlement');
assert.match(html,/h\.qty=Math\.max\(0,r2\(oldQty-q\)\)/,'sell holdings quantities must decrease only on share settlement');
assert.match(html,/Executed trades remain separate from available wallet cash/,'unsettled proceeds must not be counted as available cash');
assert.match(html,/db\.investmentTrades=Array\.isArray\(db\.investmentTrades\)\?db\.investmentTrades:\[\]/,'older local databases must migrate safely with an empty trade ledger');
console.log('Pocket Finance share trade execution, partial settlement, cash and holdings regression checks passed.');

// The dashboard must be rendered only by the redesigned Personal / Business modules.
// Legacy payday, allowance, quick-action and sales widgets remain available only on
// their dedicated pages/settings; they must never be injected into the dashboard.
assert.match(html,/function dash\(v\)\{\s*v\.innerHTML=.*Dashboard is loading/s,'legacy dashboard fallback must not render old home widgets');
assert.ok(html.includes('business-dashboard.js?v='+appVersion),'business dashboard must use the current cache-busted release');
assert.ok(html.includes('personal-dashboard.js?v='+appVersion),'personal dashboard must use the current cache-busted release');
assert.doesNotMatch(biz,/Today's allowance|Safe to spend each day|Set your payday|Customer book|What's coming|Susu|Stock|Insights|Today's sales/,'business dashboard must not contain old dashboard widgets');
const personalDashboard=fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8');
assert.doesNotMatch(personalDashboard,/Today's allowance|Safe to spend each day|Set your payday|Customer book|What's coming|Susu|Stock|Insights|Today's sales/,'personal dashboard must not contain old dashboard widgets');

assert.match(html,/const PERSONAL_CATS=\[/,'personal transaction categories must be explicitly separated from business categories');
assert.match(html,/ws:'personal'/,'manually entered personal transactions must carry an explicit personal ledger tag');
assert.match(html,/Not specified \/ leave unassigned/,'personal transaction entry must not force a wallet selection');
assert.match(html,/Use the Palm oil or Coconut business entry forms for business records/,'business records must use their structured business ledgers');
assert.match(html,/Set up the MTN MoMo wallet/,'the app must offer setup for the single MTN MoMo wallet');
assert.match(html,/MTN MoMo is already configured as your only wallet/,'the app must prevent adding a second wallet');
assert.match(html,/function openTransfer\(\)\{\s*notify\('Only one wallet is configured: MTN MoMo/,'wallet-to-wallet transfers must be disabled under the single-wallet model');
assert.match(html,/db\.accounts\.filter\(a=>wsOf\(a\)==='personal'&&\/mtn\|momo\/i/,'wallet selectors must only offer the personal MTN MoMo wallet');
assert.match(html,/Unassigned — source did not specify an account/,'statement imports must not guess a default wallet');
assert.match(html,/account:x\.account\|\|''/,'import confirmation must preserve an unassigned account when the source does not identify one');
assert.match(html,/function resolveTransactionWorkspace\(t\)/,'all workspace-sensitive features must share one account-aware transaction resolver');
assert.match(fs.readFileSync(path.join(__dirname,'./personal-dashboard.js'),'utf8'),/resolveTransactionWorkspace\(t\)==='personal'/,'personal dashboard must use account-aware routing and include explicitly personal unassigned transactions');
assert.match(fs.readFileSync(path.join(__dirname,'./business-dashboard.js'),'utf8'),/resolveTransactionWorkspace\(t\)==='personal'/,'combined dashboard personal totals must use account-aware routing and exclude business transactions');
console.log('Pocket Finance personal/business ledger separation regression checks passed.');

assert.match(html,/Production — milling/,'palm oil costs must have a distinct milling category');
assert.match(html,/Production — oil making/,'palm oil costs must distinguish oil-making charges');
assert.match(html,/Production — labour/,'palm oil labour must not be merged with food and water');
assert.match(html,/Production — food & water/,'food and water must have a distinct production cost category');
assert.match(html,/Transport — raw fruit delivery/,'raw-fruit transport must be separately classified');
assert.match(html,/Select the exact expense category before saving/,'business cost entry must require a specific category');
assert.match(html,/Totals by exact expense category/,'business ledger must show cost totals by category');
assert.match(html,/Individual expense and payment register/,'business ledger must show each expense, amount paid and amount unpaid');
assert.doesNotMatch(html,/businessCostCategory/,'business expenses must remain in the business cost ledger rather than a wallet transaction');
assert.match(html,/category:c\.category\|\|c\.costType/,'later cost payments must retain the original expense category');
assert.doesNotMatch(html,/Labor \/ Food &amp; Water/,'new historical seed records must not combine labour with food and water');
const seededCostBlock=html.match(/P\.costs=\[([\s\S]*?)\n  \];/);
assert.ok(seededCostBlock,'historical palm oil expense register must be present');
const seededCosts=[...seededCostBlock[1].matchAll(/cost\('([^']+)','([^']+)',([\d.]+),([\d.]+),([A-Z_]+|TRANSPORT|PROCESS|OTHER_PROCESS|FOOD_ONLY)\)/g)].map(m=>({date:m[1],description:m[2],amount:Number(m[3]),paid:Number(m[4])}));
assert.equal(seededCosts.length,19,'all 19 itemised palm oil expense entries through Dec 2 must be seeded');
assert.equal(seededCosts.reduce((n,x)=>n+x.amount,0),1040,'historical operating costs must total GH₵1,040');
assert.equal(seededCosts.reduce((n,x)=>n+x.paid,0),775,'historical paid costs must total GH₵775');
assert.equal(seededCosts.reduce((n,x)=>n+x.amount-x.paid,0),265,'historical unpaid costs must total GH₵265');
assert.match(html,/FOOD_ONLY='Production — food'/,'food-only costs must have a distinct category');
assert.match(html,/OTHER_PROCESS='Production — other processing cost'/,'other production costs must have a distinct category');
assert.match(html,/Batch 8: food/,'Dec 2 food cost must be individually identified');
console.log('Pocket Finance itemised business expense and payment classification checks passed.');

assert.match(biz,/Operating costs by purpose · selected month/,'business dashboard must show operating cost categories for the selected month');
assert.match(biz,/Paid '\+moneyOrDash\(x\.paid\)\+' · Unpaid/,'business dashboard must distinguish paid and unpaid amounts by cost purpose');
