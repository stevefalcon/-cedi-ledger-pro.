const assert=require('node:assert/strict');
const {validate,validDate}=require('./backup-validation.js');
const good=()=>({
  schemaVersion:5,
  accounts:[{id:'wallet-1',name:'Personal MoMo',opening:100}],
  transactions:[{id:'tx-1',date:'2026-11-01',type:'Expense',amount:20,account:'wallet-1'}],
  business:{palm:{purchases:[],sales:[],costs:[],production:[],supplierAdvances:[]},coconut:{sales:[],costs:[],harvests:[]}},
  debts:[],budgets:[],savings:[],investmentTxs:[],investmentTrades:[],importHistory:[]
});
assert.equal(validDate('2026-11-30'),true);
assert.equal(validDate('2026-02-30'),false);
assert.equal(validate(good()).valid,true,'a complete valid backup should pass');
assert.equal(validate({...good(),schemaVersion:3}).valid,true,'older schema versions with migratable optional fields remain accepted');
assert.equal(validate(null).valid,false,'non-object backup must fail');
assert.equal(validate({accounts:[],transactions:[],business:{}}).valid,false,'account-less empty backup must not wipe a ledger');
assert.ok(validate({...good(),transactions:[{id:'x',date:'2026-02-30',type:'Expense',amount:1}]}).errors.some(x=>x.includes('calendar date')));
assert.ok(validate({...good(),transactions:[{id:'x',date:'2026-11-01',type:'Expense',amount:-1}]}).errors.some(x=>x.includes('negative amount')));
assert.ok(validate({...good(),transactions:[{id:'x',date:'2026-11-01',type:'Transfer',amount:1}]}).errors.some(x=>x.includes('direction')));
assert.ok(validate({...good(),transactions:[{id:'x',date:'2026-11-01',type:'Expense',amount:1},{id:'x',date:'2026-11-02',type:'Income',amount:2}]}).errors.some(x=>x.includes('Duplicate transaction ID')));
assert.ok(validate({...good(),accounts:[{id:'w'},{id:'w'}]}).errors.some(x=>x.includes('Duplicate account ID')));
assert.ok(validate({...good(),business:{palm:{sales:{}},coconut:{sales:[]}}}).errors.some(x=>x.includes('sales must be an array')));
const orphan=validate({...good(),transactions:[{id:'x',date:'2026-11-01',type:'Expense',amount:1,account:'missing'}]});
assert.equal(orphan.valid,true,'legacy account references are warnings, not automatic data loss');
assert.ok(orphan.warnings.some(x=>x.includes('wallet ID')));
assert.equal(validate({...good(),excludedRecords:[]}).valid,true,'excluded historical rows must remain backup-compatible');
assert.ok(validate({...good(),excludedRecords:{}}).errors.some(x=>x.includes('excludedRecords must be an array')),'excluded-record archive must be validated as an array');
assert.ok(validate({...good(),suppliers:{}}).errors.some(x=>x.includes('suppliers must be an array')),'supplier data must be validated before restore');
assert.ok(validate({...good(),personalReceivables:{}}).errors.some(x=>x.includes('personalReceivables must be an array')),'personal receivables must be validated as an array');
assert.ok(validate({...good(),business:{palm:{stockMovements:{}},coconut:{sales:[]}}}).errors.some(x=>x.includes('stockMovements must be an array')),'palm stock movement history must be validated before restore');
assert.ok(validate({...good(),savings:[{id:'p1',name:'IC Wealth',holdings:{}}]}).errors.some(x=>x.includes('holdings must be an array')),'portfolio holdings must be validated as an array');
assert.ok(validate({...good(),savings:[{id:'p1',name:'IC Wealth',holdings:[{sym:'MTNGH',qty:-1,price:6.5,marketValue:6.5}]}]}).errors.some(x=>x.includes('negative qty')),'negative share quantities must block a corrupt backup restore');
assert.ok(validate({...good(),investmentTxs:[{id:'it1',date:'2026-11-01',kind:'Deposit',amount:-50}]}).errors.some(x=>x.includes('invalid or negative amount')),'negative investment transaction amounts must block restore');
assert.ok(validate({...good(),investmentTrades:[{id:'trade1',tradeDate:'2026-11-01',side:'Buy',quantity:2,unitPrice:-5,fees:0}]}).errors.some(x=>x.includes('negative unitPrice')),'negative trade prices must block restore');
assert.ok(validate({...good(),investmentTxs:[{id:'it1',date:'2026-11-01',kind:'Deposit',amount:50,portfolioId:'missing'}]}).warnings.some(x=>x.includes('portfolio ID not present')),'orphaned investment transactions must be flagged without discarding legacy records');
assert.ok(validate({...good(),savings:[{id:'p1',name:'IC Wealth',holdings:[{sym:'MTNGH',qty:2,price:6.5,marketValue:12}]}]}).warnings.some(x=>x.includes('market value differs')),'inconsistent holding valuations must be surfaced before restore');

assert.ok(validate({...good(),transactions:[]}).warnings.some(x=>x.includes('no wallet transactions')));
console.log('Pocket Finance backup validation tests passed.');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
const restoreStart=html.indexOf('async function applyRestoredBackup(');
const restoreEnd=html.indexOf('function restoreBackup(e){',restoreStart);
assert.ok(restoreStart>=0&&restoreEnd>restoreStart);
const restoreCode=html.slice(restoreStart,restoreEnd);
assert.ok(restoreCode.includes('await vaultWriteQueue'),'restores must wait for queued durable writes');
assert.ok(restoreCode.includes('readLedgerMirror()')&&restoreCode.includes('decodeStoredLedgerSnapshot'),'restores must read back both storage copies');
assert.ok(restoreCode.includes('matchesRestoredLedger(localData')&&restoreCode.includes('matchesRestoredLedger(mirrorData'),'restores must verify the same restored audit marker in both copies');
assert.ok(html.includes('return businessOk&&ledgerContentSignature(data)===ledgerContentSignature(db);'),'restore verification must compare complete record contents, not only array counts');

const resetStart=html.indexOf('function clearAll(){');
const resetEnd=html.indexOf('/* Build a 12-month operational trend',resetStart);
assert.ok(resetStart>=0&&resetEnd>resetStart,'settings must expose a complete financial reset implementation');
const resetCode=html.slice(resetStart,resetEnd);
assert.ok(resetCode.includes('confirmPermanentFinancialReset'),'financial reset must require explicit confirmation');
assert.ok(resetCode.includes('if(vaultEncryptionEnabled&&!activeVaultKey)'),'encrypted ledgers must be unlocked before reset');
assert.ok(resetCode.includes('await vaultWriteQueue'),'reset must wait for earlier queued writes');
assert.ok(resetCode.includes('fresh.transactions=[]')&&resetCode.includes('fresh.importHistory=[]'),'reset must clear transactions and import history');
assert.ok(resetCode.includes('fresh.business={')&&resetCode.includes('palm:{purchases:[],costs:[],production:[],sales:[]')&&resetCode.includes('coconut:{purchases:[],sales:[],costs:[],harvests:[]}'),'reset must clear every coconut and palm source ledger');
assert.ok(resetCode.includes('fresh.savings=[]')&&resetCode.includes('fresh.suppliers=[]'),'reset must remove default sample portfolios and supplier rows as well as user data');
assert.ok(resetCode.includes('readLedgerMirror()')&&resetCode.includes('isEmpty(localData)||!isEmpty(mirrorData)'),'reset must verify empty financial data in both storage copies');
assert.ok(resetCode.includes('stagedTextRecords=[]')&&resetCode.includes('stagedExcludedRecords=[]'),'reset must clear staged imports to prevent a pending import from recreating deleted records');
assert.ok(resetCode.includes('db=previous;')&&resetCode.includes('Deletion was not completed safely'),'failed reset verification must restore the previous in-memory ledger and report failure');


const verifyStart=html.indexOf('async function verifyStorage(){');
const verifyEnd=html.indexOf('function exportAuditCSV(){',verifyStart);
const verifyCode=html.slice(verifyStart,verifyEnd);
assert.ok(verifyCode.includes('ledgerContentSignature(localData)')&&verifyCode.includes('ledgerContentSignature(mirrorData)'),'storage diagnostics must compare actual stored financial data, not merely attempt a write');
assert.ok(html.includes("db.storageMeta?.lastLocalSave||db.storageMeta?.lastSaved"),'settings must display the actual successful local-save timestamp');
const encryptionStart=html.indexOf('async function enableActiveDatabaseEncryption');
const encryptionEnd=html.indexOf('function sum(',encryptionStart);
const encryptionCode=html.slice(encryptionStart,encryptionEnd);
assert.ok(encryptionCode.includes('verifyEncryptedCopies')&&encryptionCode.includes('await verifyEncryptedCopies()'),'encryption migration must verify matching decrypted data in both encrypted copies before success');
const persistStart=html.indexOf('function persist(){');
const persistEnd=html.indexOf('async function enableActiveDatabaseEncryption',persistStart);
const persistCode=html.slice(persistStart,persistEnd);
assert.ok(persistCode.includes('finalEnvelope')&&persistCode.includes('finalEncoded'),'encrypted save metadata must be written into the encrypted local and recovery copies');
assert.ok(persistCode.includes("vaultStatus:'failed'"),'storage failures must not leave a stale success status');



const arithmeticWarning=validate({...good(),business:{palm:{sales:[{date:'2026-11-01',customer:'A',quantity:2,unitPrice:10,total:25,paid:30,balance:0}],costs:[{date:'2026-11-01',amount:50,paid:60}]},coconut:{purchases:[{date:'2026-11-01',quantity:3,total:30}]}}});
assert.equal(arithmeticWarning.valid,true,'legacy arithmetic anomalies must be reported without silently rewriting or discarding records');
assert.ok(arithmeticWarning.warnings.some(x=>x.includes('payments above the stated total')));
assert.ok(arithmeticWarning.warnings.some(x=>x.includes('quantity × unit price')));
const negativeBalance=validate({...good(),business:{palm:{sales:[{date:'2026-11-01',customer:'A',total:25,paid:10,balance:-5}]},coconut:{sales:[],costs:[],harvests:[]}}});
assert.equal(negativeBalance.valid,false,'negative balances must block a restore preflight');
assert.ok(negativeBalance.errors.some(x=>x.includes('negative balance')));
assert.ok(arithmeticWarning.warnings.some(x=>x.includes('Coconut purchase rows')),'own-farm coconut purchase rows must be flagged but preserved');

const brokenTransfer=validate({...good(),transfers:[{id:'move-1',date:'2026-11-01',from:'wallet-1',to:'wallet-2',amount:50}]});
assert.equal(brokenTransfer.valid,true,'legacy transfer discrepancies warn without destroying restorable records');
assert.ok(brokenTransfer.warnings.some(x=>x.includes('does not reconcile to exactly one matching source debit')));
const matchingTransfer=validate({...good(),accounts:[{id:'wallet-1',name:'Personal MoMo',opening:100},{id:'wallet-2',name:'Cash',opening:0}],transfers:[{id:'move-1',date:'2026-11-01',from:'wallet-1',to:'wallet-2',amount:50}],transactions:[
 {id:'out',date:'2026-11-01',type:'Expense',amount:50,account:'wallet-1',category:'Internal Transfer',xfer:'move-1'},
 {id:'in',date:'2026-11-01',type:'Income',amount:50,account:'wallet-2',category:'Internal Transfer',xfer:'move-1'}
]});
assert.equal(matchingTransfer.warnings.some(x=>x.includes('does not reconcile to exactly one matching source debit')),false,'paired transfers reconcile when both wallet movements match');

const precisionMoney=validate({...good(),transactions:[{id:'precision-tx',date:'2026-11-01',type:'Expense',amount:1.005,account:'wallet-1'}]});
assert.equal(precisionMoney.valid,false,'wallet money with fractions smaller than one pesewa must block restore');
assert.ok(precisionMoney.errors.some(x=>x.includes('two decimal places')));
assert.equal(validate({...good(),accounts:[{id:'wallet-1',name:'Personal',opening:10.001}]}).valid,false,'opening balances must use exact pesewa precision');
assert.equal(validate({...good(),investmentTxs:[{id:'it-precision',kind:'Deposit',date:'2026-11-01',amount:10.005}]}).valid,false,'investment cash movements must use exact pesewa precision');
assert.equal(validate({...good(),investmentTrades:[{id:'trade-precision',tradeDate:'2026-11-01',side:'Buy',quantity:1,unitPrice:1.005,fees:0}]}).valid,false,'broker monetary values must use exact pesewa precision');


const emptyBusinessBackup=validate(good());
assert.ok(emptyBusinessBackup.warnings.some(x=>x.includes('no Palm Oil or Coconut business records')),'a structurally valid backup with empty business ledgers must warn before restore');
const duplicateMomoInvestment=validate({...good(),investmentTxs:[{id:'momo-copy',kind:'Deposit',date:'2026-11-01',amount:10,sourceEngine:'MTN MoMo'}]});
assert.ok(duplicateMomoInvestment.warnings.some(x=>x.includes('MTN MoMo-sourced record')),'MoMo copies inside Investments must be surfaced before restore');
const archivedMomoInvestment=validate({...good(),momoInvestmentArchive:[{id:'archive-1',originalId:'momo-copy',record:{id:'momo-copy',amount:10,sourceEngine:'MTN MoMo'}}]});
assert.equal(archivedMomoInvestment.valid,true,'a preserved MoMo audit archive is a valid backup field');
assert.ok(archivedMomoInvestment.warnings.some(x=>x.includes('preserved in the audit archive')),'restores must disclose archived MoMo investment copies');
assert.equal(validate({...good(),momoInvestmentArchive:[{id:'archive-1'}]}).valid,false,'an incomplete MoMo archive row must not pass restore validation');
console.log('Backup restore warning tests passed: missing business ledgers and MoMo cross-ledger copies are disclosed, and archived source records are validated.');
