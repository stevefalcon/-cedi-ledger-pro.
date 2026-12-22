const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'./server.js'),'utf8');
const engine=require('./statement-import-engine');

// Blue Penguin remains an ordinary transaction counterparty, not a special exclusion.
assert.ok(html.includes("function isBluePenguinText(text){return /blue\\s*penguin/i.test(String(text||''));}"));
assert.ok(html.includes("if(isBluePenguinText(lower))return 'Other';"));
assert.ok(html.includes("const aiCategory=bluePenguin?'Other':"));
assert.ok(html.includes("needsReview:recordKind==='transaction'?(bluePenguin?!['Income','Expense'].includes(x.type):"));
assert.ok(!html.includes("Blue Penguin is excluded by your instruction; nothing was recorded."));
assert.ok(!html.includes("db.transactions=(db.transactions||[]).filter(t=>{if(isBluePenguinRecord(t))"));
assert.ok(!html.includes("items.filter(x=>!isBluePenguinRecord(x))"));
assert.ok(server.includes("Blue Penguin is an ordinary transaction counterparty."));
assert.ok(!server.includes("exclude every source row involving the counterparty/name “Blue Penguin”"));
assert.ok(html.includes("Blue Penguin is retained as a normal transaction"));

// MoMo classification is shared by preview and import; Forex is a category/context,
// not a second wallet or a reason to remove the original MoMo transaction.
assert.ok(html.includes("statementEngine?.classifyMomo?.(type,inc?'in':'out',t,merchantName)"));
assert.ok(html.includes("const category=momoCategory(m[4],isIncome,m[2]+' '+cp+' '+tail,cp)"));
assert.equal(engine.classifyMomo('TRANSFER','out','Transfer to The Blue Penguin Company Limited',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','Company Limited Mobile Money',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','Customer Mobile Money',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','NS Momo',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','Transaction Due Mobile Money',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','VPOS',''),'Forex trading');
assert.equal(engine.classifyMomo('TRANSFER','out','IC Liquidity Fund',''),'Savings / investments');
assert.equal(engine.classifyMomo('TRANSFER','out','Tradelive',''),'Savings / investments');
assert.equal(engine.classifyMomo('TRANSFER','in','Acces Pay dividend',''),'Dividend income');
assert.equal(engine.classifyMomo('TRANSFER','out','Acces Pay',''),'Savings / investments');
assert.equal(engine.classifyMomo('TRANSFER','out','Nancy Nyanewah',''),'Family');
assert.equal(engine.classifyMomo('TRANSFER','out','Priscilla Asase',''),'Family');
assert.equal(engine.classifyMomo('PAYMENT','out','Mojopay data bundle',''),'Data bundles');
assert.equal(engine.classifyMomo('CASH_OUT','out','Cash out',''),'Cash withdrawal');

// Parsing remains syntactically valid.
const scriptAnchor=html.indexOf('function quickParseNotebook');
assert.ok(scriptAnchor>=0,'main application parser must be present');
const scriptTagStart=html.lastIndexOf('<script',scriptAnchor);
const scriptBodyStart=html.indexOf('>',scriptTagStart)+1;
const scriptTagEnd=html.indexOf('</script>',scriptAnchor);
assert.ok(scriptTagStart>=0&&scriptBodyStart>0&&scriptTagEnd>scriptBodyStart,'main application inline script boundaries must be found');
const appScript=html.slice(scriptBodyStart,scriptTagEnd);
assert.doesNotThrow(()=>new Function(appScript),'main app script must parse after MoMo classification changes');
console.log('Blue Penguin and user-confirmed MoMo category regression tests passed.');
