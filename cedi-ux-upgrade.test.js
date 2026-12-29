const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('index.html','utf8');
const ux=fs.readFileSync('cedi-ux-upgrade.js','utf8');
assert(html.includes('cedi-ux-upgrade.js'),'UX module must be loaded by the web app and Android web assets');
assert(ux.includes('data-go="transactions"')&&ux.includes("go(\\\\'transactions\\\\')"),'Mobile records navigation must open the all-transactions view');
assert(ux.includes('Open MTN MoMo activity'),'Empty transaction view must explain the separate MoMo register');
assert(ux.includes('received-sent-fees-levy'),'Net movement must deduct separately displayed fees and E-Levy');
assert(!/localStorage\.clear|indexedDB\.deleteDatabase|db\.transactions\s*=\s*\[\]/.test(ux),'UX layer must never clear or mutate financial records');
console.log('Cedi Ledger Pro UX upgrade source checks passed.');
