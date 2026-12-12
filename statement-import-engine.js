/* Source-specific statement rules shared by MoMo and IC Wealth imports. */
(function(root){
  'use strict';
  const round=n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100;
  function classifyMomo(sourceType,direction,description,counterparty){
    const text=[sourceType,description,counterparty].filter(Boolean).join(' ').toLowerCase();
    if(/blue\s*penguin/i.test(text))return 'Other';
    if(/data[ -]?(?:bundle|package|plan)|internet bundle|mtn.{0,20}(?:bundle|data)|(?:bundle|data).{0,20}mtn|broadband bundle/i.test(text))return 'Data bundles';
    if(/airtime|mtnonlineairtimevendor|airtimevendor|top[ -]?up/i.test(text))return 'Airtime';
    if(/tradelive/i.test(text))return 'Internal Transfer';
    if(/debt_repayment/i.test(sourceType))return 'Debt repayment';
    if(/cash_in/i.test(sourceType))return 'Cash deposit';
    if(/cash_out/i.test(sourceType))return 'Cash withdrawal';
    if(/ic liquidity|tradelive|liquidity fund|investment contribution|investment withdrawal/i.test(text))return 'Savings / investments';
    if(/qwikloan|loan repayment|debt_repayment|repay(?:ment)?/i.test(text))return direction==='in'?'Loan repayment received':'Debt repayment';
    return 'Unclassified — review';
  }
  // MTN's extracted rows place the recipient number and account before the F_ID.
  // Prefer the 11-digit value immediately following the 8–9 digit recipient account;
  // only use the final 11-digit token as a conservative fallback.
  function extractMomoFid(rowTail){
    const text=String(rowTail||'').replace(/\s+/g,' ').trim();
    const structured=[...text.matchAll(/\b\d{8,9}\s+(\d{11})\b/g)];
    if(structured.length)return structured[structured.length-1][1];
    const ids=[...text.matchAll(/\b(\d{11})\b/g)];
    return ids.length?ids[ids.length-1][1]:'';
  }
  function findUnique(rows,predicate){const matches=(rows||[]).filter(predicate);return matches.length===1?matches[0]:null;}
  function investmentDirection(kind){return kind==='Deposit'?'Expense':kind==='Withdrawal'?'Income':null;}
  function matchesWallet(inv,wallet,portfolios){
    const expected=investmentDirection(inv.kind);
    if(!expected||wallet.type!==expected||wallet.investmentTransactionId||inv.walletTransactionId)return false;
    if(round(wallet.amount)!==round(inv.amount)||String(wallet.date||'')!==String(inv.date||''))return false;
    const context=[wallet.description,wallet.notes,wallet.sourceCounterparty].join(' ').toLowerCase();
    return /ic wealth|ic liquidity|liquidity fund|tradelive/i.test(context);
  }
  function findMatchingWalletMovement(inv,walletRows,portfolios){return findUnique(walletRows,w=>matchesWallet(inv,w,portfolios));}
  function findMatchingInvestmentMovement(wallet,investmentRows,portfolios){
    const expected=wallet.type==='Expense'?'Deposit':wallet.type==='Income'?'Withdrawal':null;
    if(!expected||wallet.investmentTransactionId)return null;
    const context=[wallet.description,wallet.notes,wallet.sourceCounterparty].join(' ').toLowerCase();
    if(!/ic wealth|ic liquidity|liquidity fund|tradelive/i.test(context))return null;
    return findUnique(investmentRows,inv=>{
      if(inv.kind!==expected||inv.walletTransactionId||round(inv.amount)!==round(wallet.amount)||String(inv.date||'')!==String(wallet.date||''))return false;
      const p=(portfolios||[]).find(x=>x.id===inv.portfolioId);
      return /ic wealth|ic liquidity|liquidity fund|tradelive/i.test([p&&p.name,p&&p.provider].join(' '));
    });
  }

  // Rebuild PDF text as rows using the text item's actual page coordinates.
  // Joining every PDF.js item with a space destroys table boundaries and merges
  // holdings/transactions into unrelated text. Keep columns and row boundaries.
  function reconstructPdfText(items, options={}){
    const tolerance=Number(options.rowTolerance)||2.5;
    const rows=[];
    (Array.isArray(items)?items:[]).forEach((item,index)=>{
      const value=String(item&&item.str||'').replace(/\\s+/g,' ').trim();
      if(!value)return;
      const transform=Array.isArray(item.transform)?item.transform:[];
      const x=Number(transform[4]||0),y=Number(transform[5]||0);
      let row=rows.find(r=>Math.abs(r.y-y)<=tolerance);
      if(!row){row={y,items:[]};rows.push(row);}
      row.items.push({x,y,text:value,index,width:Number(item.width||0),hasEOL:!!item.hasEOL});
    });
    rows.sort((a,b)=>b.y-a.y);
    return rows.map(row=>{
      row.items.sort((a,b)=>a.x-b.x||a.index-b.index);
      let previous=null,out='';
      row.items.forEach(item=>{
        if(previous){
          const gap=item.x-(previous.x+previous.width);
          // A wide gap is a column boundary; a narrow gap is ordinary word spacing.
          out+=(gap>22?' | ':gap>3?' ':'');
        }
        out+=item.text;
        previous=item;
      });
      return out.trim();
    }).filter(Boolean).join('\\n');
  }
  root.PocketFinanceStatementEngine={classifyMomo,extractMomoFid,findMatchingWalletMovement,findMatchingInvestmentMovement,reconstructPdfText};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.PocketFinanceStatementEngine;
})(typeof window!=='undefined'?window:globalThis);
