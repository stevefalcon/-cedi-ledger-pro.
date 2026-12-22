// Change this cache key for each release so installed clients fetch current application assets.
const CACHE='cedi-ledger-pro-shell-v2-26-5-statement-import-recovery-v33-momo-counterparty-parser-v2-20261220-clear-backup-android-v1-momo-isolation-v5-forex-context-preservation-reminders-v1';
const FILES=['./','./index.html','./manifest.webmanifest','./icon.svg','./enhancements.js','./integrity-controls.js','./momo-reconciliation.js','./statement-import-engine.js','./finance-integrity.js','./backup-validation.js','./import-date.js','./business-dashboard.js','./personal-dashboard.js','./financial-planning.js','./business-intelligence.js','./ledger-core.js','./global-navigation.js','./global-interactions.js','./node_modules/xlsx/dist/xlsx.full.min.js','./node_modules/pdfjs-dist/build/pdf.mjs','./node_modules/pdfjs-dist/build/pdf.worker.mjs'];

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE)
      .then(cache=>cache.addAll(FILES))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;

  const url=new URL(event.request.url);
  const isAppShell=event.request.mode==='navigate' || url.pathname.endsWith('/index.html');

  if(isAppShell){
    event.respondWith(
      fetch(event.request)
        .then(response=>{
          if(response && response.ok){
            const copy=response.clone();
            caches.open(CACHE).then(cache=>cache.put(event.request,copy));
          }
          return response;
        })
        .catch(()=>caches.match(event.request,{ignoreSearch:true}).then(cached=>cached||caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request,{ignoreSearch:true}).then(cached=>cached||fetch(event.request).then(response=>{
      if(response && response.ok){
        const copy=response.clone();
        caches.open(CACHE).then(cache=>cache.put(event.request,copy));
      }
      return response;
    }))
  );
});
