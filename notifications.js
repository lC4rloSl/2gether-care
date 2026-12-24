// Care previews include the caregiver name and update type; measurements and medication names stay private.
export function createNotifications({ app, auth, fs, publicKey }) {
  let member = null, stop = null, historyStop = null, settingsStop = null, foregroundStop = null, notes = [], reminderHistory = null, historyError = false, generation = 0, messagingPromise = null, messaging = null, deviceRevision = 0, deviceSyncing = false, deviceSyncError = false, deviceQueue = Promise.resolve();
  const defaults = () => ({enabled:true,messages:true,care:true,medication:true,missed:true});
  const categories=['messages','care','medication','missed'];
  const normalizePreferences=stored=>{const result={...defaults(),...stored};if(result.enabled===false)for(const key of categories)result[key]=false;result.enabled=categories.some(key=>result[key]===true);return result};
  let preferences=defaults(), settingsReady=false;
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const careVerbs={vitals:'recorded vitals',measurement:'recorded weight or temperature',nutrition:'recorded nutrition',medication:'added a medication',given:'recorded a medication dose',medication_status:'updated a medication status',medication_schedule:'updated a medication schedule',refusal:'recorded declined care',shower:'recorded a shower'};
  const careText=item=>`${item.actorName||'A caregiver'} ${Object.hasOwn(careVerbs,item.entryType)?careVerbs[item.entryType]:'updated the care journal'}.`;
  const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value)?value:'';
  function noteDestination(item){
   let page='history',pairs={};if(item.kind==='care'){pairs.entry=safeId(item.entryId)||safeId(item.id?.startsWith('care_')?item.id.slice(5):'')}
   else if(item.kind==='message'){page='messages';pairs.conversation=safeId(item.conversation);pairs.message=safeId(item.messageId)}
   else if(item.kind==='appointment'){page='appointments';pairs.appointment=safeId(item.appointmentId)}
   else if(item.kind==='missed'){page=['vitals','medications','nutrition'].includes(item.target)?item.target:'history';pairs.slot=safeId(item.slotId)||safeId(item.id?.startsWith('missed_')?item.id.slice(7):'')}
   else if(item.kind==='medication'){page='medications';pairs.scheduled=/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(item.scheduledTime||'')?item.scheduledTime:''}
   const query=new URLSearchParams(Object.entries(pairs).filter(([,value])=>value)).toString();return page+'.html'+(query?'?'+query:'');
  }
  const pushText=data=>data?.kind==='care'?careText(data):data?.kind==='message'?(typeof data.messagePreview==='string'&&data.messagePreview?`${typeof data.senderName==='string'&&data.senderName?data.senderName:'Care team member'}: ${data.messagePreview}`:'You have a new message.'):data?.kind==='appointment'?'You have an appointment assignment.':data?.kind==='medication'?(Number.isSafeInteger(Number(data?.count))&&Number(data.count)>1?`${Number(data.count)} medications are scheduled.`:'A scheduled medication is coming up.'):data?.kind==='missed'?'A scheduled care recording needs review.':'A care journal update is available.';
  const deviceId = () => { let id=localStorage.getItem('2gether-push-device'); if(!id){id=crypto.randomUUID();localStorage.setItem('2gether-push-device',id)} return id; };
  const toast = message => { const el=$('#toast');el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3500); };
  const supported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
  function render(){
    const count=notes.filter(item=>!item.read).length;
    const badge=$('#notification-count');if(badge){badge.hidden=!count;badge.textContent=count>99?'99+':String(count)}
    const bellBody=$('#notification-content'),settingsBody=$('#settings-notification-content'),historyBody=$('#reminders-history-content');if(!bellBody&&!settingsBody&&!historyBody)return;
    const optedIn=!!member && localStorage.getItem('2gether-push-user')===member.uid;
    const enabled=optedIn && supported() && Notification.permission==='granted' && !deviceSyncError;
    const iphone=/iPad|iPhone|iPod/.test(navigator.userAgent||'')||(/Macintosh/.test(navigator.userAgent||'')&&navigator.maxTouchPoints>1);
    const installed=navigator.standalone===true||(typeof matchMedia==='function'&&matchMedia('(display-mode: standalone)').matches);
    const needsHomeScreen=iphone&&!installed;
    const status=!preferences.enabled?'Notifications are turned off for your account.':!publicKey?'Phone notifications need setup.':needsHomeScreen?'On iPhone or iPad, add 2gether to the Home Screen and open it there to enable alerts.':!supported()?'This browser does not support phone notifications.':deviceSyncing?'Checking phone notifications on this device…':deviceSyncError?'Could not connect phone notifications. Tap Retry to try again.':enabled?'Phone notifications are on for this device.':'Enable alerts on this device to receive notifications.';
    const canEnable=!!publicKey&&supported()&&!needsHomeScreen&&!deviceSyncing;const enableLabel=deviceSyncError?'Retry notifications':'Enable notifications';
    const setting=(key,label)=>{const checked=key==='all'?categories.every(category=>preferences[category]===true):preferences[key]===true;return `<label class="notification-setting"><span>${label}</span><input type="checkbox" data-notification-setting="${key}" ${checked?'checked':''} ${!settingsReady?'disabled':''}></label>`};
    const deviceControls=`<div class="notification-actions"><p>${escape(status)}</p>${canEnable&&!enabled ? `<button class="button button-dark small" data-enable-push>${enableLabel}</button>` : ''}${optedIn?'<button class="text-button" data-disable-push>Turn off on this device</button>':''}</div>`;
    const preferencesMarkup=`<div class="notification-preferences"><strong>Notification preferences</strong>${setting('all','All notifications')}${setting('messages','Messages')}${setting('care','Care updates and appointments')}${setting('medication','Medication reminders')}${setting('missed','Missed recordings')}<p class="notification-reminder-note">Medication reminders follow the care team’s settings and scheduled Pacific times.</p><p class="notification-reminder-note">Message previews follow your phone’s notification settings. On iPhone, choose Show Previews → When Unlocked to hide message text until the phone is unlocked. Sound and Lock Screen alerts follow your phone’s notification and Focus settings. On iPhone, enable Lock Screen and Sounds for 2gether in Settings → Notifications, when available.</p></div>`;
    const listMarkup=`<div class="notification-list">${notes.length?notes.map(item=>`<div class="notification-row ${item.read?'':'unread'}"><div class="notification-dot"></div><div><strong>${item.kind==='message'?'New message':item.kind==='appointment'?'Appointment assignment':item.kind==='medication'?'Medication reminder':item.kind==='missed'?'Recording not logged':'Care journal update'}</strong>${item.kind==='care'?`<small>${escape(careText(item))}</small>`:item.kind==='medication'&&Number.isSafeInteger(item.count)&&item.count>1?`<small>${item.count} medications are scheduled.</small>`:item.kind==='missed'&&item.label?`<small>${escape(item.label)}</small>`:''}<small>${item.createdAt?.toDate?escape(item.createdAt.toDate().toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'Just now'}</small></div><button class="text-button" data-notification-id="${escape(item.id)}">View</button></div>`).join(''):'<div class="empty">No notifications yet.</div>'}</div>${count?'<div class="notification-footer"><button class="text-button" data-mark-notifications-read>Mark all as read</button></div>':''}`;
    const bellEnable=!enabled?`<div class="notification-actions"><p>${escape(status)}</p>${canEnable?`<button class="button button-dark small" data-enable-push>${enableLabel}</button>`:''}</div>`:'';
    if(bellBody)bellBody.innerHTML=bellEnable+listMarkup+'<div class="notification-manage"><a href="reminders.html">View all reminders <span aria-hidden="true">›</span></a></div><div class="notification-manage"><a href="settings.html?section=notifications">Manage notifications <span aria-hidden="true">›</span></a></div>';
    if(settingsBody)settingsBody.innerHTML=deviceControls+preferencesMarkup;
    if(historyBody){const reminders=reminderHistory?.filter(item=>item.kind==='medication'||item.kind==='missed');historyBody.innerHTML=historyError?'<div class="empty">Could not load reminders. Check your connection and try again.</div>':!reminders?'<div class="empty">Loading reminders…</div>':reminders.length?reminders.map(item=>`<div class="notification-row ${item.read?'':'unread'}"><div class="notification-dot"></div><div><strong>${item.kind==='medication'?'Medication reminder':'Recording not logged'}</strong>${item.kind==='medication'&&Number.isSafeInteger(item.count)&&item.count>1?`<small>${item.count} medications are scheduled.</small>`:item.kind==='missed'&&item.label?`<small>${escape(item.label)}</small>`:''}<small>${item.createdAt?.toDate?escape(item.createdAt.toDate().toLocaleString([], {year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'Just now'}</small></div><button class="text-button" data-notification-id="${escape(item.id)}">View</button></div>`).join(''):'<div class="empty">No reminders yet.</div>'}

  }
  async function messagingModule(){
    if(!messagingPromise)messagingPromise=(async()=>{const api=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js');if(!await api.isSupported())throw Error('Notifications are not supported in this browser.');messaging=api.getMessaging(app);return api})().catch(error=>{messagingPromise=null;throw error});
    return messagingPromise;
  }
  function queueDeviceOperation(operation){const result=deviceQueue.then(operation,operation);deviceQueue=result.catch(()=>{});return result}
  async function registerDevice(uid,current,revision){
    return queueDeviceOperation(async()=>{
      if(current!==generation||revision!==deviceRevision||member?.uid!==uid)return false;
      const api=await messagingModule();
      const registration=await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      await navigator.serviceWorker.ready;
      const token=await api.getToken(messaging,{vapidKey:publicKey,serviceWorkerRegistration:registration});
      if(!token)throw Error('Could not register this device.');
      if(current!==generation||revision!==deviceRevision||member?.uid!==uid)return false;
      await fs.setDoc(fs.doc(fs.getFirestore(app),'pushDevices',uid,'devices',deviceId()),{token,updatedAt:fs.serverTimestamp()});
      if(current!==generation||revision!==deviceRevision||member?.uid!==uid)return false;
      localStorage.setItem('2gether-push-user',uid);deviceSyncError=false;await listenForeground();return true;
    });
  }
  async function restoreDevice(uid,current){
    const revision=++deviceRevision;deviceSyncing=true;deviceSyncError=false;render();
    try{await registerDevice(uid,current,revision)}catch{if(current===generation&&revision===deviceRevision)deviceSyncError=true}
    finally{if(current===generation&&revision===deviceRevision){deviceSyncing=false;render()}}
  }
  async function listenForeground(){
    try{const api=await messagingModule();if(foregroundStop)foregroundStop();foregroundStop=api.onMessage(messaging,async payload=>{
      // In-app notification remains available even if the phone suppresses alerts.
      if(document.visibilityState!=='visible')return;
      try{const registration=await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
      if(registration && Notification.permission==='granted')await registration.showNotification('2gether',{body:pushText(payload.data),icon:'/branding/icon-192.png',silent:false,data:{kind:payload.data?.kind,...Object.fromEntries(['entryId','entryType','actorName','messageId','conversation','appointmentId','slotId','target','scheduledTime'].filter(key=>typeof payload.data?.[key]==='string').map(key=>[key,payload.data[key]]))}})}catch{/* The in-app notification remains available. */}
    })}catch{/* A missing foreground listener does not affect the in-app list. */}
  }
  async function enable(){
    if(!member || !publicKey)return;
    if(!supported()){toast('This browser does not support notifications.');return}
    const uid=member.uid,current=generation,revision=++deviceRevision;
    // Permission is requested directly from this tap, especially on iPhone.
    let permission;try{permission=await Notification.requestPermission()}catch{toast('Could not request notification permission.');return}
    if(current!==generation||revision!==deviceRevision||member?.uid!==uid)return;
    if(permission!=='granted'){toast('Notifications are not allowed on this device.');render();return}
    deviceSyncing=true;deviceSyncError=false;render();
    try{if(await registerDevice(uid,current,revision))toast('Notifications enabled on this device.')}
    catch(err){if(current===generation&&revision===deviceRevision){deviceSyncError=true;toast('Could not connect phone notifications. Please retry.')}}
    finally{if(current===generation&&revision===deviceRevision){deviceSyncing=false;render()}}
  }
  async function disable(){
    const uid=member?.uid,hadRegistration=deviceSyncing||localStorage.getItem('2gether-push-user')===uid;++deviceRevision;deviceSyncing=false;deviceSyncError=false;if(!uid||!hadRegistration){render();return}localStorage.removeItem('2gether-push-user');
    const removal=queueDeviceOperation(async()=>{
      const removeRecord=fs.deleteDoc(fs.doc(fs.getFirestore(app),'pushDevices',uid,'devices',deviceId()));
      const removeSubscription=supported()?messagingModule().then(api=>api.deleteToken(messaging)):Promise.resolve();
      await Promise.allSettled([removeRecord,removeSubscription]);
    });
    // Never leave sign-out blocked indefinitely when the phone is offline.
    await Promise.race([removal,new Promise(resolve=>setTimeout(resolve,4000))]);
    if(foregroundStop){foregroundStop();foregroundStop=null}render();
  }
  function clear(){generation++;deviceRevision++;deviceSyncing=false;deviceSyncError=false;if(stop){stop();stop=null}if(historyStop){historyStop();historyStop=null}reminderHistory=null;historyError=false;if(settingsStop){settingsStop();settingsStop=null}preferences=defaults();settingsReady=false;if(foregroundStop){foregroundStop();foregroundStop=null}member=null;notes=[];const menu=$('#notification-menu');if(menu)menu.hidden=true;const bell=$('#notification-bell');if(bell)bell.setAttribute('aria-expanded','false');render()}
  function setMember(next, allowedKinds = ['message','appointment','care','medication','missed']){
    clear();if(!next)return;member=next;const current=generation;
    const previous=localStorage.getItem('2gether-push-user');if(previous && previous!==next.uid){localStorage.removeItem('2gether-push-user');queueDeviceOperation(()=>messagingModule().then(api=>api.deleteToken(messaging))).catch(()=>{})}
    settingsStop=fs.onSnapshot(fs.doc(fs.getFirestore(app),'notificationSettings',next.uid),snapshot=>{if(current!==generation)return;preferences=normalizePreferences(snapshot.exists()?snapshot.data():{});settingsReady=true;render()},()=>{if(current===generation){settingsReady=false;render();toast('Could not load notification preferences.')}});
    const notificationBase=fs.collection(fs.getFirestore(app),'notifications',next.uid,'items');
    if(!allowedKinds.length){render();return;}
    const query=fs.query(notificationBase,fs.where('kind','in',allowedKinds));
    stop=fs.onSnapshot(query,snapshot=>{if(current!==generation)return;notes=snapshot.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)).slice(0,50);render()},()=>{if(current===generation)toast('Could not load notifications.')});
    if(location.pathname.split('/').pop()==='reminders.html'){const historyQuery=fs.query(notificationBase,fs.where('kind','in',allowedKinds));historyStop=fs.onSnapshot(historyQuery,snapshot=>{if(current!==generation)return;reminderHistory=snapshot.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));historyError=false;render()},()=>{if(current!==generation)return;historyError=true;render()})}
    if(publicKey&&supported()&&Notification.permission==='granted'&&localStorage.getItem('2gether-push-user')===next.uid)restoreDevice(next.uid,current);render();
  }
  document.addEventListener('click',async event=>{
    const bell=event.target.closest('#notification-bell'),menu=$('#notification-menu');
    if(bell){menu.hidden=!menu.hidden;bell.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)render();return}
    if(menu&&!menu.hidden&&!event.target.closest('#notification-menu')){menu.hidden=true;$('#notification-bell')?.setAttribute('aria-expanded','false')}
    if(event.target.closest('[data-enable-push]')){await enable();return}
    if(event.target.closest('[data-disable-push]')){await disable();toast('Notifications turned off on this device.');return}
    if(event.target.closest('[data-mark-notifications-read]')){
      if(!member)return;const batch=fs.writeBatch(fs.getFirestore(app));notes.filter(note=>!note.read).forEach(note=>batch.update(fs.doc(fs.getFirestore(app),'notifications',member.uid,'items',note.id),{read:true}));
      try{await batch.commit()}catch{toast('Could not update notifications.')}return;
    }
    const item=event.target.closest('[data-notification-id]');if(item){const note=[...notes,...(reminderHistory||[])].find(value=>value.id===item.dataset.notificationId);if(note){if(member&&!note.read)fs.updateDoc(fs.doc(fs.getFirestore(app),'notifications',member.uid,'items',note.id),{read:true}).catch(()=>{});location.href=noteDestination(note)}return}
  });
  document.addEventListener('change',async event=>{const key=event.target.dataset.notificationSetting;if(!key||!member||!settingsReady||(key!=='all'&&!categories.includes(key)))return;const uid=member.uid,current=generation,next={...preferences};if(key==='all')for(const category of categories)next[category]=event.target.checked;else next[key]=event.target.checked;next.enabled=categories.some(category=>next[category]===true);preferences=next;render();try{await fs.setDoc(fs.doc(fs.getFirestore(app),'notificationSettings',uid),next)}catch{if(current===generation){settingsReady=false;render();toast('Could not save notification preferences.')}}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=$('#notification-menu');if(menu)menu.hidden=true;$('#notification-bell')?.setAttribute('aria-expanded','false')}});
  return { setMember, clear, disable, refresh: render };
}
