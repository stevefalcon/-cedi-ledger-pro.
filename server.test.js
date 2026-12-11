const assert=require('node:assert/strict');
const {createServer}=require('../server');
(async()=>{
  process.env.AI_GATE_TOKEN='test-token-'+'x'.repeat(40);
  process.env.GEMINI_API_KEY='test-gemini-key';
  process.env.GEMINI_MODEL='gemini-3.5-flash-lite';
  delete process.env.OPENAI_API_KEY;
  let calls=0,lastBody=null,lastHeaders=null,lastUrl='';
  const fakeFetch=async(url,opts)=>{calls++;lastUrl=url;lastHeaders=opts.headers;lastBody=JSON.parse(opts.body);return {ok:true,status:200,json:async()=>({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:'Gemini test response'}]}]})};};
  const server=createServer({fetchImpl:fakeFetch,publicDir:require('node:os').tmpdir()});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  async function post(body,token=process.env.AI_GATE_TOKEN,origin='',proto=''){const headers={'Content-Type':'application/json','X-Cedi-AI-Token':token};if(origin)headers.Origin=origin;if(proto)headers['X-Forwarded-Proto']=proto;return fetch(base+'/api/ai',{method:'POST',headers,body:JSON.stringify(body)});}
  try{
    let health=await fetch(base+'/api/health');let healthJson=await health.json();assert.equal(health.status,200);assert.deepEqual(healthJson,{ok:true,service:'cedi-ledger-pro',version:require('../package.json').version});assert.equal(health.headers.get('cache-control'),'no-store');
    let r=await post({task:'ping'});let j=await r.json();assert.equal(r.status,200);assert.equal(j.configured,true);assert.equal(j.provider,'Gemini');assert.equal(j.model,'gemini-3.5-flash-lite');
    assert.equal(r.headers.get('x-content-type-options'),'nosniff');
    assert.equal(r.headers.get('x-frame-options'),'DENY');
    assert.equal(r.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
    assert.equal(r.headers.get('permissions-policy'),'camera=(self), microphone=(), geolocation=()');
    assert.equal(r.headers.get('strict-transport-security'),null,'HSTS must not be sent on unencrypted local HTTP');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://localhost','https');assert.equal(r.headers.get('strict-transport-security'),'max-age=31536000; includeSubDomains','HTTPS requests must receive HSTS');
    r=await fetch(base+'/api/ai',{method:'OPTIONS',headers:{Origin:'https://localhost','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-cedi-ai-token'}});
    assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'https://localhost');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://localhost');assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),'https://localhost');
    r=await post({task:'ping'},process.env.AI_GATE_TOKEN,'https://untrusted.example');assert.equal(r.status,403);

    r=await post({task:'coach',payload:{question:'How do I save?',snapshot:{cash:200}}});j=await r.json();assert.equal(r.status,200);assert.equal(j.output_text,'Gemini test response');assert.equal(lastUrl,'https://generativelanguage.googleapis.com/v1beta/interactions');assert.equal(lastHeaders['x-goog-api-key'],'test-gemini-key');assert.equal(lastHeaders['Api-Revision'],'2026-05-20');assert.equal(lastBody.model,'gemini-3.5-flash-lite');assert.equal(lastBody.store,false);assert.equal(lastBody.system_instruction.includes('financial educator'),true);assert.equal(lastBody.input.includes('How do I save?'),true);assert.equal(calls,1);
    r=await post({task:'categorize',payload:{rawText:'Blue Penguin received GHS 45.00'} });j=await r.json();assert.equal(r.status,200);assert.equal(lastBody.system_instruction.includes('Blue Penguin'),true);assert.equal(lastBody.system_instruction.includes('Blue Penguin is an ordinary transaction counterparty.'),true);assert.equal(lastBody.system_instruction.includes('kind=transaction'),true);assert.equal(lastBody.system_instruction.includes('category=Other'),true);assert.equal(lastBody.system_instruction.includes('Never classify Blue Penguin as investment, forex, trading'),true);assert.equal(lastBody.system_instruction.includes('investmentTrade'),true);assert.equal(lastBody.system_instruction.includes('Keep executed-but-unsettled trades unsettled'),true);assert.equal(lastBody.system_instruction.includes('investmentHolding'),true);assert.equal(lastBody.system_instruction.includes('investmentPortfolioSnapshot'),true);assert.equal(lastBody.system_instruction.includes('coconutCost'),true);assert.equal(lastBody.system_instruction.includes('average cost, market price, market value'),true);assert.equal(lastBody.input.includes('Blue Penguin received GHS 45.00'),true);assert.equal(calls,2);
    r=await post({task:'coach'},'wrong-token');assert.equal(r.status,401);
    r=await post({task:'unknown'});assert.equal(r.status,400);
    r=await post({task:'categorize',payload:{rawText:'x'.repeat(100001)}});assert.equal(r.status,400);
    r=await post({task:'receipt',payload:{mimeType:'image/svg+xml',imageBase64:'AAAA'}});assert.equal(r.status,400);
    r=await post({task:'receipt',payload:{mimeType:'image/jpeg',imageBase64:'AAAA'}});j=await r.json();assert.equal(r.status,200);assert.ok(lastBody.input.some(x=>x.type==='image'&&x.mime_type==='image/jpeg'&&x.data==='AAAA'));
    console.log('Pocket Finance v2.22.17 Gemini backend tests passed: ping, server-side key header, Interactions API request, text extraction, token auth, task allowlist, size checks and receipt image conversion.');
  } finally {server.close();}
})().catch(e=>{console.error(e);process.exit(1);});