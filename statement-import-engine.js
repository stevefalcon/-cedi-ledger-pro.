/* Source-specific statement rules shared by MoMo and IC Wealth imports. */
(function(root){
  'use strict';
  const round=n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100;
  function momoMovementIdentity(sourceAccount,transactionId){return [String(sourceAccount||'').trim(),String(transactionId||'').trim()].join('|');}
  function momoBalanceAccountNumber(ownerNumber,fromNumber,fromAccount,toNumber,toAccount){
    const owner=String(ownerNumber||'').trim(),from=String(fromNumber||'').trim(),to=String(toNumber||'').trim();
    if(owner&&from===owner)return String(fromAccount||'').trim();
    if(owner&&to===owner)return String(toAccount||fromAccount||'').trim();
    return String(fromAccount||toAccount||'').trim();
  }
  function classifyMomo(sourceType,direction,description,counterparty){
    const text=[sourceType,description,counterparty].filter(Boolean).join(' ').toLowerCase();
    // Purchases of airtime (calling) and data bundles (browsing) are outgoing expenses.
    const momoType=String(sourceType||'').toUpperCase(),isOutgoingPurchase=direction!=='in'&&(/^(?:PAYMENT|CUSTOM_PAYMENT)$/.test(momoType)||(momoType==='DEBIT'&&/airtime|data bundle/i.test(String(counterparty||''))));
    if(isOutgoingPurchase&&/data[ -]?(?:bundle|package|plan)|internet bundle|mtn.{0,24}(?:bundle|data)|(?:bundle|data).{0,24}mtn|broadband bundle|buy data|data purchase/i.test(text))return 'Data bundles';
    if(isOutgoingPurchase&&/airtime|mtnonlineairtimevendor|airtimevendor|buy airtime|airtime purchase|top[ -]?up/i.test(text))return 'Airtime';
    // User-confirmed MTN MoMo counterparty rules. Match the named provider/person
    // from the source description or counterparty, without changing wallet direction.
    const party=String([description,counterparty].filter(Boolean).join(' ')).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    // User-confirmed named counterparties; labels remain inside the MoMo register.
    if(/\b(?:ic liquidity fund|ic liquidity|ics3|ic securities)\b/.test(party))return 'Savings and investment';
    if(/\btradelive\b/.test(party))return 'Savings and investment';
    if(/\bdatabank\b|\bmfund\b/.test(party))return 'Savings and investment';
    if(/\bacces{1,2}\s*pay\b|\bacces{1,2}pay\b/.test(party))return direction==='in'?'Income from (Dividend payment) from savings and investment':'Savings & Investment — review';
    if(/\b(?:ns\s*momo|ns\s*payouts)\b/.test(party))return 'Forex';
    if(/\bblue\s*penguin(?: company)?(?: limited)?\b/.test(party))return 'Forex';
    if(/\bcompany limited mobile money\b/.test(party))return 'Forex';
    if(/\bcustomer mobile money\b/.test(party))return 'Forex';
    if(/\btransflow\b/.test(party)||/\btransaction due mobile money\b/.test(party))return 'Forex';
    if(/\bvpos\b/.test(party))return 'Forex';
    if(/\bnancy nyanewah\b|\bnancy nyamewah\b/.test(party))return 'Nancy Nyanewah';
    if(/\bpriscilla asase\b|\bpriscilla asare\b/.test(party))return 'Priscilla Asase';
    if(/\b(?:mojo\s*pay|mojopay|motor\s*pay|motorpay)\b/.test(party))return 'Data bundles';
    if(/\bcash\s*out\b/.test(party))return 'Withdrawal cash';
        if(/debt_repayment/i.test(sourceType))return direction==='in'?'Loan repayment received':'Debt repayment';
    if(/cash_in/i.test(sourceType))return 'Cash deposit';
    if(/cash_out/i.test(sourceType))return 'Withdrawal cash';
    // MTN MoMo is a standalone wallet register. Savings and investment
    // activity must be entered in their own modules, not inferred from a
    // wallet counterparty or memo. Only genuine loans/repayments are linked.
    if(/loan|qwikloan|bosea|adepa|apsnm|onewallet|repay(?:ment)?/i.test(text)){
      if(direction==='in'&&/repay(?:ment)?|repaid|paid back|settlement/i.test(text))return 'Loan repayment received';
      if(direction==='in')return 'Loan received';
      if(/loan given|lent to|disburs(?:e|ed|ement)|advance to/i.test(text))return 'Loan receivable';
      return 'Debt repayment';
    }
    // For all other genuine counterparties, use the sender's name on incoming
    // movements and the recipient's name on outgoing movements. `counterparty`
    // is populated from the statement's FROM NAME / TO NAME fields (or a mapped
    // account identity), so this preserves identity without inventing purpose.
    // Never promote wallet-holder text, generic rail labels or parser placeholders
    // into a person's name; those remain reviewable rather than being mislabelled.
    const namedParty=String(counterparty||'').replace(/\s+/g,' ').trim();
    const partyKey=namedParty.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const nonParty=/^(?:internal(?:\s+[a-z]+)?|[a-z]+ payment|saah|or|sj|yourrequested|transferpayment|giftfromdk|gift from dk|unknown(?: sender| recipient)?|mobile money(?: payment)?|cash out|transflow|mojopay|ns momo|nsmomo|vpos|cisng sp|accesspay|access pay)$/i;
    if(namedParty&&namedParty.length>1&&!nonParty.test(partyKey)&&!/^\d+$/.test(namedParty))return namedParty;
    // No reliable sender/recipient name was present in the source row.
    if(momoType==='TRANSFER')return direction==='in'?'MoMo transfer received — review':'MoMo transfer sent — review';
    if(/^(?:PAYMENT|CUSTOM_PAYMENT)$/.test(momoType))return 'Merchant / service payment';
    if(momoType==='DEBIT')return 'Other MoMo debit';
    return 'Unclassified — review';
  }
  // MTN's extracted rows place the recipient number and account before the F_ID.
  // Prefer the 11-digit value immediately following the 8–9 digit recipient account;
  // only use the final 11-digit token as a conservative fallback.
  function reconcileMomoBalanceRow(amount,fee,levy,before,after){
    const isIncome=Number(after)>Number(before);
    const actualDelta=Number(after)-Number(before);
    const expectedDelta=isIncome?Number(amount)-Number(fee||0)-Number(levy||0):-(Number(amount)+Number(fee||0)+Number(levy||0));
    return {isIncome,actualDelta,expectedDelta,mismatch:Math.abs(actualDelta-expectedDelta)>0.02};
  }
  function reconcileMomoBalanceSequence(newerBefore,olderAfter){
    const difference=Number(newerBefore)-Number(olderAfter);
    return {difference,mismatch:Math.abs(difference)>0.02};
  }
  function extractMomoFid(rowTail){
    const text=String(rowTail||'').replace(/\s+/g,' ').trim();
    // Prefer an explicitly labelled F_ID when PDF text extraction preserves the
    // column heading; otherwise use the adjacent TO-ACCT / F_ID numeric pair.
    const labelled=[...text.matchAll(/\bF[_\s-]?ID\s*[:|]?\s*(\d{11})\b/gi)];
    if(labelled.length)return labelled[labelled.length-1][1];
    const structured=[...text.matchAll(/\b\d{8,9}\s*(?:\|\s*)?(\d{11})\b/g)];
    // Never promote an arbitrary 11-digit reference/phone number to an F_ID.
    // Without the labelled field or adjacent account/F_ID pair, identity is unknown.
    return structured.length?structured[structured.length-1][1]:'';
  }
  function extractMomoCounterparty(fromField,rowTail,txId,direction,leadingContext,fromAccount,toAccount){
    const clean=value=>String(value||'').replace(/\|/g,' ').replace(/\b\d+\b/g,' ').replace(/\s+/g,' ').trim();
    const tail=String(rowTail||'').trim(),id=String(txId||'');
    const noise=/^(?:internal|mobile money(?: payment)?|transflow|stephen(?:\s*kwabena)?(?:\s*saah)?|kwabena(?:\s*saah)?|saah|or|ref|ova|unknown|sj|gift from dk|powered by mtngh|nationalid--)$/i;
    const isOwner=name=>/^(?:stephen\s*kwabena(?:\s*saah)?|stephenkwabena(?:saah)?|kwabenasaa?h)$/i.test(String(name||'').replace(/\s+/g,''));
    const fromAccountNames={'47941167':'QWIKLOAN-PERSONAL','65077476':'TradeLive','91326085':'The Blue Penguin Company Limited','59461697':'KWABENA JERRY AWUKU','67912231':'JOSHUA BADABO','66642403':'SHADRACK ANNOH KUSI BIO','53288186':'DERRICK SAAH','91836282':'NS PAYOUTS','135459092':'AccessPay','51240438':'NANCY NYAMEWAH','85771948':'PRISCILLA ASARE','72638305':'Fidelity Bosea Loan','93454149':'REBECCA KPELI','69967672':'BEATRICE BASIWA SAAH','69898461':'GIFTY FOSUA'};
    const toAccountNames={'69611345':'JACOB YAW ANDOH-HAGAN','72128710':'AARON BAAH AFFUM','68188803':'JOSEPH ALBERT AYIM','67912231':'JOSHUA BADABO','95421653':'ELIEZER MANYIOBAYATE BINDITIM','87783496':'TransFlow','39011161':'MTN Online Airtime Vendor','95526182':'IC Liquidity Fund','57452770':'NS MOMO','77698654':'MojoPay','68688529':'VPOS','96510781':'CISNG.sp','47941167':'QWIKLOAN-PERSONAL','51240438':'NANCY NYAMEWAH','85771948':'PRISCILLA ASARE','66462911':'SAMUEL NUAMAH','81649663':'HANNAH BINDITIM','65077476':'IC Securities (ICS3)','91326085':'The Blue Penguin Company Limited'};
    const compact=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
    const serviceAliases=[
      [/mtnonlineairtimevendor|airtimevendor/,'MTN Online Airtime Vendor'],
      [/cisngsp/,'CISNG.sp'],
      [/icliquidity(?:sp)?/,'IC Liquidity Fund'],
      [/nsanobilpsp|nsmomo/,'NS MOMO'],
      [/transflow/,'TransFlow'],
      [/mojopay/,'MojoPay'],
      [/vpos(?:sp)?/,'VPOS'],
      [/tradelive/,'TradeLive'],
      [/qwikloanpersonal/,'QWIKLOAN-PERSONAL']
    ];
    const canonicalService=value=>{
      const key=compact(value);
      const match=serviceAliases.find(([pattern])=>pattern.test(key));
      return match?match[1]:'';
    };
    const firstLine=tail.split(/\r?\n/)[0]||'';
    const rawCells=firstLine.split('|').map(cell=>String(cell||'').trim());
    const cells=rawCells.map(clean);
    const idIndex=rawCells.findIndex(cell=>cell===id);
    const idPosition=id?tail.lastIndexOf(id):-1;
    const cleanReference=value=>String(value||'').replace(/\|/g,' ').replace(/\s+/g,' ').trim();
    // Preserve digits in REF/OVA identifiers (e.g. PAYMENT-REF-77821).
    // The name cleaner intentionally strips numeric tokens and must not be used here.
    const afterId=idIndex>=0?rawCells.slice(idIndex+1).map(cleanReference).filter(Boolean):idPosition>=0?tail.slice(idPosition+id.length).split('|').map(cleanReference).filter(Boolean):cells;
    if(direction==='in'){
      const rawFrom=clean(fromField).replace(/\binternal\b/ig,' ').replace(/\s+/g,' ').trim();
      const mapped=fromAccountNames[String(fromAccount||'').trim()];
      if(mapped&&(!rawFrom||isOwner(rawFrom)||rawFrom.split(/\s+/).filter(Boolean).length<2))return mapped;
      if(rawFrom&&!noise.test(rawFrom)&&!isOwner(rawFrom))return rawFrom;
      if(mapped)return mapped;
      const service=canonicalService(firstLine)||afterId.map(canonicalService).find(Boolean);
      if(service)return service;
      const reference=afterId.find(value=>!noise.test(value)&&!/^internal$/i.test(value));
      return reference||'Unknown sender';
    }
    // In a column-aware PDF reconstruction, the TO NAME cell is complete even
    // when MTN wraps it over several physical PDF lines.
    const recipient=clean(rawCells.length>=4?rawCells[1]:'');
    if(recipient&&!noise.test(recipient)&&!isOwner(recipient)){
      return canonicalService(recipient)||recipient;
    }
    const mappedRecipient=toAccountNames[String(toAccount||'').trim()];
    // Provider rails describe the payment route, not the person or statement
    // reference. Let the REF/OVA fallback below identify the actual party.
    const providerRail=/^(?:transflow|mojopay|nsmomo|ns\s*momo|vpos|cisng\.sp|internal|mobile money(?: payment)?)$/i;
    if(mappedRecipient&&!providerRail.test(mappedRecipient))return mappedRecipient;
    // Search all continuation cells before considering REF text. MTN sometimes
    // wraps the airtime vendor and other service labels across physical lines.
    const service=canonicalService(firstLine)||afterId.map(canonicalService).find(Boolean);
    const hasUsefulReference=afterId.some(value=>value&&!noise.test(value)&&!providerRail.test(value)&&!canonicalService(value)&&!/^[\d\s.,-]+$/.test(value));
    if(service&&!hasUsefulReference)return service;
    // Legacy/plain-text rows may not carry the full six-column tail. Preserve
    // wrapped person names from adjacent TO NAME fragments, but never use the
    // transaction memo or wallet-holder name as a counterparty.
    const collect=value=>{
      const out=[];
      String(value||'').split(/\r?\n/).forEach(line=>{
        const cells=line.split('|').map(clean);
        const candidates=cells.length>1?[cells[cells.length-1],cells[0]]:cells;
        candidates.forEach(name=>{
          if(name&&!noise.test(name)&&!isOwner(name)&&name.length>2&&!/^\d+$/.test(name)&&!canonicalService(name)&&!out.some(x=>x.toLowerCase()===name.toLowerCase()))out.push(name);
        });
      });
      return out;
    };
    const wrapped=[...collect(String(leadingContext||'').split(/\r?\n/).slice(-3).join('\n')),...collect(tail.split(/\r?\n/).slice(1,2).join('\n'))];
    const unique=wrapped.filter((name,index)=>wrapped.findIndex(x=>x.toLowerCase()===name.toLowerCase())===index);
    if(unique.length)return unique.slice(0,3).join(' ').trim();
    // The statement's REF/OVA fields are useful counterparty identifiers when
    // the TO NAME column is blank. Never substitute a payment rail (TransFlow,
    // MojoPay, NSMOMO, VPOS, CISNG.sp) for the actual party/reference.
    const channel=/^(?:transflow|mojopay|nsmomo|ns\s*momo|vpos|cisng\.sp|internal|mobile money(?: payment)?)$/i;
    const references=afterId.filter(value=>value&&!noise.test(value)&&!/^internal$/i.test(value)&&!/^[\d\s.,-]+$/.test(value));
    const meaningful=references.find(value=>!channel.test(value)&&!canonicalService(value));
    if(meaningful)return meaningful;
    // If the only surviving statement reference happens to be a provider label,
    // retain its exact source text rather than returning a fabricated identity.
    if(references.length)return references[0];
    const contextReference=String(leadingContext||'').split(/\r?\n/).map(line=>line.split('|').map(clean)).flat()
      .find(value=>value&&!noise.test(value)&&!isOwner(value)&&!channel.test(value)&&!/^\d+$/.test(value));
    if(contextReference)return contextReference;
    // When the account mapping identifies a provider rail and the statement
    // contains no usable REF/OVA or person name, preserve the mapped rail label.
    if(mappedRecipient)return mappedRecipient;
    return '';
  }
  function findUnique(rows,predicate){const matches=(rows||[]).filter(predicate);return matches.length===1?matches[0]:null;}
  function parseMoneyToken(value){
    const text=String(value||'').trim();
    if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(text))return null;
    const amount=Number(text.replace(/,/g,''));
    return Number.isFinite(amount)?round(amount):null;
  }
  function parseMomoStatementAmount(value){return parseMoneyToken(value);}
  function extractBareNotebookAmount(source, options={}){
    let text=String(source||'');
    if(options.datePattern)text=text.replace(options.datePattern,' ');
    // Remove complete date tokens before looking for money. Removing only the
    // year leaves day/month numbers behind, which can be mistaken for cash.
    text=text
      .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g,' ')
      .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}\b/g,' ')
      .replace(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?\b/gi,' ')
      .replace(/\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/gi,' ')
      .replace(/\b(?:20\d{2}|\d{8,})\b/g,' ')
      .replace(/\b\d+(?:\.\d+)?\s*(?:baskets?|coconuts?|nuts?|gallons?|gals?|litres?|liters?|containers?|shares?|units?|bags?|crates?|trays?|boxes?|pieces?|pcs?\.?|kilograms?|kgs?|tonnes?|tons?|bunches?|loads?|trips?|hours?|days?)\b/gi,' ')
      .replace(/\b(?:qty|quantity|phone|account|ref(?:erence)?|id)\s*[:#-]?\s*\d+[\w-]*/gi,' ');
    const rhs=text.match(/=\s*(?:GH₵|GHS|GH\s*₵?|GHC)?\s*((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.\d{1,2})?)(?![\w.,])/i);
    if(rhs){const n=parseMoneyToken(rhs[1]);if(n!==null&&n>0)return n;}
    const labelled=text.match(/\b(?:total|amount|cost|cash sales?|received|paid|earned|income|expense|spent)\b[^0-9]{0,32}(?:GH₵|GHS|GH\s*₵?|GHC)?\s*((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.\d{1,2})?)(?![\w.,])/i);
    if(labelled){const n=parseMoneyToken(labelled[1]);if(n!==null&&n>0)return n;}
    const matches=[...text.matchAll(/(?:^|[^\w.,])((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.\d{1,2})?)(?![\w.,])/g)];
    if(!matches.length)return 0;
    const amount=parseMoneyToken(matches[matches.length-1][1]);
    return amount!==null&&amount>0?amount:0;
  }
  function parseItemizedNotebookExpenses(source, datePattern){
    const raw=String(source||'');
    // Notebook entries sometimes append a parenthetical running total after the
    // final item (for example: "yam 5 + gave Kobi 150 (155 total)"). Treat
    // that as a reconciliation value, not as part of the final description.
    const summary=raw.match(/\(\s*(?:(?:GH₵|GHS|GH\s*₵?|GHC)\s*)?([\d,]+(?:\.\d{1,2})?)\s+total\s*\)\s*$/i);
    const itemText=summary?raw.slice(0,summary.index).trim():raw;
    if(!itemText.includes('+'))return [];
    const dateRx=datePattern||/(?:20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?)/i;
    const parts=itemText.split(/\s+\+\s+/).map(part=>part.replace(dateRx,' ').replace(/^[\s:;,.—–()-]+|[\s:;,.—–()-]+$/g,'').trim());
    if(parts.length<2)return [];
    const parsed=parts.map(part=>{
      const match=part.match(/^(.*?)\s*(?:(?:GH₵|GHS|GH\s*₵?|GHC)\s*|\s+)([\d,]+(?:\.\d{1,2})?)\s*(?:cedis)?$/i);
      if(!match||!match[1].trim())return null;
      const amount=parseMoneyToken(match[2]);
      return amount!==null&&amount>0?{description:match[1].trim(),amount}:null;
    });
    if(!parsed.every(Boolean))return [];
    if(summary){
      const statedTotal=parseMoneyToken(summary[1]);
      const itemTotal=round(parsed.reduce((sum,item)=>sum+item.amount,0));
      if(statedTotal===null||Math.abs(itemTotal-statedTotal)>0.01)return [];
    }
    return parsed;
  }
  function parsePalmCostBreakdown(source){
    const line=String(source||'');
    const currency=/(?:GH₵|GHS|GH\s*₵?)\s*([\d,]+(?:\.\d{1,2})?)/gi;
    const cedis=/([\d,]+(?:\.\d{1,2})?)\s*(?:cedis|ghc)\b/gi;
    // Prefer a bracketed component breakdown: the amount before it is the
    // aggregate paid total, not an additional production-cost component.
    const bracketed=[...line.matchAll(/\(([^()]*)\)/g)].map(match=>match[1].trim());
    const breakdown=bracketed.find(part=>/\s+\+\s+/.test(part)&&/(?:GH₵|GHS|GH\s*₵?|\bcedis\b|\bghc\b)/i.test(part));
    let componentText=breakdown||line;
    if(!breakdown){
      componentText=componentText
        .replace(/\bpaid\s*(?:GH₵|GHS|GH\s*₵?)?\s*[\d,]+(?:\.\d{1,2})?/gi,' ')
        .replace(/(?:GH₵|GHS|GH\s*₵?)\s*[\d,]+(?:\.\d{1,2})?\s*paid\b/gi,' ');
    }
    const parts=componentText.split(/\s+\+\s+/).map(part=>part.trim()).filter(Boolean);
    if(parts.length<2)return [];
    const parsed=parts.map(part=>{
      const currencyMatches=[...part.matchAll(currency)];
      const cediMatches=[...part.matchAll(cedis)];
      const token=currencyMatches.length?currencyMatches[currencyMatches.length-1][1]:cediMatches.length?cediMatches[cediMatches.length-1][1]:null;
      const amount=token===null?null:parseMoneyToken(token);
      return amount!==null&&amount>0?{part,amount}:null;
    });
    return parsed.every(Boolean)?parsed:[];
  }
  function allocatePalmCostPayments(parts,detectedPaid=0,saysPaid=false){
    const rows=Array.isArray(parts)?parts:[];
    const amounts=rows.map(p=>Math.max(0,Number(p&&p.amount)||0));
    const total=round(amounts.reduce((n,value)=>n+value,0));
    const aggregate=Number(detectedPaid)||0;
    const hasAggregate=aggregate>0;
    const labels=rows.map(p=>{
      const part=String(p&&p.part||'');
      const unpaid=/\b(?:unpaid|payment pending|awaiting payment)\b/i.test(part);
      const paid=/\bpaid\b/i.test(part)&&!unpaid;
      return {unpaid,paid,explicit:unpaid||paid};
    });
    const explicitPaidTotal=round(labels.reduce((n,label,i)=>n+(label.paid?amounts[i]:0),0));
    const unlabelledTotal=round(labels.reduce((n,label,i)=>n+(!label.explicit?amounts[i]:0),0));
    const review=hasAggregate&&(aggregate>total+0.01||aggregate+0.01<explicitPaidTotal||aggregate>explicitPaidTotal+unlabelledTotal+0.01||(aggregate>explicitPaidTotal+0.01&&aggregate<total-0.01));
    let remaining=hasAggregate?Math.max(0,aggregate-explicitPaidTotal):0;
    if(!hasAggregate&&!labels.some(label=>label.explicit)&&saysPaid)remaining=total;
    return rows.map((p,i)=>{
      const amount=amounts[i],label=labels[i];
      let paid=0;
      if(label.paid)paid=amount;
      else if(label.unpaid)paid=0;
      else if(remaining>0){paid=Math.min(amount,remaining);remaining=round(Math.max(0,remaining-paid));}
      const status=paid>=amount&&amount>0?'Paid':paid>0?'Partially Paid':label.unpaid?'Unpaid':'Unspecified';
      return {paid:round(paid),paymentStatus:status,needsReview:review};
    });
  }
  function extractPaidNotebookAmount(source){
    const text=String(source||'');
    const patterns=[
      // Accept both "1,600 paid" and "GH₵ 1,600 paid" notebook formats.
      /\(\s*(?:(?:GH₵|GHS|GH\s*₵?|GHC)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:GH₵|GHS|GH\s*₵?|GHC)?[^)]{0,40}\bpaid\b/gi,
      /(?:^|;|,(?=\s))\s*(?:(?:GH₵|GHS|GH\s*₵?|GHC)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:GH₵|GHS|GH\s*₵?|GHC)?[^,;)]{0,35}\bpaid\b/gi
    ];
    // Prefer explicit paid components inside parentheses. The outer invoice
    // total is context, not another payment; counting both inflates paid totals.
    const componentMatches=[...text.matchAll(patterns[0])].filter(m=>!/\bunpaid\b/i.test(m[0]));
    let matches=componentMatches.length?componentMatches:[...text.matchAll(patterns[1])].filter(m=>!/\bunpaid\b/i.test(m[0]));
    if(!matches.length&&!text.includes('(')){
      const direct=text.match(/^\s*(?:GH₵|GHS|GH\s*₵?|GHC)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)[^,;)]{0,35}\bpaid\b/i);
      if(direct)matches=[direct];
    }
    if(!matches.length)return 0;
    return round(matches.reduce((n,m)=>n+(parseMoneyToken(m[1])??0),0));
  }
  function parseCoconutCashAmount(source){
    const line=String(source||'');
    const currency=[...line.matchAll(/(?:GH₵|GHS|GH\s*₵?|\bGHC\b)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\w.,])/gi)];
    if(currency.length)return parseMoneyToken(currency[currency.length-1][1])??0;
    // Strip complete dates before extracting a bare amount. A date such as
    // 12/11/2026 must never be mistaken for a GH₵ amount.
    const dateFree=line
      .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g,' ')
      .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}\b/g,' ')
      .replace(/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+20\d{2})?\b/gi,' ')
      .replace(/\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+20\d{2}\b/gi,' ')
      .replace(/\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/gi,' ')
      .replace(/\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?\b/g,' ');
    const labelled=dateFree.match(/(?:cash\s+sales?|cash\s+sale|direct\s+cash|cash\s+received)[^\d]{0,30}([\d,]+(?:\.\d{1,2})?)/i);
    if(labelled)return parseMoneyToken(labelled[1])??0;
    return extractBareNotebookAmount(dateFree);
  }
  function isCoconutRepayment(source, inCreditSection=false){
    const text=String(source||'').toLowerCase();
    const explicitRepayment=/\b(?:repaid|repayment|payment received|received payment|paid towards? (?:the )?(?:debt|balance|credit|outstanding|amount owed)|settled (?:the )?(?:debt|balance|account))\b/i.test(text)||/\bpaid\b[^.]{0,50}\b(?:debt|balance|outstanding|owing|owed)\b/i.test(text);
    if(explicitRepayment)return true;
    // "Paid" on a purchase or cash sale is not a customer-debt repayment.
    if(/\b(?:payment pending|awaiting payment|not yet paid|unpaid|payment for|paid for|purchase payment|deposit for|bought|buys|purchased|purchase|sold|sale|cash sales?|direct cash)\b/i.test(text))return false;
    return !!inCreditSection&&/\b(?:paid|payment)\b/i.test(text);
  }
  // Extract customer/supplier names from common notebook wording, including
  // records that do not use honorifics (for example, "Ama Mensah owes GH₵50").
  // Only use the generic leading-name rule in business ledgers so ordinary
  // personal descriptions are never mistaken for counterparties.
  function extractNamedCounterparty(source, section=''){
    const line=String(source||'').trim();
    const titled=line.match(/\b(?:Maa|Maame|Sis|Mr\.?|Mrs\.?|Madam|Kansa|Sofo|Bra|Uncle|Auntie|Efo|Yaw)\s+[A-Z][\p{L}.'’-]*(?:\s+[A-Z][\p{L}.'’-]*)?/u);
    if(titled)return titled[0].trim();
    if(!['coconut','palm'].includes(String(section||'').toLowerCase()))return '';
    const clean=line
      .replace(/\b20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}\b/g,' ')
      .replace(/\b\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}\b/g,' ')
      .replace(/^[\s#*•-]+/,'');
    const labelPrefix=clean.match(/\b(?:customer|supplier|from|to)\s*[:=-]\s*/i);
    if(labelPrefix){
      const labelRest=clean.slice(labelPrefix.index+labelPrefix[0].length);
      const labelled=labelRest.match(/^([\p{Lu}][\p{L}.'’-]*(?:\s+[\p{Lu}][\p{L}.'’-]*){0,2})(?=\s+(?:owes?|paid|pays|payment|received|repaid|bought|buys|purchased|sold|took|returned|borrowed|loaned|lent|advanced|deposited|sent|collected)\b|$)/u);
      if(labelled)return labelled[1].trim();
    }
    const leading=clean.match(/^([\p{Lu}][\p{L}.'’-]*(?:\s+[\p{Lu}][\p{L}.'’-]*){0,2})\s+(?=(?:owes?|paid|pays|payment|received|repaid|bought|buys|purchased|sold|took|returned|borrowed|loaned|lent|advanced|deposited|sent|collected)\b)/iu);
    return leading?leading[1].trim():'';
  }
  function reconcileICWealthHolding(quantity,marketPrice,marketValue){
    const calculatedValue=round(Number(quantity||0)*Number(marketPrice||0));
    const statedValue=round(Number(marketValue||0));
    const difference=round(statedValue-calculatedValue);
    return {calculatedValue,statedValue,difference,mismatch:Math.abs(difference)>0.05};
  }

  function reconcileInvestmentTradeSettlement(quantity,expectedCash,sourceText,reportedCash){
    const text=String(sourceText||'').toLowerCase();
    const cash=Number(reportedCash||0),expected=Number(expectedCash||0),qty=Number(quantity||0);
    const cashConfirmed=cash>0&&/(?:\bcash\s+(?:credited|debited|settled)\b|\b(?:credited|debited|settled)\s+(?:cash|funds|proceeds)\b|\bnet\s+(?:proceeds|cash)\b.{0,30}\b(?:credited|debited|settled)\b)/i.test(text);
    const sharesConfirmed=/(?:\b(?:shares?|units?|quantity)\b.{0,40}\b(?:credited|debited|settled|received|delivered)\b|\b(?:credited|debited|settled|received|delivered)\b.{0,40}\b(?:shares?|units?)\b)/i.test(text);
    const settledQty=sharesConfirmed&&qty>0?qty:0;
    const settledCash=cashConfirmed?cash:0;
    const fullShares=settledQty>=qty-0.000001&&qty>0;
    const fullCash=cashConfirmed&&Math.abs(cash-expected)<=0.02;
    const status=fullShares&&fullCash?'Fully Settled':(settledQty>0||settledCash>0)?'Partially Settled':'Executed - Unsettled';
    return {status,settledQty,settledCash,cashConfirmed,sharesConfirmed,needsReview:cashConfirmed&&Math.abs(cash-expected)>0.02};
  }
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
  // Rebuild selectable PDF text by physical rows. MTN statements need an
  // additional column-aware pass because person names often wrap above and
  // below the dated transaction row in the TO NAME / FROM NAME cells.
  function reconstructPdfText(items, options={}){
    const tolerance=Number(options.rowTolerance)||2.5;
    const rows=[];
    (Array.isArray(items)?items:[]).forEach((item,index)=>{
      const value=String(item&&item.str||'').replace(/\s+/g,' ').trim();
      if(!value)return;
      const transform=Array.isArray(item.transform)?item.transform:[];
      const x=Number(transform[4]||0),y=Number(transform[5]||0);
      let row=null,bestDistance=Infinity;
      for(const candidate of rows){
        const distance=Math.abs(candidate.y-y);
        if(distance<=tolerance&&distance<bestDistance){row=candidate;bestDistance=distance;}
      }
      if(!row){row={y,items:[]};rows.push(row);}
      row.items.push({x,y,text:value,index,width:Number(item.width||0),hasEOL:!!item.hasEOL});
    });
    rows.sort((a,b)=>b.y-a.y);
    const genericLine=row=>{
      row.items.sort((a,b)=>a.x-b.x||a.index-b.index);
      let previous=null,out='';
      row.items.forEach(item=>{
        if(previous){
          const gap=item.x-(previous.x+previous.width);
          out+=(gap>22?' | ':gap>3?' ':'');
        }
        out+=item.text;
        previous=item;
      });
      return out.trim();
    };
    const headerRow=rows.find(row=>row.items.some(item=>/TRANSACTION\s+DATE/i.test(item.text))&&row.items.some(item=>/FROM\s+ACCT/i.test(item.text)));
    if(!headerRow)return rows.map(genericLine).filter(Boolean).join('\n');
    const headerLabels=[
      ['TRANSACTION DATE',/TRANSACTION\s+DATE/i],['FROM ACCT',/FROM\s+ACCT/i],
      ['FROM NAME',/FROM\s+NAME/i],['FROM NO.',/FROM\s+NO\.?/i],
      ['TRANS. TYPE',/TRANS\.?\s+TYPE/i],['AMOUNT',/^AMOUNT$/i],['FEES',/^FEES$/i],
      ['E-LEVY',/E[- ]LEVY/i],['BAL BEFORE',/BAL\s+BEFORE/i],['BAL AFTER',/BAL\s+AFTER/i],
      ['TO NO.',/TO\s+NO\.?/i],['TO NAME',/TO\s+NAME/i],['TO ACCT',/TO\s+ACCT/i],
      ['F_ID',/^F[_ ]?ID$/i],['REF',/^REF$/i],['OVA',/^OVA$/i]
    ];
    const columns=headerLabels.map(([label,pattern])=>{
      const item=headerRow.items.find(entry=>pattern.test(entry.text));
      return item?{label,x:item.x,width:item.width}:null;
    }).filter(Boolean).sort((a,b)=>a.x-b.x);
    const hasRequired=['TRANSACTION DATE','FROM ACCT','FROM NAME','TRANS. TYPE','TO NAME','F_ID'].every(label=>columns.some(column=>column.label===label));
    if(!hasRequired||columns.length<14)return rows.map(genericLine).filter(Boolean).join('\n');
    const boundaries=[];
    for(let i=0;i<columns.length-1;i++){
      const left=columns[i],right=columns[i+1],leftEnd=left.x+Math.max(0,left.width||0);
      boundaries.push(right.x>leftEnd?(leftEnd+right.x)/2:(left.x+right.x)/2);
    }
    const columnFor=x=>{let index=0;while(index<boundaries.length&&x>boundaries[index])index++;return Math.min(index,columns.length-1);};
    const rowText=row=>row.items.map(item=>item.text).join(' ');
    const dateRows=rows.filter(row=>/\b\d{1,2}-[A-Za-z]{3}-20\d{2}\b/.test(rowText(row))&&/\b\d{1,2}:\d{2}:\d{2}\b/.test(rowText(row)));
    if(!dateRows.length)return rows.map(genericLine).filter(Boolean).join('\n');
    const continuationTolerance=Number(options.momoContinuationTolerance)||12.5;
    const assigned=new Map(dateRows.map(row=>[row,[]]));
    const nearestDateRow=y=>{
      let best=null,distance=Infinity;
      dateRows.forEach(row=>{const d=Math.abs(row.y-y);if(d<distance){best=row;distance=d;}});
      return distance<=continuationTolerance?best:null;
    };
    rows.forEach(row=>row.items.forEach(item=>{
      const owner=nearestDateRow(item.y);
      if(owner)assigned.get(owner).push(item);
    }));
    const formatted=new Map();
    dateRows.forEach(row=>{
      const cells=Array.from({length:columns.length},()=>[]);
      assigned.get(row).sort((a,b)=>b.y-a.y||a.x-b.x||a.index-b.index).forEach(item=>{
        cells[columnFor(item.x)].push(item.text);
      });
      formatted.set(row,cells.map(cell=>cell.join(' ').replace(/\s+/g,' ').trim()).join(' | '));
    });
    const dateSet=new Set(dateRows);
    return rows.map(row=>{
      if(dateSet.has(row))return formatted.get(row);
      if(nearestDateRow(row.y))return '';
      return genericLine(row);
    }).filter(Boolean).join('\n');
  }
  // Sparse selectable text may be only a footer on an otherwise scanned page.
  function findRepeatedStatementHeaders(rows){
    const normalize=row=>(Array.isArray(row)?row:[]).map(v=>String(v??'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()).filter(Boolean).join('|');
    const headerWords=/\b(date|description|details|narration|debit|credit|withdrawal|deposit|amount|balance|reference|transaction id|txn id|type|value)\b/g;
    let firstHeader='',matches=[];
    (Array.isArray(rows)?rows:[]).forEach((row,index)=>{
      const signature=normalize(row);if(!signature)return;
      const words=signature.replace(/\|/g,' ').match(headerWords)||[];
      if(words.length<2)return;
      if(!firstHeader){firstHeader=signature;return;}
      if(signature===firstHeader)matches.push(index+1);
    });
    return matches;
  }
  function shouldOcrPdfPage(text,items){
    const clean=String(text||'').replace(/\s+/g,' ').trim();
    const count=(Array.isArray(items)?items:[]).filter(x=>String(x&&x.str||'').trim()).length;
    // Evaluate known statement row anchors before generic text-length heuristics:
    // a short but valid selectable transaction row should not trigger unnecessary OCR.
    if(/MOBILE MONEY TRANSACTION HISTORY/i.test(clean)){
      const dates=(clean.match(/\b\d{1,2}-[A-Za-z]{3}-20\d{2}\s+\d{1,2}:\d{2}:\d{2}/g)||[]).length;
      const types=(clean.match(/\b(?:DEBT_REPAYMENT|CUSTOM_PAYMENT|CASH_OUT|CASH_IN|TRANSFER|PAYMENT|DEBIT)\b/g)||[]).length;
      if(!dates||types<Math.max(1,Math.floor(dates*0.6)))return true;
      return false;
    }
    // DataBank tables are especially vulnerable to PDF.js dropping blank cells or
    // splitting a visual row across text items. OCR pages containing a DataBank
    // transaction table unless at least two complete dated rows are visible.
    // MFUND statements often contain only one purchase; OCR is used as a recovery
    // cross-check, while the caller retains selectable text if OCR is poorer.
    if(/DATABANK\s+(?:ASSET MANAGEMENT|BROKERAGE)/i.test(clean)||/MFUND\s*II/i.test(clean)){
      // Long selectable text can still omit the image-backed investment table.
      // MFUND II normally has one purchase row, so require that actual row.
      if(/DATABANK\s+ASSET MANAGEMENT/i.test(clean)||/MFUND\s*II/i.test(clean)){
        const hasMfundPurchase=/\b\d{1,2}(?:-[A-Za-z]{3}-20\d{2}|\/\d{1,2}\/20\d{2})\s+Purchase\b/i.test(clean);
        // Always OCR-cross-check MFUND II, even when one dated row is present:
        // PDF.js can silently omit blank cells from a single-row purchase table.
        // selectPdfOcrText keeps the stronger extraction and rejects heading-only OCR.
        return true;
      }
      const datedRows=(clean.match(/\b\d{1,2}-[A-Za-z]{3}-20\d{2}\b|\b\d{1,2}\/\d{1,2}\/20\d{2}\b/gi)||[]).length;
      const hasTransactionSection=/Transaction\s+Details|Date\s+Transaction\s+Type|Custody\s+Position|REG\s+GHC/i.test(clean);
      if(hasTransactionSection)return datedRows<2;
    }
    // IC Wealth statements can contain several transactions on one page. A single
    // extracted row is not enough evidence that PDF.js preserved the whole table:
    // partially extracted tables must be OCR-recovered before we accept the page.
    const icRowCount=(clean.match(/\b\d+\s+\d{2}\/\d{2}\/20\d{2}\s+\S+/g)||[]).length;
    if(/ICLF\s*Transactions/i.test(clean))return icRowCount<2;
    if(/TradeLive\s*Transactions/i.test(clean))return icRowCount<2;
    if(clean.length<120||count<8)return true;
    return false;
  }
  // Prefer the PDF's selectable text over OCR when OCR has only captured a
  // heading or has lost table rows. For DataBank statements, compare semantic
  // transaction evidence rather than raw character count; ties retain PDF.js text.
  function selectPdfOcrText(selectableText,ocrText){
    const selectable=String(selectableText||'').trim(),ocr=String(ocrText||'').trim();
    if(!selectable)return ocr;
    if(!ocr)return selectable;
    const isDataBank=/DATABANK\s+(?:ASSET MANAGEMENT|BROKERAGE)/i.test(selectable+' '+ocr)||/MFUND\s*II/i.test(selectable+' '+ocr);
    if(!isDataBank)return ocr.length>selectable.length?ocr:selectable;
    // OCR can contain more numeric tokens than the PDF text layer while still
    // corrupting a debit/credit row. Prefer the candidate that the strict
    // DataBank parser can actually reconcile into at least one safe record.
    // This prevents a higher raw OCR score from replacing valid selectable text
    // with a candidate that the importer subsequently rejects.
    const selectableResult=normalizeDataBankStatementText(selectable);
    if(selectableResult?.matched)return selectable;
    const ocrResult=normalizeDataBankStatementText(ocr);
    if(ocrResult?.matched)return ocr;
    const score=value=>{
      const text=String(value||'');
      const dates=(text.match(/\b(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}\/\d{1,2}\/20\d{2})\b/gi)||[]).length;
      const markers=(text.match(/\b(?:Purchase|Deposit For Investment|REG GHC|Custody Position|Security Name|Transaction Details|MFUND\s*II)\b/gi)||[]).length;
      const amounts=(text.match(/\b\d+\.\d{2,4}\b/g)||[]).length;
      return dates*5+markers*3+Math.min(amounts,20);
    };
    return score(ocr)>score(selectable)?ocr:selectable;
  }
  function normalizeICWealthCsvStatementText(source){
    const raw=String(source||'').replace(/\u0000/g,'').trim();
    const parseCsv=()=>{
      const rows=[];let row=[],field='',quoted=false;
      for(let i=0;i<raw.length;i++){
        const ch=raw[i];
        if(ch==='"'){
          if(quoted&&raw[i+1]==='"'){field+='"';i++;}
          else quoted=!quoted;
        }else if(ch===','&&!quoted){row.push(field);field='';}
        else if((ch==='\n'||ch==='\r')&&!quoted){
          if(ch==='\r'&&raw[i+1]==='\n')i++;
          row.push(field);field='';if(row.some(v=>String(v).trim()!==''))rows.push(row);row=[];
        }else field+=ch;
      }
      if(field.length||row.length){row.push(field);if(row.some(v=>String(v).trim()!==''))rows.push(row);}
      return rows;
    };
    const parseStatementDate=root.PocketFinanceImportDate?.parse||(typeof require==='function'?require('./import-date').parse:null);
    const rows=parseCsv();
    const headerIndex=rows.findIndex(row=>{
      const h=row.map(v=>String(v||'').trim().toLowerCase());
      return h.includes('date')&&h.includes('description')&&h.includes('credit')&&h.includes('debit');
    });
    if(headerIndex<0)return {matched:false,detected:false,text:raw};
    const headers=rows[headerIndex].map(v=>String(v||'').trim().toLowerCase());
    const idx={date:headers.indexOf('date'),description:headers.indexOf('description'),credit:headers.indexOf('credit'),debit:headers.indexOf('debit'),row:headers.indexOf('index')};
    const sourceRows=rows.slice(headerIndex+1).filter(row=>row.length>Math.max(idx.date,idx.description,idx.credit,idx.debit));
    const icPatterns=/\b(?:Bought|Sold)\s+[\d,]+\s+[A-Z0-9]+\s+at\b|Funding for Purchase of shares|Contribution[\s\S]*(?:Momo|Tradelive)|Transfer\/Payout to client payment account/i;
    const icEvidence=sourceRows.filter(row=>icPatterns.test(String(row[idx.description]||''))).length;
    if(icEvidence<1)return {matched:false,detected:false,text:raw};
    const out=['IC Wealth','IC TradeLive Equities'];
    let transactionRows=0,tradeLiveTrades=0,tradeLiveDeposits=0,tradeLiveWithdrawals=0,contributions=0,withdrawals=0,invalidRows=0;
    let tradeLiveDepositTotal=0,tradeLiveWithdrawalTotal=0,contributionTotal=0,withdrawalTotal=0,creditTotal=0,debitTotal=0;
    const parseAmount=value=>{
      const text=String(value??'').trim().replace(/,/g,'');
      if(!/^-?(?:\d+|\d*\.\d{1,2})$/.test(text))return null;
      const n=Number(text);return Number.isFinite(n)?n:null;
    };
    for(let i=0;i<sourceRows.length;i++){
      const row=sourceRows[i],dateText=String(row[idx.date]||'').trim(),description=String(row[idx.description]||'').trim();
      if(!dateText||!description)continue;
      const date=parseStatementDate?.(dateText)||'';
      if(!date){invalidRows++;continue;}
      const credit=parseAmount(row[idx.credit]),debit=parseAmount(row[idx.debit]);
      if(credit===null||debit===null){invalidRows++;continue;}
      if(credit===0&&debit===0)continue;
      const amount=credit>0?credit:Math.abs(debit);
      if(!(amount>0)){invalidRows++;continue;}
      transactionRows++;creditTotal+=Math.max(0,credit);debitTotal+=Math.abs(debit);
      const rawIndex=idx.row>=0?String(row[idx.row]??'').trim():'';
      const rowNumber=/^\d+$/.test(rawIndex)?Number(rawIndex)+1:i+1;
      const rowRef='ICWCSV-'+date.replace(/-/g,'')+'-'+String(rowNumber).padStart(4,'0');
      const trade=description.match(/^(Bought|Sold)\s+([\d,]+)\s+([A-Z0-9]+)\s+at\s+([\d,.]+)\s+for\s+a\s+consideration\s+of\s+([\d,.]+)\s+and\s+total\s+charges\s+of\s+([\d,.]+)/i);
      if(trade){
        const side=trade[1].toLowerCase()==='sold'?'Sold':'Bought',net=credit>0?credit:Math.abs(debit),settlement=credit>0?'cash credited':'cash debited';
        out.push(date+' IC TradeLive Equities '+side+' '+Number(trade[2].replace(/,/g,''))+' '+trade[3].toUpperCase()+' at '+Number(trade[4].replace(/,/g,''))+' for a consideration of '+Number(trade[5].replace(/,/g,''))+' and total charges of '+Number(trade[6].replace(/,/g,''))+'; '+settlement+' GH₵'+net+' Ref: '+rowRef);
        tradeLiveTrades++;continue;
      }
      if(/\bContribution\b/i.test(description)&&credit>0){
        out.push(date+' IC Wealth Liquidity Fund Contribution GH₵'+credit+' Ref: '+rowRef);contributions++;contributionTotal+=credit;continue;
      }
      if(/Funding for Purchase of shares/i.test(description)&&credit>0){
        out.push(date+' IC TradeLive Cash Deposit GH₵'+credit+' - '+description+' Ref: '+rowRef);tradeLiveDeposits++;tradeLiveDepositTotal+=credit;continue;
      }
      if(/Transfer\/Payout to client payment account/i.test(description)&&debit!==0){
        out.push(date+' IC TradeLive Cash Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);tradeLiveWithdrawals++;tradeLiveWithdrawalTotal+=Math.abs(debit);continue;
      }
      if(/\bWithdrawal\b/i.test(description)&&debit!==0){
        out.push(date+' IC Wealth Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);withdrawals++;withdrawalTotal+=Math.abs(debit);continue;
      }
      if(credit>0)out.push(date+' IC Wealth Deposit GH₵'+credit+' - '+description+' Ref: '+rowRef);
      else if(debit!==0)out.push(date+' IC Wealth Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);
    }
    const partialExtraction=invalidRows>0;
    return {matched:transactionRows>0&&!partialExtraction,detected:true,text:transactionRows>0&&!partialExtraction?out.join('\n'):raw,diagnostics:{reportDate:'',transactionRows,tradeLiveTrades,tradeLiveDeposits,tradeLiveWithdrawals,contributions,withdrawals,invalidRows,partialExtraction,creditTotal:Number(creditTotal.toFixed(2)),debitTotal:Number(debitTotal.toFixed(2)),tradeLiveDepositTotal:Number(tradeLiveDepositTotal.toFixed(2)),tradeLiveWithdrawalTotal:Number(tradeLiveWithdrawalTotal.toFixed(2)),contributionTotal:Number(contributionTotal.toFixed(2)),withdrawalTotal:Number(withdrawalTotal.toFixed(2)),sourceRowReferences:true,holdingsIncluded:false}};
  }
  function normalizeLegacyICWealthStatementText(source){
    const raw=String(source||'').replace(/\u00a0/g,' ');
    const clean=value=>String(value||'').replace(/\s*\|\s*/g,' ').replace(/\s+/g,' ').trim();
    const lines=raw.split(/\r?\n/).map(clean).filter(Boolean);
    const months={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};
    let reportDate='';
    const report=raw.match(/Report Date:\s*(?:Report Currency:\s*)?(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[A-Za-z]*\s+(20\d{2})/i);
    if(report&&months[report[2].slice(0,3).toLowerCase()])reportDate=report[3]+'-'+months[report[2].slice(0,3).toLowerCase()]+'-'+String(report[1]).padStart(2,'0');
    const out=['IC Wealth'];if(reportDate)out.push(reportDate);
    let section='',holdings=0,equityHoldings=0,fixedIncomeHoldings=0,contributions=0,withdrawals=0,tradeLiveDeposits=0,tradeLiveWithdrawals=0,tradeLiveTrades=0,summaryClasses=0,transactionRows=0;
    let contributionTotal=0,withdrawalTotal=0,tradeLiveDepositTotal=0,tradeLiveWithdrawalTotal=0,aggregatePortfolioValue=0;
    let equityValue=0,fixedIncomeValue=0,fundValue=0,cashValue=0,tradeIndex=0;
    for(const line of lines){
      if(/^Funds$/i.test(line)){section='funds';continue;}
      if(/^Fixed Income$/i.test(line)){section='fixedIncome';out.push('IC Wealth Fixed Income');continue;}
      if(/^Equities$/i.test(line)){section='equities';out.push('IC TradeLive Equities');continue;}
      if(/^Cash$/i.test(line)){section='cash';continue;}
      if(/^Portfolio Summary$/i.test(line)){section='summary';continue;}
      if(/^Transaction History$/i.test(line)){section='transactions';continue;}
      if(/^Account Portfolio$/i.test(line))continue;
      if(section==='funds'&&/^IC Liquidity\b/i.test(line)){
        const values=[...line.matchAll(/-?[\d,]+\.\d{2,4}/g)].map(m=>Number(m[0].replace(/,/g,'')));
        if(values.length){fundValue=values[values.length-1];out.push((reportDate?reportDate+' ':'')+'IC Wealth Liquidity Fund market value GH₵'+fundValue);}
        continue;
      }
      if(section==='fixedIncome'){
        const h=line.match(/^(.+?)\s+([A-Z0-9]{8,20})\s+([\d,]+)\s+(-|[\d,.]+)\s+([\d,.]+)\s+([\d,.]+)$/i);
        if(h){
          const symbol=h[1].trim(),isin=h[2].toUpperCase(),quantity=Number(h[3].replace(/,/g,'')),price=Number(h[5].replace(/,/g,'')),value=Number(h[6].replace(/,/g,''));
          if(quantity>0&&price>=0&&value>=0){out.push(symbol+' ISIN '+isin+' nominal '+quantity+' market price GH₵'+price+' market value GH₵'+value);fixedIncomeHoldings++;holdings++;}
          continue;
        }
      }
      if(section==='equities'){
        const h=line.match(/^([A-Z][A-Z0-9]{1,9})\s+([A-Z0-9]{8,20})\s+([\d,]+)\s+([\d,.]+)\s+([\d,.]+)\s+([\d,.]+)$/i);
        if(h){
          const symbol=h[1].toUpperCase(),isin=h[2].toUpperCase(),quantity=Number(h[3].replace(/,/g,'')),cost=Number(h[4].replace(/,/g,'')),price=Number(h[5].replace(/,/g,'')),value=Number(h[6].replace(/,/g,''));
          if(quantity>0&&cost>=0&&price>=0&&value>=0){out.push(symbol+' ISIN '+isin+' qty '+quantity+' average cost GH₵'+cost+' market price GH₵'+price+' market value GH₵'+value);equityHoldings++;holdings++;}
          continue;
        }
      }
      if(section==='cash'&&/^GHS Cash\b/i.test(line)){
        const values=[...line.matchAll(/[\d,]+\.\d{2}/g)].map(m=>Number(m[0].replace(/,/g,'')));
        if(values.length){cashValue=values[values.length-1];out.push((reportDate?reportDate+' ':'')+'IC TradeLive Cash cash balance GH₵'+cashValue);}
        continue;
      }
      if(section==='summary'){
        const s=line.match(/^(Funds|Fixed Income|Equities|Cash)\s+([\d,]+\.\d{2})\s+[\d,.]+/i);
        if(s){
          const value=Number(s[2].replace(/,/g,'')),kind=s[1].toLowerCase();
          const platform=kind==='funds'?'IC Wealth Liquidity Fund':kind==='fixed income'?'IC Wealth Fixed Income':kind==='equities'?'IC TradeLive Equities':'IC TradeLive Cash';
          out.push((reportDate?reportDate+' ':'')+platform+' market value GH₵'+value);summaryClasses++;
          if(kind==='funds')fundValue=value;else if(kind==='fixed income')fixedIncomeValue=value;else if(kind==='equities')equityValue=value;else cashValue=value;
          continue;
        }
        const total=line.match(/^Total\s+([\d,]+\.\d{2})\s+100(?:\.00)?/i);
        if(total){aggregatePortfolioValue=Number(total[1].replace(/,/g,''));continue;}
      }
      if(section==='transactions'){
        const tx=line.match(/^(\d{2})\/(\d{2})\/(20\d{2})\s+(.+?)\s+([\d,]+\.\d{2})\s+(-?[\d,]+\.\d{2})$/);
        if(!tx)continue;
        const date=tx[3]+'-'+tx[2]+'-'+tx[1],description=tx[4].trim(),credit=Number(tx[5].replace(/,/g,'')),debit=Number(tx[6].replace(/,/g,'')),amount=credit>0?credit:Math.abs(debit);
        if(!(amount>0))continue;
        transactionRows++;tradeIndex++;
        const rowRef='ICW-'+(reportDate||date).replace(/-/g,'')+'-'+String(tradeIndex).padStart(4,'0');
        const trade=description.match(/^(Bought|Sold)\s+([\d,]+)\s+([A-Z0-9]+)\s+at\s+([\d,.]+)\s+for\s+a\s+consideration\s+of\s+([\d,.]+)\s+and\s+total\s+charges\s+of\s+([\d,.]+)/i);
        if(trade){
          const side=trade[1].toLowerCase()==='sold'?'Sold':'Bought',net=credit>0?credit:Math.abs(debit),settlement=credit>0?'cash credited':'cash debited';
          out.push(date+' '+side+' '+Number(trade[2].replace(/,/g,''))+' '+trade[3].toUpperCase()+' at '+Number(trade[4].replace(/,/g,''))+' for a consideration of '+Number(trade[5].replace(/,/g,''))+' and total charges of '+Number(trade[6].replace(/,/g,''))+'; '+settlement+' GH₵'+net+' Ref: '+rowRef);
          tradeLiveTrades++;continue;
        }
        if(/^\s*Contribution\b/i.test(description)&&credit>0){
          out.push(date+' IC Wealth Liquidity Fund Contribution GH₵'+credit+' Ref: '+rowRef);contributions++;contributionTotal+=credit;continue;
        }
        if(/Funding for Purchase of shares/i.test(description)&&credit>0){
          out.push(date+' IC TradeLive Cash Deposit GH₵'+credit+' - '+description+' Ref: '+rowRef);tradeLiveDeposits++;tradeLiveDepositTotal+=credit;continue;
        }
        if(/Transfer\/Payout to client payment account/i.test(description)&&debit!==0){
          out.push(date+' IC TradeLive Cash Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);tradeLiveWithdrawals++;tradeLiveWithdrawalTotal+=Math.abs(debit);continue;
        }
        if(/\bWithdrawal\b/i.test(description)&&debit!==0){
          out.push(date+' IC Wealth Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);withdrawals++;withdrawalTotal+=Math.abs(debit);continue;
        }
        if(credit>0)out.push(date+' IC Wealth Deposit GH₵'+credit+' - '+description+' Ref: '+rowRef);
        else if(debit!==0)out.push(date+' IC Wealth Withdrawal GH₵'+Math.abs(debit)+' - '+description+' Ref: '+rowRef);
      }
    }
    const totalMatch=raw.match(/(?:Total Value|Total portfolio value)\s*(?:Allocation\s*%)?[\s\S]{0,180}?([\d,]+\.\d{2})\s+100(?:\.00)?/i);
    if(!aggregatePortfolioValue&&totalMatch)aggregatePortfolioValue=Number(totalMatch[1].replace(/,/g,''));
    const hasComponentSnapshots=summaryClasses>0||fundValue>0||fixedIncomeValue>0||equityValue>0||cashValue>0;
    if(aggregatePortfolioValue>0&&!hasComponentSnapshots)out.push('IC Wealth portfolio value GH₵'+aggregatePortfolioValue);
    const matched=holdings>0||transactionRows>0||summaryClasses>0||fundValue>0||cashValue>0;
    return {matched,detected:true,text:matched?out.join('\n'):raw,diagnostics:{reportDate,holdings,equityHoldings,fixedIncomeHoldings,contributions,withdrawals,tradeLiveDeposits,tradeLiveWithdrawals,tradeLiveTrades,transactionRows,contributionTotal:Number(contributionTotal.toFixed(2)),withdrawalTotal:Number(withdrawalTotal.toFixed(2)),tradeLiveDepositTotal:Number(tradeLiveDepositTotal.toFixed(2)),tradeLiveWithdrawalTotal:Number(tradeLiveWithdrawalTotal.toFixed(2)),summaryClasses,aggregatePortfolioValue,aggregateIgnored:aggregatePortfolioValue>0&&hasComponentSnapshots}};
  }
  function normalizeDataBankStatementText(source){
    const raw=String(source||'').replace(/\u00a0/g,' ');
    const lower=raw.toLowerCase();
    const mfund=/mfund\s*ii/.test(lower)&&/databank/.test(lower);
    const brokerage=/databank brokerage/.test(lower);
    if(!mfund&&!brokerage)return {detected:false,matched:false,text:raw};
    const clean=s=>String(s||'').replace(/\s*\|\s*/g,' ').replace(/\s+/g,' ').trim();
    const monthMap={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};
    const dateFrom=s=>{
      const v=String(s||'');
      let m=v.match(/\b(\d{1,2})[-/]([A-Za-z]{3})[-/](20\d{2})\b/);
      if(m&&monthMap[m[2].slice(0,3).toLowerCase()])return m[3]+'-'+monthMap[m[2].slice(0,3).toLowerCase()]+'-'+m[1].padStart(2,'0');
      m=v.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
      return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):'';
    };
    // PDF.js and OCR can occasionally flatten a complete DataBank page into one
    // continuous text run. Restore only strong statement row/section anchors before
    // the normal bounded row parser; this preserves the existing strict numeric checks.
    const segmentedRaw=raw
      .replace(/(?<!\d)(?=(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\b)/g,'\n')
      .replace(/(?=\b(?:Transaction Details:|Custody Position|Security Name\b|Total:|Legend\s*\/))/gi,'\n')
      .replace(/(?=\b(?:ECOBANK TRANSNATIONAL INC\.|MTN GHANA)\b)/gi,'\n');
    const sourceLines=segmentedRaw.split(/\r?\n/).map(clean).filter(Boolean);
    // PDF.js may emit each cell in a table row as a separate text line instead
    // of preserving the visual row. Reassemble only bounded MFUND summary and
    // dated transaction rows before applying the strict column parser.
    const lines=[];
    const datedRow=/^(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\b/i;
    const rowBoundary=/^(?:Transaction Details:|Legend\s*\/|Custody Position|Security Name\b|Total:|61 Barnes Road|PMB,|DATABANK ASSET|DATABANK BROKERAGE|Fund\s+Total Investment|Date\s+Transaction Type)/i;
    for(let i=0;i<sourceLines.length;i++){
      let line=sourceLines[i];
      if(datedRow.test(line)||/^MFUND\s*II\b/i.test(line)){
        const isDated=datedRow.test(line);
        while(i+1<sourceLines.length&&!datedRow.test(sourceLines[i+1])&&!rowBoundary.test(sourceLines[i+1])){
          const next=sourceLines[i+1];
          if(isDated&&/^MFUND\s*II\b/i.test(next))break;
          if(!isDated&&/^Transaction Details:/i.test(next))break;
          line+=' '+next;i++;
        }
      }
      // Rebuild custody holding rows when PDF.js emits each cell on a separate line.
      // Stop at the next security, section heading, or dated transaction.
      if(/^(?:ECOBANK TRANSNATIONAL INC|MTN GHANA)/i.test(line)){
        while(i+1<sourceLines.length&&!/^(?:ECOBANK TRANSNATIONAL INC|MTN GHANA)/i.test(sourceLines[i+1])&&!rowBoundary.test(sourceLines[i+1])&&!datedRow.test(sourceLines[i+1])){
          line+=' '+sourceLines[i+1];i++;
        }
      }
      lines.push(clean(line));
    }
    const out=[],warnings=[];
    const periodMatch=raw.match(/(\d{1,2}\s+[A-Za-z]{3,9}\s+20\d{2})\s*[-–]\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+20\d{2})/i);
    const reportDate=periodMatch?dateFrom(periodMatch[2].replace(/\s+/g,'-')):'';
    let mfundRows=0,mfundHoldings=0,brokerageTrades=0,custodyRows=0,depositRows=0;
    let mfundPortfolioText='';
    if(mfund){
      out.push('DataBank MFUND II');
      // Portfolio/holdings statements are a separate DataBank document type.
      // Parse the summary independently of transaction history so a holdings-
      // only PDF is still recognized and staged without inventing transactions.
      const summary=lines.find(line=>/^MFUND\s*II\b/i.test(line));
      const summaryNums=summary?[...summary.matchAll(/\d+(?:,\d{3})*(?:\.\d{2,4})?/g)].map(x=>Number(x[0].replace(/,/g,''))):[];
      if(summaryNums.length>=6){
        const [totalInvestment,totalWithdrawal,totalUnits,marketPrice,totalGainLoss,currentValue]=summaryNums;
        if([totalInvestment,totalWithdrawal,totalUnits,marketPrice,totalGainLoss,currentValue].every(Number.isFinite)&&totalInvestment>=0&&totalWithdrawal>=0&&totalUnits>=0&&marketPrice>=0&&currentValue>=0){
          const holdingDate=reportDate||dateFrom((raw.match(/Report Date:?\s*(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})/i)||[]).slice(1).join('-'))||'';
          mfundPortfolioText=(holdingDate?holdingDate+' ':'')+'DataBank MFUND II Portfolio total investment GH₵'+totalInvestment.toFixed(2)+'; total withdrawals GH₵'+totalWithdrawal.toFixed(2)+'; units '+totalUnits.toFixed(2)+'; current unit price GH₵'+marketPrice.toFixed(4)+'; total gain/loss GH₵'+totalGainLoss.toFixed(2)+'; current value GH₵'+currentValue.toFixed(2);
          out.push(mfundPortfolioText);
          mfundHoldings++;
        }else warnings.push('DataBank MFUND II portfolio summary contains invalid values and was not staged.');
      }else warnings.push('DataBank MFUND II portfolio/holdings summary was not extracted completely.');
      if(mfundPortfolioText&&!/\bPurchase\b/i.test(lines.join(' '))){
        out.push((reportDate||'')+' MFUNDII quantity '+summaryNums[2].toFixed(2)+' market price '+summaryNums[3].toFixed(4)+' market value '+summaryNums[5].toFixed(2));
      }

      const purchaseLine=lines.find(line=>/^(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+Purchase\b/i.test(line));
      if(purchaseLine){
        const d=purchaseLine.match(/^((?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2}))/i);
        const numericPurchaseLine=purchaseLine.replace(/^(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})/,'');
        const nums=[...numericPurchaseLine.matchAll(/\d+(?:,\d{3})*(?:\.\d{2,4})?/g)].map(x=>Number(x[0].replace(/,/g,'')));
        // MFUND II has six numeric values when PDF.js omits the blank DR cell
        // (CR, bid/offer, movement, balance, load), and seven when it preserves
        // both DR and CR. Resolve the amount from the populated debit/credit
        // column instead of assuming the first numeric cell is always DR.
        const hasBothCashColumns=nums.length===7;
        const debit=hasBothCashColumns?nums[0]:0;
        const credit=hasBothCashColumns?nums[1]:nums[0];
        const contribution=debit>0?debit:credit;
        const unitPrice=nums[hasBothCashColumns?3:2];
        const units=nums[hasBothCashColumns?4:3];
        const balance=nums[hasBothCashColumns?5:4];
        const load=nums[hasBothCashColumns?6:5];
        const marketPrice=summaryNums[3],marketValue=summaryNums[5];
        const date=dateFrom(d?.[1]||'');
        if(date&&(nums.length===6||nums.length===7)&&contribution>0&&unitPrice>0&&units>0&&balance>0&&load>=0&&marketPrice>0&&marketValue>=0&&[contribution,unitPrice,units,balance,load,marketPrice,marketValue].every(v=>Number.isFinite(v))){
          out.push(date+' DataBank MFUND II Contribution GH₵'+contribution.toFixed(2)+'; load amount GH₵'+load.toFixed(2)+'; purchase unit price GH₵'+unitPrice.toFixed(4)+'; units acquired '+units.toFixed(2)+'; units balance '+balance.toFixed(2));
          out.push(date+' DataBank MFUND II Load Fee GH₵'+load.toFixed(2));
          out.push((reportDate||date)+' MFUNDII quantity '+balance.toFixed(2)+' average cost '+unitPrice.toFixed(4)+' market price '+marketPrice.toFixed(4)+' market value '+marketValue.toFixed(2));
          mfundRows++;
        }else warnings.push('DataBank MFUND II purchase row was found but one or more numeric columns could not be read safely. No purchase was staged.');
      }else warnings.push('DataBank MFUND II was detected, but its purchase row could not be extracted safely. No purchase was staged.');
    }
    if(brokerage){
      out.push('DataBank Brokerage Equities');
      const tradeRows=lines.filter(line=>/^(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+.*\bREG\s+GHC\b/i.test(line));
      for(const line of tradeRows){
        const date=dateFrom(line);
        const symbolMatch=line.match(/\b(MTNGH|ETI|GCB|GOIL|ADB|SIC|CAL|ACCESS|IIL|EGH|CLYD|KASA|SOGEGH|FML|TOTAL|BOPP|UNIL|CMLT|GGBL)\b/i);
        if(!date||!symbolMatch)continue;
        const tail=line.slice(symbolMatch.index+symbolMatch[0].length);
        const nums=[...tail.matchAll(/-?\d+(?:,\d{3})*(?:\.\d{2,4})?/g)].map(x=>Number(x[0].replace(/,/g,'')));
        if(nums.length<6){warnings.push('DataBank '+symbolMatch[1]+' trade row has incomplete numeric columns and was not staged: '+line);continue;}
        const [debitBeforeLevies,levy,commission,conversion,transactionAmount]=nums;
        const beforeBalance=nums[5];
        const qtyMatch=line.match(/\bREG\s+GHC\s+([\d,]+\.\d{2})/i);
        const qty=qtyMatch?Number(qtyMatch[1].replace(/,/g,'')):0;
        const rateMatch=line.match(/\bGHC\s+[\d,]+\.\d{2}\s+([\d,]+\.\d{2})\s+(?:MTNGH|ETI|GCB|GOIL|ADB|SIC|CAL|ACCESS|IIL|EGH|CLYD|KASA|SOGEGH|FML|TOTAL|BOPP|UNIL|CMLT|GGBL)\b/i);
        const rate=rateMatch?Number(rateMatch[1].replace(/,/g,'')):0;
        if(!(qty>0&&rate>0&&debitBeforeLevies>0&&levy>=0&&commission>=0&&transactionAmount>0)){
          warnings.push('DataBank '+symbolMatch[1]+' trade row has invalid values and was not staged: '+line);continue;
        }
        const symbol=symbolMatch[1].toUpperCase(),fees=round(levy+commission),purchaseValue=round(qty*rate);
        out.push(date+' Bought '+qty+' shares '+symbol+' at '+rate.toFixed(2)+'; purchase value GH₵'+purchaseValue.toFixed(2)+'; debit before levies GH₵'+debitBeforeLevies.toFixed(2)+'; total fees GH₵'+fees.toFixed(2)+'; cash debited GH₵'+transactionAmount.toFixed(2)+'; levy GH₵'+levy.toFixed(2)+'; commission GH₵'+commission.toFixed(2)+'; conversion rate '+conversion.toFixed(2)+'; statement balance GH₵'+beforeBalance.toFixed(2));
        brokerageTrades++;
        if(Math.abs(transactionAmount-(purchaseValue+fees))>0.02)warnings.push(symbol+' '+date+': statement transaction amount GH₵'+transactionAmount.toFixed(2)+' differs from share consideration plus levy and commission GH₵'+(purchaseValue+fees).toFixed(2)+'. Source figures are preserved; verify settlement.');
      }
      const depositLine=lines.find(line=>/^(?:\d{1,2}-[A-Za-z]{3}-20\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+.*Deposit For Investment/i.test(line));
      if(depositLine){
        const date=dateFrom(depositLine),tail=depositLine.replace(/^.*Deposit For Investment/i,'');
        const nums=[...tail.matchAll(/-?\d+(?:,\d{3})*(?:\.\d{2})?/g)].map(x=>Number(x[0].replace(/,/g,'')));
        const amount=nums.find(v=>v>0);
        if(date&&amount>0){out.push(date+' DataBank Brokerage Cash Deposit GH₵'+amount.toFixed(2));depositRows++;}
      }
      // PDF.js can split custody columns across separate text lines. Parse
      // bounded security blocks instead of assuming a fixed row offset.
      const custodyIndex=sourceLines.findIndex(line=>/Custody Position/i.test(line));
      if(custodyIndex>=0){
        const custodyLines=sourceLines.slice(custodyIndex+1);
        // The custody heading may be emitted before the transaction table.
        // Start only after the actual custody column header, not at the first
        // security name encountered in the transaction history.
        const securityHeaderIndex=custodyLines.findIndex(line=>/^Security Name\b/i.test(line));
        const custodyDataLines=securityHeaderIndex>=0?custodyLines.slice(securityHeaderIndex+1):custodyLines;
        const totalIndex=custodyDataLines.findIndex(line=>/^Total:/i.test(line));
        const custodyText=(totalIndex>=0?custodyDataLines.slice(0,totalIndex):custodyDataLines).join(' ');
        const securityNames=[{name:'ECOBANK TRANSNATIONAL INC.',symbol:'ETI'},{name:'MTN GHANA',symbol:'MTNGH'}];
        for(let i=0;i<securityNames.length;i++){
          const entry=securityNames[i];
          const start=custodyText.toUpperCase().indexOf(entry.name);
          if(start<0)continue;
          const afterName=custodyText.slice(start+entry.name.length);
          const nextStarts=securityNames.slice(i+1).map(n=>afterName.toUpperCase().indexOf(n.name)).filter(n=>n>=0);
          const totalAt=afterName.search(/\bTotal:/i);
          const ends=[...nextStarts,totalAt].filter(n=>n>=0);
          const block=ends.length?afterName.slice(0,Math.min(...ends)):afterName;
          const nums=[...block.matchAll(/\d+(?:,\d{3})*(?:\.\d{2,4})?/g)].map(x=>Number(x[0].replace(/,/g,'')));
          if(nums.length<4)continue;
          const [quantity,net,marketPrice,marketValue]=nums;
          if(quantity>0&&marketPrice>0&&marketValue>=0){
            out.push((reportDate||'')+' '+entry.symbol+' quantity '+quantity.toFixed(2)+' market price '+marketPrice.toFixed(2)+' market value '+marketValue.toFixed(2)+' custody net shares '+net.toFixed(2));
            custodyRows++;
          }
        }
      }
    }
    // Raw-text fallback for custody tables flattened or reordered by PDF.js.
    // Parse only the bounded Security Name ... Total section and only named securities.
    if(brokerage&&custodyRows<2){
      const rawUpper=raw.toUpperCase();
      const rawCustodyStart=rawUpper.indexOf('SECURITY NAME');
      const rawCustodyEnd=rawUpper.indexOf('TOTAL:',rawCustodyStart);
      const rawCustody=rawCustodyStart>=0?raw.slice(rawCustodyStart+'SECURITY NAME'.length,rawCustodyEnd>=0?rawCustodyEnd:raw.length):'';
      const entries=[{name:'ECOBANK TRANSNATIONAL INC.',symbol:'ETI'},{name:'MTN GHANA',symbol:'MTNGH'}];
      for(const entry of entries){
        if(out.some(row=>row.includes(' '+entry.symbol+' quantity ')))continue;
        const escapedName=entry.name.replace(/[.*+?^()|[\\]\\\\]/g,'\\\\        const start=rawCustody.toUpperCase().indexOf(entry.name);
        if(start<0)continue;
        const tail=rawCustody.slice(start+entry.name.length);
        const next=entries.map(x=>tail.toUpperCase().indexOf(x.name)).filter(n=>n>=0);
        const block=next.length?tail.slice(0,Math.min(...next)):tail;
        const nums=[...block.matchAll(/\\d+(?:,\\d{3})*(?:\\.\\d{2,4})?/g)].map(x=>Number(x[0].replace(/,/g,'')));');
        const rowPattern=new RegExp(escapedName+'\\\\s+(\\\\d+(?:,\\\\d{3})*(?:\\\\.\\\\d{2,4})?)\\\\s+(\\\\d+(?:,\\\\d{3})*(?:\\\\.\\\\d{2,4})?)\\\\s+(\\\\d+(?:,\\\\d{3})*(?:\\\\.\\\\d{2,4})?)\\\\s+(\\\\d+(?:,\\\\d{3})*(?:\\\\.\\\\d{2,4})?)','i');
        const rowMatch=rawCustody.match(rowPattern);
        if(!rowMatch)continue;
        const nums=rowMatch.slice(1).map(x=>Number(x.replace(/,/g,'')));
        if(nums.length<4)continue;
        const [quantity,net,marketPrice,marketValue]=nums;
        if(quantity>0&&marketPrice>0&&marketValue>=0){
          out.push((reportDate||'')+' '+entry.symbol+' quantity '+quantity.toFixed(2)+' market price '+marketPrice.toFixed(2)+' market value '+marketValue.toFixed(2)+' custody net shares '+net.toFixed(2));
          custodyRows++;
        }
      }
    }
    // Fallback for rotated/scanned PDFs where PDF.js returns the table as one
    // continuous text block (or interleaves columns) instead of line-oriented rows.
    // Anchor the holding to the Fund summary header and the purchase to its date/type;
    // never infer a transaction from unrelated numbers elsewhere on the page.
    if(mfund&&mfundRows===0){
      const summaryHeader=raw.match(/Fund\s+Total\s+Investment[\s\S]{0,900}?MFUND\s*II\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)/i);
      const purchase=raw.match(/(\d{1,2}[-/]([A-Za-z]{3})[-/](20\d{2})|\d{1,2}[/-]\d{1,2}[/-]20\d{2})\s+Purchase\b[\s\S]{0,500}?(?:CR\s*)?([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)\s+([\d,]+(?:\.\d{2,4})?)(?=\s*(?:Total\s+Investment\b|Legend|61\s+Barnes|PMB,|$))/i);
      if(summaryHeader&&purchase){
        const summaryNums=summaryHeader.slice(1).map(v=>Number(v.replace(/,/g,'')));
        const [contribution,credit,unitPrice,units,balance,load]=purchase.slice(4).map(v=>Number(v.replace(/,/g,'')));
        const date=dateFrom(purchase[1]);
        const marketPrice=summaryNums[3],marketValue=summaryNums[5];
        if(date&&contribution>0&&credit>=0&&unitPrice>0&&units>0&&balance>0&&load>=0&&marketPrice>0&&marketValue>=0){
          if(!out.includes('DataBank MFUND II'))out.push('DataBank MFUND II');
          const failedRowWarning=warnings.findIndex(message=>/purchase row could not be extracted safely/i.test(message));
          if(failedRowWarning>=0)warnings.splice(failedRowWarning,1);
          out.push(date+' DataBank MFUND II Contribution GH₵'+contribution.toFixed(2)+'; load amount GH₵'+load.toFixed(2)+'; purchase unit price GH₵'+unitPrice.toFixed(4)+'; units acquired '+units.toFixed(2)+'; units balance '+balance.toFixed(2));
          out.push(date+' DataBank MFUND II Load Fee GH₵'+load.toFixed(2));
          out.push((reportDate||date)+' MFUNDII quantity '+balance.toFixed(2)+' average cost '+unitPrice.toFixed(4)+' market price '+marketPrice.toFixed(4)+' market value '+marketValue.toFixed(2));
          mfundRows++;
          warnings.push('MFUND II rows were recovered from continuous PDF text; verify the staged preview against the statement.');
        }
      }
    }
    const matched=mfundRows>0||mfundHoldings>0||brokerageTrades>0||depositRows>0||custodyRows>0;
    return {detected:true,matched,text:matched?out.join('\n'):raw,diagnostics:{reportDate,mfundRows,mfundHoldings,brokerageTrades,custodyRows,depositRows,partialExtraction:!matched,warnings}};
  }
  function normalizeICWealthStatementText(source){
    const raw=String(source||'').replace(/\u00a0/g,' ');
    const csvIC=normalizeICWealthCsvStatementText(raw);
    if(csvIC.detected)return csvIC;
    const legacyIC=/IC Securities\s*\(Ghana\)/i.test(raw)&&/Account\s*Portfolio/i.test(raw)&&/Portfolio\s*Summary/i.test(raw)&&/Transaction\s*History/i.test(raw);
    if(legacyIC)return normalizeLegacyICWealthStatementText(raw);
    if(!/ICLF\s*Transactions/i.test(raw)||!/(?:Account\s*Portfolio|Portfolio\s*Summary|TradeLive\s*Transactions)/i.test(raw))return {matched:false,detected:false,text:raw};
    const clean=x=>String(x||'').replace(/\s*\|\s*/g,' ').replace(/\s+/g,' ').trim();
    const sourceLines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const lines=[];
    for(let i=0;i<sourceLines.length;i++){
      let line=clean(sourceLines[i]);
      if(/^\d+\s+\d{2}\/\d{2}\/20\d{2}\s+/.test(line)){
        const next=clean(sourceLines[i+1]||''),after=clean(sourceLines[i+2]||'');
        const pair=next.match(/^([\d,]+\.\d{2})\s+([\d,]+\.\d{2})$/);
        const pairAfter=after.match(/^([\d,]+\.\d{2})\s+([\d,]+\.\d{2})$/);
        const feeAfter=after.match(/^([\d,]+\.\d{2})$/);
        const trailingPair=line.match(/^(.*?total\s*charges\s*of\s*)([\d,]+\.\d{2})\s+([\d,]+\.\d{2})$/i);
        const feeNext=next.match(/^([\d,]+\.\d{2})$/);
        if(/total\s*charges\s*of\s*$/i.test(line)&&feeNext&&pairAfter){
          // Actual IC Wealth PDF layout: trade charges wrap onto one line,
          // while credit and debit occupy the following line.
          line=line+' '+feeNext[1]+' '+pairAfter[1]+' '+pairAfter[2];i+=2;
        }else if(/total\s*charges\s*of\s*$/i.test(line)&&pair&&feeAfter){
          line=line+' '+feeAfter[1]+' '+pair[1]+' '+pair[2];i+=2;
        }else if(trailingPair&&feeNext){
          line=trailingPair[1]+feeNext[1]+' '+trailingPair[2]+' '+trailingPair[3];i++;
        }else if(!/\d{2}\/\d{2}\/20\d{2}\s+.+\s+[\d,]+\.\d{2}\s+[\d,]+\.\d{2}$/.test(line)&&pair){
          line=line+' '+pair[1]+' '+pair[2];i++;
        }
      }
      lines.push(line);
    }
    const month={jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12'};
    let reportDate='';
    const report=raw.match(/Report Date\s*:\s*\|?\s*(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(20\d{2})/i);
    const period=raw.match(/Period:\s*\|?\s*\d{1,2}\/\d{1,2}\/(20\d{2})\s*[–-]\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})/i);
    if(report){const m=month[report[2].slice(0,3).toLowerCase()];if(m)reportDate=report[3]+'-'+m+'-'+String(report[1]).padStart(2,'0');}
    if(!reportDate&&period)reportDate=period[4]+'-'+String(period[3]).padStart(2,'0')+'-'+String(period[2]).padStart(2,'0');
    const hasPortfolioSummary=/Portfolio\s*Summary/i.test(raw);
    const out=['IC Wealth'];if(reportDate)out.push(reportDate);out.push('IC TradeLive Equities');
    const holdingRx=/^([A-Z][A-Z0-9]{1,9})\s*\(\s*TradeLive\s*Portfolio\s*\)\s*([A-Z0-9]{6,20})\s+([\d,]+)\s+([\d,.]+)\s+([\d,.]+)\s+([\d,.]+)$/i;
    let holdings=0,contributions=0,withdrawals=0,contributionTotal=0,withdrawalTotal=0;
    let tradeLiveDeposits=0,tradeLiveWithdrawals=0,tradeLiveTrades=0,tradeLiveDepositTotal=0,tradeLiveWithdrawalTotal=0;
    let summaryClasses=0,activeSection='',sourceTransactionRows=0,recognizedTransactionRows=0,unclassifiedNonCashRows=[];
    let holdingsMarketValueTotal=0;
    const summaryMarketValues={};
    for(let index=0;index<lines.length;index++){
      let line=clean(lines[index]);
      if(/^Fidelity Bank Ghana\s*\(\s*TradeLive$/i.test(line)&&/^Portfolio\)\s+GHEFBLI00020\b/i.test(clean(lines[index+1]||''))){line='FBG (TradeLive Portfolio) '+clean(lines[index+1]).replace(/^Portfolio\)\s*/i,'');index++;}
      if(/^Portfolio\s*Summary$/i.test(line)){activeSection='summary';continue;}
      if(/^ICLF\s*Transactions$/i.test(line)){activeSection='iclf';out.push('IC Wealth Liquidity Fund');continue;}
      if(/^TradeLive\s*Transactions$/i.test(line)){activeSection='tradelive';out.push('IC TradeLive Cash');continue;}
      if((activeSection==='iclf'||activeSection==='tradelive')&&/^\d+\s+\d{2}\/\d{2}\/20\d{2}\s+/.test(line))sourceTransactionRows++;
      const h=line.match(holdingRx);
      if(h){
        const isin=h[2].toUpperCase(),qty=Number(h[3].replace(/,/g,'')),cost=Number(h[4].replace(/,/g,'')),price=Number(h[5].replace(/,/g,'')),value=Number(h[6].replace(/,/g,''));
        if(qty>0&&cost>0&&price>0&&value>=0){out.push((reportDate?reportDate+' ':'')+h[1].toUpperCase()+' ISIN '+isin+' qty '+qty+' average cost GH₵'+cost+' market price GH₵'+price+' market value GH₵'+value);holdings++;holdingsMarketValueTotal+=value;}
        continue;
      }
      if(activeSection==='summary'){
        const summary=line.match(/^(ICLF|Equities|Cash)\s*([\d,]+\.\d{2})\s*[\d.]+%/i);
        if(summary){
          const amount=Number(summary[2].replace(/,/g,''));
          const kind=summary[1].toLowerCase();
          const platform=kind==='iclf'?'IC Wealth Liquidity Fund':kind==='equities'?'IC TradeLive Equities':'IC TradeLive Cash';
          out.push((reportDate?reportDate+' ':'')+platform+' market value GH₵'+amount);
          summaryClasses++;
          summaryMarketValues[kind]=amount;
          continue;
        }
      }
      if(!hasPortfolioSummary&&/IC Liquidity\s*\(IC Liquidity Fund\)/i.test(line)){
        const nums=[...line.matchAll(/\b([\d,]+\.\d{2,4})\b/g)].map(m=>Number(m[1].replace(/,/g,'')));
        if(nums.length>=5)out.push((reportDate?reportDate+' ':'')+'IC Wealth Liquidity Fund market value GH₵'+nums[nums.length-1]);
        continue;
      }
      if(!hasPortfolioSummary&&/^GHS Cash\b/i.test(line)){
        const nums=[...line.matchAll(/\b([\d,]+\.\d{2})\b/g)].map(m=>Number(m[1].replace(/,/g,'')));
        if(nums.length)out.push((reportDate?reportDate+' ':'')+'IC TradeLive Cash cash balance GH₵'+nums[nums.length-1]);
        continue;
      }
      const tx=line.match(/^(\d+)\s+(\d{2})\/(\d{2})\/(20\d{2})\s+(.+?)\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})$/);
      if(!tx)continue;
      recognizedTransactionRows++;
      const date=tx[4]+'-'+tx[3]+'-'+tx[2],description=tx[5].trim(),credit=Number(tx[6].replace(/,/g,'')),debit=Number(tx[7].replace(/,/g,''));
      // The printed row number restarts in each statement section. Include the
      // section and report date so identical legitimate rows remain distinct.
      const rowSection=activeSection==='iclf'?'ICLF':activeSection==='tradelive'?'TRADE':'OTHER';
      const rowRef='ICW-'+(reportDate||date).replace(/-/g,'')+'-'+rowSection+'-'+String(Number(tx[1])).padStart(3,'0');
      if(activeSection==='iclf'){
        if(credit>0&&debit===0){out.push(date+' IC Wealth Liquidity Fund Contribution GH₵'+credit+' Ref: '+rowRef);contributions++;contributionTotal+=credit;}
        else if(debit>0&&credit===0){out.push(date+' IC Wealth Liquidity Fund Withdrawal GH₵'+debit+' Ref: '+rowRef);withdrawals++;withdrawalTotal+=debit;}
        continue;
      }
      if(activeSection==='tradelive'){
        const trade=description.match(/^(Bought|Sold)\s*([\d,.]+)\s*([A-Z0-9]+)\s*at\s*([\d,.]+)\s*for\s*a\s*consideration\s*of\s*([\d,.]+)\s*and\s*total\s*charges\s*of\s*([\d,.]+)?/i);
        if(trade){
          let feeText=trade[6]||'';
          if(!feeText&&/total\s*charges\s*of\s*$/i.test(description)){
            const continuation=clean(lines[index+1]||'');
            if(/^[\d,]+\.\d{2}$/.test(continuation)){feeText=continuation;index++;}
          }
          const side=trade[1].toLowerCase()==='sold'?'Sell':'Buy';
          const qty=Number(trade[2].replace(/,/g,'')),symbol=trade[3].toUpperCase(),price=Number(trade[4].replace(/,/g,'')),gross=Number(trade[5].replace(/,/g,'')),fees=Number(String(feeText||'0').replace(/,/g,''));
          const net=credit>0?credit:debit,settlement=credit>0?'cash credited':'cash debited';
          out.push(date+' '+(side==='Buy'?'Bought':'Sold')+' '+qty+' '+symbol+' at '+price+' for a consideration of '+gross+' and total charges of '+fees+'; '+settlement+' GH₵'+net+' Ref: '+rowRef);
          tradeLiveTrades++;
          continue;
        }
        if(credit>0&&debit===0){out.push(date+' IC TradeLive Cash Deposit GH₵'+credit+' - '+description+' Ref: '+rowRef);tradeLiveDeposits++;tradeLiveDepositTotal+=credit;}
        else if(debit>0&&credit===0){out.push(date+' IC TradeLive Cash Withdrawal GH₵'+debit+' - '+description+' Ref: '+rowRef);tradeLiveWithdrawals++;tradeLiveWithdrawalTotal+=debit;}
        else if(credit===0&&debit===0&&/^Deposited\s+[\d,]+\s+of\s+[A-Z0-9]+/i.test(description)){unclassifiedNonCashRows.push(date+' '+description);}
      }
    }
    const totalMatch=raw.match(/Total portfolio value[\s\S]{0,160}?GHS\s*([\d,]+\.\d{2})/i);
    const aggregatePortfolioValue=totalMatch?Number(totalMatch[1].replace(/,/g,'')):0;
    const hasComponentSnapshots=summaryClasses>0||(!hasPortfolioSummary&&/IC Liquidity\s*\(IC Liquidity Fund\)|^GHS Cash\b/im.test(raw));
    if(aggregatePortfolioValue>0&&!hasComponentSnapshots)out.push('IC Wealth portfolio value GH₵'+aggregatePortfolioValue);
    const partialExtraction=sourceTransactionRows!==recognizedTransactionRows;
    const matched=(holdings>0||contributions+withdrawals>0||tradeLiveDeposits+tradeLiveWithdrawals+tradeLiveTrades>0||summaryClasses>0)&&!partialExtraction;
    const roundMoney=value=>Number((Number(value)||0).toFixed(2));
    const holdingsValueTotal=roundMoney(holdingsMarketValueTotal);
    const equitySummaryValue=summaryMarketValues.equities??null;
    const componentSummaryTotal=summaryClasses?roundMoney(Object.values(summaryMarketValues).reduce((sum,value)=>sum+value,0)):null;
    const equityHoldingsDifference=equitySummaryValue===null?null:roundMoney(holdingsValueTotal-equitySummaryValue);
    const portfolioComponentsDifference=componentSummaryTotal===null||!aggregatePortfolioValue?null:roundMoney(componentSummaryTotal-aggregatePortfolioValue);
    const reconciliationWarnings=[];
    unclassifiedNonCashRows.forEach(row=>reconciliationWarnings.push('Non-cash TradeLive share movement requires manual review and was not posted automatically: '+row+'.'));
    if(equitySummaryValue!==null&&Math.abs(equityHoldingsDifference)>0.02)reconciliationWarnings.push('Equity holdings total does not match the Equities portfolio summary.');
    if(portfolioComponentsDifference!==null&&Math.abs(portfolioComponentsDifference)>0.02)reconciliationWarnings.push('Portfolio component summaries do not add up to the stated total portfolio value.');
    return {matched,detected:true,text:matched?out.join('\n'):raw,diagnostics:{holdings,holdingsValueTotal,equitySummaryValue,equityHoldingsDifference,summaryMarketValues,componentSummaryTotal,portfolioComponentsDifference,reconciliationWarnings,sourceTransactionRows,recognizedTransactionRows,partialExtraction,contributions,withdrawals,contributionTotal:Number(contributionTotal.toFixed(2)),withdrawalTotal:Number(withdrawalTotal.toFixed(2)),tradeLiveDeposits,tradeLiveWithdrawals,tradeLiveTrades,tradeLiveDepositTotal:Number(tradeLiveDepositTotal.toFixed(2)),tradeLiveWithdrawalTotal:Number(tradeLiveWithdrawalTotal.toFixed(2)),summaryClasses,aggregatePortfolioValue,aggregateIgnored:aggregatePortfolioValue>0&&hasComponentSnapshots,reportDate}};
  }
  root.PocketFinanceStatementEngine={parsePalmCostBreakdown,reconcileICWealthHolding,reconcileInvestmentTradeSettlement,momoMovementIdentity,momoBalanceAccountNumber,classifyMomo,parseMomoStatementAmount,reconcileMomoBalanceRow,reconcileMomoBalanceSequence,extractMomoFid,extractMomoCounterparty,extractNamedCounterparty,findMatchingWalletMovement,findMatchingInvestmentMovement,reconstructPdfText,findRepeatedStatementHeaders,shouldOcrPdfPage,selectPdfOcrText,normalizeICWealthStatementText,normalizeDataBankStatementText,extractBareNotebookAmount,parseItemizedNotebookExpenses,allocatePalmCostPayments,extractPaidNotebookAmount,parseCoconutCashAmount,isCoconutRepayment};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.PocketFinanceStatementEngine;
})(typeof window!=='undefined'?window:globalThis);
