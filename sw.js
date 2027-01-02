// Cedi Ledger Pro offline shell cache. Bump CACHE for every release.
// Activation clears every CacheStorage entry on this app origin before clients use the new shell.
'use strict';
const CACHE='cedi-ledger-pro-shell-v2-26-7-statement-import-recovery-v40-clear-backup-android-v1-momo-counterparty-parser-v2-20261222-offline-api-isolation-v1-momo-fid-event-identity-v1-momo-only-classification-v2-momo-category-repair-v2-20261222-wallet-source-provenance-v1-money-learning-academy-v1-susu-removal-google-auth-cleanup-v1-dashboard-charts-v1-ux-navigation-classified-summaries-dashboard-v3-motor-pay-data-bundles-v6-dashboard-month-select-v5-learning-academy-26-lessons-v1-full-origin-cache-reset-v44-cloud-sync-v1-cloud-sync-ui-v1-optional-encrypted-cloud-recovery-v46';
const FILES=[
  './','./index.html','./cloud-sync.js','./cloud-sync-ui.js','./manifest.webmanifest','./icon.svg','./enhancements.js',
  './integrity-controls.js','./momo-reconciliation.js','./statement-import-engine.js',
  './finance-integrity.js','./backup-validation.js','./import-date.js',
  './business-dashboard.js','./personal-dashboard.js','./financial-planning.js',
  './business-intelligence.js','./ledger-core.js','./global-navigation.js',
  './global-interactions.js','./money-learning.js','./cedi-ux-upgrade.js','./dashboard-overview.js','./dashboard-charts.js','./node_modules/xlsx/dist/xlsx.full.min.js',
  './node_modules/pdfjs-dist/build/pdf.mjs','./node_modules/pdfjs-dist/build/pdf.worker.mjs'
];
const CACHEABLE_PATHS=new Set(FILES.map(file=>new URL(file,self.location.origin).pathname));
const APP_CACHE_PREFIX='cedi-ledger-pro-shell-';

function cacheableResponse(response){
  if(!response||!response.ok||response.type==='opaque')return false;
  const policy=String(response.headers&&response.headers.get('Cache-Control')||'').toLowerCase();
  return !policy.includes('no-store')&&!policy.includes('private');
}
async function saveStaticResponse(request,response){
  if(!cacheableResponse(response))return;
  const url=new URL(request.url);
  if(!CACHEABLE_PATHS.has(url.pathname))return;
  const cache=await caches.open(CACHE);
  await cache.put(request,response.clone());
}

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
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  // Never cache API responses, authenticated/dynamic data, or cross-origin requests.
  if(url.origin!==self.location.origin||url.pathname==='/api'||url.pathname.startsWith('/api/'))return;

  const isAppShell=request.mode==='navigate'||url.pathname==='/'||url.pathname.endsWith('/index.html');
  if(isAppShell){
    event.respondWith((async()=>{
      try{
        const response=await fetch(request);
        if(cacheableResponse(response)){
          const cache=await caches.open(CACHE);
          await cache.put('./index.html',response.clone());
        }
        return response;
      }catch(error){
        const cached=await caches.match('./index.html');
        if(cached)return cached;
        throw error;
      }
    })());
    return;
  }

  if(!CACHEABLE_PATHS.has(url.pathname))return;
  event.respondWith((async()=>{
    const cached=await caches.match(event.request,{ignoreSearch:true});
    if(cached)return cached;
    const response=await fetch(request);
    try{await saveStaticResponse(request,response);}catch(error){/* A cache write must never break a successful asset response. */}
    return response;
  })());
});
