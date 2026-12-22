/* Cedi Ledger Pro v2.21 enhancements.
   Additive UI layer: does not rewrite or migrate existing financial entries. */
(function(){
  'use strict';
  const byId=id=>document.getElementById(id);
  const escText=value=>String(value==null?'':value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const prefs=()=>db.notificationPrefs||(db.notificationPrefs={inApp:true,push:false,dueDates:true,customerDebts:true,lowStock:true,backupHealth:true,dailySummary:false});
  const ensureStore=()=>{db.notifications=db.notifications||[];db.notificationMeta=db.notificationMeta||{};};
  const dayDelta=date=>Math.round((new Date(String(date)+'T00:00:00')-new Date(today+'T00:00:00'))/86400000);
  const localDay=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const validReminderDate=value=>{const s=String(value||''),m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);if(!m)return false;const y=Number(m[1]),mo=Number(m[2]),day=Number(m[3]),d=new Date(y,mo-1,day);return d.getFullYear()===y&&d.getMonth()===mo-1&&d.getDate()===day;};
  const validReminderTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value||''));
  function pushNote(title,body){
    if(!('Notification' in window)||Notification.permission!=='granted')return;
    const options={body:String(body||''),icon:'./icon.svg',tag:'cedi-ledger-pro-'+String(title||'alert').slice(0,60)};
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration){
      navigator.serviceWorker.getRegistration().then(reg=>{
        if(reg&&reg.showNotification)return reg.showNotification(String(title||'Cedi Ledger Pro'),options);
        new Notification(String(title||'Cedi Ledger Pro'),options);
      }).catch(()=>{try{new Notification(String(title||'Cedi Ledger Pro'),options);}catch(e){}});
    }else{try{new Notification(String(title||'Cedi Ledger Pro'),options);}catch(e){}}
  }
  function reminderOccurrence(reminder,now=new Date()){
    if(!reminder||!validReminderDate(reminder.date)||reminder.active===false)return null;
    const time=validReminderTime(reminder.time)?String(reminder.time):'09:00';
    const start=new Date(String(reminder.date)+'T'+time+':00');
    if(!Number.isFinite(start.getTime())||now<start)return null;
    const todayAt=new Date(now.getFullYear(),now.getMonth(),now.getDate(),Number(time.slice(0,2)),Number(time.slice(3,5)));
    if(now<todayAt)return null;
    const repeat=reminder.repeat||'none';
    if(repeat==='daily')return localDay(now);
    if(repeat==='weekly')return now.getDay()===start.getDay()?localDay(now):null;
    if(repeat==='monthly'){
      const lastDay=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
      return now.getDate()===Math.min(start.getDate(),lastDay)?localDay(now):null;
    }
    return localDay(start);
  }
  const addCandidate=(arr,key,title,body,level,page)=>arr.push({key,title,body,level,page});
  function candidates(){
    const p=prefs(),out=[];
    if(p.dueDates!==false){
      (db.debts||[]).forEach(d=>{
        const due=Number(d.balance||0);
        if(!d.due||due<=0)return;
        const days=dayDelta(d.due);
        if(days>3)return;
        const action=d.direction==='I owe'?'Repayment due':'Collection expected';
        addCandidate(out,'debt:'+d.id+':'+d.due+':'+due,action+': '+(d.person||'Debt'),
          (days<0?'Overdue by '+Math.abs(days)+' day(s).':days===0?'Due today.':'Due in '+days+' day(s).')+' Amount: '+money(due),
          days<0?'high':'medium','debts');
      });
    }
    if(p.customerDebts!==false){
      const grouped={};
      ['palm','coconut'].forEach(kind=>(db.business[kind].sales||[]).forEach(s=>{
        const due=saleOutstanding(s),age=Math.max(0,dayDelta(s.date||today));
        if(due<=0||age<14)return;
        const name=canon(s.customer)||'Unidentified customer';
        const g=grouped[name]||(grouped[name]={amount:0,count:0,oldest:0});
        g.amount=r2(g.amount+due);g.count++;g.oldest=Math.max(g.oldest,age);
      }));
      Object.keys(grouped).forEach(name=>{
        const g=grouped[name];
        addCandidate(out,'customer:'+name+':'+g.amount,'Customer payment overdue',
          name+' has '+money(g.amount)+' outstanding across '+g.count+' sale(s). Oldest: '+g.oldest+' days.',
          'medium','customers');
      });
    }
    if(p.lowStock!==false){
      (db.stock||[]).forEach(item=>{
        const qty=Number(item.qty||0),min=Number(item.min||0);
        if(qty<=min)addCandidate(out,'stock:'+(item.id||item.name)+':'+qty,'Low stock: '+(item.name||'Item'),
          'Recorded quantity '+qty+' is at or below the minimum of '+min+'.','medium','stock');
      });
    }
    if(p.backupHealth!==false){
      if(db.storageMeta&&db.storageMeta.vaultStatus==='failed')
        addCandidate(out,'storage-failed:'+String(db.storageMeta.lastVaultError||'failed'),
          'Backup/storage needs attention','The secondary local recovery copy failed. Check storage and download a separate backup.','high','settings');
      const saved=db.storageMeta&&db.storageMeta.lastLocalSave;
      if(saved){
        const age=Math.floor((Date.now()-new Date(saved).getTime())/86400000);
        if(age>=7)addCandidate(out,'backup-stale:'+saved,'Backup check recommended',
          'The last recorded local save is '+age+' days old. Verify storage and download a separate backup.','medium','settings');
      }
    }
    // Flag only objectively invalid values; never auto-correct a financial record.
    (db.transactions||[]).forEach(t=>{
      if(!Number.isFinite(Number(t.amount))||Number(t.amount)<0)
        addCandidate(out,'invalid-tx:'+t.id,'Transaction needs review',
          'A transaction has a negative or invalid amount. Open Transactions and verify the source record.','high','transactions');
    });
    ['palm','coconut'].forEach(kind=>(db.business[kind].sales||[]).forEach(s=>{
      if(Number(s.paid||0)>Number(s.total||0)+0.02)
        addCandidate(out,'overpaid-sale:'+kind+':'+s.id,'Sale payment needs review',
          'Recorded payments exceed the sale total for '+(s.customer||'an unnamed customer')+'. Verify receipts before editing.','high',kind);
    }));
    return out;
  }
  function updateBadge(){
    const unread=(db.notifications||[]).filter(n=>!n.read).length;
    const el=byId('notificationBadge');
    if(el){el.textContent=unread>99?'99+':String(unread);el.style.display=unread?'inline-block':'none';}
  }
  function checkCustomReminders(){
    if(!Array.isArray(db.userReminders)||!db.userReminders.length)return;
    const now=new Date(),p=prefs();let changed=false;
    db.userReminders.forEach(r=>{
      if(!r||r.active===false)return;
      const occurrence=reminderOccurrence(r,now);if(!occurrence||r.lastFired===occurrence)return;
      const key='custom-reminder:'+r.id+':'+occurrence;
      r.lastFired=occurrence;changed=true;
      if(db.notifications.some(n=>n.key===key))return;
      const item={id:id(),key,title:'Reminder: '+r.title,body:(r.notes?r.notes+' · ':'')+'Scheduled '+r.date+' at '+(r.time||'09:00'),level:'medium',page:'settings',createdAt:now.toISOString(),read:false};
      if(p.inApp!==false)db.notifications.unshift(item);
      if(p.push&&'Notification' in window&&Notification.permission==='granted')pushNote(item.title,item.body);
    });
    if(changed){if(db.notifications.length>200)db.notifications.length=200;persist();updateBadge();}
  }
  function renderUserReminders(){
    const list=byId('userReminderList');if(!list)return;
    const rows=Array.isArray(db.userReminders)?db.userReminders.slice().sort((a,b)=>(String(a.date)+String(a.time)).localeCompare(String(b.date)+String(b.time))):[];
    list.innerHTML=rows.length?rows.map(r=>'<div class="histrow" style="gap:8px;align-items:center"><span style="min-width:0;flex:1"><b>'+escText(r.title)+'</b><small class="muted" style="display:block">'+escText(r.date)+' · '+escText(r.time||'09:00')+' · '+escText(r.repeat||'none')+(r.active===false?' · Paused':' · Active')+'</small>'+(r.notes?'<small class="muted">'+escText(r.notes)+'</small>':'')+'</span><button class="btn sm" data-reminder-toggle="'+escText(r.id)+'">'+(r.active===false?'Resume':'Pause')+'</button><button class="btn sm danger" data-reminder-delete="'+escText(r.id)+'">Delete</button></div>').join(''):'<div class="empty">No personal reminders created yet.</div>';
  }
  function addUserReminder(){
    const title=String(byId('userReminderTitle')?.value||'').trim(),date=String(byId('userReminderDate')?.value||''),time=String(byId('userReminderTime')?.value||'09:00'),repeat=String(byId('userReminderRepeat')?.value||'none'),notes=String(byId('userReminderNotes')?.value||'').trim();
    if(!title||!validReminderDate(date)||!validReminderTime(time)||!['none','daily','weekly','monthly'].includes(repeat)){notify('Enter a reminder title, valid calendar date and time.');return;}
    const when=new Date(date+'T'+time+':00');if(!Number.isFinite(when.getTime())){notify('Choose a valid reminder date.');return;}
    db.userReminders=Array.isArray(db.userReminders)?db.userReminders:[];
    db.userReminders.push({id:id(),title,date,time,repeat,notes,active:true,lastFired:''});persist();
    if(byId('userReminderTitle'))byId('userReminderTitle').value='';if(byId('userReminderNotes'))byId('userReminderNotes').value='';
    renderUserReminders();notify('Reminder saved. It will alert when Cedi Ledger Pro is open.');
  }
  function reminderListAction(e){
    const toggle=e.target.closest('[data-reminder-toggle]'),remove=e.target.closest('[data-reminder-delete]');if(!toggle&&!remove)return;
    const target=toggle||remove,idv=target.dataset.reminderToggle||target.dataset.reminderDelete;
    const row=(db.userReminders||[]).find(r=>r.id===idv);if(!row)return;
    if(remove){if(!confirm('Delete this reminder?'))return;db.userReminders=db.userReminders.filter(r=>r.id!==idv);}
    else row.active=row.active===false;
    persist();renderUserReminders();
  }
  function refresh(){
    if(typeof db==='undefined'||!db||typeof activeAccount==='undefined'||!activeAccount)return;
    ensureStore();
    checkCustomReminders();
    if(prefs().inApp===false){updateBadge();return;}
    const seen=new Set(db.notifications.map(n=>n.key));
    let added=0;
    candidates().forEach(c=>{
      if(seen.has(c.key))return;
      const item={id:id(),key:c.key,title:c.title,body:c.body,level:c.level,page:c.page,createdAt:new Date().toISOString(),read:false};
      db.notifications.unshift(item);seen.add(c.key);added++;
      if(prefs().push&&'Notification' in window&&Notification.permission==='granted'){
        try{pushNote(item.title,item.body);}catch(e){}
      }
    });
    if(prefs().dailySummary){
      const stamp=today;
      if(db.notificationMeta.dailySummary!==stamp){
        const month=monthKey(),personal=db.accounts.filter(a=>wsOf(a)==='personal'),business=db.accounts.filter(a=>wsOf(a)==='business');
        const pids=new Set(personal.map(a=>a.id)),bids=new Set(business.map(a=>a.id));
        const tx=db.transactions.filter(t=>t.date===today&&!isMomoTransaction(t));
        const income=sum(tx.filter(t=>t.type==='Income'&&pids.has(t.account)),t=>t.amount);
        const expense=sum(tx.filter(t=>t.type==='Expense'&&pids.has(t.account)),t=>t.amount);
        const palm=sum(db.business.palm.sales.filter(x=>x.date===today),x=>x.total);
        const coconut=sum(db.business.coconut.sales.filter(x=>x.date===today),x=>x.total);
        const body='Personal income '+money(income)+', personal expenses '+money(expense)+'. Palm oil sales '+money(palm)+', coconut sales '+money(coconut)+'.';
        db.notifications.unshift({id:id(),key:'daily-summary:'+stamp,title:'Daily financial summary',body,level:'info',page:'dashboard',createdAt:new Date().toISOString(),read:false});
        db.notificationMeta.dailySummary=stamp;added++;
      }
    }
    if(db.notifications.length>200)db.notifications.length=200;
    if(added)persist();
    updateBadge();
  }
  function openCentre(){
    ensureStore();refresh();
    const old=byId('cediNotificationPanel');if(old)old.remove();
    const panel=document.createElement('div');panel.id='cediNotificationPanel';
    panel.style.cssText='position:fixed;inset:0;z-index:120;background:rgba(5,18,28,.58);display:grid;place-items:center;padding:14px';
    const rows=db.notifications.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    const unread=rows.filter(n=>!n.read).length;
    panel.innerHTML='<section style="width:min(680px,100%);max-height:88vh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:16px;padding:18px;box-shadow:0 20px 60px #0004">'
      +'<div class="cardtitle"><div><h3 style="margin:0">Notifications</h3><small class="muted">'+unread+' unread · Alerts from your saved records</small></div><button class="btn" data-close>Close</button></div>'
      +'<div class="actions" style="margin:10px 0"><button class="btn" data-readall>Mark all read</button><button class="btn" data-clear>Clear read</button><button class="btn" data-settings>Notification settings</button></div>'
      +(rows.length?rows.map(n=>'<div class="notification-item '+(n.read?'':'unread')+'"><span class="notification-dot" style="'+(n.read?'background:var(--line)':'')+'"></span><div style="flex:1;min-width:0"><b>'+escText(n.title)+'</b><p>'+escText(n.body)+'</p><div class="meta">'+escText(n.createdAt?new Date(n.createdAt).toLocaleString('en-GH'):'')+' · '+escText(n.level||'info')+'</div></div><div style="display:grid;gap:5px"><button class="btn sm" data-open="'+escText(n.id)+'">Open</button>'+(n.read?'':'<button class="btn sm" data-read="'+escText(n.id)+'">Read</button>')+'</div></div>').join(''):'<div class="empty">No alerts right now. Alerts will appear when your records meet the reminder rules.</div>')
      +'<p class="small muted" style="margin-top:12px">Browser alerts require permission. They are delivered while the app is active; background push when the app is closed needs a separate push service.</p></section>';
    document.body.appendChild(panel);
    panel.addEventListener('click',e=>{
      if(e.target===panel||e.target.closest('[data-close]')){panel.remove();return;}
      if(e.target.closest('[data-readall]')){db.notifications.forEach(n=>n.read=true);persist();panel.remove();openCentre();return;}
      if(e.target.closest('[data-clear]')){db.notifications=db.notifications.filter(n=>!n.read);persist();panel.remove();openCentre();return;}
      if(e.target.closest('[data-settings]')){panel.remove();go('settings');return;}
      const read=e.target.closest('[data-read]');if(read){const n=db.notifications.find(x=>x.id===read.dataset.read);if(n)n.read=true;persist();panel.remove();openCentre();return;}
      const open=e.target.closest('[data-open]');if(open){const n=db.notifications.find(x=>x.id===open.dataset.open);if(n){n.read=true;persist();const target=n.page||'dashboard';panel.remove();go(target);}}
    });
  }
  function search(value){
    const box=byId('globalSearchResults');if(!box)return;
    const q=String(value||'').trim().toLowerCase();
    if(q.length<2){box.hidden=true;return;}
    const found=[],add=(title,sub,target)=>found.push({title,sub,target});
    (db.transactions||[]).forEach(t=>{
      const account=db.accounts.find(a=>a.id===t.account);
      if((String(t.description||'')+' '+String(t.category||'')+' '+String(t.notes||'')+' '+(account?.name||'')).toLowerCase().includes(q))
        add(t.description||'Transaction',t.date+' · '+t.category+' · '+money(t.amount),'transactions');
    });
    (db.accounts||[]).forEach(a=>{if((a.name+' '+a.type).toLowerCase().includes(q))add(a.name,'Wallet · '+money(balance(a)),'accounts');});
    (typeof custRows==='function'?custRows():[]).forEach(c=>{if(c.name.toLowerCase().includes(q))add(c.name,'Customer balance · '+money(c.owed),'customers');});
    (db.debts||[]).forEach(d=>{if(String(d.person||'').toLowerCase().includes(q))add(d.person,(d.direction||'Debt')+' · '+money(d.balance||0),'debts');});
    ['palm','coconut'].forEach(k=>(db.business[k].sales||[]).forEach(x=>{if(String(x.customer||'').toLowerCase().includes(q))add(x.customer,(k==='palm'?'Palm oil':'Coconut')+' sale · '+x.date+' · '+money(x.total),k);}));
    (db.suppliers||[]).forEach(x=>{if(String(x.name||'').toLowerCase().includes(q))add(x.name,'Supplier','palm');});
    box.innerHTML=found.length?found.slice(0,12).map(x=>'<button data-target="'+x.target+'"><b>'+escText(x.title)+'</b><small>'+escText(x.sub)+'</small></button>').join(''):'<div class="empty">No matching records found.</div>';
    box.hidden=false;
    box.querySelectorAll('[data-target]').forEach(btn=>btn.addEventListener('click',()=>{box.hidden=true;const input=byId('globalSearch');if(input)input.value='';go(btn.dataset.target);}));
  }
  function closeSearch(){const box=byId('globalSearchResults');if(box)box.hidden=true;}
  function settingsCard(){
    return '<section class="card" id="cediNotificationSettings"><div class="cardtitle"><h3>Notifications & display</h3></div>'
      +'<p class="small muted">Choose which financial events create alerts. Browser notifications appear while the app is active. Background push when the app is closed requires a separately configured push service.</p>'
      +'<label class="prefrow"><input type="checkbox" id="prefInApp" '+(prefs().inApp!==false?'checked':'')+'> In-app notification centre</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefDue" '+(prefs().dueDates!==false?'checked':'')+'> Loan and repayment due dates</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefDebts" '+(prefs().customerDebts!==false?'checked':'')+'> Customer balances overdue 14+ days</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefStock" '+(prefs().lowStock!==false?'checked':'')+'> Low-stock warnings</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefBackup" '+(prefs().backupHealth!==false?'checked':'')+'> Backup and storage warnings</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefDaily" '+(prefs().dailySummary?'checked':'')+'> Daily financial summary</label>'
      +'<label class="prefrow"><input type="checkbox" id="prefPush" '+(prefs().push?'checked':'')+'> Browser notifications</label>'
      +'<div class="nest"><div class="cardtitle"><h3>My reminders</h3><small class="muted">One-time or repeating</small></div>'
      +'<div class="formgrid"><div class="field"><label>Reminder title</label><input id="userReminderTitle" maxlength="90" placeholder="e.g. Collect payment from customer"></div>'
      +'<div class="field"><label>Date</label><input id="userReminderDate" type="date" value="'+escText(today)+'"></div>'
      +'<div class="field"><label>Time</label><input id="userReminderTime" type="time" value="09:00"></div>'
      +'<div class="field"><label>Repeat</label><select id="userReminderRepeat"><option value="none">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select></div>'
      +'<div class="field span2"><label>Note (optional)</label><input id="userReminderNotes" maxlength="180" placeholder="Short details to remember"></div></div>'
      +'<button class="btn primary" id="addUserReminder">＋ Add reminder</button><div id="userReminderList" style="margin-top:10px"></div></div>'
      +'<div class="actions" style="margin-top:12px"><button class="btn primary" id="saveNotificationPrefs">Save preferences</button><button class="btn" id="enableBrowserAlerts">Enable browser alerts</button><button class="btn" id="openNotificationCentre">Open notification centre</button></div>'
      +'<p class="small muted" id="notificationPermissionStatus">Browser permission: '+('Notification' in window?Notification.permission:'Not supported')+'</p>'
      +'<div class="field"><label>Display theme</label><select id="displayTheme"><option value="light" '+(db.displayTheme!=='dark'?'selected':'')+'>Light</option><option value="dark" '+(db.displayTheme==='dark'?'selected':'')+'>Dark</option></select></div></section>';
  }
  function savePrefs(){
    const p=prefs();
    p.inApp=!!byId('prefInApp')?.checked;p.dueDates=!!byId('prefDue')?.checked;
    p.customerDebts=!!byId('prefDebts')?.checked;p.lowStock=!!byId('prefStock')?.checked;
    p.backupHealth=!!byId('prefBackup')?.checked;p.dailySummary=!!byId('prefDaily')?.checked;
    p.push=!!byId('prefPush')?.checked;
    if(p.push&&(!('Notification' in window)||Notification.permission!=='granted')){
      p.push=false;if(byId('prefPush'))byId('prefPush').checked=false;
      notify('Enable browser permission first. In-app alerts remain available.');
    }else notify('Notification preferences saved.');
    persist();refresh();
  }
  async function requestPermission(){
    if(!('Notification' in window)){notify('This browser does not support notifications.');return;}
    try{
      const permission=await Notification.requestPermission();
      if(byId('notificationPermissionStatus'))byId('notificationPermissionStatus').textContent='Browser permission: '+permission;
      prefs().push=permission==='granted';persist();
      if(permission==='granted'){notify('Browser notifications enabled on this device.');pushNote('Cedi Ledger Pro','Financial alerts are enabled on this device.');}
      else notify('Browser notifications were not enabled. In-app alerts remain available.');
      if(byId('prefPush'))byId('prefPush').checked=prefs().push;
    }catch(e){notify('Could not request notification permission: '+e.message);}
  }
  function applyTheme(){
    document.body.classList.toggle('dark-mode',db.displayTheme==='dark');
  }
  function install(){
    if(!db||!activeAccount)return;
    db.notifications=db.notifications||[];
    db.notificationPrefs=Object.assign({inApp:true,push:false,dueDates:true,customerDebts:true,lowStock:true,backupHealth:true,dailySummary:false},db.notificationPrefs||{});
    db.displayTheme=db.displayTheme||'light';
    applyTheme();
    const searchInput=byId('globalSearch');
    if(searchInput&&!searchInput.dataset.enhanced){
      searchInput.dataset.enhanced='1';searchInput.addEventListener('input',()=>search(searchInput.value));
      searchInput.addEventListener('keydown',e=>{if(e.key==='Escape')closeSearch();});
      document.addEventListener('click',e=>{const box=byId('globalSearchResults');if(box&&!box.contains(e.target)&&e.target!==searchInput)closeSearch();});
    }
    updateBadge();
    const view=byId('view'),title=byId('topTitle');
    if(view&&title&&title.textContent==='Dashboard'&&!byId('cediQuickActions')){
      const quick=view.querySelector('.quickbar');
      if(quick)quick.insertAdjacentHTML('afterend','<div class="quick-actions" id="cediQuickActions"><button class="btn primary" onclick="openQuickAdd()">＋ Quick transaction</button><button class="btn" onclick="openTransfer()">⇄ Transfer</button><button class="btn" onclick="go(\'palm\')">🌴 Palm oil</button><button class="btn" onclick="go(\'coconut\')">🥥 Coconut</button><button class="btn" onclick="go(\'import\')">⇧ Import</button></div>');
    }
    if(view&&title&&title.textContent==='Settings & Data'&&!byId('cediNotificationSettings')){
      const grid=view.querySelector('.grid.two');
      if(grid)grid.insertAdjacentHTML('beforeend',settingsCard());
    }
    renderUserReminders();
    const addReminder=byId('addUserReminder');if(addReminder&&!addReminder.dataset.bound){addReminder.dataset.bound='1';addReminder.addEventListener('click',addUserReminder);}
    const reminderList=byId('userReminderList');if(reminderList&&!reminderList.dataset.bound){reminderList.dataset.bound='1';reminderList.addEventListener('click',reminderListAction);}
    const save=byId('saveNotificationPrefs');if(save&&!save.dataset.bound){save.dataset.bound='1';save.addEventListener('click',savePrefs);}
    const enable=byId('enableBrowserAlerts');if(enable&&!enable.dataset.bound){enable.dataset.bound='1';enable.addEventListener('click',requestPermission);}
    const centre=byId('openNotificationCentre');if(centre&&!centre.dataset.bound){centre.dataset.bound='1';centre.addEventListener('click',openCentre);}
    const theme=byId('displayTheme');if(theme&&!theme.dataset.bound){theme.dataset.bound='1';theme.addEventListener('change',()=>{db.displayTheme=theme.value;applyTheme();persist();});}
  }
  function updateBadge(){
    if(typeof db==='undefined'||!db)return;
    const unread=(db.notifications||[]).filter(n=>!n.read).length,el=byId('notificationBadge');
    if(el){el.textContent=unread>99?'99+':String(unread);el.style.display=unread?'inline-block':'none';}
  }
  window.openNotificationsCentre=openCentre;
  window.globalSearchChanged=search;
  window.closeGlobalSearch=closeSearch;
  window.refreshCediNotifications=refresh;
  window.requestCediNotificationPermission=requestPermission;
  window.addEventListener('DOMContentLoaded',()=>{
    setTimeout(()=>{install();refresh();},2500);
    const runForegroundChecks=()=>{
      if(typeof activeAccount==='undefined'||!activeAccount||document.visibilityState==='hidden')return;
      try{refresh();install();}catch(error){console.warn('Cedi Ledger Pro reminder check failed:',error);}
    };
    setInterval(runForegroundChecks,30000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')runForegroundChecks();});
    window.addEventListener('focus',runForegroundChecks);
    window.addEventListener('pageshow',runForegroundChecks);
    const view=byId('view');
    if(view&&'MutationObserver' in window)new MutationObserver(()=>{install();}).observe(view,{childList:true,subtree:false});
    document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();byId('globalSearch')?.focus();}});
  });
  // Load the separately tested, read-only accounting integrity panel.
  const integrityScript=document.createElement('script');
  integrityScript.src='integrity-controls.js';
  integrityScript.defer=true;
  document.head.appendChild(integrityScript);
})();