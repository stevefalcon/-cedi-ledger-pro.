const assert=require('node:assert/strict');
const {createServer}=require('./server');
(async()=>{
  process.env.AI_GATE_TOKEN='test-token-'+'x'.repeat(40);
  process.env.GEMINI_API_KEY='test-gemini-key';
  process.env.GEMINI_MODEL='gemini-3.5-flash-lite';
  delete process.env.OPENAI_API_KEY;
  let calls=0,lastBody=null,lastHeaders=null,lastUrl='',lastSignal=null;
  const fakeFetch=async(url,opts)=>{calls++;lastUrl=url;lastHeaders=opts.headers;lastBody=JSON.parse(opts.body);lastSignal=opts.signal;return {ok:true,status:200,json:async()=>({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:'Gemini test response'}]}]})};};
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
  const publicDir=fs.mkdtempSync(path.join(os.tmpdir(),'cedi-ledger-public-'));
  fs.writeFileSync(path.join(publicDir,'index.html'),'<h1>Cedi Ledger Pro</h1>');
  fs.writeFileSync(path.join(publicDir,'money-learning.js'),'window.CediMoneyLearning={ready:true};');
  for(const asset of ['dashboard-charts.js','cedi-ux-upgrade.js','dashboard-overview.js'])fs.writeFileSync(path.join(publicDir,asset),'window.CediTestAsset=true;');
  fs.writeFileSync(path.join(publicDir,'.env'),'GEMINI_API_KEY=must-not-leak');
  fs.writeFileSync(path.join(publicDir,'server.js'),'internal server code');
  fs.writeFileSync(path.join(publicDir,'package.json'),'{"private":true}');
  fs.mkdirSync(path.join(publicDir,'node_modules/xlsx/dist'),{recursive:true});
  fs.writeFileSync(path.join(publicDir,'node_modules/xlsx/dist/xlsx.full.min.js'),'window.XLSX={version:"0.20.3"};');
  fs.mkdirSync(path.join(publicDir,'node_modules/pdfjs-dist/build'),{recursive:true});
  fs.writeFileSync(path.join(publicDir,'node_modules/pdfjs-dist/build/pdf.mjs'),'export const version="6.5.438";');
  fs.writeFileSync(path.join(publicDir,'node_modules/pdfjs-dist/build/pdf.worker.mjs'),'');
  const outsideSecret=path.join(os.tmpdir(),'cedi-ledger-external-secret-'+process.pid);
  fs.writeFileSync(outsideSecret,'must-not-be-served');
  fs.symlinkSync(outsideSecret,path.join(publicDir,'icon.svg'));
  const server=createServer({fetchImpl:fakeFetch,publicDir});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  assert.equal(server.headersTimeout,15000,'HTTP headers must have a bounded timeout');
  assert.equal(server.requestTimeout,65000,'HTTP requests must have a bounded body timeout');
  assert.equal(server.keepAliveTimeout,5000,'idle keep-alive connections must be bounded');
  const base='http://127.0.0.1:'+server.address().port;
  async function post(body,token=process.env.AI_GATE_TOKEN,origin='',proto=''){const headers={'Content-Type':'application/json','X-Cedi-AI-Token':token};if(origin)headers.Origin=origin;if(proto)headers['X-Forwarded-Proto']=proto;return fetch(base+'/api/ai',{method:'POST',headers,body:JSON.stringify(body)});}
  try{
    let health=await fetch(base+'/api/health');let healthJson=await health.json();assert.equal(health.status,200);assert.deepEqual(healthJson,{ok:true,service:'cedi-ledger-pro',version:require('./package.json').version,commit:process.env.RENDER_GIT_COMMIT||process.env.GITHUB_SHA||null});assert.equal(health.headers.get('cache-control'),'no-store');
    for(const healthPath of ['/api/health/','/api/health?check=1','/api/health/?check=1']){const normalized=await fetch(base+healthPath);assert.equal(normalized.status,200,healthPath+' should resolve to the health route');assert.deepEqual(await normalized.json(),healthJson);}
    let staticPage=await fetch(base+'/');assert.equal(staticPage.status,200);assert.match(await staticPage.text(),/Cedi Ledger Pro/);
    const staticEtag=staticPage.headers.get('etag');assert.ok(staticEtag,'static assets must expose an entity tag');
    let unchanged=await fetch(base+'/',{headers:{'If-None-Match':staticEtag}});assert.equal(unchanged.status,304,'unchanged static assets should support conditional requests');assert.equal(await unchanged.text(),'');
    let head=await fetch(base+'/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('etag'),staticEtag);assert.equal(await head.text(),'','HEAD requests must not return an asset body');
    let learningAsset=await fetch(base+'/money-learning.js');assert.equal(learningAsset.status,200);assert.match(await learningAsset.text(),/CediMoneyLearning/);
    for(const asset of ['dashboard-charts.js','cedi-ux-upgrade.js','dashboard-overview.js']){const response=await fetch(base+'/'+asset);assert.equal(response.status,200,asset+' must be served because index.html loads it');assert.ok((await response.text()).length>0,asset+' must not be empty');}
    let xlsxAsset=await fetch(base+'/node_modules/xlsx/dist/xlsx.full.min.js');assert.equal(xlsxAsset.status,200);assert.match(await xlsxAsset.text(),/0.20.3/);
    let pdfAsset=await fetch(base+'/node_modules/pdfjs-dist/build/pdf.mjs');assert.equal(pdfAsset.status,200);assert.match(pdfAsset.headers.get('content-type'),/javascript/);
    let pdfWorker=await fetch(base+'/node_modules/pdfjs-dist/build/pdf.worker.mjs');assert.equal(pdfWorker.status,200);
    let symlinkEscape=await fetch(base+'/icon.svg');assert.equal(symlinkEscape.status,404,'public symlinks must not expose files outside the public root');
    for(const privatePath of ['/.env','/server.js','/package.json','/server.test.js','/%2eenv','/%2e%2e/server.js']){const hidden=await fetch(base+privatePath);assert.equal(hidden.status,404,'private path must not be served: '+privatePath);}
    let j,r=await post({task:'ping'});j=await r.json();assert.equal(r.status,200);assert.equal(j.configured,true);assert.equal(j.provider,'Gemini');assert.equal(j.model,'gemini-3.5-flash-lite');
    assert.equal(r.headers.get('x-content-type-options'),'nosniff');
    assert.equal(r.headers.get('x-frame-options'),'DENY');
    assert.equal(r.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
    assert.equal(r.headers.get('permissions-policy'),'camera=(self), microphone=(), geolocation=()');
    const cspReportOnly=r.headers.get('content-security-policy-report-only');
    assert.ok(cspReportOnly,'static and AI responses must expose a CSP monitoring policy');
    for(const directive of ["default-src 'self'","object-src 'none'","frame-ancestors 'none'","worker-src 'self' blob:","https://generativelanguage.googleapis.com","https://accounts.google.com","https://cdn.jsdelivr.net"])assert.ok(cspReportOnly.includes(directive),'CSP monitoring policy must include '+directive);
    assert.equal(r.headers.get('content-security-policy'),null,'CSP remains report-only until browser compatibility reports are reviewed');
    assert.equal(r.headers.get('strict-transport-security'),null,'HSTS must not be sent on unencrypted local HTTP');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://localhost','https');assert.equal(r.headers.get('strict-transport-security'),'max-age=31536000; includeSubDomains','HTTPS requests must receive HSTS');
    r=await fetch(base+'/api/ai',{method:'OPTIONS',headers:{Origin:'https://localhost','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-cedi-ai-token'}});
    assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'https://localhost');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://localhost');assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://localhost');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://untrusted.example');assert.equal(r.status,403);

    r=await post({task:'coach',payload:{question:'How do I save?',snapshot:{cash:200}}});j=await r.json();assert.equal(r.status,200);assert.equal(j.output_text,'Gemini test response');assert.equal(lastUrl,'https://generativelanguage.googleapis.com/v1beta/interactions');assert.equal(lastHeaders['x-goog-api-key'],'test-gemini-key');assert.equal(lastHeaders['Api-Revision'],'2026-05-20');assert.equal(lastBody.model,'gemini-3.5-flash-lite');assert.equal(lastBody.store,false);assert.equal(lastBody.system_instruction.includes('Answer only the user’s question'),true);assert.equal(lastBody.system_instruction.includes('normally 1–3 short sentences'),true);assert.equal(lastBody.system_instruction.includes('3–5 practical steps'),false);assert.equal(lastBody.system_instruction.includes('one mistake to avoid'),false);assert.equal(lastBody.input.includes('How do I save?'),true);
    r=await post({task:'review',payload:{snapshot:{income:100,expenses:50}}});j=await r.json();assert.equal(r.status,200);assert.equal(lastBody.system_instruction.includes('Answer exactly what the user requests'),true);assert.equal(lastBody.system_instruction.includes('three practical actions'),false);assert.equal(calls,2);assert.ok(lastSignal instanceof AbortSignal,'Gemini requests must have a bounded timeout signal');
    r=await post({task:'categorize',payload:{rawText:'Blue Penguin received GHS 45.00'} });j=await r.json();assert.equal(r.status,200);assert.equal(lastBody.system_instruction.includes('Blue Penguin'),true);assert.equal(lastBody.system_instruction.includes('Blue Penguin is an ordinary transaction counterparty.'),true);assert.equal(lastBody.system_instruction.includes('kind=transaction'),true);assert.equal(lastBody.system_instruction.includes('category=Other'),true);assert.equal(lastBody.system_instruction.includes('Never classify Blue Penguin as investment, forex, trading'),true);assert.equal(lastBody.system_instruction.includes('investmentTrade'),true);assert.equal(lastBody.system_instruction.includes('Keep executed-but-unsettled trades unsettled'),true);assert.equal(lastBody.system_instruction.includes('investmentHolding'),true);assert.equal(lastBody.system_instruction.includes('investmentPortfolioSnapshot'),true);
    for(const field of ['sourceEngine','src','sourceAccountNumber','sourceTransactionType','sourceDirection','sourceCounterparty','statementRaw','statementTime','statementBalanceBefore','statementBalanceAfter','statementFee','statementLevy'])assert.ok(lastBody.system_instruction.includes(field),'AI fallback schema must expose MoMo source field '+field);
    assert.ok(lastBody.system_instruction.includes('MTN MoMo'),'AI fallback must preserve the MTN MoMo source identity');
    assert.ok(lastBody.system_instruction.includes('FROM ACCT for an outgoing movement, TO ACCT for an incoming movement'),'AI fallback must preserve the account-holder wallet, not the counterparty wallet');
    assert.ok(lastBody.system_instruction.includes('The app-selected account field is not the sourceAccountNumber'),'AI fallback must distinguish app account selection from statement wallet identity');
    assert.ok(lastBody.system_instruction.includes('Never match, link, synchronize, mirror, or infer an MTN MoMo wallet transaction from an IC Wealth'),'AI categorisation must treat MoMo and IC Wealth statements as independent sources');
    assert.ok(lastBody.system_instruction.includes('The sole cross-mode exception is a genuine loan disbursement or loan repayment'),'only genuine MoMo loans and repayments may update Loans & Debts');
    assert.ok(!lastBody.system_instruction.includes('Link IC Wealth contributions/withdrawals to matching MoMo wallet movements'),'AI categorisation must not auto-link IC Wealth movements to MoMo');assert.equal(lastBody.system_instruction.includes('coconutCost'),true);assert.equal(lastBody.system_instruction.includes('average cost, market price, market value'),true);assert.equal(lastBody.input.includes('Blue Penguin received GHS 45.00'),true);assert.equal(calls,3);
    r=await post({task:'coach'},'wrong-token');assert.equal(r.status,401);
    r=await post({task:'unknown'});assert.equal(r.status,400);
    r=await post(null);assert.equal(r.status,400,'null JSON bodies must be rejected safely');
    r=await post({task:'coach',payload:[]});assert.equal(r.status,400,'array payloads must be rejected before task handling');
    r=await post({task:'categorize',payload:{rawText:'x'.repeat(100001)}});assert.equal(r.status,400);
    r=await post({task:'receipt',payload:{mimeType:'image/svg+xml',imageBase64:'AAAA'}});assert.equal(r.status,400);
    r=await post({task:'receipt',payload:{mimeType:'image/jpeg',imageBase64:'AAAA'}});j=await r.json();assert.equal(r.status,200);assert.ok(lastBody.input.some(x=>x.type==='image'&&x.mime_type==='image/jpeg'&&x.data==='AAAA'));
    console.log('Pocket Finance Gemini backend tests passed: auth, CORS, AI request, private-file denial, static allowlist, traversal and receipt validation.');
  } finally {server.close();fs.rmSync(publicDir,{recursive:true,force:true});fs.rmSync(outsideSecret,{force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
