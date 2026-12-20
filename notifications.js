// Private in-app activity and opt-in Web Push. Notification previews omit health data.
export function createNotifications({ app, auth, fs, publicKey }) {
  let member = null, stop = null, historyStop = null, settingsStop = null, foregroundStop = null, notes = [], reminderHistory = null, historyError = false, generation = 0, messagingApi = null, messaging = null;
  const defaults = () => ({enabled:true,messages:true,care:true,medication:true,missed:true});
  let preferences=defaults(), settingsReady=false;
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const deviceId = () => { let id=localStorage.getItem('2gether-push-device'); if(!id){id=crypto.randomUUID();localStorage.setItem('2gether-push-device',id)} return id; };
  const toast = message => { const el=$('#toast');el.textContent=message;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3500); };
  const supported = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
  function render(){
    const count=notes.filter(item=>!item.read).length;
    const badge=$('#notification-count');if(badge){badge.hidden=!count;badge.textContent=count>99?'99+':String(count)}
    const bellBody=$('#notification-content'),settingsBody=$('#settings-notification-content'),historyBody=$('#reminders-history-content');if(!bellBody&&!settingsBody&&!historyBody)return;
    const enabled=member && supported() && Notification.permission==='granted' && localStorage.getItem('2gether-push-user')===member.uid;
    const iphone=/iPad|iPhone|iPod/.test(navigator.userAgent||'');
    const status=!preferences.enabled?'Notifications are turned off for your account.':!publicKey?'Phone notifications need setup.':!supported()?(iphone?'On iPhone, add 2gether to the Home Screen and open it from there to enable alerts.':'This browser does not support phone notifications.'):enabled?'Phone notifications are on for this device.':'Enable alerts on this device to receive notifications.';
    const setting=(key,label)=>`<label class="notification-setting"><span>${label}</span><input type="checkbox" data-notification-setting="${key}" ${preferences[key]?'checked':''} ${!settingsReady||(key!=='enabled'&&!preferences.enabled)?'disabled':''}></label>`;
    const deviceControls=`<div class="notification-actions"><p>${escape(status)}</p>${publicKey && supported() && !enabled ? '<button class="button button-dark small" data-enable-push>Enable notifications</button>' : ''}${enabled?'<button class="text-button" data-disable-push>Turn off on this device</button>':''}</div>`;
    const preferencesMarkup=`<div class="notification-preferences"><strong>Notification preferences</strong>${setting('enabled','All notifications')}${setting('messages','Messages')}${setting('care','Care updates and appointments')}${setting('medication','Medication reminders')}${setting('missed','Missed recordings')}<p class="notification-reminder-note">Medication reminders follow the care team’s settings and scheduled Pacific times.</p><p class="notification-reminder-note">Sound and Lock Screen alerts follow your phone’s notification settings.</p></div>`;
    const listMarkup=`<div class="notification-list">${notes.length?notes.map(item=>`<div class="notification-row ${item.read?'':'unread'}"><div class="notification-dot"></div><div><strong>${item.kind==='message'?'New message':item.kind==='appointment'?'Appointment assignment':item.kind==='medication'?'Medication reminder':item.kind==='missed'?'Recording not logged':'Care journal update'}</strong>${item.kind==='missed'&&item.label?`<small>${escape(item.label)}</small>`:''}<small>${item.createdAt?.toDate?escape(item.createdAt.toDate().toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'Just now'}</small></div><button class="text-button" data-notification-open="${item.kind==='message'?'messages':item.kind==='appointment'?'appointments':item.kind==='medication'?'medications':item.kind==='missed'&&['vitals','medications','nutrition'].includes(item.target)?item.target:'history'}">View</button></div>`).join(''):'<div class="empty">No notifications yet.</div>'}</div>${count?'<div class="notification-footer"><button class="text-button" data-mark-notifications-read>Mark all as read</button></div>':''}`;
    const bellEnable=!enabled?`<div class="notification-actions"><p>${escape(status)}</p>${publicKey && supported()?'<button class="button button-dark small" data-enable-push>Enable notifications</button>':''}</div>`:'';
    if(bellBody)bellBody.innerHTML=bellEnable+listMarkup+'<div class="notification-manage"><a href="reminders.html">View all reminders <span aria-hidden="true">›</span></a></div><div class="notification-manage"><a href="settings.html?section=notifications">Manage notifications <span aria-hidden="true">›</span></a></div>';
    if(settingsBody)settingsBody.innerHTML=deviceControls+preferencesMarkup;
    if(historyBody){const reminders=reminderHistory?.filter(item=>item.kind==='medication'||item.kind==='missed');historyBody.innerHTML=historyError?'<div class="empty">Could not load reminders. Check your connection and try again.</div>':!reminders?'<div class="empty">Loading reminders…</div>':reminders.length?reminders.map(item=>`<div class="notification-row ${item.read?'':'unread'}"><div class="notification-dot"></div><div><strong>${item.kind==='medication'?'Medication reminder':'Recording not logged'}</strong>${item.kind==='missed'&&item.label?`<small>${escape(item.label)}</small>`:''}<small>${item.createdAt?.toDate?escape(item.createdAt.toDate().toLocaleString([], {year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})):'Just now'}</small></div><button class="text-button" data-notification-open="${item.kind==='medication'?'medications':['vitals','medications','nutrition'].includes(item.target)?item.target:'history'}">View</button></div>`).join(''):'<div class="empty">No reminders yet.</div>'}

  }
  async function messagingModule(){
    if(messagingApi)return messagingApi;
    messagingApi=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging.js');
    if(!await messagingApi.isSupported())throw Error('Notifications are not supported in this browser.');
    messaging=messagingApi.getMessaging(app);return messagingApi;
  }
  async function listenForeground(){
    try{const api=await messagingModule();if(foregroundStop)foregroundStop();foregroundStop=api.onMessage(messaging,async payload=>{
      // In-app notification remains available even if the phone suppresses alerts.
      if(document.visibilityState!=='visible')return;
      const registration=await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js');
      if(registration && Notification.permission==='granted')await registration.showNotification('2gether',{body:payload.data?.kind==='message'?'You have a new message.':payload.data?.kind==='appointment'?'You have an appointment assignment.':payload.data?.kind==='medication'?'A scheduled medication is coming up.':payload.data?.kind==='missed'?'A scheduled care recording needs review.':'A care journal update is available.',icon:'/branding/icon-192.png',silent:false,data:{kind:['message','appointment','medication','missed'].includes(payload.data?.kind)?payload.data.kind:'care'}});
    })}catch{/* A missing foreground listener does not affect the in-app list. */}
  }
  async function enable(){
    if(!member || !publicKey)return;
    if(!supported()){toast('This browser does not support notifications.');return}
    // Permission must be requested directly from this tap, especially on iPhone.
    let permission;try{permission=await Notification.requestPermission()}catch{toast('Could not request notification permission.');return}
    if(permission!=='granted'){toast('Notifications are not allowed on this device.');render();return}
    const uid=member.uid, current=generation;
    try{
      const api=await messagingModule();
      const registration=await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      await navigator.serviceWorker.ready;
      const token=await api.getToken(messaging,{vapidKey:publicKey,serviceWorkerRegistration:registration});
      if(!token)throw Error('Could not register this device.');
      if(current!==generation||member?.uid!==uid){await api.deleteToken(messaging);return}
      await fs.setDoc(fs.doc(fs.getFirestore(app),'pushDevices',uid,'devices',deviceId()),{token,updatedAt:fs.serverTimestamp()});
      localStorage.setItem('2gether-push-user',uid);await listenForeground();render();toast('Notifications enabled on this device.');
    }catch(err){toast(err.message||'Could not enable notifications.');render()}
  }
  async function disable(){
    const uid=member?.uid;if(!uid || localStorage.getItem('2gether-push-user')!==uid){render();return}localStorage.removeItem('2gether-push-user');
    const removeRecord=fs.deleteDoc(fs.doc(fs.getFirestore(app),'pushDevices',uid,'devices',deviceId()));
    const removeSubscription=supported()?messagingModule().then(api=>api.deleteToken(messaging)):Promise.resolve();
    // Never leave sign-out blocked indefinitely when the phone is offline.
    await Promise.race([Promise.allSettled([removeRecord,removeSubscription]),new Promise(resolve=>setTimeout(resolve,4000))]);
    if(foregroundStop){foregroundStop();foregroundStop=null}render();
  }
  function clear(){generation++;if(stop){stop();stop=null}if(historyStop){historyStop();historyStop=null}reminderHistory=null;historyError=false;if(settingsStop){settingsStop();settingsStop=null}preferences=defaults();settingsReady=false;if(foregroundStop){foregroundStop();foregroundStop=null}member=null;notes=[];const menu=$('#notification-menu');if(menu)menu.hidden=true;const bell=$('#notification-bell');if(bell)bell.setAttribute('aria-expanded','false');render()}
  function setMember(next, allowedKinds = ['message','appointment','care','medication','missed']){
    clear();if(!next)return;member=next;const current=generation;
    const previous=localStorage.getItem('2gether-push-user');if(previous && previous!==next.uid){localStorage.removeItem('2gether-push-user');messagingModule().then(api=>api.deleteToken(messaging)).catch(()=>{})}
    settingsStop=fs.onSnapshot(fs.doc(fs.getFirestore(app),'notificationSettings',next.uid),snapshot=>{if(current!==generation)return;preferences={...defaults(),...(snapshot.exists()?snapshot.data():{})};settingsReady=true;render()},()=>{if(current===generation){settingsReady=false;render();toast('Could not load notification preferences.')}});
    const notificationBase=fs.collection(fs.getFirestore(app),'notifications',next.uid,'items');
    if(!allowedKinds.length){render();return;}
    const query=fs.query(notificationBase,fs.where('kind','in',allowedKinds));
    stop=fs.onSnapshot(query,snapshot=>{if(current!==generation)return;notes=snapshot.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0)).slice(0,50);render()},()=>{if(current===generation)toast('Could not load notifications.')});
    if(location.pathname.split('/').pop()==='reminders.html'){const historyQuery=fs.query(notificationBase,fs.where('kind','in',allowedKinds));historyStop=fs.onSnapshot(historyQuery,snapshot=>{if(current!==generation)return;reminderHistory=snapshot.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));historyError=false;render()},()=>{if(current!==generation)return;historyError=true;render()})}
    if(supported()&&Notification.permission==='granted'&&localStorage.getItem('2gether-push-user')===next.uid)listenForeground();render();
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
    const item=event.target.closest('[data-notification-open]');if(item){const target=item.dataset.notificationOpen;location.href=['messages','medications','vitals','nutrition','appointments'].includes(target)?target+'.html':'history.html';}
  });
  document.addEventListener('change',async event=>{const key=event.target.dataset.notificationSetting;if(!key||!member||!settingsReady||!Object.hasOwn(defaults(),key))return;const uid=member.uid,current=generation,next={...preferences,[key]:event.target.checked};preferences=next;render();try{await fs.setDoc(fs.doc(fs.getFirestore(app),'notificationSettings',uid),next)}catch{if(current===generation){settingsReady=false;render();toast('Could not save notification preferences.')}}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){const menu=$('#notification-menu');if(menu)menu.hidden=true;$('#notification-bell')?.setAttribute('aria-expanded','false')}});
  return { setMember, clear, disable, refresh: render };
}
