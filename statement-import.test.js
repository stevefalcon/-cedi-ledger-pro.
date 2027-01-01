'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'./server.js'),'utf8');

// The entire application script must remain syntactically valid.
const anchor=html.indexOf('function quickParseNotebook');
const scriptStart=html.lastIndexOf('<script',anchor);
const bodyStart=html.indexOf('>',scriptStart)+1;
const bodyEnd=html.indexOf('</script>',anchor);
assert.ok(scriptStart>=0&&bodyEnd>bodyStart);
assert.doesNotThrow(()=>new Function(html.slice(bodyStart,bodyEnd)));

// Unknown transactions must not silently become income.
assert.ok(html.includes("return 'Unclassified — review';"));
assert.ok(html.includes("'Unclassified — review'"));
// Imported wallet rows must let the user select their real destination account.
// The selected account's workspace is carried into the saved transaction so
// business MoMo rows cannot silently land in the personal workspace.
assert.ok(html.includes('Destination wallet'),'import review must expose a destination-wallet selector for each wallet transaction');
assert.ok(html.includes('stagedTextRecords[${i}].account=this.value'),'wallet selection must update the staged account ID');
assert.ok(html.includes('stagedTextRecords[${i}].ws=a?wsOf(a):\'\''),'wallet selection must preserve the selected account workspace');
assert.ok(html.includes("${wsOf(a)==='business'?'Business':'Personal'}"),'wallet choices must visibly identify their personal/business workspace');
const categoryStart=html.indexOf('function momoCategory(');
const categoryEnd=html.indexOf('/* Re-run the matcher',categoryStart);
const momoCategory=new Function('isBluePenguinText','smartCategory',html.slice(categoryStart,categoryEnd)+'; return momoCategory;')(
  value=>String(value||'').toLowerCase().includes('blue penguin'),
  (text,income)=>income?'Unclassified — review':'Unclassified — review'
);
assert.equal(momoCategory('PAYMENT',true,'Fidelity Bosea Loan'),'Loan received');
assert.equal(momoCategory('PAYMENT',true,'TradeLive transfer'),'Savings and investment','TradeLive wallet activity stays in the MoMo register, not Investments or another ledger');
assert.equal(momoCategory('PAYMENT',false,'MTNONLINEAIRTIMEVENDOR'),'Airtime');
assert.equal(momoCategory('PAYMENT',false,'MTN data bundle purchase'),'Data bundles');
assert.equal(momoCategory('CASH_IN',true,'cash in from agent'),'Cash deposit');
assert.equal(momoCategory('CASH_OUT',false,'cash out'),'Withdrawal cash');
assert.equal(momoCategory('DEBT_REPAYMENT',false,'loan repayment'),'Debt repayment');
assert.equal(momoCategory('PAYMENT',false,'IC Liquidity Fund'),'Savings and investment','IC Liquidity Fund payments through MoMo remain MoMo-only');
assert.equal(momoCategory('TRANSFER',false,'MoMo transfer: sj','airtime purchase'),'Unclassified — review','ordinary transfers must never become airtime purchases merely because nearby text contains airtime');
assert.equal(momoCategory('TRANSFER',true,'MoMo transfer: Tradelive','airtime'),'Savings and investment','TradeLive transfers remain in the MoMo register even when unrelated text contains airtime');

assert.equal(momoCategory('PAYMENT',true,'unknown sender'),'Unclassified — review');

assert.equal(momoCategory('PAYMENT',true,'Blue Penguin'),'Forex','Blue Penguin Forex-context movements remain MoMo-only');
assert.equal(momoCategory('TRANSFER',true,'MoMo transfer: Nancy Nyanewah'),'Nancy Nyanewah','named individual counterparties must not be grouped under Family');
assert.equal(momoCategory('TRANSFER',false,'MoMo transfer: Priscilla Asase'),'Priscilla Asase','outgoing transfers must retain the named individual counterparty');
assert.ok(!html.includes("return 'Family';"),'MoMo counterparties must not be grouped under a Family category');
assert.ok(html.includes('function migrateLegacyMomoFamilyCounterpartiesV4()'),'existing Family-labelled MoMo rows must be migrated to the named individual');
assert.ok(html.includes('tx.category===\'Family\'||!tx.category'),'the migration must replace legacy Family labels');
assert.ok(html.includes('tx.sourceCounterparty=person'),'the individual must be retained as the transaction counterparty');

// Coconut cash-sale summaries commonly use plain "40 Cedis" rather than a currency prefix.
const coconutDependencyStart=html.indexOf('function parseQuickCoconutSale(');
const coconutStart=html.indexOf('function parseQuickCoconutCashSale(',coconutDependencyStart);
const coconutEnd=html.indexOf('function extractPersonalLoanPerson(',coconutStart);
assert.ok(coconutDependencyStart>=0&&coconutStart>coconutDependencyStart&&coconutEnd>coconutStart);
const parseCash=new Function('r2',html.slice(coconutDependencyStart,coconutEnd)+';return parseQuickCoconutCashSale;')(value=>Math.round(Number(value||0)*100)/100);
assert.equal(parseCash('December 7, 2026: 40 Cedis cash sales.','2026-12-07').amount,40);
assert.equal(parseCash('Cash sales GH₵40','2026-12-07').amount,40);
assert.ok(parseCash('Cash sales recorded; amount missing','2026-12-07').error);

// Coconut cumulative balances must not be posted as fresh credit sales.
const notebookStart=html.indexOf('function readBulkText(){');
const notebookEnd=html.indexOf('function confirmBulkText()',notebookStart);
const notebookCode=html.slice(notebookStart,notebookEnd);
assert.ok(notebookCode.includes("const cumulativeDebtMatch=section==='coconut'"),'coconut importer must recognise cumulative debt statements');
assert.ok(notebookCode.includes('const delta=r2(statedBalance-savedBalance-stagedCredits+stagedPayments)'),'cumulative coconut debt must be reduced by already-recorded credit and repayments before creating a new incremental sale');
assert.ok(notebookCode.includes('credit\\s+purchases\\s+reached')&&notebookCode.includes('debt\\s+stood\\s+at'),'cumulative debt phrases must be treated as balance summaries, not new purchases');
// Personal money explicitly sent "on credit" is a receivable, not ordinary spending.
assert.ok(notebookCode.includes("kind:'personalReceivable'"),'personal credit transfers must enter the Loans & Debts receivable ledger');
assert.ok(notebookCode.includes('on\\s+credit'),'personal credit classification must require explicit on-credit wording');
assert.ok(notebookCode.includes("account:''"),'a personal receivable must not be assigned to a guessed wallet');

// Weekday-prefixed dates do not prove a switch from business to personal finance.
assert.ok(notebookCode.includes("(section==='coconut'||section==='palm')&&/^\\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)"),'weekday date boundary must be detected after a business ledger');
assert.ok(notebookCode.includes("section='unclassified';investmentSection='';currentPerson='';coconutCreditSection=false;"),'weekday headings after business records must enter an unclassified review state, not Personal Income/Expenses');
assert.ok(notebookCode.includes("if(section==='unclassified')"),'ambiguous rows after business sections must be held for review and never posted as generic personal transactions');
assert.ok(notebookCode.includes("section='personal';investmentSection='';currentPerson='';coconutCreditSection=false;"),'an explicit personal heading must establish the personal ledger');

// Palm-fruit and palm-oil activity always belongs to the business ledger, even when
// the source wording says "worked on palm fruit".
assert.ok(notebookCode.includes("/\\bpalm\\s+(?:fruit|oil)\\b/i.test(line)"),'palm fruit/oil wording must activate the Palm Business ledger without excluding "worked on" lines');
assert.ok(notebookCode.includes('total\\s+debt(?:\\s+confirmed)?'),'coconut running balances including confirmed totals must be recognised');
assert.ok(notebookCode.includes('credit\\s+purchases\\s+reached'),'cumulative coconut purchases reached must create only the incremental balance');
assert.ok(notebookCode.includes('returned\\s+all\\s+(\\d+)'),'returns stated as all N empty gallons must be counted and reconciled');
assert.ok(notebookCode.includes("kind:'palmSupplierPayment'"),'supplier cash settlements must remain supplier payables settlements, not ordinary expenses');
assert.ok(notebookCode.includes("kind:'palmSupplierAdvance'"),'supplier prepayments must remain supplier advance balances, not purchases or income');
assert.ok(notebookCode.includes("kind:'palmStockMovement'"),'borrowed oil and oil replacements must be stock movements, not cash sales or expenses');
assert.ok(notebookCode.includes("kind:'palmProduction'"),'production yields must be stored as production batches, not cash transactions');
assert.ok(notebookCode.includes("kind:'palmGift'"),'oil gifts must be stock movements without sales revenue');

// Generic personal imports use the same distinct data/airtime categories as MoMo rows.
const smartStart=html.indexOf('function smartCategory(');
const smartEnd=html.indexOf('function guessCategoryOffline',smartStart);
const smartCategory=new Function('db','pKey','classifyPersonalTransaction','isBluePenguinText','CATEGORY_KEYWORDS',html.slice(smartStart,smartEnd)+';return smartCategory')(
  {merchantMem:{},rules:{}},
  value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,''),
  ()=>null,
  value=>/blue\\s*penguin/i.test(String(value||'')),
  []
);
assert.equal(smartCategory('MTN data bundle purchase',false),'Data bundles');
assert.equal(smartCategory('MTNONLINEAIRTIMEVENDOR',false),'Airtime');
assert.equal(smartCategory('MTN internet bundle',false),'Data bundles');


// SikaNest-style capture methods must feed the common review queue before posting.
assert.ok(html.includes('Quick capture — like SikaNest'));
assert.ok(html.includes('onclick="openSmsParse()"'));
assert.ok(html.includes('onclick="pickReceipt()"')||html.includes('onclick="closeModal();pickReceipt()"'));
const smsStart=html.indexOf('function openSmsParse(){');
const smsEnd=html.indexOf('function smsRead(){',smsStart);
assert.ok(smsStart>=0&&smsEnd>smsStart);
const smsCode=html.slice(smsStart,smsEnd);
assert.ok(smsCode.includes("stagedTextRecords=dedupeStagedRecords(staged)"),'pasted alerts must enter the shared staged import preview');
assert.ok(smsCode.includes("account:''"),'alerts must not be assigned to a guessed default wallet');
assert.ok(smsCode.includes('originalTransactionType:x.type'),'the original alert direction must be preserved');
assert.ok(smsCode.includes('sourceText:raw'),'the original pasted alert must be retained for audit');
assert.ok(smsCode.includes('transactionFee:r2(x.fee||0)'),'fees must be retained as separate metadata');
assert.ok(smsCode.includes("closeModal();persist();render();renderStagedPreview()"),'pasted alerts must be staged, not posted directly');
assert.ok(!smsCode.includes('postTx('),'pasted alerts must not bypass the review and confirmation step');
const smsParserStart=html.indexOf('function parseSmsText(txt){');
const smsParserEnd=html.indexOf('let smsParsed=[];',smsParserStart);
assert.ok(html.slice(smsParserStart,smsParserEnd).includes(":'';"),'alerts without a source date must require a date instead of silently using today');

// Wrapped counterparty text must be inspected as part of the complete MoMo source row.
// Partial statement extraction must be disclosed and explicitly confirmed before saving.
const importStart=html.indexOf('function readBulkText(){');
const importEnd=html.indexOf('function confirmBulkText()',importStart);
assert.ok(importStart>=0&&importEnd>importStart);
const importCode=html.slice(importStart,importEnd);
assert.ok(!importCode.includes('if(isBluePenguinText(m[0]))'),'Blue Penguin MoMo rows must not be diverted into an exclusion archive');
assert.ok(importCode.includes('const cpSource=[m[3],tail]'));
assert.ok(importCode.includes('detectedMomoRows>parsedMomoRows'));
assert.ok(importCode.includes('reconcileMomoBalanceRow?.(amount,fee,levy,before,after)'),'MoMo import must use the tested row-level balance reconciliation helper');
assert.ok(importCode.includes('momoBalanceMismatches.push')&&importCode.includes('Rows are preserved exactly as stated'),'balance discrepancies must be warned about without changing or dropping the source transaction');
assert.ok(importCode.includes('momoBalanceSequenceMismatches.push')&&importCode.includes('momoBalanceSequenceOrdered'),'MoMo import must compare adjacent source balances when rows are in descending date/time order');
assert.ok(importCode.includes('newerBefore:prev.before,olderAfter:after'),'sequence checks must compare the newer row balance-before with the older row balance-after');
assert.ok(importCode.includes("momoBalanceMismatches.push({date,type:m[4],id:txId"),'row-level mismatch records must use a date variable that has already been parsed');
assert.ok(!importCode.includes('date:iso,type:m[4]'),'MoMo row mismatch diagnostics must not reference an undefined date variable');

assert.ok(html.includes('diagnostics:JSON.parse(JSON.stringify(stagedImportDiagnostics))'),'row-level import warnings and balance reconciliation details must be retained in import history');


assert.ok(importCode.includes('const looksLikeMomoStatement=/MOBILE MONEY TRANSACTION HISTORY/i.test(raw);'),'a MoMo statement must not fall through to generic notebook parsing when row extraction fails');
const rowLoopStart=importCode.indexOf('while((m=rowRx.exec(raw))!==null){');
const momoValidMatch=importCode.indexOf('matchedMomo=true;',rowLoopStart);
const momoNumericValidation=importCode.indexOf('numericFields.some(value=>value===null)',rowLoopStart);
assert.ok(rowLoopStart>=0&&momoNumericValidation>rowLoopStart&&momoValidMatch>momoNumericValidation,'a MoMo row must not count as successfully parsed until every monetary column passes validation');
assert.ok(importCode.includes("if(looksLikeMomoStatement&&!matchedMomo)"),'a statement with no valid MoMo rows must be blocked rather than silently accepted as a successful import');
assert.ok(html.includes("else if(icStatement?.detected)throw new Error("),'a detected but unparsed IC Wealth PDF must not fall through to generic notebook parsing');
assert.ok(html.includes("const ocrText=String(ocr.data.text||'').trim();")&&html.includes('if(ocrText.length>pageText.trim().length||extractionError)pageText=ocrText;'),'OCR must replace longer or failed PDF extraction, while preserving richer selectable PDF text when OCR is shorter');
assert.ok(html.includes('spreadsheetWarnings=[]')&&html.includes('spreadsheetWarnings};'),'spreadsheet header and hidden-sheet warnings must survive file metadata creation');
assert.ok(html.includes('stagedImportDiagnostics.warnings.push(...stagedImportSource.spreadsheetWarnings)'),'spreadsheet warnings must be shown in the import review');
assert.ok(html.includes('stagedImportSource?.ocrLowConfidence'),'low OCR confidence must be visible before the user confirms imported rows');
assert.ok(html.includes('function discardStagedImport()')&&html.includes('Discard preview'),'users must be able to clear an unsaved preview before selecting another file');
const fileStart=html.indexOf('async function handleUniversalFile(');
const fileEnd=html.indexOf('async function loadScriptOnce',fileStart);
const fileCode=html.slice(fileStart,fileEnd);
assert.ok(fileCode.indexOf('if(bulk)bulk.value=text;')<fileCode.indexOf('readBulkText();'),'uploading a file must automatically prepare its review after text extraction');
assert.ok(fileCode.includes('No records are saved until you confirm.'),'automatic parsing must remain a review-only step until explicit confirmation');

assert.ok(html.includes('if(stagedTextRecords.length||stagedExcludedRecords.length)'),'a new file must not silently overwrite a pending preview');
assert.ok(fileCode.includes('finally{')&&fileCode.includes('activeFileImportDeadline=0;')&&fileCode.includes("if(e&&e.target)e.target.value='';"),'the file picker must reset after a read attempt and clear its processing deadline');




const dateDetectionSource=importCode.match(/const detectedMomoRows=\(raw\.match\((\/.*?\/g)\)\|\|\[\]\)\.length;/s)?.[1];
assert.ok(dateDetectionSource,'MoMo dated-row detection regex must be available for regression testing');
const dateDetectionRx=new Function('return '+dateDetectionSource)();
const sampleDateText='30-Nov-2026 02:39:46AM'+'\n'+'30-Nov-2026 02:39:05 AM';
assert.equal((sampleDateText.match(dateDetectionRx)||[]).length,2,'MoMo row detection must accept date/time text with or without a separating space');
const rowRxSource=importCode.match(/const rowRx=(\/.*?\/gis);/s)?.[1];
assert.ok(rowRxSource,'MoMo row parser regex must be available for regression testing');
const actualLayoutRow='30-Nov-2026 02:39:46AM | 60188049 | 233547003347 | DEBIT | 200 | 0 | 0 | 207.86 | 7.86 | 233531048194 | TransFlow | 87783496 | 94964894601 | TransFlow';
const actualLayoutMatch=new Function('return '+rowRxSource)().exec(actualLayoutRow);
assert.ok(actualLayoutMatch,'the actual MoMo PDF row layout must parse when PDF extraction joins the date and time');
assert.equal(actualLayoutMatch[1],'30-Nov-2026');
assert.equal(actualLayoutMatch[4],'DEBIT');
assert.deepEqual(actualLayoutMatch.slice(5,10),['200','0','0','207.86','7.86']);
const actualCashInRow='25-Nov-2026 07:21:21PM | 67912231 | JOSHUA BADABO | 233597201824 | CASH_IN | 200 | 0 | 0 | 868.36 | 1068.36 | 233547003347 | 60188049 | 94648096081 | Internal';
const cashInMatch=new Function('return '+rowRxSource)().exec(actualCashInRow);
assert.ok(cashInMatch,'MoMo incoming cash-in row must parse despite an uppercase sender name');
assert.equal(cashInMatch[4],'CASH_IN','sender names must never be mistaken for transaction types');
assert.deepEqual(cashInMatch.slice(5,10),['200','0','0','868.36','1068.36']);
const actualNamedTransfer='25-Nov-2026 12:18:40PM | 91836282 | NSPAYOUTS | 233553413139 | TRANSFER | 483 | 0 | 0 | 535.36 | 1018.36 | 233547003347 | 60188049 | 94613885795 | Internal';
const namedTransferMatch=new Function('return '+rowRxSource)().exec(actualNamedTransfer);
assert.equal(namedTransferMatch?.[4],'TRANSFER','uppercase sender labels must not consume the transaction type column');
for(const [type,row] of [
  ['CASH_OUT','29-Nov-2026 11:10:00AM | 60188049 | STEPHEN | 233547003347 | CASH_OUT | 150 | 1.50 | 0 | 179.36 | 27.86 | 233597201824 | JOSHUA | 87783496 | 94900000001 | Cashout'],
  ['PAYMENT','24-Nov-2026 09:10:00AM | 60188049 | STEPHEN | 233547003347 | PAYMENT | 17.64 | 0 | 0 | 571 | 553.36 | 0 | QWIKLOAN-PERSONAL | 94500000001 | Loan'],
  ['CUSTOM_PAYMENT','24-Nov-2026 08:10:00AM | 60188049 | STEPHEN | 233547003347 | CUSTOM_PAYMENT | 500 | 0 | 0 | 553.36 | 53.36 | 0 | IC Liquidity Fund | 94500000002 | Investment'],
  ['DEBT_REPAYMENT','04-Nov-2026 08:10:00AM | 60188049 | STEPHEN | 233547003347 | DEBT_REPAYMENT | 0 | 0 | 0 | 355 | 355 | 0 | MoMoBoost | 93066068099 | Debt repayment']
]){
  const match=new Function('return '+rowRxSource)().exec(row);
  assert.equal(match?.[4],type,'the statement parser must recognise the exact MTN transaction type '+type);
}

const resetStart=html.indexOf('function clearAll(){');
const resetEnd=html.indexOf('/* Build a 12-month operational trend',resetStart);
assert.ok(resetStart>=0&&resetEnd>resetStart,'financial reset routine must exist');
const resetCode=html.slice(resetStart,resetEnd);
assert.ok(resetCode.includes('closeModal();'),'successful data deletion must close the confirmation dialog');
assert.ok(resetCode.includes('resetButton.disabled=false'),'successful deletion must re-enable the modal control for future actions');
assert.ok(html.includes("function openModal(title,html,save){\n  document.getElementById('saveModal').disabled=false;"),'every new modal must reset a disabled save control');

assert.ok(resetCode.includes('window.__cediFinancialResetInProgress=true')&&resetCode.includes("resetButton.textContent='Deleting…'"),'reset must prevent repeated taps, including after the confirmation modal is reopened');
assert.ok(resetCode.includes('window.__cediFinancialResetInProgress=false'),'reset lock must be released after success or failure');
assert.ok(resetCode.includes('resetCloseButtons.forEach(button=>button.disabled=true)')&&resetCode.includes('resetCloseButtons.forEach(button=>button.disabled=false)'),'the reset dialog cannot be dismissed mid-deletion and is restored after completion');

assert.ok(resetCode.includes('stagedTextRecords=[]')&&resetCode.includes('stagedImportSource=null'),'reset must clear pending import previews as well as saved records');
assert.ok(resetCode.includes("['bulkText','extractedText','csvPreview','textPreview','universalFile']"),'financial reset must also clear pasted statements, extracted text and selected upload files');

assert.ok(resetCode.includes('previous.notificationPrefs')&&resetCode.includes('previous.displayTheme'),'reset must preserve non-financial notification and display preferences');

assert.ok(resetCode.includes('isEmpty(localData)||!isEmpty(mirrorData)'),'reset must verify both localStorage and IndexedDB copies before reporting success');
assert.ok(resetCode.includes('d.business.palm.stockMovements.length===0')&&resetCode.includes('d.investmentTrades.length===0'),'reset verification must cover less-visible business and investment records');



assert.ok(importCode.includes('detectedMomoRows>parsedMomoRows'));
assert.ok(importCode.includes('const balanceDirectionIncome=balanceCheck.isIncome;')&&importCode.includes('const sourceDirectionMismatch=isIncome!==balanceDirectionIncome;'),'MoMo source direction must be checked against the tested balance reconciliation helper');
assert.ok(importCode.includes("const isIncome=sourceType==='CASH_IN'?true:/^(?:CASH_OUT|DEBIT|PAYMENT|CUSTOM_PAYMENT|DEBT_REPAYMENT)$/.test(sourceType)?false:balanceDirectionIncome;"),'cash-in/cash-out and debit directions must follow the MTN transaction type while unknown types use the balance helper');
assert.ok(importCode.includes('const numericFields=m.slice(5,10).map(parseMomoAmount)'),'all MoMo monetary columns must be validated before staging');
assert.ok(importCode.includes('numericFields.some(value=>value===null)'),'malformed MoMo amounts must block the import rather than being coerced');
assert.ok(importCode.includes('momoInvalidRows++'),'invalid MoMo rows must be counted for reconciliation');
assert.ok(!importCode.includes("const N=x=>Number(String(x).replace(/,/g,''))||0;"),'unsafe comma-stripping MoMo number conversion must be removed');

assert.ok(importCode.includes('marketValueProvided:true'),'explicitly parsed IC Wealth portfolio values must pass the required validation gate');
assert.ok(importCode.includes('stagedImportDiagnostics.blocking=true'),'unresolved investment extraction errors must still block unsafe records');
assert.ok(importCode.includes('stagedImportDiagnostics.partialExtraction=true'),'incomplete MoMo extraction must be recorded as a partial import, not a batch-wide blocker');
assert.ok(html.includes('if(stagedImportDiagnostics.partialExtraction&&!confirm('),'partial imports must require explicit confirmation and disclose missing source rows');
assert.ok(html.includes(String.raw`const validDate=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test`),'import confirmation must validate ISO dates with a digit pattern, not a literal backslash-d');
assert.ok(html.includes("status:stagedImportDiagnostics.partialExtraction?'Partially imported':'Imported'"),'partial import status must be retained in import history');
assert.ok(html.includes('recordsMissingFromExtraction:Number(stagedImportDiagnostics.missingRows||0)'),'missing extraction count must be retained for later reconciliation');
assert.ok(importCode.includes('if(!matchedMomo&&!looksLikeMomoStatement)'));
assert.ok(importCode.includes('parseItemizedNotebookExpenses'),'multiple itemised personal expenses must use the tested all-components parser');
assert.ok(importCode.includes(String.raw`!/\b(?:earned|income|received|sold|revenue|worked\s+on)\b/i.test(lower)`),'income lines must not be misclassified as itemised expenses');
assert.ok(importCode.includes("description:part.description,amount:part.amount"),'each split notebook item must retain its own description and exact amount');
assert.ok(importCode.includes("txId?txId+'-ITEM-'+i:''"),'split items must receive distinct transaction references when the source has an ID');
assert.ok(importCode.includes("kind:'palmCustomerPayment'"),'Palm Oil customer repayments must be staged as customer payments, not wallet expenses');
assert.ok(html.includes("x.kind==='palmCustomerPayment'"),'Palm Oil customer payments must be validated and applied to outstanding sales');
const bulkConfirmStart=html.indexOf('async function confirmBulkText(){');
const bulkConfirmEnd=html.indexOf('async function handleUniversalFile(',bulkConfirmStart);
const bulkConfirmCode=html.slice(bulkConfirmStart,bulkConfirmEnd);
assert.ok(bulkConfirmCode.includes('const stagedPalmPaymentByCustomer={}'),'palm customer repayments must track earlier accepted payments per customer');
assert.ok(bulkConfirmCode.includes('stagedPalmPaymentByCustomer[customer]||0'),'each palm repayment must be checked against the remaining balance after earlier repayments');
assert.ok(bulkConfirmCode.includes('palmPaymentAvailableByRecord.set(x,available)'),'rejected repayment explanations must preserve the balance available when each row was checked');
assert.ok(bulkConfirmCode.includes('async function confirmBulkText()'),'import confirmation must wait for the durable save result');
assert.ok(bulkConfirmCode.includes('await vaultWriteQueue'),'the import review queue must remain available until queued vault persistence completes');
assert.ok(bulkConfirmCode.includes('if(vaultEncryptionEnabled&&!recoverySaveAvailable)'),'encrypted imports must not report success or clear staged records when durable storage fails');
assert.ok(bulkConfirmCode.includes('if(!vaultEncryptionEnabled&&!primarySaveAvailable&&!recoverySaveAvailable)'),'unencrypted imports must not report success when both durable storage copies fail');
assert.ok(!bulkConfirmCode.includes("orderedRecords.filter(v=>v.kind==='palmCustomerPayment'"),'palm repayment validation must not subtract later repayments from earlier ones');
assert.ok(html.includes("'palmCustomerPayment'"),'AI import allowlist must accept palm-oil customer repayments');
assert.ok(server.includes('Palm customer repayments are palmCustomerPayment'),'AI instructions must identify palm-oil repayments as receivable settlements');
assert.ok(html.includes("const allocation={id:id(),receiptId,date:paymentDate,amount:part,receiptAmount:amount,method:method||'Unspecified'")&&html.includes('sale.paymentHistory.push(allocation)'),'Palm Oil customer payment history must retain the repayment date, allocated amount, original receipt amount and shared receipt reference');
assert.ok(importCode.includes("kind:'palmContainerReturn'"),'named customer empty-container returns must be staged as non-cash movements');
assert.ok(html.includes("x.kind==='palmContainerReturn'"),'customer container returns must be validated and allocated to the named customer');
assert.ok(html.includes("x.kind==='palmCustomerPayment'"),'Palm customer receipts must be allocated to business sale histories without wallet posting');
assert.ok(html.includes("applyBusinessCustomerReceipt('palm'"),'Palm customer payments must reduce oldest outstanding invoices and retain payment history');
assert.ok(html.includes("businessKinds.includes(kind)||requestedWorkspace==='business'"),'business records and business-workspace imports must never resolve to a wallet');
assert.ok(html.includes("if(businessKinds.includes(kind)||requestedWorkspace==='business')return ''"),'business workspace must be rejected before any wallet assignment');
assert.ok(html.includes("const importedWorkspace=selectedWorkspace==='business'?'business':(x.ws==='business'||x.businessLedger?'business':selectedWorkspace||x.ws||'personal');")&&html.includes("ws:recordKind==='transaction'?importedWorkspace:x.ws"),'AI-imported wallet transactions must use the same account-aware workspace resolver as other import paths');
assert.ok(html.includes("selectedWorkspace||x.ws||'personal'"),'AI-imported unassigned wallet transactions must preserve an explicit workspace and must not invent a business wallet');
assert.ok(html.includes('const allocatedCustomerReceipts=ready.filter(x=>')&&html.includes('r2(receipt.amount)===r2(x.amount)'),'a matching customer receipt and wallet income row with the same source reference, wallet and amount must be posted only once');
assert.ok(html.includes('containerReturnHistory'),'container returns must retain their date and source note for audit');

assert.ok(html.includes("supplier.advanceBalance=r2(Number(supplier.advanceBalance||0)+Number(x.amount||0))"),'imported supplier deposits must update the supplier available-advance balance');
assert.ok(html.includes("type:'Applied to purchase',purchaseRef:purchaseId"),'advance used on an imported fruit purchase must be recorded as an application linked to that purchase');
assert.ok(html.includes("supplier.advanceBalance=r2(availableAdvance-advanceUsed)"),'imported fruit purchases must reduce the supplier available-advance balance');
assert.ok(html.includes('Supplier advance allocation exceeds the recorded available balance'),'advance applications exceeding the known balance must be flagged for reconciliation');
assert.ok(html.includes('No purchase was saved and no supplier balance was changed'),'over-allocated supplier advances must reject the purchase without changing either ledger');
assert.ok(html.includes('const importPriority={palmSupplierAdvance:0,palmPurchase:1,palmSupplierPayment:2,palmSale:3,palmCustomerPayment:4,coconutCredit:5,coconutPayment:6}'),'dependent supplier advances, sales and customer receipts must be processed in safe order');
assert.equal((html.match(/else if\(x\.kind==='palmCustomerPayment'\)/g)||[]).length,1,'palm customer payment must have only one posting branch');

assert.ok(importCode.includes("category==='Unclassified — review'"));
assert.ok(html.includes("!x.duplicateWarning&&!x.error"),'unclassified transactions may be saved, but duplicate or invalid review flags must still block posting');
assert.ok(html.includes('const allocatedCustomerReceipts=ready.filter(x=>')&&html.includes('const importedWalletRows=ready.filter(x=>{')&&html.includes('db.transactions.push(record);'),'wallet source rows must be persisted while matching customer receipt cash rows are excluded from duplicate wallet posting');
assert.ok(html.includes('the repayment amount is missing, invalid or not greater than zero'),'rejected customer receipts must identify missing or invalid amounts');
assert.ok(html.includes('the customer name is missing'),'rejected customer receipts must identify missing customer names');
assert.ok(html.includes('the repayment date is missing or invalid'),'rejected customer receipts must identify invalid dates');
assert.ok(html.includes('no outstanding credit balance was found for this customer'),'rejected receipts with no matching debt must say so explicitly');
assert.ok(html.includes('exceeds the available outstanding balance of'),'over-sized repayments must disclose the computed available balance');
assert.ok(html.includes("category:'Unclassified — review',suggestedCategory"),'wallet source rows must first be retained in the raw transaction ledger');
assert.ok(html.includes('record.category=source.category||\'Unclassified — review\';'),'classification must happen only after all wallet rows have been recorded');
assert.ok(html.includes('afterTxSaved(record)'),'loan and investment modes must be synchronized after source transaction capture');
assert.ok(html.includes('syncLoanTransaction(t)'),'loan disbursements and repayments must be posted to the Loans mode');
assert.ok(html.includes('syncInvestmentTransactionFromWallet(t)'),'investment-related wallet movements must be posted to Savings & Investments');
assert.ok(html.includes('principalUnknown:true'),'a repayment with no identified original loan must be retained without inventing principal');
assert.ok(html.includes('unappliedAmount:r2(amt-cut)'),'repayment amounts beyond a known balance must remain visible for review');
assert.ok(html.includes('sourceWalletTransactionId:t.id'),'MoMo investment sub-ledger entries must link back to their source wallet transaction');
assert.ok(html.includes('matchingLedgerRows'),'IC Wealth and MoMo representations of the same investment movement must not create duplicate investment entries');
assert.ok(html.includes('afterTxSaved(t);'),'manual category corrections must synchronize linked loan and investment ledgers');
assert.ok(html.includes('function syncAllPersonalTransactionLedgers(){'),'existing saved transactions must be backfilled into their dedicated modes');
assert.ok(html.includes('function debts(v){\n  syncAllPersonalTransactionLedgers();'),'opening Loans & Debts must reconcile existing loan transactions');
assert.ok(html.includes('function savings(v){\n  syncAllPersonalTransactionLedgers();'),'opening Savings & Investments must reconcile existing investment transactions');

// IC Wealth share-sale records use the existing execution/settlement model.
// No wallet credit is posted merely because a trade was executed.
assert.ok(importCode.includes("kind:'investmentTrade'"));
assert.ok(importCode.includes("settledCash:settlement.settledCash"),"settled cash must come only from explicit settlement evidence");
assert.ok(importCode.includes("status:settlement.status")&&importCode.includes("'Executed - Unsettled'")&&importCode.includes("reconcileInvestmentTradeSettlement"),"trade settlement status must require confirmed shares and cash");
assert.ok(html.includes("if(x.kind==='investmentTrade')"));
assert.ok(html.includes("db.investmentTrades.push(trade)"));
assert.ok(html.includes("source:'IC Wealth statement'"));
assert.ok(html.includes("function investmentTradeExpectedCash(t)"));
assert.ok(html.includes("const category=momoCategory(m[4],isIncome,m[2]+' '+cp+' '+tail,cp);"),'Blue Penguin MoMo movements must enter the ordinary transaction category flow');
assert.ok(!html.includes('archiveBluePenguin({...x'),'Blue Penguin rows must not be archived instead of recorded');
assert.ok(html.includes('parsedRows<expectedRows'),'MoMo completeness must compare every source row, including Blue Penguin transactions');
assert.ok(html.includes('statementBalanceBefore:before'));
assert.ok(html.includes('statementBalanceAfter:x.statementBalanceAfter'));
assert.ok(html.includes("needsReview:recordKind==='transaction'"));
assert.ok(html.includes("'Savings / investments','Loan received'"));
assert.ok(html.includes("if(x.kind==='investmentHolding')"));
assert.ok(html.includes("if(x.kind==='investmentPortfolioSnapshot')"));
assert.ok(html.includes("marketValueProvided:x.marketValueProvided??(x.marketValue!=null||x.value!=null||x.amount!=null)"),'AI snapshots must explicitly record when market value is supplied');
assert.ok(html.includes("portfolio.snapshotDate=x.date"));
assert.ok(html.includes("if(portfolio.snapshotDate!==x.date)"));
assert.ok(html.includes('if(portfolio.holdingsAsOf!==x.date)portfolio.holdings=[]'));
assert.ok(html.includes("portfolio.holdingsAsOf=x.date"));
assert.ok(html.includes("holdingsCalculatedValue=r2(sum(portfolio.holdings"));
assert.ok(html.includes('if(p)return p;p={id:id(),name,...o}'));
assert.ok(html.includes('if(!hasImportedICLFHistory)ICLF_TXS.forEach'));
assert.ok(html.includes('Load legacy sample history (Sep–Oct 2026)'));
assert.ok(importCode.includes("kind:'palmProduction'"));
assert.ok(importCode.includes("kind:'palmStockMovement'"),'borrowed palm oil and returned oil must be staged as stock movements');
assert.ok(importCode.includes("kind:'palmGift'")&&html.includes("x.kind==='palmGift'"),'zero-cash palm oil gifts must reduce recorded stock without creating revenue or a wallet transaction');
assert.ok(importCode.includes("direction:returnMovement?'out':'in'"),'borrowed-oil direction must distinguish oil received from oil returned');
assert.ok(html.includes("x.kind==='palmStockMovement'"),'confirmed borrowed-oil movements must be saved to the palm stock ledger');
assert.ok(html.includes('stockMovements=db.business.palm.stockMovements||[]'),'stock movements must be retained in a dedicated palm ledger');

assert.ok(importCode.includes("includes(investmentSection)&&equityTicker"),"investment holding parser must support IC TradeLive and DataBank investment sections");
assert.match(importCode,/MTNGH\|GCB\|GOIL\|ETI\|ADB\|IIL\|EGH/,'IC Wealth statement tickers ETI, ADB and IIL must be supported');
assert.ok(importCode.includes('if(holdingQty&&holdingPrice&&(holdingCost||investmentSection===\'DataBank Brokerage Equities\'||investmentSection===\'DataBank MFUND II\'))'));
assert.ok(importCode.includes("const directPaidMatch=line.match(/\\bpaid\\s+(?:GH₵|GHS|GH\\s*₵?)\\s*([\\d,]+(?:\\.\\d{1,2})?)/i)"),'palm costs written as “Paid GH₵30.00 in cash” must capture the paid amount');
assert.ok(importCode.includes("?'Labour'")&&importCode.includes("?'Food & water'")&&importCode.includes("?'Oil milling / making'"),'palm cost purposes must match the actual review selector values');
assert.ok(importCode.includes("kind:'palmPurchase',date,supplier:person,quantity:qty,amount:fruitValue,paid:fruitValue")&&importCode.includes("kind:'palmSupplierAdvance',date,supplier:person,amount:advanceValue"),'a single cash purchase split between fruit value and supplier advance must create two correctly valued business records');
assert.ok(importCode.includes("let lastPalmPurchaseItem=null;")&&importCode.includes("kind:'palmSupplierPayment'"),'same-date supplier advance applications and cash settlements must be kept in the palm supplier ledger, not posted as wallet transactions');
assert.ok(importCode.includes("advanceUsed=/from prepaid advance|fully covered by advance|deducted from")&&importCode.includes("used up (?:the )?remaining prepaid credit"),'prepaid supplier credit applied to later deliveries must reduce the correct purchase balance');
assert.ok(html.includes("type:'Purchase payment allocated'")&&html.includes("Cash — imported supplier settlement"),'supplier cash settlements must be allocated FIFO to outstanding fruit deliveries and retained in payment history');
assert.ok(html.includes("Supplier payment of '+money(paymentAmount)")&&html.includes('No supplier purchase balance was changed.'),'supplier payments above recorded payables must be rejected without partially changing supplier balances');
assert.ok(importCode.includes("kind:'palmCost'"));
assert.ok(importCode.includes('extractPaidNotebookAmount'),'palm production costs must recognise amounts explicitly marked paid before unpaid components');
assert.ok(importCode.includes('purchaseTotal=explicitPurchaseTotal'));
assert.ok(importCode.includes('let qmatch=line.match(')&&importCode.includes('buckets?(?:')&&importCode.includes('baskets?)?'));
assert.ok(importCode.includes("section==='palm'||/palm fruit|baskets?/.test(lower)"),'a bucket quantity under the Palm Oil section must be classified as a palm purchase');
assert.ok(importCode.includes('paidExtractor?paidExtractor(line):0'),'palm purchases and sales must use the shared paid-amount parser when currency appears before the amount');
assert.ok(importCode.includes('paid:Math.min(purchaseTotal,paid)'),'palm purchase payments must be capped at the purchase total while preserving excess as a review concern');
assert.ok(importCode.includes('needsReview:purchaseOverpaid'),'palm supplier purchase overpayments must be flagged rather than silently capped');
assert.ok(importCode.includes("paymentStatus:paid+advanceUsed>=purchaseTotal?'Paid':paid+advanceUsed>0?'Partially Paid':/\\bunpaid\\b/i.test(lower)?'Unpaid':'Unspecified'"),'palm purchase status must reflect actual paid and advance amounts before considering unpaid wording');
assert.ok(importCode.includes("const paymentStatus=paid>=amount?'Paid':paid>0?'Partially Paid':explicitZeroPaid||/\\bunpaid\\b/i.test(lower)?'Unpaid':'Unspecified'"),'single palm cost status must reflect its recorded payment and explicit zero payments');
assert.ok(importCode.indexOf("else if(detectedPaid>0){paid=detectedPaid")<importCode.indexOf("else if(paidMatch||/awaiting payment|not yet paid|unpaid|payment pending/i.test(lower)){paid=0"),'palm sales with an explicit partial payment must not be zeroed by an unpaid component in the same line');
assert.ok(importCode.includes('purchaseUnit? r2(qty*Number(purchaseUnit[1]'));
assert.ok(importCode.includes("const paymentStatus=paid>=amount?'Paid':paid>0?'Partially Paid'"),'palm cost payment status must be derived from the recorded paid amount first');
assert.ok(html.includes("paymentStatus:x.paymentStatus||"));
assert.ok(html.includes("const accountWorkspace=selectedAccount?wsOf(selectedAccount):''"),'imported wallet rows must derive workspace from the selected account instead of defaulting business-wallet rows to personal');
assert.ok(html.includes('ws:recordWorkspace'),'saved wallet transactions must retain the resolved account workspace');
assert.ok(html.includes("'Unspecified'"));

assert.ok(importCode.includes("deposit|prepayment"));
assert.ok(importCode.includes("total credit|total owed|total outstanding"));
// Exercise the linked loan ledger, not just the importer source text.
const loanStart=html.indexOf('function syncLoanTransaction(t){');
const loanEnd=html.indexOf('\nfunction syncInvestmentTransactionFromWallet',loanStart);
assert.ok(loanStart>=0&&loanEnd>loanStart);
let generatedId=0;
const makeLoanSync=(db)=>{
  const resolveWorkspace=t=>{
    const account=(db.accounts||[]).find(a=>String(a.id)===String(t&&t.account||''));
    const accountWorkspace=account?(account.ws||(/business/i.test(account.name||'')?'business':'personal')):'';
    if(accountWorkspace==='business')return 'business';
    if(t&&(t.ws==='business'||t.businessLedger))return 'business';
    if(accountWorkspace==='personal')return 'personal';
    if(t&&t.ws==='personal')return 'personal';
    return '';
  };
  const momoGuardStart=html.indexOf('function isMomoLedgerTransaction(t){');
  const momoGuardEnd=html.indexOf('function openTxQuickFilter',momoGuardStart);
  assert.ok(momoGuardStart>=0&&momoGuardEnd>momoGuardStart,'MoMo wallet identity guard must be available to loan synchronisation');
  const momoGuardSource=html.slice(momoGuardStart,momoGuardEnd);
  return new Function('db','pName','pKey','id','r2','today','resolveTransactionWorkspace','isMomoLedgerTransaction',momoGuardSource+html.slice(loanStart,loanEnd)+';return syncLoanTransaction;')(
    db,value=>String(value||'').trim(),value=>String(value||'').trim().toLowerCase(),()=>String(++generatedId),(value)=>Math.round(Number(value||0)*100)/100,'2026-12-08',resolveWorkspace,t=>!!t&&String(t.sourceEngine||'').trim().toLowerCase()==='mtn momo'
  );
};
const loanDb={debts:[]},syncLoan=makeLoanSync(loanDb);
const disbursement={id:'momo-loan-1',date:'2026-11-06',type:'Income',category:'Loan received',amount:830,sourceCounterparty:'Fidelity Bosea'};
syncLoan(disbursement);
assert.equal(loanDb.debts.length,1);
assert.equal(loanDb.debts[0].principal,830);
assert.equal(loanDb.debts[0].balance,830);
const repayment={id:'momo-repay-1',date:'2026-11-07',type:'Expense',category:'Debt repayment',amount:100,sourceCounterparty:'Fidelity Bosea'};
syncLoan(repayment);
assert.equal(loanDb.debts[0].balance,730);
assert.equal(loanDb.debts[0].payments.length,1);
assert.equal(loanDb.debts[0].payments[0].transactionId,'momo-repay-1');
syncLoan(repayment);
assert.equal(loanDb.debts[0].payments.length,1,'reprocessing a transaction must not double-apply its repayment');
const unmatchedDb={debts:[]},syncUnmatched=makeLoanSync(unmatchedDb);
syncUnmatched({id:'momo-repay-2',date:'2026-11-08',type:'Expense',category:'Debt repayment',amount:75,sourceCounterparty:'QWIKLOAN-PERSONAL'});
assert.equal(unmatchedDb.debts[0].principalUnknown,true);
assert.equal(unmatchedDb.debts[0].balance,0);
assert.equal(unmatchedDb.debts[0].payments[0].unappliedAmount,75,'repayment with no principal record must be saved without inventing a loan balance');

// MTN MoMo investment-provider movements must never create an Investments-mode event.
const invStart=html.indexOf('function syncInvestmentTransactionFromWallet(t){');
const invEnd=html.indexOf('\nfunction postTx(t)',invStart);
assert.ok(invStart>=0&&invEnd>invStart);
const invDb={accounts:[{id:'momo',name:'MTN MoMo',ws:'personal'}],savings:[],investmentTxs:[]};
const resolveInvestmentWorkspace=t=>{
  const account=(invDb.accounts||[]).find(a=>String(a.id)===String(t&&t.account||''));
  const accountWorkspace=account?(account.ws||(/business/i.test(account.name||'')?'business':'personal')):'';
  if(accountWorkspace==='business')return 'business';
  if(t&&(t.ws==='business'||t.businessLedger))return 'business';
  if(accountWorkspace==='personal')return 'personal';
  if(t&&t.ws==='personal')return 'personal';
  return '';
};
const momoGuardStart=html.indexOf('function isMomoLedgerTransaction(t){');
const momoGuardEnd=html.indexOf('function openTxQuickFilter',momoGuardStart);
const momoGuardSource=html.slice(momoGuardStart,momoGuardEnd);
const syncWalletInvestment=new Function('db','id','r2','resolveTransactionWorkspace',momoGuardSource+html.slice(invStart,invEnd)+';return syncInvestmentTransactionFromWallet;')(
  invDb,()=>String(++generatedId),(value)=>Math.round(Number(value||0)*100)/100,resolveInvestmentWorkspace
);
const momoInvestment={id:'momo-ic-1',account:'momo',date:'2026-11-07',type:'Expense',category:'Savings / investments',amount:2000,sourceCounterparty:'IC Liquidity Fund',sourceEngine:'MTN MoMo',txId:'93318489742'};
syncWalletInvestment(momoInvestment);
assert.equal(invDb.investmentTxs.length,0,'MoMo investment-provider activity must stay in the MoMo register and never create an Investments entry');
assert.equal(momoInvestment.investmentTransactionId,undefined,'MoMo activity must not be linked to an Investments-mode record');
console.log('Statement import regression tests passed: safe MoMo classification, Blue Penguin transaction inclusion, partial MoMo import handling and IC Wealth unsettled trade handling.');

assert.ok(html.includes('<script src="import-date.js?v='+require("./package.json").version+'&rev=partial-date-v1"></script>'),'strict date parser must load with a cache-busted asset URL before the main app script');
assert.ok(html.includes("window.PocketFinanceImportDate?.parse(absInLine[0])")&&html.includes("window.PocketFinanceImportDate?.parsePartial(absInLine[0],ref)"),'local note imports must use strict Ghana date parsing and require an explicit reference year for partial dates');
assert.ok(!importCode.includes('String(ref||today).slice(0,4)'),'yearless dates must never silently inherit the current year');
assert.ok(importCode.includes("const inheritedStatementDate=investmentSection?statementReportDate:''")&&importCode.includes("date=invalidDateContext?(inheritedStatementDate||''):(curDate||inheritedStatementDate||'')"),'only IC Wealth investment rows may inherit the explicit statement report date; ordinary undated notes must remain undated');
assert.ok(importCode.includes("stagedImportDiagnostics.momoInvalidRows++;")&&!importCode.includes("stagedImportDiagnostics.momoInvalidRows++;\\n      stagedImportDiagnostics.blocking=true;"),'one malformed MoMo row must not block valid rows in the same statement');
assert.ok(importCode.includes("IC Wealth security row ")&&!importCode.includes("else{stagedImportDiagnostics.blocking=true;stagedImportDiagnostics.warnings.push('IC Wealth security row"),'one malformed IC Wealth holding must be isolated rather than blocking valid portfolio records');
assert.ok(importCode.includes("statementReportDateMatch=raw.match(")&&importCode.includes("PocketFinanceImportDate?.parse(statementReportDateMatch[1])"),'statement-date inheritance must use a parsed date explicitly printed in the source statement');
assert.ok(importCode.includes(String.raw`\bearned\b`)&&importCode.includes(String.raw`\bworked\s+on\b`),'narrative work earnings must be recognised as income');
assert.ok(importCode.includes('stagedImportDiagnostics.unmatchedLines=sourceLines.filter'),'unparsed financial source lines must be surfaced for review');
assert.ok(html.includes('const unmatchedPreview=(stagedImportDiagnostics.unmatchedLines||[])'),'import preview must define and render unmatched-line diagnostics');
assert.ok(importCode.includes('raw.replace(/([.;])'),'multiple dated entries in a paragraph must be split before line parsing');
assert.ok(html.includes("window.PocketFinanceImportDate?.parse(x.date)"),'AI-provided statement dates must be normalized before staging');
const sw=fs.readFileSync(path.join(__dirname,'./sw.js'),'utf8');
assert.ok(sw.includes("'./import-date.js'"),'strict date parser must be available offline');

const fingerprintStart=html.indexOf('function importRecordFingerprint(x){');
const fingerprintEnd=html.indexOf('function hasImportedRecordFingerprint',fingerprintStart);
assert.ok(fingerprintStart>=0&&fingerprintEnd>fingerprintStart,'imports must create stable fingerprints for rows without provider IDs');
const fingerprintFn=new Function('importRecordSignature',html.slice(fingerprintStart,fingerprintEnd)+';return importRecordFingerprint;')(
  x=>[x.kind,x.date,x.type,x.amount,x.description].join('|')
);
const sameSourceRow={kind:'palmCost',date:'2026-12-01',amount:25,description:'Food',sourceEngine:'Notebook',sourceText:'Dec 1 food GH₵25'};
assert.equal(fingerprintFn(sameSourceRow),fingerprintFn({...sameSourceRow}),'the same source row must retain its fingerprint across re-uploads');
assert.notEqual(fingerprintFn(sameSourceRow),fingerprintFn({...sameSourceRow,sourceText:'Dec 1 transport GH₵25'}),'different source descriptions must not collapse merely because date and amount match');
assert.notEqual(fingerprintFn(sameSourceRow),fingerprintFn({...sameSourceRow,account:'wallet-2'}),'wallet/account identity must be part of fallback fingerprints');
assert.ok(html.includes('recordFingerprints:acceptedImportFingerprints'),'successful import history must persist fingerprints only for rows actually accepted and posted');
assert.ok(html.includes('acceptedImportFingerprints.push(importRecordFingerprint(x))'),'accepted non-wallet ledger rows must receive a fingerprint after successful posting');
assert.ok(html.includes('if(n>acceptedBefore){acceptedImportFingerprints.push(importRecordFingerprint(x));if(x.txId)txIds.push(x.txId);}'),'rejected or partially allocated non-wallet rows must not be marked as imported');
assert.ok(html.includes('const outstanding=r2(sum(sales,s=>Math.max'),'palm customer payments must be checked against the complete outstanding balance before changing sales');
assert.ok(html.includes('if(amount>outstanding+0.001)return {applied:0,remaining:amount,error:'),'an overlarge palm customer payment must be rejected before partial allocation');
assert.ok(html.includes('Payment exceeds the outstanding balance of ${money(outstanding)}.'),'rejected palm customer payments must explain that no sale balances were changed');
assert.ok(html.includes('hasImportedRecordFingerprint(x)'),'later imports must check persisted fingerprints before posting');
assert.ok(html.includes("===key"),'transaction IDs must be compared exactly');
assert.ok(html.includes("x.record?.txId"),'archived excluded transaction IDs must prevent duplicate re-imports');
assert.ok(!html.includes("(t.notes||'').includes(txId)"),'substring transaction ID matching must not suppress valid rows');
assert.ok(html.includes("if(x.kind==='investment')return !!String(x.platform||'').trim()"));
assert.ok(html.includes("invKind:x.invKind||''"),'missing investment movement types must not default to Deposit');
assert.ok(html.includes("status:x.status||'Pending'"),'missing trade execution status must remain pending');
assert.ok(server.includes("invKind must be exactly Deposit, Withdrawal, Interest / Gain, or Fee"));

const duplicateStart=html.indexOf('function isDuplicateTxId(txId){');
const duplicateEnd=html.indexOf('\n}\n',duplicateStart)+2;
assert.ok(duplicateStart>=0&&duplicateEnd>duplicateStart);
const duplicateCheck=new Function('db',html.slice(duplicateStart,duplicateEnd)+';return isDuplicateTxId;')({
  importHistory:[],transactions:[{notes:'TxID: 1234567 | payment'}],
  excludedRecords:[{record:{txId:'BP-1'}}]
});
assert.equal(duplicateCheck('123456'),false,'a transaction ID prefix must not suppress a different row');
assert.equal(duplicateCheck('1234567'),true,'an exact imported transaction ID must be detected');
assert.equal(duplicateCheck('BP-1'),true,'an archived excluded transaction ID must prevent repeated archiving');

const deletedImportCheck=new Function('db',html.slice(duplicateStart,duplicateEnd)+';return isDuplicateTxId;')({
  importHistory:[{txIds:['ICW-20261130-TRADE-007'],recordFingerprints:['tx:icw-20261130-trade-007']}],
  transactions:[],excludedRecords:[]
});
assert.equal(deletedImportCheck('ICW-20261130-TRADE-007'),false,'an import-history receipt alone must not block re-import after its ledger record was deleted');

assert.ok(html.includes('Number(x.averageCost??x.avgCost??x.cost??0)<=0'),'holdings without a stated average cost must be flagged for review');
assert.ok(html.includes('Number(x.averageCost||0)>0'),'holdings without a verified cost basis must not be imported as zero-cost shares');

assert.ok(html.includes('marketValueProvided:x.marketValueProvided??(x.marketValue!=null||x.value!=null||x.amount!=null)'),'portfolio snapshots must preserve whether a market value was actually supplied');
assert.ok(html.includes('x.marketValueProvided===true'),'a missing portfolio market value must not be imported as zero');

assert.ok(server.includes('For investmentTrade status use exactly Pending, Executed - Unsettled, Partially Settled, Fully Settled, or Cancelled'));
assert.ok(html.includes("['Pending','Executed - Unsettled','Partially Settled','Fully Settled','Cancelled'].includes(x.status)"),'unknown trade statuses must be normalized conservatively');

// Palm-oil sale imports must preserve an overpayment for review, never silently cap it.
assert.ok(importCode.includes("if(detectedPaid>0){paid=detectedPaid;paymentStatus=paid>total?'Overpayment — review'"),'palm-sale paid amount must remain exactly as stated, including currency-before-amount formats');
assert.ok(importCode.includes('needsReview:overpaid'),'overpayments must be blocked for review before posting');
assert.ok(importCode.includes("lastPalmSaleItem.paid=Number(paidMatch[1].replace(/,/g,''))"),'follow-up payment lines must preserve the full stated amount');
assert.ok(html.includes("stagedTextRecords['+i+'].paid=Number(this.value)||0"),'preview must allow correction of the paid amount');
assert.ok(html.includes('Recorded payment exceeds sale total'),'overpayment warning must be visible to the user');


// Pasted MoMo alerts must keep transaction fees and E-Levy as distinct values.
assert.ok(html.includes("let amount=0,fee=0,levy=0;"));
assert.ok(html.includes("statementLevy:r2(x.levy||0)"));
assert.ok(html.includes("MoMo E-Levy — '+x.name"));
assert.ok(html.includes("sourceTransactionType:'E_LEVY'"));
assert.ok(html.includes("Transaction fee preserved separately"));
assert.ok(html.includes("E-Levy preserved separately"));

// Exercise the pasted-alert parser with a payment containing both fee types.

const smsParserFactory=new Function('pName','momoCategory',html.slice(smsParserStart,smsParserEnd)+';return parseSmsText;');
const parsedAlert=smsParserFactory(x=>x,(kind,income)=>income?'Income':'Expense')(
  'Payment made to Kofi Mensah GHS 100.00 Transaction Fee GHS 1.00 E-Levy GHS 0.50 Transaction ID: ABC123456 on 2026-12-08'
)[0];
assert.ok(parsedAlert,'a valid pasted payment alert must be parsed');
assert.equal(parsedAlert.amount,100,'the original payment amount must not include fees');
assert.equal(parsedAlert.fee,1,'transaction fee must be extracted independently');
assert.equal(parsedAlert.levy,0.5,'E-Levy must be extracted independently');
assert.equal(parsedAlert.name,'Kofi Mensah','counterparty extraction must stop before currency amounts');
assert.equal(parsedAlert.date,'2026-12-08','the source date must be retained');
assert.equal(parsedAlert.txId,'ABC123456','the original transaction reference must be retained');

assert.ok(sw.includes('caches.match(event.request,{ignoreSearch:true})'),'offline cache must match versioned script URLs to their precached assets');

assert.ok(html.includes("stagedCreditByCustomer[customer]=r2((stagedCreditByCustomer[customer]||0)+amount-paid)"),'coconut credit sales must contribute only their unpaid amount to staged customer balances');
assert.ok(html.includes("paid,balance:r2(Math.max(0,total-paid))"),'coconut credit imports must preserve partial payments and outstanding balances');
assert.ok(!html.includes("if(salePaid>0&&x.account)db.transactions.push"),'coconut sale imports must update the business sales ledger without creating a business-wallet transaction');
assert.ok(server.includes('palmStockMovement, palmContainerReturn, palmCustomerPayment'),'AI prompt must permit all supported palm-oil movement types');
assert.ok(server.includes('baskets, litres, movement, direction, unit, counterparty, due'),'AI prompt must preserve all palm production and stock movement fields');
assert.ok(html.includes('No purchase was saved and no supplier balance was changed'),'invalid supplier advance allocation must not partially mutate purchase or supplier records');
assert.equal((html.match(/else if\(x\.kind==='palmCustomerPayment'\)/g)||[]).length,1,'Palm customer payments must use one single allocation path');

assert.ok(html.includes("Number(x.advanceUsed||0)>=0"),'negative supplier advance applications must be rejected');
assert.ok(html.includes("if(x.kind==='palmStockMovement')return qty>0&&['in','out'].includes"),'borrowed palm-oil stock must require a valid in/out movement direction');
assert.ok(html.includes("const baskets=Number(x.baskets||0),litres=Number(x.litres||0),edible=Number(x.edible||0),nonEdible=Number(x.nonEdible||0)"),'palm production imports must accept documented baskets and litres even when the edible split is unavailable');

const receiptStart=html.indexOf('function applyBusinessCustomerReceipt(');
const receiptEnd=html.indexOf('\nfunction applyCustomerPayment',receiptStart);
assert.ok(receiptStart>=0&&receiptEnd>receiptStart,'shared customer receipt allocator must exist');
let receiptId=0;const receiptAudits=[];
const receiptDb={business:{palm:{sales:[
  {id:'palm-sale-1',customer:'Kofi Mensah',date:'2026-10-01',total:100,paid:20,balance:80,paymentHistory:[]},
  {id:'palm-sale-2',customer:'Kofi Mensah',date:'2026-10-05',total:50,paid:0,balance:50,paymentHistory:[]}
]},coconut:{sales:[]}},transactions:[]};
const receiptApply=new Function('db','canon','r2','sum','money','id','audit','today','salePaid',html.slice(receiptStart,receiptEnd)+';return applyBusinessCustomerReceipt;')(
  receiptDb,value=>String(value||'').trim().toLowerCase(),
  value=>Math.round(Number(value||0)*100)/100,
  (rows,fn)=>rows.reduce((total,row)=>total+Number(fn(row)||0),0),
  value=>'GH₵'+Number(value||0).toFixed(2),
  ()=>String(++receiptId),
  (event,details)=>receiptAudits.push({event,details}),
  '2026-12-12',
  sale=>Number(sale.paid||0)
);
const overpaidReceipt=receiptApply('palm','Kofi Mensah',131,'2026-12-01','wallet-1','MoMo','', 'PAY-OVER');
assert.equal(overpaidReceipt.applied,0);
assert.equal(receiptDb.business.palm.sales[0].balance,80,'overlarge receipts must not partially alter the oldest sale');
assert.equal(receiptDb.business.palm.sales[1].balance,50,'overlarge receipts must not alter any later sale');
assert.equal(receiptDb.transactions.length,0,'rejected receipts must not post wallet income');
const validReceipt=receiptApply('palm','Kofi Mensah',90,'2026-12-02','wallet-1','MoMo','', 'PAY-123');
assert.equal(validReceipt.applied,90);
assert.equal(receiptDb.business.palm.sales[0].balance,0);
assert.equal(receiptDb.business.palm.sales[1].balance,40);
assert.equal(receiptDb.business.palm.sales[1].paymentHistory[0].sourceTxId,'PAY-123');
assert.equal(receiptDb.transactions.length,0,'business customer receipts must never create wallet transactions');
assert.equal(receiptAudits[0].details.walletPosted,false,'business customer receipts must be audited as ledger-only payments');
assert.equal(receiptAudits.length,1);

assert.doesNotMatch(html,/category:'Business income',amount:(?:salePaid|paid|allocated),account:(?:x\.account|accountId),ws:'business'/,'business sales and customer receipts must not create wallet movements');
assert.doesNotMatch(html,/account:businessWallet\.id,ws:'business'/,'business purchases must not create wallet movements');
assert.doesNotMatch(html,/businessCostId:rec\.id,amount:paid,account:wId,ws:'business'/,'business operating costs must remain in the business cost ledger only');

console.log('Palm customer receipt runtime tests passed: no partial overpayment, oldest-sale allocation, source reference and no business-wallet posting.');

assert.ok(html.includes("node_modules/xlsx/dist/xlsx.full.min.js"),'spreadsheet parsing must use the pinned local SheetJS build');
assert.ok(html.includes(String.raw`row.map(v=>String(v??'').replace(/\s+/g,' ').trim()).join(' | ')`),'spreadsheet extraction must preserve empty cells so values cannot shift into the wrong columns');
assert.ok(html.includes("'ROW '+(x.rowIndex+1)"),'spreadsheet extraction must retain source row numbers for traceability');
assert.ok(html.includes("[HIDDEN SHEET — REVIEW]"),'hidden worksheets must be surfaced for review instead of silently ignored');
assert.ok(html.includes("[EMPTY"),'empty worksheets must be identified in the extraction preview');
assert.ok(html.includes("spreadsheetWarnings"),'spreadsheet quality warnings must be retained in import source metadata');
assert.ok(html.includes("ocrConfidence:ocrPages?lowestOcrConfidence:null"),'OCR confidence must be retained in source metadata');
assert.ok(html.includes("cellFormula:false,cellHTML:false,cellStyles:false,WTF:false"),'spreadsheet parsing must disable formulas, embedded HTML and permissive parser recovery');
assert.ok(html.includes("node_modules/pdfjs-dist/build/pdf.mjs"),'PDF parsing must use the pinned local PDF.js module');
assert.ok(html.includes("isEvalSupported:false,enableScripting:false,useWasm:false"),'PDF parsing must disable dynamic evaluation, document scripting and optional wasm loading');
assert.ok(!html.includes("xlsx@0.18.5")&&!html.includes("pdf.js/3.11.174"),'vulnerable CDN parser versions must not remain in the import path');

assert.ok(html.includes('larger than 30 MB'),'file import must reject oversized uploads before parsing');
assert.ok(html.includes('more than 250 pages'),'PDF import must reject excessive page counts');
assert.ok(html.includes('tesseract.js@5.1.1'),'OCR fallback must use a fixed library version');

assert.ok(html.includes("isin:isinMatch?.[1]?.toUpperCase()"),'IC Wealth holding imports must retain the source ISIN');
assert.ok(html.includes("marketValue:r2(marketValue)"),'holding imports must preserve the source market value instead of recalculating it');
assert.ok(html.includes("x.marketValue??(x.qty*x.price)"),'holding cards must display the reported market value when present');
assert.ok(html.includes("status:settlement.status")&&html.includes("reconcileInvestmentTradeSettlement"),'TradeLive trades must require explicit share delivery and matching cash settlement evidence');
assert.ok(html.includes("cash\\s+(?:credited|debited)"),'TradeLive cash credits and debits must be recognized as trade settlement evidence');

// Statement-to-customer allocations carry the source transaction ID into payment history.
assert.ok(html.includes("function applyUnifiedCustomerPayment(name,amount,date,accountId,method='Cash / MoMo',sourceTxId='')"));
assert.ok(html.includes("allRows.some(s=>(s.paymentHistory||[]).some(p=>String(p.sourceTxId||p.txId||'').trim().toLowerCase()===sourceKey))"),'duplicate receipt detection must inspect closed and open sales, not only currently outstanding invoices');
assert.ok(html.includes("...(sourceKey?{sourceTxId:sourceKey,txId:sourceKey}: {})"));
assert.ok(html.includes("applyUnifiedCustomerPayment(c.name,amount,t.date,'','MoMo statement',sourceTxId)"));


const momoRowPattern=html.match(/const rowRx=(\/.*?\/[gis]+);/);
assert.ok(momoRowPattern,'MTN row parser must be present');
const momoRowRegex=new RegExp(momoRowPattern[1].slice(1,momoRowPattern[1].lastIndexOf('/')),momoRowPattern[1].slice(momoRowPattern[1].lastIndexOf('/')+1));
const momoSample='14-Nov-2026 04:31:01PM | 60188049 | 233547003347 | PAYMENT | 5 | 0 | 0 | 97.85 | 92.85 | 0 | 39011161 | 93827415502';
const momoMatch=momoRowRegex.exec(momoSample);
assert.ok(momoMatch,'pipe-delimited MTN transaction row must match');
assert.equal(momoMatch[3].trim(),'233547003347','recipient account must not contain a pipe separator');
assert.deepEqual(momoMatch.slice(5,10),['5','0','0','97.85','92.85'],'all five monetary columns must align with the MTN statement');
assert.equal(momoMatch[10].trim(),'0 | 39011161 | 93827415502','tail must begin with the first post-balance field, without a leading pipe');

const actualMomoRows=[
  '30-Nov-2026 02:39:46 AM           60188049                     233547003347       DEBIT             200       0          0            207.86            7.86         233531048194     TransFlow     87783496   94964894601                         TransFlow',
  '30-Nov-2026 02:39:05 AM           65077476                          0            TRANSFER           200       0          0             7.86            207.86        233547003347                   60188049   94964912432     Tradelive            Internal',
  '29-Nov-2026 06:35:13 PM           60188049                     233547003347      CASH_OUT           150       1.5        0            179.36           27.86         233597201824   JOSHUA BADABO   67912231   94946144128    NationalId--          Internal',
  '25-Nov-2026 07:21:21 PM           67912231    JOSHUA BADABO    233597201824      CASH_IN             200       0          0            868.36          1068.36        233547003347                   60188049   94648096081                          Internal',
  '24-Nov-2026 11:11:04 AM           60188049                         233547003347    CUSTOM_PAYMENT         500       0          0            553.36           53.36         233256463548   IC Liquidity Fund   95526182   94530641262        MOMO              ICLiquidity.sp',
  '04-Nov-2026 12:45:29 PM           60188049                       233547003347    DEBT_REPAYMENT         0        0          0              0                0                  0                       88886443   93066068099                           MoMoBoost'
].join('\n');
momoRowRegex.lastIndex=0;
const actualMomoMatches=[...actualMomoRows.matchAll(momoRowRegex)];
assert.equal(actualMomoMatches.length,6,'actual MTN statement row layouts across debit, transfer, cash-out, cash-in, custom payment and zero-value debt-repayment must all match');
assert.deepEqual(actualMomoMatches.map(x=>x[4]),['DEBIT','TRANSFER','CASH_OUT','CASH_IN','CUSTOM_PAYMENT','DEBT_REPAYMENT']);
assert.deepEqual(actualMomoMatches.map(x=>x[1]),['30-Nov-2026','30-Nov-2026','29-Nov-2026','25-Nov-2026','24-Nov-2026','04-Nov-2026']);
assert.equal(actualMomoMatches[2][5],'150');
assert.equal(actualMomoMatches[2][6],'1.5');
assert.ok(actualMomoMatches[3][3].includes('JOSHUA BADABO')&&actualMomoMatches[3][3].includes('233597201824'),'incoming cash-in must preserve the sender name and number in the source field');
assert.equal(actualMomoMatches[4][5],'500','IC Liquidity Fund custom-payment amount must remain separate from fees and balance fields');
assert.equal(actualMomoMatches[5][5],'0','zero-value debt-repayment events must be recognized without inventing a cash amount');

const identityStart=html.indexOf('function sourceTransactionIdentity(x){');
const identityEnd=html.indexOf('\n}',identityStart)+2;
assert.ok(identityStart>=0&&identityEnd>identityStart,'source transaction identity helper must exist');
const sourceIdentity=new Function(html.slice(identityStart,identityEnd)+';return sourceTransactionIdentity;')();
const sharedFidTransfer={sourceEngine:'MTN MoMo',sourceAccountNumber:'60188049',txId:'93066068099',sourceTransactionType:'TRANSFER',statementTime:'12:45:29'};
const sharedFidDebtRepayment={sourceEngine:'MTN MoMo',sourceAccountNumber:'60188049',txId:'93066068099',sourceTransactionType:'DEBT_REPAYMENT',statementTime:'12:45:29'};
assert.notEqual(sourceIdentity(sharedFidTransfer),sourceIdentity(sharedFidDebtRepayment),'the same wallet F_ID must not collapse different MTN source event types');
assert.equal(sourceIdentity(sharedFidTransfer),sourceIdentity({...sharedFidTransfer}),'identical source events must retain a stable duplicate identity');
assert.notEqual(sourceIdentity(sharedFidTransfer),sourceIdentity({...sharedFidTransfer,sourceAccountNumber:'47941167'}),'MoMo F_ID identity must remain scoped to the source wallet');

const dedupeStart=html.indexOf('function dedupeStagedRecords(records){');
const dedupeEnd=html.indexOf('\n}\nfunction reviewStagedImportDuplicates',dedupeStart)+2;
assert.ok(dedupeStart>=0&&dedupeEnd>dedupeStart,'staged import deduplication helper must exist');
const dedupe=new Function('sourceTransactionIdentity','importRecordSignature',html.slice(dedupeStart,dedupeEnd)+';return dedupeStagedRecords;')(
  sourceIdentity,x=>[x.sourceEngine,x.sourceAccountNumber,x.txId,x.sourceTransactionType,x.statementTime].join('|')
);
const sameFidRows=dedupe([sharedFidDebtRepayment,sharedFidTransfer]);
assert.equal(sameFidRows.length,2,'both source events sharing an F_ID must remain in the staged import');
assert.equal(sameFidRows.some(x=>x.duplicateWarning),false,'different source event types must not be falsely flagged as duplicate');
const repeatedFidRow=dedupe([sharedFidTransfer,{...sharedFidTransfer}]);
assert.ok(repeatedFidRow[1].duplicateWarning,'an identical repeated source event must still be flagged');

const reviewStart=html.indexOf('function reviewStagedImportDuplicates(records,isDuplicate){');
const reviewEnd=html.indexOf('\n}\nfunction isDuplicatePersonalReceivable',reviewStart)+2;
assert.ok(reviewStart>=0&&reviewEnd>reviewStart,'saved import duplicate review helper must exist');
const review=new Function('db','sourceTransactionIdentity','dedupeStagedRecords',html.slice(reviewStart,reviewEnd)+';return reviewStagedImportDuplicates;')(
  {transactions:[{...sharedFidTransfer,src:'stmt'}]},sourceIdentity,dedupe
);
const reviewRows=review([sharedFidDebtRepayment,sharedFidTransfer]);
assert.equal(reviewRows[0].needsReview,undefined,'a different source event type with the same F_ID must remain importable');
assert.equal(reviewRows[1].needsReview,true,'an identical source event already saved in the wallet must still be detected');



assert.ok(html.includes('momoDuplicateRows:0,momoZeroAmountRows:0'),'MoMo importer must separately count duplicate and zero-amount source rows');
assert.ok(html.includes('stagedImportDiagnostics.momoDuplicateRows++'),'MoMo duplicate rows must be diagnosed rather than silently disappearing');
assert.ok(html.includes('valid MoMo transaction row(s) were recognised but skipped'),'zero-new-entry previews must explain when rows already exist');

assert.ok(importCode.includes("/milling|oil[- ]making/i.test(lower)?'Oil milling / making'"),'single-line milling and oil-making costs must share the same category');
assert.ok(importCode.includes("/milling|oil[- ]making/i.test(part.part)?'Oil milling / making'"),'itemised milling and oil-making components must share the same category');
