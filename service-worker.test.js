'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const handlers={};
const stores=new Map();
const cacheFor=name=>{
  if(!stores.has(name)){
    const entries=new Map();
    stores.set(name,{
      async addAll(files){for(const file of files)entries.set(new URL(file,'https://app.example').href,new Response('asset:'+file));},
      async put(request,response){entries.set(typeof request==='string'?new URL(request,'https://app.example').href:request.url,response);},
      async match(request){const value=entries.get(typeof request==='string'?new URL(request,'https://app.example').href:request.url);return value&&value.clone();},
      entries
    });
  }
  return stores.get(name);
};
const caches={
  async open(name){return cacheFor(name);},
  async keys(){return [...stores.keys()];},
  async delete(name){return stores.delete(name);},
  async match(request){for(const cache of stores.values()){const found=await cache.match(request);if(found)return found;}return undefined;}
};
let skipWaiting=0,claimed=0;
const self={
  location:{origin:'https://app.example'},
  clients:{async claim(){claimed++;}},
  async skipWaiting(){skipWaiting++;},
  addEventListener(name,fn){handlers[name]=fn;}
};
let online=true,networkCalls=0;
const fakeFetch=async request=>{
  networkCalls++;
  if(!online)throw new Error('offline');
  const url=new URL(typeof request==='string'?request:request.url,'https://app.example');
  if(url.pathname==='/api/health')return new Response('live-api',{headers:{'Cache-Control':'no-store'}});
  if(url.pathname==='/index.html'||url.pathname==='/')return new Response('fresh-shell',{headers:{'Cache-Control':'no-store'}});
  return new Response('fresh:'+url.pathname,{headers:{'Cache-Control':'public, max-age=3600'}});
};
const source=fs.readFileSync(require('node:path').join(__dirname,'sw.js'),'utf8');
vm.runInNewContext(source,{self,caches,fetch:fakeFetch,URL,Response,Promise,Set,String});
const run=async()=>{
  const install={waitUntil(p){this.promise=p;}};
  handlers.install(install);await install.promise;
  assert.equal(skipWaiting,1,'worker should activate after the complete shell is cached');

  await cacheFor('cedi-ledger-pro-shell-old').put('./index.html',new Response('old-shell'));
  await cacheFor('another-app-cache').put('./keep',new Response('keep'));
  const activate={waitUntil(p){this.promise=p;}};
  handlers.activate(activate);await activate.promise;
  assert.equal(stores.has('cedi-ledger-pro-shell-old'),false,'only obsolete Cedi Ledger shell caches should be deleted');
  assert.equal(stores.has('another-app-cache'),false,'all previous origin caches must be removed before the rebuilt app shell is used');
  assert.equal(claimed,1);

  let called=false;
  handlers.fetch({request:new Request('https://app.example/api/health'),respondWith(){called=true;}});
  assert.equal(called,false,'API GET responses must bypass the service worker cache');
  handlers.fetch({request:new Request('https://third-party.example/script.js'),respondWith(){called=true;}});
  assert.equal(called,false,'cross-origin requests must bypass the service worker cache');
  handlers.fetch({request:new Request('https://app.example/file.js',{method:'POST'}),respondWith(){called=true;}});
  assert.equal(called,false,'non-GET requests must bypass the service worker');

  let responsePromise;
  handlers.fetch({request:new Request('https://app.example/index.html',{mode:'same-origin'}),respondWith(p){responsePromise=p;}});
  assert.equal(await (await responsePromise).text(),'fresh-shell','navigation should still return the live response');
  online=false;
  handlers.fetch({request:new Request('https://app.example/index.html?route=/another-route',{mode:'same-origin'}),respondWith(p){responsePromise=p;}});
  assert.equal(await (await responsePromise).text(),'asset:./index.html','no-store navigation responses must not overwrite the precached offline shell');

  online=true;
  handlers.fetch({request:new Request('https://app.example/node_modules/xlsx/dist/xlsx.full.min.js'),respondWith(p){responsePromise=p;}});
  assert.equal(await (await responsePromise).text(),'asset:./node_modules/xlsx/dist/xlsx.full.min.js');
  const before=networkCalls;
  handlers.fetch({request:new Request('https://app.example/node_modules/xlsx/dist/xlsx.full.min.js'),respondWith(p){responsePromise=p;}});
  assert.equal(await (await responsePromise).text(),'asset:./node_modules/xlsx/dist/xlsx.full.min.js');
  assert.equal(networkCalls,before,'static assets should be served from cache without another network request');

  assert.ok(source.includes("url.pathname==='/api'||url.pathname.startsWith('/api/')"),'API exclusion must remain explicit');
  assert.ok(source.includes("policy.includes('no-store')"),'no-store responses must not be cached');
  assert.ok(source.includes("'./money-learning.js'"),'Money Learning Academy module must be part of the offline shell');
  assert.ok(source.includes('full-origin-cache-reset-v44-local-only-v1'),'offline cache must be bumped for local-only mode');
  assert.doesNotMatch(source,/cloud-sync(?:-ui)?\\.js|optional-encrypted-cloud-recovery/i,'cloud account and recovery scripts must not be precached');
  assert.ok(source.includes('full-origin-cache-reset-v44'),'offline cache must refresh the runtime parser recovery change');
  const indexHtml=fs.readFileSync(require('node:path').join(__dirname,'index.html'),'utf8');
  assert.ok(indexHtml.includes('databank-pdf-recovery-v22'),'the app shell must request the refreshed DataBank parser URL');
  assert.ok(source.includes('susu-removal-google-auth-cleanup-v1'),'the offline cache must be versioned so clients receive the removed-feature and authentication cleanup');
  assert.ok(source.includes('motor-pay-data-bundles-v6-dashboard-month-select-v5-learning-academy-26-lessons-v1'),'the offline cache must be bumped for Motor Pay and dashboard month-selector fixes');
  console.log('Service worker tests passed: offline shell, API isolation, same-origin policy, cache cleanup and static asset caching.');
};
run().catch(error=>{console.error(error);process.exitCode=1;});
