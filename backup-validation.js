/* Strict preflight checks for Pocket Finance backup files. Legacy optional fields remain migratable. */
(function(root){
  'use strict';
  const validDate=value=>{
    const s=String(value||'');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const [y,m,d]=s.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));
    return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;
  };
  const validMoney=value=>Number.isFinite(Number(value))&&Math.abs(Number(value)*100-Math.round(Number(value)*100))<1e-7;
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
      if(account.opening!==undefined&&(!validMoney(account.opening)))fail('Account '+(id||index+1)+' has an invalid opening balance or more than two decimal places.');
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
      if(tx.amount===null||tx.amount===undefined||tx.amount===''||!validMoney(tx.amount)||Number(tx.amount)<0)fail(label+' has an invalid or negative amount, or more than two decimal places.');
      if(tx.account&&!accountIds.has(String(tx.account)))warnings.push(label+' refers to a wallet ID not present in the backup.');
    });
    ['palm','coconut'].forEach(kind=>{
      const ledger=data.business[kind];
      if(ledger!==undefined&&(!ledger||typeof ledger!=='object'||Array.isArray(ledger)))fail(kind+' business ledger is malformed.');
      if(ledger&&typeof ledger==='object'){
        ['purchases','sales','costs','production','harvests','supplierAdvances','stockMovements'].forEach(key=>{
          if(ledger[key]!==undefined&&!Array.isArray(ledger[key]))fail(kind+' '+key+' must be an array.');
          if(Array.isArray(ledger[key]))ledger[key].forEach((row,index)=>{
            const label=kind+' '+key+' row '+(index+1);
            if(!row||typeof row!=='object'||Array.isArray(row)){fail(label+' is not an object.');return;}
            ['amount','total','paid','balance','quantity','unitPrice','advanceUsed','spoiled','edible','nonEdible','delivered','returned','containersDelivered','containersReturned'].forEach(field=>{
              if(row[field]!==undefined&&row[field]!==null&&row[field]!==''&&(!Number.isFinite(Number(row[field]))||Number(row[field])<0))fail(label+' has an invalid or negative '+field+'.');
            });
            ['amount','total','paid','balance','unitPrice','advanceUsed'].forEach(field=>{
              if(row[field]!==undefined&&row[field]!==null&&row[field]!==''&&!validMoney(row[field]))fail(label+' has a '+field+' value with more than two decimal places.');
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
    ['debts','budgets','savings','investmentTxs','investmentTrades','importHistory','auditTrail','transfers','collections','susu','stock','cashups','trash','excludedRecords','momoInvestmentArchive'].forEach(key=>{
      if(data[key]!==undefined&&!Array.isArray(data[key]))fail(key+' must be an array when present.');
    });
    ['suppliers','personalReceivables','businessMonthlyReviews','recurringPlans'].forEach(key=>{
      if(data[key]!==undefined&&!Array.isArray(data[key]))fail(key+' must be an array when present.');
    });
    ['profile','rules','customers','customerAliases','containers','businessTaxSettings'].forEach(key=>{
      if(data[key]!==undefined&&(!data[key]||typeof data[key]!=='object'||Array.isArray(data[key])))fail(key+' must be an object when present.');
    });
    const portfolioIds=new Set(),portfolioRows=Array.isArray(data.savings)?data.savings:[];
    portfolioRows.forEach((portfolio,index)=>{
      const label='Investment portfolio '+(index+1);
      if(!portfolio||typeof portfolio!=='object'||Array.isArray(portfolio)){fail(label+' is not an object.');return;}
      const id=String(portfolio.id||'').trim();
      if(id&&portfolioIds.has(id))fail('Duplicate investment portfolio ID: '+id+'.');
      if(id)portfolioIds.add(id);
      ['amount','marketValue'].forEach(field=>{
        const value=portfolio[field];
        if(value!==undefined&&value!==null&&value!==''&&(!Number.isFinite(Number(value))||Number(value)<0))fail(label+' has an invalid or negative '+field+'.');
      });
      ['date','holdingsAsOf','snapshotDate'].forEach(field=>{
        if(portfolio[field]&&!validDate(portfolio[field]))warnings.push(label+' has an invalid '+field+' date.');
      });
      if(portfolio.holdings!==undefined&&!Array.isArray(portfolio.holdings))fail(label+' holdings must be an array.');
      if(Array.isArray(portfolio.holdings))portfolio.holdings.forEach((holding,holdingIndex)=>{
        const holdingLabel=label+' holding '+(holdingIndex+1);
        if(!holding||typeof holding!=='object'||Array.isArray(holding)){fail(holdingLabel+' is not an object.');return;}
        ['qty','quantity','cost','averageCost','price','marketPrice','marketValue'].forEach(field=>{
          const value=holding[field];
          if(value!==undefined&&value!==null&&value!==''&&(!Number.isFinite(Number(value))||Number(value)<0))fail(holdingLabel+' has an invalid or negative '+field+'.');
          if(['cost','averageCost','price','marketPrice','marketValue'].includes(field)&&value!==undefined&&value!==null&&value!==''&&!validMoney(value))fail(holdingLabel+' has a '+field+' value with more than two decimal places.');
        });
        const qty=Number(holding.qty??holding.quantity),price=Number(holding.price??holding.marketPrice),value=Number(holding.marketValue);
        if(Number.isFinite(qty)&&Number.isFinite(price)&&Number.isFinite(value)&&qty>0&&price>0&&value>0&&Math.abs(qty*price-value)>0.02)warnings.push(holdingLabel+' market value differs from quantity × market price. Restore preserves the source values unchanged.');
        if(!String(holding.sym||holding.symbol||'').trim())warnings.push(holdingLabel+' has no ticker/symbol.');
      });
    });
    const investmentTxIds=new Set();
    (Array.isArray(data.investmentTxs)?data.investmentTxs:[]).forEach((tx,index)=>{
      const label='Investment transaction '+(index+1);
      if(!tx||typeof tx!=='object'||Array.isArray(tx)){fail(label+' is not an object.');return;}
      const id=String(tx.id||'').trim();
      if(id&&investmentTxIds.has(id))fail('Duplicate investment transaction ID: '+id+'.');
      if(id)investmentTxIds.add(id);
      if(tx.amount!==undefined&&(tx.amount===null||tx.amount===''||!validMoney(tx.amount)||Number(tx.amount)<0))fail(label+' has an invalid or negative amount, or more than two decimal places.');
      if(tx.date&&!validDate(tx.date))warnings.push(label+' has an invalid exact date.');
      if(!tx.date)warnings.push(label+' has no exact date.');
      if(tx.portfolioId&&!portfolioIds.has(String(tx.portfolioId)))warnings.push(label+' refers to a portfolio ID not present in the backup.');
      if(tx.kind&&!['Deposit','Withdrawal','Interest / Gain','Fee'].includes(tx.kind))warnings.push(label+' has an unrecognised investment transaction kind.');
    });
    const investmentTradeIds=new Set();
    (Array.isArray(data.investmentTrades)?data.investmentTrades:[]).forEach((trade,index)=>{
      const label='Investment trade '+(index+1);
      if(!trade||typeof trade!=='object'||Array.isArray(trade)){fail(label+' is not an object.');return;}
      const id=String(trade.id||'').trim();
      if(id&&investmentTradeIds.has(id))fail('Duplicate investment trade ID: '+id+'.');
      if(id)investmentTradeIds.add(id);
      const tradeDate=trade.tradeDate||trade.date;
      if(tradeDate&&!validDate(tradeDate))warnings.push(label+' has an invalid exact trade date.');
      if(!tradeDate)warnings.push(label+' has no exact trade date.');
      if(trade.side&&!['Buy','Sell'].includes(trade.side))warnings.push(label+' has an unrecognised Buy/Sell side.');
      ['quantity','qty','unitPrice','fees','grossAmount','netAmount','settledQty','settledCash'].forEach(field=>{
        const value=trade[field];
        if(value!==undefined&&value!==null&&value!==''&&(!Number.isFinite(Number(value))||Number(value)<0))fail(label+' has an invalid or negative '+field+'.');
      });
      ['unitPrice','fees','grossAmount','netAmount','settledCash'].forEach(field=>{
        if(trade[field]!==undefined&&trade[field]!==null&&trade[field]!==''&&!validMoney(trade[field]))fail(label+' has a '+field+' value with more than two decimal places.');
      });
      const qty=Number(trade.quantity??trade.qty),unitPrice=Number(trade.unitPrice),gross=Number(trade.grossAmount);
      if(Number.isFinite(qty)&&Number.isFinite(unitPrice)&&Number.isFinite(gross)&&qty>0&&unitPrice>0&&gross>0&&Math.abs(qty*unitPrice-gross)>0.02)warnings.push(label+' gross amount differs from quantity × unit price. Restore preserves the source values unchanged.');
      if(Number(trade.settledQty)>Number(trade.quantity??trade.qty)+0.000001)warnings.push(label+' settled quantity exceeds the trade quantity.');
      const settlementCeiling=Number(trade.netAmount??trade.grossAmount);
      if(Number.isFinite(settlementCeiling)&&Number(trade.settledCash)>settlementCeiling+0.02)warnings.push(label+' settled cash exceeds the recorded trade value.');
      if(trade.portfolioId&&!portfolioIds.has(String(trade.portfolioId)))warnings.push(label+' refers to a portfolio ID not present in the backup.');
    });
    if(Array.isArray(data.business.coconut?.purchases)&&data.business.coconut.purchases.length)warnings.push('Coconut purchase rows exist although this business is recorded as own-farm produce. Verify their meaning; restore will preserve them unchanged.');
    const transferRows=Array.isArray(data.transfers)?data.transfers:[];
    const transferIds=new Set();
    transferRows.forEach((transfer,index)=>{
      const label='Wallet transfer '+(index+1),id=String(transfer&&transfer.id||'').trim();
      if(!transfer||typeof transfer!=='object'||Array.isArray(transfer)){warnings.push(label+' is malformed and must be reviewed.');return;}
      if(!id)warnings.push(label+' has no transfer ID.');
      else if(transferIds.has(id))warnings.push(label+' repeats transfer ID '+id+'.');
      else transferIds.add(id);
      if(!validDate(transfer.date))warnings.push(label+' has no valid exact date.');
      if(!transfer.from||!transfer.to||String(transfer.from)===String(transfer.to))warnings.push(label+' does not identify two different wallets.');
      const amount=Number(transfer.amount);
      if(!Number.isFinite(amount)||amount<=0||Math.abs(amount*100-Math.round(amount*100))>1e-7)warnings.push(label+' has an invalid amount or more than two decimal places.');
      const linked=data.transactions.filter(tx=>String(tx.xfer||'')===id);
      const debit=linked.filter(tx=>tx.type==='Expense'&&String(tx.account||'')===String(transfer.from||''));
      const credit=linked.filter(tx=>tx.type==='Income'&&String(tx.account||'')===String(transfer.to||''));
      const matches=tx=>Math.abs(Number(tx.amount||0)-amount)<0.005&&String(tx.date||'')===String(transfer.date||'')&&tx.category==='Internal Transfer';
      if(linked.length!==2||debit.length!==1||credit.length!==1||!debit.every(matches)||!credit.every(matches))warnings.push(label+' does not reconcile to exactly one matching source debit and destination credit. Restore preserves the records unchanged; reconcile this transfer before relying on wallet totals.');
    });
    const palmLedger=data.business.palm||{},coconutLedger=data.business.coconut||{};
    const businessCollections=['purchases','sales','costs','production','harvests','supplierAdvances','stockMovements'];
    const businessRecordCount=['palm','coconut'].reduce((count,kind)=>{
      const ledger=kind==='palm'?palmLedger:coconutLedger;
      return count+businessCollections.reduce((n,key)=>n+(Array.isArray(ledger[key])?ledger[key].length:0),0);
    },0);
    if(businessRecordCount===0)warnings.push('This backup contains no Palm Oil or Coconut business records. If you expect historical business entries, check another backup before restoring; restore cannot recreate records missing from this file.');
    const momoInvestmentCopies=(Array.isArray(data.investmentTxs)?data.investmentTxs:[]).filter(tx=>String(tx&&tx.sourceEngine||'').trim().toLowerCase()==='mtn momo');
    if(momoInvestmentCopies.length)warnings.push(momoInvestmentCopies.length+' MTN MoMo-sourced record(s) are also present in Investments. Keep MoMo activity in its own register and review these copies before relying on investment totals.');
    const momoArchive=Array.isArray(data.momoInvestmentArchive)?data.momoInvestmentArchive:[];
    momoArchive.forEach((entry,index)=>{
      const label='Archived MoMo investment record '+(index+1);
      if(!entry||typeof entry!=='object'||Array.isArray(entry)){fail(label+' is not an object.');return;}
      if(!entry.record||typeof entry.record!=='object'||Array.isArray(entry.record))fail(label+' does not contain the preserved original record.');
    });
    if(momoArchive.length)warnings.push(momoArchive.length+' legacy MoMo investment copy/copies are preserved in the audit archive and excluded from investment totals.');
    if(data.transactions.length===0)warnings.push('This backup contains no wallet transactions.');
    return {valid:errors.length===0,errors,warnings,counts:{accounts:data.accounts.length,transactions:data.transactions.length,palmSales:Array.isArray(data.business.palm?.sales)?data.business.palm.sales.length:0,coconutSales:Array.isArray(data.business.coconut?.sales)?data.business.coconut.sales.length:0}};
  }
  root.validatePocketFinanceBackup=validate;
  if(typeof module!=='undefined'&&module.exports)module.exports={validate,validDate};
})(typeof window!=='undefined'?window:globalThis);
