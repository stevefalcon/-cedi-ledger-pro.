/* Strict preflight checks for Pocket Finance backup files. Legacy optional fields remain migratable. */
(function(root){
  'use strict';
  const validDate=value=>{
    const s=String(value||'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const [y,m,d]=s.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));
    return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;
  };
  function validate(data){
    const errors=[],warnings=[];
    const fail=message=>errors.push(message);
    if(!data||typeof data!=='object'||Array.isArray(data))return {valid:false,errors:['Backup root must be a JSON object.'],warnings:[]};
    if(data.format==='cedi-ledger-encrypted-backup')return {valid:false,errors:['Encrypted backup must be decrypted before validation.'],warnings:[]};
    if(!Array.isArray(data.accounts))fail('Accounts list is missing or is not an array.');
    if(!Array.isArray(data.transactions))fail('Transactions list is missing or is not an array.');
    if(!data.business||typeof data.business!=='object'||Array.isArray(data.business))fail('Business ledgers are missing or invalid.');
    if(errors.length)return {valid:false,errors,warnings};
    if(data.accounts.length===0)fail('Backup has no wallets/accounts. Refusing to replace the current ledger with an account-less file.');
    const accountIds=new Set();
    data.accounts.forEach((account,index)=>{
      if(!account||typeof account!=='object'||Array.isArray(account)){fail('Account row '+(index+1)+' is not an object.');return;}
      const id=String(account.id||'').trim();
      if(!id)fail('Account row '+(index+1)+' has no account ID.');
      else if(accountIds.has(id))fail('Duplicate account ID: '+id+'.');
      else accountIds.add(id);
      if(typeof account.name!=='string'||!account.name.trim())warnings.push('Account '+(id||index+1)+' has no display name.');
      if(account.opening!==undefined&&(!Number.isFinite(Number(account.opening))))fail('Account '+(id||index+1)+' has an invalid opening balance.');
    });
    const transactionIds=new Set();
    data.transactions.forEach((tx,index)=>{
      const label='Transaction row '+(index+1);
      if(!tx||typeof tx!=='object'||Array.isArray(tx)){fail(label+' is not an object.');return;}
      const id=String(tx.id||'').trim();
      if(id&&transactionIds.has(id))fail('Duplicate transaction ID: '+id+'.');
      if(id)transactionIds.add(id);
      if(!validDate(tx.date))fail(label+' has a missing or impossible calendar date.');
      if(tx.type!=='Income'&&tx.type!=='Expense')fail(label+' has an unsupported transaction direction.');
      if(tx.amount===null||tx.amount===undefined||tx.amount===''||!Number.isFinite(Number(tx.amount))||Number(tx.amount)<0)fail(label+' has an invalid or negative amount.');
      if(tx.account&&!accountIds.has(String(tx.account)))warnings.push(label+' refers to a wallet ID not present in the backup.');
    });
    ['palm','coconut'].forEach(kind=>{
      const ledger=data.business[kind];
      if(ledger!==undefined&&(!ledger||typeof ledger!=='object'||Array.isArray(ledger)))fail(kind+' business ledger is malformed.');
      if(ledger&&typeof ledger==='object'){
        ['purchases','sales','costs','production','harvests','supplierAdvances'].forEach(key=>{
          if(ledger[key]!==undefined&&!Array.isArray(ledger[key]))fail(kind+' '+key+' must be an array.');
          if(Array.isArray(ledger[key]))ledger[key].forEach((row,index)=>{
            const label=kind+' '+key+' row '+(index+1);
            if(!row||typeof row!=='object'||Array.isArray(row)){fail(label+' is not an object.');return;}
            ['amount','total','paid','balance','quantity','unitPrice','advanceUsed','spoiled','edible','nonEdible','delivered','returned','containersDelivered','containersReturned'].forEach(field=>{
              if(row[field]!==undefined&&row[field]!==null&&row[field]!==''&&(!Number.isFinite(Number(row[field]))||Number(row[field])<0))fail(label+' has an invalid or negative '+field+'.');
            });
            const total=row.total!==undefined?Number(row.total):Number(row.amount);
            const hasTotal=row.total!==undefined||row.amount!==undefined;
            const paid=Number(row.paid||0),balance=row.balance===undefined?null:Number(row.balance);
            if(hasTotal&&Number.isFinite(total)&&row.paid!==undefined&&paid>total+0.02)warnings.push(label+' records payments above the stated total. Restore requires manual reconciliation; no amount will be changed.');
            if(hasTotal&&balance!==null&&Number.isFinite(total)&&Number.isFinite(paid)&&Math.abs(balance-Math.max(0,total-paid))>0.02)warnings.push(label+' balance differs from total less paid. Restore requires manual reconciliation; no amount will be changed.');
            if(Number(row.quantity)>0&&Number(row.unitPrice)>0&&hasTotal&&Math.abs(Number(row.quantity)*Number(row.unitPrice)-total)>0.02)warnings.push(label+' total differs from quantity × unit price. Verify the source record before relying on totals.');
            if(key==='costs'&&!String(row.category||row.costType||'').trim())warnings.push(label+' has no specific cost purpose.');
          });
        });
      }
    });
    ['debts','budgets','savings','investmentTxs','investmentTrades','importHistory','auditTrail','transfers','collections','susu','stock','cashups','trash','excludedRecords'].forEach(key=>{
      if(data[key]!==undefined&&!Array.isArray(data[key]))fail(key+' must be an array when present.');
    });
    if(Array.isArray(data.business.coconut?.purchases)&&data.business.coconut.purchases.length)warnings.push('Coconut purchase rows exist although this business is recorded as own-farm produce. Verify their meaning; restore will preserve them unchanged.');
    if(data.transactions.length===0)warnings.push('This backup contains no wallet transactions.');
    return {valid:errors.length===0,errors,warnings,counts:{accounts:data.accounts.length,transactions:data.transactions.length,palmSales:Array.isArray(data.business.palm?.sales)?data.business.palm.sales.length:0,coconutSales:Array.isArray(data.business.coconut?.sales)?data.business.coconut.sales.length:0}};
  }
  root.validatePocketFinanceBackup=validate;
  if(typeof module!=='undefined'&&module.exports)module.exports={validate,validDate};
})(typeof window!=='undefined'?window:globalThis);
