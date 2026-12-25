'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=__dirname;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const workflow=fs.readFileSync(path.join(root,'.github/workflows/android-apk.yml'),'utf8');
const cache=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const copyLine=workflow.split('\n').find(line=>line.trim().startsWith('cp index.html manifest.webmanifest'));
assert.ok(copyLine,'Android workflow must contain the explicit web asset copy command');
const copied=new Set(copyLine.trim().split(/\s+/).slice(1,-1));
const localScripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
  .map(match=>match[1].split('?')[0])
  .filter(src=>!/^https?:\/\//i.test(src));
const missing=localScripts.filter(src=>!copied.has(src));
assert.deepEqual(missing,[],'Every local script loaded by index.html must be copied into Android www/: '+missing.join(', '));
for(const src of localScripts){
  assert.ok(fs.existsSync(path.join(root,src)), 'Referenced local script must exist: '+src);
}
assert.ok(cache.includes("'./money-learning.js'"),'Offline shell should cache Money Learning module');
const businessNav=html.slice(html.indexOf('id="businessQuickNav"'),html.indexOf('</nav>',html.indexOf('id="businessQuickNav"')));
assert.ok(businessNav.length>0,'Business shortcut navigation must exist');
assert.doesNotMatch(businessNav,/Wallet Transactions|data-business-go="accounts"/,'Business navigation must not imply a business wallet or route to wallet accounts');
console.log('Android UI asset tests passed: all locally loaded scripts exist and are included in the APK web asset copy step.');
