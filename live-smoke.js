'use strict';
const fs = require('node:fs');
const expectedVersion = require('./package.json').version;
const expectedCommit = String(process.env.EXPECTED_COMMIT || '').trim();
const base = process.env.LIVE_URL || 'https://cedi-ledger-pro-1.onrender.com';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(path) {
  return fetch(base + path, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
}

async function main() {
  let lastError = 'No response received';
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      const health = await request('/api/health');
      if (!health.ok) throw new Error('Health endpoint returned HTTP ' + health.status);
      const data = await health.json();
      if (data.ok !== true || data.service !== 'cedi-ledger-pro') throw new Error('Unexpected health response');
      if (data.version !== expectedVersion) throw new Error('Live version ' + data.version + ' differs from source version ' + expectedVersion);
      if (expectedCommit && String(data.commit || '').toLowerCase() !== expectedCommit.toLowerCase()) throw new Error('Live commit ' + (data.commit || 'unknown') + ' differs from source commit ' + expectedCommit);
      if (health.headers.get('cache-control') !== 'no-store') throw new Error('Health endpoint must return Cache-Control: no-store');

      const [home, worker, importer] = await Promise.all([
        request('/'),
        request('/sw.js'),
        request('/statement-import-engine.js')
      ]);
      for (const [name, response] of [['home', home], ['service worker', worker], ['statement importer', importer]]) {
        if (!response.ok) throw new Error(name + ' returned HTTP ' + response.status);
      }
      const [html, sw, engine] = await Promise.all([home.text(), worker.text(), importer.text()]);
      if (!/<title[^>]*>[^<]*Cedi Ledger Pro/i.test(html)) throw new Error('Live page title is missing Cedi Ledger Pro');
      if (!sw.includes("url.pathname==='/api'||url.pathname.startsWith('/api/')")) throw new Error('Live service worker does not bypass API routes');
      if (!engine.includes('MTN MoMo')) throw new Error('Live statement importer does not include the MTN MoMo parser');

      console.log(JSON.stringify({
        result: 'PASS',
        version: data.version,
        commit: data.commit,
        endpoints: { health: health.status, home: home.status, serviceWorker: worker.status, statementImporter: importer.status },
        healthCache: health.headers.get('cache-control'),
        apiCaching: 'excluded'
      }, null, 2));
      return;
    } catch (error) {
      lastError = error && error.message ? error.message : String(error);
      console.log('Production check ' + attempt + '/30: ' + lastError);
      if (attempt < 30) await sleep(12000);
    }
  }
  throw new Error('Live Render production verification failed: ' + lastError);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
