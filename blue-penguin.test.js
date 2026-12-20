const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'./server.js'),'utf8');

// Blue Penguin must remain in the ordinary transaction ledger and never be treated as trading or forecasting.
assert.ok(html.includes("function isBluePenguinText(text){return /blue\\s*penguin/i.test(String(text||''));}"));
assert.ok(html.includes("if(isBluePenguinText(text))return 'Other';"));
assert.ok(html.includes("const aiCategory=bluePenguin?'Other':"));
assert.ok(html.includes("needsReview:recordKind==='transaction'?(bluePenguin?!['Income','Expense'].includes(x.type):"));
assert.ok(!html.includes("Blue Penguin is excluded by your instruction; nothing was recorded."));
assert.ok(!html.includes("db.transactions=(db.transactions||[]).filter(t=>{if(isBluePenguinRecord(t))"));
assert.ok(!html.includes("items.filter(x=>!isBluePenguinRecord(x))"));
assert.ok(server.includes("Blue Penguin is an ordinary transaction counterparty."));
assert.ok(!server.includes("exclude every source row involving the counterparty/name “Blue Penguin”"));
assert.ok(html.includes("Blue Penguin is retained as a normal transaction"));
assert.ok(html.includes("statement-import-engine.js?v=2.26.3&rev=momo-pdf-column-reconstruction-20261220-v8"));

// Parsing remains syntactically valid and Blue Penguin checks run before review staging.
const scriptAnchor=html.indexOf('function quickParseNotebook');
assert.ok(scriptAnchor>=0,'main application parser must be present');
const scriptTagStart=html.lastIndexOf('<script',scriptAnchor);
const scriptBodyStart=html.indexOf('>',scriptTagStart)+1;
const scriptTagEnd=html.indexOf('</script>',scriptAnchor);
assert.ok(scriptTagStart>=0&&scriptBodyStart>0&&scriptTagEnd>scriptBodyStart,'main application inline script boundaries must be found');
const appScript=html.slice(scriptBodyStart,scriptTagEnd);
assert.doesNotThrow(()=>new Function(appScript),'main app script must parse after exclusion changes');
console.log('Blue Penguin ordinary-transaction regression tests passed.');
