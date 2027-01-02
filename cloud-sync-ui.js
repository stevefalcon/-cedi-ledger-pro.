/* Cedi Ledger Pro — user-controlled encrypted cloud sync panel. */
(function(){
'use strict';
let client=null, cloudUser=null, revision=0, remoteExists=false;
const $=id=>document.getElementById(id);
function bridge(){return window.CediLedgerCloudBridge;}
function status(message,bad=false){const el=$('cediCloudStatus');if(el){el.textContent=message;el.style.color=bad?'#b42335':'#28734f';}}
function panel(){
 if($('cediCloudPanel'))return;
 const b=document.createElement('button');b.type='button';b.id='cediCloudOpen';b.className='btn';b.textContent='☁ Backup & recovery';
 Object.assign(b.style,{position:'fixed',right:'16px',bottom:'76px',zIndex:25,boxShadow:'0 4px 18px #102a4322'});
 b.onclick=()=>{$('cediCloudPanel').hidden=false;};
 document.body.appendChild(b);
 const p=document.createElement('section');p.id='cediCloudPanel';p.hidden=true;
 Object.assign(p.style,{position:'fixed',inset:'0',zIndex:10020,background:'#07182799',display:'grid',placeItems:'center',padding:'16px'});
 p.innerHTML=`<div style="background:#fff;color:#172b4d;width:min(520px,100%);max-height:92vh;overflow:auto;border-radius:16px;padding:22px;box-shadow:0 20px 70px #07182755">
 <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 style="margin:0;font-size:19px">Private cloud ledger</h2><button id="cediCloudClose" class="btn">Close</button></div>
 <p style="font-size:12px;color:#62748a">Optional off-device recovery. Nothing is uploaded until you choose Encrypt & upload and confirm. Your financial ledger is encrypted in this browser before upload. The cloud password and ledger-encryption passphrase are separate; keep the passphrase somewhere safe.</p>
 <div class="field"><label>Email address</label><input id="cediCloudEmail" type="email" autocomplete="username" placeholder="you@example.com"></div>
 <div class="field"><label>Cloud account password</label><input id="cediCloudPassword" type="password" autocomplete="current-password"></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="cediCloudSignIn" class="btn primary">Sign in</button><button id="cediCloudSignUp" class="btn">Create cloud account</button><button id="cediCloudSignOut" class="btn" disabled>Sign out</button></div>
 <hr style="border:0;border-top:1px solid #e3eaf1;margin:16px 0">
 <div class="field"><label>Separate ledger encryption passphrase (minimum 10 characters)</label><input id="cediCloudPhrase" type="password" autocomplete="new-password"></div>
 <p style="font-size:11px;color:#62748a">Keep this passphrase safe. It is not sent to Supabase. Losing it means the encrypted cloud ledger cannot be decrypted.</p>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="cediCloudPush" class="btn primary" disabled>Encrypt &amp; upload this device</button><button id="cediCloudPull" class="btn" disabled>Download &amp; restore cloud ledger</button></div>
 <p id="cediCloudStatus" role="status" aria-live="polite" style="font-size:12px;min-height:18px;margin:12px 0 0"></p>
 </div>`;
 document.body.appendChild(p);
 $('cediCloudClose').onclick=()=>p.hidden=true;
 $('cediCloudSignIn').onclick=()=>authenticate(false);
 $('cediCloudSignUp').onclick=()=>authenticate(true);
 $('cediCloudSignOut').onclick=async()=>{try{await client?.signOut();client=null;cloudUser=null;revision=0;remoteExists=false;buttons();status('Signed out.');}catch(e){status(e.message,true);}};
 $('cediCloudPush').onclick=push;
 $('cediCloudPull').onclick=pull;
}
function buttons(){['cediCloudPush','cediCloudPull','cediCloudSignOut'].forEach(id=>{if($(id))$(id).disabled=!cloudUser;});}
async function authenticate(create){
 try{
  if(!client)client=window.CediCloudSync.createClient();
  const email=$('cediCloudEmail').value.trim(),password=$('cediCloudPassword').value;
  if(!email)throw new Error('Enter your email address.');
  if(create&&!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(password))throw new Error('For a new cloud account, use at least 12 characters with uppercase and lowercase letters, a number and a symbol.');
  if(!create&&password.length<8)throw new Error('Enter your existing cloud account password (at least 8 characters).');
  if(create){
   const result=await client.signUp(email,password);
   if(!result.user)throw new Error('Cloud account creation did not return a user.');
   if(!client.getUser()){status('Account created. If email confirmation is enabled, confirm your email and then sign in.');return;}
  }else await client.signIn(email,password);
  cloudUser=client.getUser();const remote=await client.pull();remoteExists=!!remote;revision=remote?remote.revision:0;
  buttons();status('Signed in as '+(cloudUser.email||email)+'. '+(remote?'Cloud ledger found (revision '+revision+').':'No cloud ledger exists yet.'));
 }catch(e){status(e.message||'Cloud sign-in failed.',true);}
}
async function push(){
 try{
  if(!cloudUser)throw new Error('Sign in to your cloud account first.');
  const phrase=$('cediCloudPhrase').value;
  if(phrase.length<10)throw new Error('Enter a ledger encryption passphrase of at least 10 characters.');
  const api=bridge();if(!api)throw new Error('Local ledger bridge is unavailable.');
  if(remoteExists&&revision===0)throw new Error('Pull the existing cloud ledger before uploading.');
  const approval=remoteExists
   ?'Upload the current device ledger as a new encrypted revision? The existing cloud copy will be replaced.'
   :'Upload an encrypted copy of this device ledger to your private cloud account? No records will be uploaded unless you confirm. Keep your separate encryption passphrase safe; it cannot be reset.';
  if(!window.confirm(approval))return;
  const envelope=await window.CediCloudSync.encryptLedger(api.getLedger(),phrase,cloudUser.id);
  const saved=await client.push(envelope,revision);
  revision=saved.revision;remoteExists=true;status('Encrypted ledger uploaded successfully. Cloud revision '+revision+'.');
 }catch(e){status(e.message||'Cloud upload failed.',true);}
}
async function pull(){
 try{
  if(!cloudUser)throw new Error('Sign in to your cloud account first.');
  const phrase=$('cediCloudPhrase').value;
  if(phrase.length<10)throw new Error('Enter the ledger encryption passphrase used when this cloud ledger was created.');
  const remote=await client.pull();
  if(!remote){remoteExists=false;revision=0;throw new Error('There is no cloud ledger for this account yet.');}
  const api=bridge();if(!api)throw new Error('Local ledger bridge is unavailable.');
  if(!window.confirm('Restore cloud revision '+remote.revision+' over the currently open device ledger? This replaces the in-memory and locally saved ledger after decryption succeeds.'))return;
  const data=await window.CediCloudSync.decryptLedger(remote.payload,phrase,cloudUser.id);
  await api.replaceLedger(data);revision=remote.revision;remoteExists=true;
  status('Cloud ledger decrypted and restored. Revision '+revision+'.');
 }catch(e){status(e.message||'Cloud restore failed.',true);}
}
function boot(){
 if(window.CEDI_DISABLE_CLOUD_SYNC_UI===true)return;
 if(!window.CediCloudSync)return;
 const start=()=>{if(document.body&&!$('cediCloudOpen'))panel();};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
}
boot();
})();