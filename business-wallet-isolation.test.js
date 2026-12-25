'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');

function section(start,end,label){
  const a=html.indexOf(start),b=html.indexOf(end,a);
  assert.ok(a>=0&&b>a,label+' source section must exist');
  return html.slice(a,b);
}

// Cedi Ledger Pro has one wallet only: MTN MoMo. Business money records
// belong to the palm/coconut ledgers and must never create business-wallet legs.
assert.match(html,/const businessWallet=null;/,'quick business-note parsing must not resolve a business wallet');
assert.match(html,/const personalAccounts=db\.accounts\.filter\(a=>wsOf\(a\)==='personal'[^;]*businessAccounts=\[\]/,'reports must not aggregate business wallets');
assert.ok(section('function accounts(v){','/* ==================== 3. BUDGETS').includes("db.accounts.filter(a=>wsOf(a)==='personal'&&/mtn|momo/i.test(String(a.name||''))"),'active wallet screen must show only the MTN MoMo wallet');

for(const id of ['pyAcc','rcAcc','pcAcc','payAcc','spWallet','bizWallet']){
  assert.ok(!html.includes("field('Payment method','"+id+"'"),'business payment forms must not expose a wallet selector: '+id);
}
assert.doesNotMatch(html,/db\.accounts\.filter\(a=>wsOf\(a\)==='business'&&!\/mtn\|momo\/i\.test/,'business payment forms must not offer business accounts as payment destinations');

const advance=section('function openSupplierAdvanceModal(){','function supplierStatement');
assert.match(advance,/saMethod/,'supplier advances must record the payment method');
assert.match(advance,/method,notes:val\('saNotes'\)/,'supplier advance history must preserve the method');
assert.doesNotMatch(advance,/db\.transactions\.push/,'supplier advances must not post a second business-wallet transaction');

const businessStart=html.indexOf('function openBiz(k,kind){');
const businessEnd=html.indexOf('function ',businessStart+20);
assert.ok(businessStart>=0&&businessEnd>businessStart,'business entry function must exist');
const businessEntry=html.slice(businessStart,businessEnd);
assert.doesNotMatch(businessEntry,/db\.transactions\.push/,'business purchases, sales and costs must remain in business ledgers, not wallet transactions');

assert.match(html,/Business cash and payment records/,'business report must explain its ledger-based cash/payment model');
assert.doesNotMatch(html,/Business wallet reconciliation/,'business reports must not display a business-wallet reconciliation');

const trash=section('function restoreTrash(i){','function backupNag(){');
assert.match(trash,/already active\. It was not restored twice/,'restore must prevent duplicate active records');
assert.match(trash,/Delete this record forever\?/,'permanent deletion must require a confirmation modal');
assert.match(trash,/Record permanently deleted from Recently Deleted/,'permanent deletion must be audited');

console.log('Single-wallet business-ledger and deletion-safety regression tests passed.');
