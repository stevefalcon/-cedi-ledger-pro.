'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const pkg=require('./package.json');
const html=fs.readFileSync(path.join(__dirname,'./index.html'),'utf8');
const sw=fs.readFileSync(path.join(__dirname,'./sw.js'),'utf8');
const readme=fs.readFileSync(path.join(__dirname,'README.md'),'utf8');
const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'./manifest.webmanifest'),'utf8'));
const capacitor=JSON.parse(fs.readFileSync(path.join(__dirname,'./capacitor.config.json'),'utf8'));
const version=pkg.version;
assert.match(version,/^\d+\.\d+\.\d+$/);
assert.ok(html.includes("const APP_VERSION='"+version+"';"),'UI version must match package version');
assert.ok(html.includes('<title>Cedi Ledger Pro v'+version+'</title>'),'Browser title must match package version');
for(const file of ['business-intelligence.js','financial-planning.js','ledger-core.js','business-dashboard.js','personal-dashboard.js','statement-import-engine.js']){
  assert.ok(html.includes(file+'?v='+version),'Cache-busted '+file+' must match package version');
}
assert.ok(html.includes('dashboard-charts.js?v=2.26.10'),'Dashboard chart changes must use a fresh cache-busting script version');
assert.ok(html.includes('dashboard-overview.js?v=1.1.1'),'Dashboard overview changes must use a fresh cache-busting script version');
assert.ok(sw.includes("'./business-intelligence.js'"),'Business intelligence module must be precached for offline use');
assert.ok(sw.includes('cedi-ledger-pro-shell-v'+version.replace(/\./g,'-')),'Service-worker cache key must be versioned for this release');
assert.ok(sw.includes('statement-import-recovery-v35'),'service-worker cache revision must advance when statement-import assets are repaired');
assert.ok(sw.includes('clear-backup-android-v1'),'service-worker cache revision must advance when backup and Android-facing application assets change');
assert.match(html,/statement-import-engine\.js\?v=\d+\.\d+\.\d+&rev=databank-pdf-recovery-v14/,'statement importer must carry the audited release cache revision to avoid stale browser assets');
assert.ok(readme.includes('Cedi Ledger Pro v'+version),'README must identify the current release');
assert.ok(readme.includes('This repository contains the current Cedi Ledger Pro web and Android source (v'+version+').'),'README current-source statement must match the actual package release');
assert.equal(manifest.name,'Cedi Ledger Pro','PWA display name must use the product identity');
assert.equal(capacitor.appName,'Cedi Ledger Pro','Android display name must use the product identity');
assert.equal(capacitor.appId,'com.pocketfinance.app','Android application ID must remain stable for existing installations');
console.log('Cedi Ledger Pro release-version consistency passed.');

assert.ok(html.includes('Your sign-in password and App PIN do not encrypt saved financial records.'),'security settings must clearly distinguish app login from at-rest data encryption');

const androidWorkflow=fs.readFileSync(path.join(__dirname,'.github/workflows/android-apk.yml'),'utf8');
assert.ok(androidWorkflow.includes("'versionCode ${{ github.run_number }}'"),'Android build number must be interpolated as a numeric Gradle value');
assert.ok(!androidWorkflow.includes("'versionCode \\${{ github.run_number }}'"),'Android build number must not be escaped into a Python octal sequence');
assert.ok(androidWorkflow.includes('maven-central.storage-download.googleapis.com/maven2/'),'Android build must retain the Maven Central mirror fallback');

const aiNotice=html.slice(html.indexOf('<h3>Gemini AI Assistant</h3>'),html.indexOf('<h3>Security & display</h3>'));
assert.ok(aiNotice.includes('Free-tier data may be used by Google'),'AI consent must disclose free-tier data use');
assert.ok(aiNotice.includes('will not send PINs, passwords, full card numbers or identity documents'),'AI consent must retain sensitive-data warning');
assert.ok(aiNotice.length<4500,'AI settings guidance should remain concise');
