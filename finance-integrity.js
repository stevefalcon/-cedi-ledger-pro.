/* Pocket Finance Financial Integrity Engine.
   Deterministic, review-only accounting checks. No ledger mutation or auto-classification. */
(function(root){
  'use strict';
  const round=v=>Math.round((Number(v||0)+Number.EPSILON)*100)/100;
  const num=v=>Number.isFinite(Number(v))?Number(v):0;
  const arr=v=>Array.isArray(v)?v:[];
  const near=(a,b,t=0.02)=>Math.abs(round(a)-round(b))<=t;
  const validDate=v=>{const s=String(v||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const [y,m,d]=s.split('-').map(Number);const x=new Date(Date.UTC(y,m-1,d));return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d;};
  const dayDiff=(a,b)=>{if(!validDate(a)||!validDate(b))return Infinity;const [ay,am,ad]=String(a).split('-').map(Number),[by,bm,bd]=String(b).split('-').map(Number);return Math.abs(Date.UTC(ay,am-1,ad)-Date.UTC(by,bm-1,bd))/86400000;};
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const isCumulativeBalanceSummary=r=>/\b(?:total credit (?:now|is|stands|balance)|total owed|total outstanding|current balance|balance now|currently owes|now owes|owes a total|amount owed)\b/.test(norm([r&&r.description,r&&r.notes,r&&r.reference,r&&r.memo].filter(Boolean).join(' ')));
  const txRef=t=>{const m=String(t.notes||'').match(/(?:F_ID|TxID|ID)\s*[:#]\s*([A-Za-z0-9-]+)/i);return String(t.txId||(m&&m[1])||'').trim();};
  // MTN can reuse one F_ID for paired movements across different source wallets.
  // Match duplicate references within the originating MoMo account, not globally.
  const txSourceAccount=t=>String(t.sourceAccountNumber||t.sourceAccount||t.account||'').trim();
  function calculate(db){
    db=db||{};
    const findings=[];
    let cumulativeBalanceRows=0;
    const add=(severity,area,reference,message,expected,recorded)=>findings.push({severity,area,reference:String(reference||'—'),message,expected:expected==null?'':String(expected),recorded:recorded==null?'':String(recorded)});
    const transactions=arr(db.transactions),investmentTxs=arr(db.investmentTxs),portfolios=arr(db.savings),trades=arr(db.investmentTrades);
    const accounts=arr(db.accounts),accountIds=new Set(accounts.map(a=>a.id));
    const idGroups=new Map();
    transactions.forEach(t=>{const ref=txRef(t);if(ref){const source=txSourceAccount(t),identity=(source||'unknown-source')+'|'+ref;const group=idGroups.get(identity)||[];group.push(t);idGroups.set(identity,group);}});
    for(const [identity,group] of idGroups)if(group.length>1)add('critical','MoMo duplicates',identity,'Repeated statement transaction reference (F_ID/TxID) within the same source account. Do not delete automatically.', 'One source event',group.length+' imported rows');
    transactions.forEach((t,i)=>{
      const ref=t.description||t.id||'Wallet transaction '+(i+1);
      if(!validDate(t.date))add('warning','MoMo data quality',ref,'Missing or invalid transaction date.','YYYY-MM-DD',t.date||'Missing');
      if(!Number.isFinite(Number(t.amount))||num(t.amount)<0)add('critical','MoMo data quality',ref,'Transaction amount is invalid or negative.','Non-negative numeric amount',t.amount);
      if(t.account&&!accountIds.has(t.account))add('warning','MoMo data quality',ref,'Wallet/account reference does not exist.', 'Existing wallet ID',t.account);
    });
    // One matching rule is shared by the candidate list and the wallet-link list.
    // Amount/date/direction alone are never sufficient to associate a wallet row with IC Wealth.
    const matchesInvestmentWallet=(it,t,maxDays)=>{
      const expectedType=it.kind==='Deposit'?'Expense':'Income';
      if(t.type!==expectedType||!near(t.amount,it.amount,0.01)||dayDiff(t.date,it.date)>maxDays)return false;
      if(it.accountId)return String(t.account||'')===String(it.accountId);
      const portfolio=portfolios.find(p=>p.id===it.portfolioId);
      const sourceTokens=norm([it.platform,it.notes,portfolio&&portfolio.name].join(' ')).split(' ').filter(x=>x.length>2&&!['deposit','withdrawal','contribution','payment','transfer','statement'].includes(x));
      if(!sourceTokens.length)return false;
      const walletTokens=norm([t.description,t.notes,t.counterparty,t.sourceCounterparty].join(' ')).split(' ');
      return sourceTokens.some(token=>walletTokens.includes(token));
    };
    // Cross-source matches are candidates only: same account or clear source/counterparty evidence.
    const investmentMatches=[];
    for(const it of investmentTxs){
      if(!['Deposit','Withdrawal'].includes(String(it.kind||'')))continue;
      const sourceEngine=String(it.sourceEngine||'').trim();
      // Provider statement entries are independently imported investment records,
      // not wallet transfers. MTN MoMo remains its own register and must never be
      // counted as a second investment-ledger movement.
      if(/\\b(?:ic wealth|ic securities|databank|tradelive)\\b.*\\bstatement\\b/i.test(sourceEngine))continue;
      if(/^mtn\\s*momo$/i.test(sourceEngine)){
        add('warning','MoMo isolation',it.id||it.notes||it.kind,'MTN MoMo-sourced movement is duplicated in Investments; keep the original only in the MoMo register and preserve the copy in the audit archive.','No MTN MoMo copies in Investments',sourceEngine);
        continue;
      }
      const expectedType=it.kind==='Deposit'?'Expense':'Income';
      const candidates=transactions.filter(t=>matchesInvestmentWallet(it,t,3));
      if(candidates.length){
        investmentMatches.push({investmentId:it.id||'',portfolioId:it.portfolioId||'',date:it.date,kind:it.kind,amount:round(it.amount),walletTransactionIds:candidates.map(t=>t.id||''),status:candidates.length===1?'candidate':'ambiguous'});
        if(candidates.length>1)add('warning','Investment reconciliation',it.id||it.notes||it.kind,'Multiple MoMo rows could match this investment movement. Human confirmation required.','One matching wallet movement',candidates.length+' candidates');
      }else add('warning','Investment reconciliation',it.id||it.notes||it.kind,'Investment movement has no matching MoMo wallet transaction. Verify source statement and settlement status.','Matching MoMo '+expectedType,'No match found');
    }
    const investmentDiscrepancies=[],investmentTradeCalculations=[];
    portfolios.forEach(p=>{
      const holdings=arr(p.holdings);
      holdings.forEach(h=>{
        const qty=num(h.qty),price=num(h.price),cost=num(h.cost);
        if(qty<0||price<0||cost<0)add('critical','Investment holdings',p.name+' / '+h.sym,'Negative holding quantity or price.','Non-negative quantity and prices',JSON.stringify({qty,price,cost}));
        if(qty>0&&price>0&&!Number.isFinite(qty*price))add('critical','Investment holdings',p.name+' / '+h.sym,'Holding market value cannot be calculated.','Finite quantity × price',String(qty*price));
        const reported=num(h.reportedValue??h.marketValue??h.totalValue??h.value);
        const hasReported=['reportedValue','marketValue','totalValue','value'].some(k=>h[k]!==undefined&&h[k]!==null);
        if(hasReported&&qty>0&&price>0&&!near(qty*price,reported)){
          const difference=round(qty*price-reported);
          investmentDiscrepancies.push({reference:p.name+' / '+h.sym,quantity:qty,unitPrice:price,calculatedValue:round(qty*price),reportedValue:round(reported),difference});
          add('warning','Investment holdings',p.name+' / '+h.sym,'Reported holding value differs from quantity × unit price.',round(qty*price),round(reported));
        }
      });
      const calculatedPortfolioValue=round(holdings.reduce((total,h)=>total+(h.marketValue!==undefined&&h.marketValue!==null?num(h.marketValue):num(h.qty)*num(h.price)),0));
      if(holdings.length&&p.marketValue!==undefined&&p.marketValue!==null&&!near(calculatedPortfolioValue,num(p.marketValue),0.05))add('warning','Investment portfolio snapshot',p.name,'Portfolio market value differs from the sum of imported security holdings. Check for omitted, duplicated or stale holdings.','Sum of reported holding market values (or quantity × market price)',round(p.marketValue)+' reported vs '+calculatedPortfolioValue+' calculated');
    });
    const tradeReferences=new Map();
    trades.forEach(t=>{
      const ref=t.symbol||t.id||'Share trade',qty=num(t.quantity),price=num(t.unitPrice),fees=num(t.fees),settledQty=num(t.settledQty),settledCash=num(t.settledCash);
      const gross=round(qty*price),expected=t.side==='Sell'?round(gross-fees):round(gross+fees);
      const portfolio=portfolios.find(p=>p.id===t.portfolioId);
      investmentTradeCalculations.push({reference:ref,side:t.side,quantity:qty,unitPrice:price,gross,fees,netCash:expected,settledQty:round(settledQty),settledCash:round(settledCash),remainingShares:round(Math.max(0,qty-settledQty)),remainingCash:round(Math.max(0,expected-settledCash)),status:t.status||'Not stated'});
      if(!['Buy','Sell'].includes(t.side))add('warning','Investment trades',ref,'Trade side is missing or unsupported.','Buy or Sell',t.side);
      if(qty<=0||price<=0||fees<0||settledQty<0||settledCash<0)add('critical','Investment trades',ref,'Trade quantity, price, fees or settlement is invalid.','Positive quantity and unit price; non-negative fees and settlement',JSON.stringify({qty,price,fees,settledQty,settledCash}));
      if(!portfolio)add('warning','Investment trades',ref,'Trade references a portfolio that does not exist.','Existing investment portfolio',t.portfolioId||'Missing');
      if(!validDate(t.tradeDate))add('warning','Investment trades',ref,'Trade execution date is missing or invalid.','YYYY-MM-DD',t.tradeDate||'Missing');
      if(t.expectedSettlementDate&&!validDate(t.expectedSettlementDate))add('warning','Investment trades',ref,'Expected settlement date is invalid.','YYYY-MM-DD',t.expectedSettlementDate);
      if(!['Pending','Executed - Unsettled','Partially Settled','Fully Settled','Cancelled'].includes(t.status||''))add('warning','Investment trades',ref,'Trade settlement status is missing or unsupported.','Pending / Executed - Unsettled / Partially Settled / Fully Settled / Cancelled',t.status||'Missing');
      if(settledQty>qty+0.000001)add('critical','Investment trades',ref,'Settled shares exceed the trade quantity.',qty,settledQty);
      if(settledCash>Math.max(0,expected)+0.02)add('critical','Investment trades',ref,'Settled cash exceeds gross consideration adjusted for fees.',Math.max(0,expected),settledCash);
      if(t.side==='Sell'&&fees>gross+0.02)add('critical','Investment trades',ref,'Sale charges exceed gross sale consideration.',gross,fees);
      if(settledQty>=qty-0.000001&&qty>0&&settledCash<expected-0.02)add('warning','Investment settlement',ref,'Shares are fully settled but sale/purchase cash remains outstanding.',expected,settledCash);
      if(settledCash>=expected-0.02&&expected>0&&settledQty<qty-0.000001)add('warning','Investment settlement',ref,'Cash is fully settled but shares remain outstanding.',qty,settledQty);
      if(t.status==='Pending'&&(settledQty>0||settledCash>0))add('warning','Investment settlement',ref,'A pending trade already contains settlement amounts. Confirm execution status.',0,JSON.stringify({settledQty,settledCash}));
      if(t.status==='Fully Settled'&&(settledQty<qty-0.000001||settledCash<expected-0.02))add('warning','Investment settlement',ref,'Trade is labelled fully settled but shares or cash remain outstanding.',JSON.stringify({shares:qty,cash:expected}),JSON.stringify({shares:settledQty,cash:settledCash}));
      if(t.status==='Cancelled'&&(settledQty>0||settledCash>0))add('warning','Investment settlement',ref,'Cancelled trade contains settlement amounts; verify broker reversal or correction.',0,JSON.stringify({settledQty,settledCash}));
      const settlements=arr(t.settlements);
      if(settlements.length){
        const settlementQty=round(settlements.reduce((sum,x)=>sum+num(x.quantity),0));
        const settlementCash=round(settlements.reduce((sum,x)=>sum+num(x.cash),0));
        if(!near(settlementQty,settledQty))add('warning','Investment settlement',ref,'Settlement history share total differs from the trade settled-share total.',settledQty,settlementQty);
        if(!near(settlementCash,settledCash))add('warning','Investment settlement',ref,'Settlement history cash total differs from the trade settled-cash total.',settledCash,settlementCash);
      }
      const source=t.sourceSettlement||{};
      if(num(source.reportedSettledQty)>0||num(source.reportedSettledCash)>0){
        if(!near(num(source.reportedSettledQty),settledQty)||!near(num(source.reportedSettledCash),settledCash)){
          add('warning','Investment settlement',ref,'Broker statement reports settlement amounts that have not yet been posted to the trade ledger. Verify before updating settlement.',JSON.stringify({shares:source.reportedSettledQty||0,cash:source.reportedSettledCash||0}),JSON.stringify({shares:settledQty,cash:settledCash}));
        }
      }
      const reference=String(t.reference||t.sourceTxId||'').trim().toLowerCase();
      if(reference){const rows=tradeReferences.get(reference)||[];rows.push(t);tradeReferences.set(reference,rows);}
    });
    for(const [reference,rows] of tradeReferences)if(rows.length>1)add('warning','Investment trades',reference,'Repeated broker trade reference. Verify whether these are separate executions or duplicate imports.','One trade per unique broker reference',rows.length+' trade records');
    const coconut=db.business&&db.business.coconut||{};
    const coconutSales=arr(coconut.sales),customerTotals=new Map(),palmCustomerTotals=new Map();
    let coconutCashSales=0,coconutCreditSales=0,coconutUnclassifiedSales=0,coconutReceipts=0,coconutReceivables=0;
    coconutSales.forEach((s,i)=>{
      const customer=String(s.customer||'Unnamed customer').trim(),total=num(s.total),paid=s.paid!==undefined&&s.paid!==null&&s.paid!==''?num(s.paid):(s.balance!==undefined&&s.balance!==null&&s.balance!==''?Math.max(0,total-num(s.balance)):0),balance=s.balance!==undefined&&s.balance!==null&&s.balance!==''?num(s.balance):Math.max(0,total-paid);
      const ref=customer+' / '+(s.date||'Sale '+(i+1));
      if(isCumulativeBalanceSummary(s)){cumulativeBalanceRows++;add('critical','Coconut ledger',ref,'This record reads like a cumulative customer-balance summary, not a new sale. Verify it before using the customer receivable total.','A dated sale event with its own sale amount',total);}
      if(total<0||paid<0||balance<0)add('critical','Coconut ledger',ref,'Sale, payment or balance is negative.','Non-negative values',JSON.stringify({total,paid,balance}));
      if(paid>total+0.02)add('critical','Coconut ledger',ref,'Customer payments exceed the sale value.',total,paid);
      if(!near(balance,Math.max(0,total-paid)))add('warning','Coconut ledger',ref,'Sale balance differs from sale total less payments.',round(Math.max(0,total-paid)),round(balance));
      const saleType=String(s.saleType||s.paymentTerms||s.saleMode||'').toLowerCase().replace(/[^a-z]/g,'');
      const explicitCash=['cash','cashsale','paidoncash','immediatepayment'].includes(saleType);
      const explicitCredit=['credit','creditsale','oncredit','account','deferredpayment'].includes(saleType);
      if(explicitCash)coconutCashSales=round(coconutCashSales+total);
      else if(explicitCredit)coconutCreditSales=round(coconutCreditSales+total);
      else coconutUnclassifiedSales=round(coconutUnclassifiedSales+total);
      coconutReceipts=round(coconutReceipts+paid);coconutReceivables=round(coconutReceivables+balance);
      const old=customerTotals.get(customer)||{sales:0,paid:0,balance:0,unreconciled:false};
      old.sales=round(old.sales+total);old.paid=round(old.paid+paid);old.balance=round(old.balance+balance);old.unreconciled=old.unreconciled||paid>total+0.02||balance< -0.02||!near(balance,Math.max(0,total-paid));customerTotals.set(customer,old);
      if(!validDate(s.date))add('warning','Coconut ledger',ref,'Sale date missing or invalid.','YYYY-MM-DD',s.date||'Missing');
    });
    if(arr(coconut.purchases).length)add('warning','Coconut farm','Coconut purchases','Coconut stock is recorded as own-farm produce. Review purchase rows; this check does not delete them.','Harvest records, not purchased stock',arr(coconut.purchases).length+' purchase rows');
    const palm=db.business&&db.business.palm||{};
    let palmSalesIssues=0,palmStockAlerts=0,coconutHarvestAlerts=0;
    arr(palm.sales).forEach((sale,i)=>{
      const customer=String(sale.customer||sale.buyer||'Unnamed customer').trim(),total=num(sale.total??sale.amount);
      const paid=sale.paid!==undefined&&sale.paid!==null&&sale.paid!==''?num(sale.paid):(sale.balance!==undefined&&sale.balance!==null&&sale.balance!==''?Math.max(0,total-num(sale.balance)):0);
      const balance=sale.balance!==undefined&&sale.balance!==null&&sale.balance!==''?num(sale.balance):Math.max(0,total-paid);
      const ref=customer+' / '+(sale.date||'Sale '+(i+1));
      if(isCumulativeBalanceSummary(sale)){cumulativeBalanceRows++;palmSalesIssues++;add('critical','Palm oil ledger',ref,'This record reads like a cumulative customer-balance summary, not a new sale. Verify it before using the receivable total.','A dated sale event with its own sale amount',total);}
      if(total<0||paid<0||balance<0){palmSalesIssues++;add('critical','Palm oil ledger',ref,'Sale, payment or balance is negative.','Non-negative values',JSON.stringify({total,paid,balance}));}
      if(paid>total+0.02){palmSalesIssues++;add('critical','Palm oil ledger',ref,'Customer payments exceed the sale value.',total,paid);}
      if(!near(balance,Math.max(0,total-paid))){palmSalesIssues++;add('warning','Palm oil ledger',ref,'Sale balance differs from sale total less payments.',round(Math.max(0,total-paid)),round(balance));}
      if(!validDate(sale.date)){palmSalesIssues++;add('warning','Palm oil ledger',ref,'Sale date missing or invalid.','YYYY-MM-DD',sale.date||'Missing');}
      const oldPalm=palmCustomerTotals.get(customer)||{sales:0,paid:0,balance:0,unreconciled:false};
      oldPalm.sales=round(oldPalm.sales+total);oldPalm.paid=round(oldPalm.paid+paid);oldPalm.balance=round(oldPalm.balance+balance);oldPalm.unreconciled=oldPalm.unreconciled||paid>total+0.02||balance< -0.02||!near(balance,Math.max(0,total-paid));palmCustomerTotals.set(customer,oldPalm);
      const history=arr(sale.paymentHistory);
      if(history.length&&!near(paid,history.reduce((n,p)=>n+num(p.amount),0))){palmSalesIssues++;add('warning','Palm oil ledger',ref,'Payment history differs from the paid total. Compare receipts before changing either value.',paid,round(history.reduce((n,p)=>n+num(p.amount),0)));}
    });
    const purchases=arr(palm.purchases),production=arr(palm.production),palmSales=arr(palm.sales);
    const basketsBought=round(purchases.reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
    const basketsProcessed=round(production.reduce((n,x)=>n+Math.max(0,num(x.baskets)),0));
    const edibleMade=round(production.reduce((n,x)=>n+Math.max(0,num(x.edible)),0));
    const nonEdibleMade=round(production.reduce((n,x)=>n+Math.max(0,num(x.nonEdible)),0));
    const litresMade=round(production.reduce((n,x)=>n+Math.max(0,num(x.litres)),0));
    const classifiedMade=edibleMade+nonEdibleMade;
    const edibleSold=round(palmSales.filter(x=>/edible/i.test(String(x.product||''))&&!/non.?edible/i.test(String(x.product||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
    const nonEdibleSold=round(palmSales.filter(x=>/non.?edible/i.test(String(x.product||''))).reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
    const totalSold=round(palmSales.reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
    if(basketsBought>0&&basketsProcessed>basketsBought+0.001){palmStockAlerts++;add('critical','Palm oil stock','Raw fruit baskets','Recorded processing exceeds recorded purchases. Check opening stock, omitted purchases and batch allocations.',basketsBought,basketsProcessed);}
    if(classifiedMade>0&&litresMade>0&&classifiedMade>litresMade+0.001){palmStockAlerts++;add('warning','Palm oil production','Production batches','Edible plus non-edible output exceeds the batch total. Check the units and production fields.',litresMade,classifiedMade);}
    if(edibleMade>0&&edibleSold>edibleMade+0.001){palmStockAlerts++;add('critical','Palm oil stock','Edible oil','Recorded edible-oil sales exceed recorded edible production. Check opening stock and missing batches.',edibleMade,edibleSold);}
    if(nonEdibleMade>0&&nonEdibleSold>nonEdibleMade+0.001){palmStockAlerts++;add('critical','Palm oil stock','Non-edible oil','Recorded non-edible-oil sales exceed recorded non-edible production. Check opening stock and missing batches.',nonEdibleMade,nonEdibleSold);}
    if(litresMade>0&&totalSold>litresMade+0.001&&classifiedMade===0){palmStockAlerts++;add('critical','Palm oil stock','Oil gallons','Recorded oil sales exceed recorded production. Check opening stock and missing batches.',litresMade,totalSold);}
    const coconutHarvests=arr(coconut.harvests),coconutHarvested=round(coconutHarvests.reduce((n,x)=>n+Math.max(0,num(x.quantity)-num(x.spoiled)),0));
    const coconutSold=round(coconutSales.reduce((n,x)=>n+Math.max(0,num(x.quantity)),0));
    if(coconutHarvests.length&&coconutSold>coconutHarvested+0.001){coconutHarvestAlerts++;add('warning','Coconut farm stock','Recorded harvest vs sales','Recorded sales exceed harvest quantities recorded in this app. Opening stock or missing harvest entries may explain the difference; verify before changing stock.',coconutHarvested,coconutSold);}
    const coconutCustomerBalances=[...customerTotals.entries()].map(([customer,v])=>({customer,...v,confirmed:!v.unreconciled,reportedBalance:v.balance,balance:v.unreconciled?null:v.balance})).filter(x=>x.reportedBalance>0.009||x.unreconciled).sort((a,b)=>b.reportedBalance-a.reportedBalance);
    const palmCustomerBalances=[...palmCustomerTotals.entries()].map(([customer,v])=>({customer,...v,confirmed:!v.unreconciled,reportedBalance:v.balance,balance:v.unreconciled?null:v.balance})).filter(x=>x.reportedBalance>0.009||x.unreconciled).sort((a,b)=>b.reportedBalance-a.reportedBalance);
    const walletInvestmentLinks=[];
    transactions.forEach(t=>{
      const linked=investmentTxs.find(it=>['Deposit','Withdrawal'].includes(String(it.kind||''))&&matchesInvestmentWallet(it,t,1));
      if(linked)walletInvestmentLinks.push({walletTransactionId:t.id||'',investmentTransactionId:linked.id||'',date:t.date,amount:round(t.amount),note:'Candidate link only: verify the account and source statement before consolidated reporting.'});
    });
    const momoReports=arr(db.recon&&db.recon.statementReports);
    momoReports.forEach(report=>{
      if(Math.abs(num(report.difference))>0.02)add('critical','MoMo statement balance',report.accountId+' / '+report.from+' to '+report.to,'Statement closing balance does not match opening balance plus credits less debits.',round(report.closing),round(report.expectedClosing));
      if(num(report.unclassifiedCount)>0)add('warning','MoMo statement review',report.accountId+' / '+report.from,'Statement contains unclassified transactions.',0,report.unclassifiedCount);
      if(num(report.duplicateStatementIds&&report.duplicateStatementIds.length)>0)add('critical','MoMo statement review',report.accountId+' / '+report.from,'Statement contains duplicate F_ID/TxID references.',0,report.duplicateStatementIds.length);
    });
    const severityCounts={critical:0,warning:0,info:0};findings.forEach(f=>severityCounts[f.severity]++);
    return {generatedAt:new Date().toISOString(),readOnly:true,summary:{total:findings.length,...severityCounts,investmentMatchCandidates:investmentMatches.length,walletInvestmentLinks:walletInvestmentLinks.length,coconutCashSales,coconutCreditSales,coconutUnclassifiedSales,coconutReceipts,coconutReceivables,cumulativeBalanceRows,palmSalesIssues,palmStockAlerts,coconutHarvestAlerts},findings,investmentMatches,walletInvestmentLinks,coconutCustomerBalances,palmCustomerBalances,investmentDiscrepancies,palmStock:{basketsBought,basketsProcessed,edibleMade,nonEdibleMade,litresMade,edibleSold,nonEdibleSold,totalSold},coconutStock:{harvested:coconutHarvested,sold:coconutSold},investmentTradeCalculations,disclaimer:'Deterministic review only. No records were changed, reclassified, deleted or approved. Candidate matches require human confirmation. This report is not an audited financial statement.'};
  }
  function escapeHtml(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function render(report){
    const out=document.getElementById('pfIntegrityResults');if(!out)return;
    const money=v=>'GH₵ '+num(v).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2});
    const counts=report.summary;
    const findings=report.findings.length?report.findings.map(f=>'<div class="notice small '+(f.severity==='critical'?'negative':'')+'"><b>'+escapeHtml(f.severity.toUpperCase())+' · '+escapeHtml(f.area)+'</b><br>'+escapeHtml(f.reference)+' — '+escapeHtml(f.message)+(f.expected?'<br>Expected: '+escapeHtml(f.expected):'')+(f.recorded?'<br>Recorded: '+escapeHtml(f.recorded):'')+'</div>').join(''):'<div class="notice positive">No issues detected in the records examined. This does not prove source completeness.</div>';
    const customerRows=rows=>rows.map(x=>'<div class="histrow"><span>'+escapeHtml(x.customer)+(x.confirmed===false?' <span class="pill warn">Review required</span>':'')+'</span><b>'+(x.confirmed===false?'Not confirmed':money(x.balance))+'</b></div>').join('')||'<p class="small muted">No outstanding balances found.</p>';const customers=customerRows(report.coconutCustomerBalances),palmCustomers=customerRows(report.palmCustomerBalances||[]);
    out.innerHTML='<div class="grid stats">'+stat('Critical findings',counts.critical,'Require review','!')+stat('Warnings',counts.warning,'Require verification','?')+stat('Palm stock alerts',counts.palmStockAlerts||0,'Require stock review','!')+stat('Palm sale issues',counts.palmSalesIssues||0,'Require reconciliation','?')+stat('Coconut harvest alerts',counts.coconutHarvestAlerts||0,'Check opening stock / harvests','!')+stat('Coconut receivables',money(counts.coconutReceivables),'Recorded balances; see confirmations','₵')+stat('Coconut cash sales',money(counts.coconutCashSales),'Explicitly classified cash sales','₵')+'</div>'
      +'<p class="small muted">Investment match candidates: '+counts.investmentMatchCandidates+' · Linked wallet/investment entries: '+counts.walletInvestmentLinks+' · Cumulative customer balance summaries flagged: '+(counts.cumulativeBalanceRows||0)+'</p>'
      +'<h4>Outstanding palm-oil customer balances</h4>'+palmCustomers+'<h4>Outstanding coconut customer balances</h4>'+customers+'<h4>Integrity findings ('+counts.total+')</h4>'+findings
      +'<button class="btn" id="pfIntegrityExport">Export integrity report (JSON)</button>';
    document.getElementById('pfIntegrityExport')?.addEventListener('click',()=>{const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='pocket-finance-integrity-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);});
  }
  root.calculatePocketFinanceIntegrity=calculate;
  if(typeof module!=='undefined'&&module.exports)module.exports={calculate,validDate};
})(typeof window!=='undefined'?window:globalThis);
