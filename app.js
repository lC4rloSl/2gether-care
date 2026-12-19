import { firebaseConfig, photoUploadsEnabled, webPushPublicKey } from './firebase-config.js?v=push-key-1';

// Prevent accidental page pinch zoom on touch devices. The profile crop uses its own drag and slider controls.
if (navigator.maxTouchPoints > 0) {
  const preventPageGesture = event => event.preventDefault();
  document.addEventListener('gesturestart', preventPageGesture, { passive: false });
  document.addEventListener('gesturechange', preventPageGesture, { passive: false });
}

const $ = s => document.querySelector(s);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => crypto.randomUUID();
const lineIcon = name => `<svg class="line-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><use href="icons.svg?v=chat-icons-13#${name}"></use></svg>`;
const localKey = 'maria-care-journal-v1';
let entries = firebaseConfig ? [] : JSON.parse(localStorage.getItem(localKey) || '[]');
let page = ({'index.html':'dashboard','vitals.html':'vitals','nutrition.html':'nutrition','medications.html':'medications','history.html':'history','settings.html':'settings','profile.html':'profile','messages.html':'messages'}[location.pathname.split('/').pop()] || 'dashboard'), filter = 'All', user = null, db = null, auth = null, fs = null, authApi = null, unsub = null;
const requestedSettingsSection = new URLSearchParams(location.search || '').get('section');
const settingsSection = ['team','missed','feeding','notifications','theme','account','privacy'].includes(requestedSettingsSection) ? requestedSettingsSection : '';
const themeKey = '2gether-theme';
function currentTheme(){try{return localStorage.getItem(themeKey)==='classic'?'classic':'christmas'}catch{return 'christmas'}}
function applyTheme(theme){
 document.documentElement?.setAttribute('data-theme',theme);
 document.querySelector('.snowfall')?.remove();
 if(theme!=='christmas'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const snow=document.createElement('div');snow.className='snowfall';snow.setAttribute('aria-hidden','true');
 for(let i=0;i<36;i++){const flake=document.createElement('span');flake.className='snowflake';flake.style.setProperty('--x',`${Math.random()*100}%`);flake.style.setProperty('--size',`${2+Math.random()*5}px`);flake.style.setProperty('--duration',`${9+Math.random()*13}s`);flake.style.setProperty('--delay',`${-Math.random()*22}s`);flake.style.setProperty('--drift',`${-25+Math.random()*50}px`);flake.style.opacity=String(.35+Math.random()*.55);snow.append(flake)}
 document.body.prepend(snow);
 try{if(sessionStorage.getItem('2gether-snow-gust')){sessionStorage.removeItem('2gether-snow-gust');runSnowGust()}}catch{}
}
function markSnowGust(){if(currentTheme()==='christmas')try{sessionStorage.setItem('2gether-snow-gust','1')}catch{}}
function runSnowGust(dialog=null){
 if(currentTheme()!=='christmas'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 document.querySelector('.snow-gust')?.remove();
 const gust=document.createElement('div');gust.className='snow-gust';gust.setAttribute('aria-hidden','true');
 const direction=Math.random()<.5?-1:1,ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 900 500');svg.setAttribute('preserveAspectRatio','xMidYMid meet');svg.classList.add('wind-art');svg.style.setProperty('--mirror',direction);
 svg.innerHTML=`<defs><g id="gust-snowflake" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M0-18V18M-15.6-9L15.6 9M-15.6 9L15.6-9"/><path d="M-5-13L0-9l5-4M-5 13l5-4 5 4M-14-4l6 1-2-6M14 4l-6-1 2 6M-14 4l6-1-2 6M14-4l-6 1 2-6"/><circle r="2.5"/></g></defs><g class="wind-lines" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M72 270 C160 170 230 166 325 199 S492 280 626 221 C690 192 723 123 686 90 C659 66 615 73 609 97 C604 117 623 125 635 116"/><path d="M78 302 C178 208 234 215 332 246 S519 310 638 253 C691 228 708 196 714 163"/><path d="M75 350 C165 254 247 267 334 290 S470 329 565 303 C650 279 727 294 755 346"/><path d="M220 229 C294 205 350 222 417 249 M466 221 C536 230 608 215 643 183 M180 331 C249 305 299 312 351 326"/></g><g class="wind-flakes"></g>`;
 const flakes=svg.querySelector('.wind-flakes');
 for(let i=0;i<(matchMedia('(max-width: 700px)').matches?8:12);i++){const holder=document.createElementNS(ns,'g'),flake=document.createElementNS(ns,'use');holder.setAttribute('transform',`translate(${80+Math.random()*680} ${90+Math.random()*290}) scale(${.45+Math.random()*.8})`);flake.setAttribute('href','#gust-snowflake');flake.classList.add('wind-flake');flake.style.setProperty('--spin',`${Math.random()<.5?-1:1}turn`);flake.style.setProperty('--delay',`${Math.random()*.25}s`);holder.append(flake);flakes.append(holder)}
 gust.append(svg);
 if(matchMedia('(max-width: 700px)').matches){
  gust.classList.add('snow-gust-mobile');
  for(let i=1;i<3;i++){const copy=svg.cloneNode(true),flakeId=`gust-snowflake-${i}`;copy.querySelector('#gust-snowflake').id=flakeId;copy.querySelectorAll('.wind-flake').forEach(flake=>flake.setAttribute('href',`#${flakeId}`));copy.style.setProperty('--mirror',i===1?-direction:direction);gust.append(copy)}
 }
 const parent=dialog?.open?dialog:document.body;parent.append(gust);
 if(dialog?.open&&typeof gust.showPopover==='function'){gust.setAttribute('popover','manual');try{gust.showPopover()}catch{gust.removeAttribute('popover')}}
 setTimeout(()=>gust.remove(),2000);
}
applyTheme(currentTheme());
let approved = false, memberRole = null, profiles = [], messages = [], groupMessages = [], groupMessagesError = false, extraUnsubs = [];
let authStatus = 'loading', memberUnsub = null, authEpoch = 0, notifications = null;
let teamMembers = null, teamLoading = false, teamError = false, medicationReminderSettings = {};
let medicationStatuses = {}, medicationStatusesReady = false, medicationStatusesError = false;
let missedAlertSettings = null, feedingSchedules = [], feedingSchedulesReady = false;
let scheduleDraft = [];
let messageConversation = '', messageDraft = '', messageReply = '', emojiOpen = false, messageScrollBottom = true, messageSending = false, messageView = 'list', messagePhoto = null, messageMenu = '', messageSearch = '';
const messagePhotoUrls = new Map(), messagePhotoLoads = new Set(), messagePhotoErrors = new Set();
const teamPhotoUrls = new Map(), teamPhotoLoads = new Set();
let storageApi = null, storage = null, photoUrls = [], profilePhotoUrl = null, cropState = null, cropObjectUrl = null;
const nowLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
const dayKey = d => pacificDay(new Date(d));
const today = () => dayKey(new Date());
const pacificDay = date => {const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date).map(part=>[part.type,part.value]));return `${parts.year}-${parts.month}-${parts.day}`;};
const dateText = d => new Date(d).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const timeText = t => { if (!t) return ''; const [h,m]=t.split(':'); const d=new Date(); d.setHours(+h,+m); return d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}); };
const sorted = list => [...list].sort((a,b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''));
const byType = type => sorted(entries.filter(e => e.type === type));
const medicationState = id => medicationStatuses[id]?.status || 'active';
const medicationStateLabel = status => ({active:'Active',no_longer_using:'No longer using',no_longer_prescribed:'No longer prescribed'}[status] || 'Unknown status');
const displayName = () => user?.displayName || user?.email || localStorage.getItem('maria-name') || 'Caregiver';
const isReady = () => !!firebaseConfig && !!user && approved && authStatus === 'ready';
const initials = () => { const name=displayName().trim(); if(name.includes('@'))return name[0].toUpperCase(); return name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase(); };
const avatarMarkup = () => profilePhotoUrl ? `<img src="${esc(profilePhotoUrl)}" alt="">` : esc(initials());
function toast(message){ const el=$('#toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),3000); }
function setPage(next){markSnowGust();location.href = next === 'dashboard' ? 'index.html' : next + '.html'}
function heading(title,subtitle,button=''){return `<div class="page-heading"><div><div class="eyebrow">MARIA'S CARE JOURNAL</div><h1>${title}</h1><p>${subtitle}</p></div>${button}</div>`}
const action = (label,kind) => `<button class="button button-dark small" data-add="${kind}">${lineIcon('plus')} ${label}</button>`;
function details(e){
 if(e.type==='vitals') return `${e.period} · ${['lying','sitting','standing'].map(p=>`${p[0].toUpperCase()+p.slice(1)}: ${esc(e[p+'Sys'])}/${esc(e[p+'Dia'])}${e[p+'Pulse'] ? ' · pulse '+esc(e[p+'Pulse']) : ''}`).join(' &nbsp; | &nbsp; ')}${e.oxygenSaturation ? ' · Oxygen saturation: '+esc(e.oxygenSaturation)+'%' : ''}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='nutrition') return `${esc(e.route)} · ${esc(e.amount)}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='medication') return `${esc(e.dose)} · ${esc(e.times.map(timeText).join(', '))}${e.description?' · '+esc(e.description):''}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='medication_status') return `Status: ${esc(medicationStateLabel(e.status))}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='given') return `${esc(e.dose)}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='refusal') return `${esc(e.category)} · ${esc(e.offered)}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='shower') return e.notes?esc(e.notes):'Shower recorded';
 return esc(e.notes||'');
}
function title(e){return e.type==='vitals'?'Blood pressure':e.type==='nutrition'?esc(e.item):e.type==='medication'?esc(e.name):e.type==='given'?esc(e.name)+' administered':e.type==='medication_status'?esc(e.name)+' status updated':e.type==='refusal'?'Care declined':e.type==='shower'?'Shower':'Care note'}
function row(e){
 let statusInfo='', medicationActions='', primaryAction='';
 if(e.type==='medication'){
  const status=medicationStatuses[e.id], state=medicationState(e.id), active=state==='active';
  if(!medicationStatusesReady){statusInfo=`<small>${medicationStatusesError?'Status unavailable; reconnect to manage this medication.':'Loading medication status…'}</small>`}
  else {
   if(!active){const changed=status?.changedAt?.toDate?` · ${dateText(status.changedAt.toDate())}`:'';statusInfo=`<small><span class="medication-status-label">${esc(medicationStateLabel(state))}</span>${status?.changedByName?' · updated by '+esc(status.changedByName):''}${changed}</small>`}
   medicationActions=`<button class="text-button" data-medication-status="${esc(e.id)}">${active?'Mark inactive':'Change status'}</button>`;
   if(active){medicationActions+=`<button class="text-button" data-reminder-toggle="${esc(e.id)}">${medicationReminderSettings[e.id]===false?'Resume schedule alerts':'Pause schedule alerts'}</button><button class="text-button" data-refuse-medication="${esc(e.id)}">Record refusal</button>`;primaryAction=`<button class="button button-dark small" data-give="${esc(e.id)}">Log given</button>`}
   else if(status?.changedAt?.toDate)primaryAction=`<button class="button button-dark small" data-give="${esc(e.id)}">Log past dose</button>`;
  }
 }
 const longMedication=e.type==='medication' && ((e.description||'').length+(e.notes||'').length>180);
 const detailMarkup=longMedication?`${esc(e.dose)} · ${esc(e.times.map(timeText).join(', '))}<details class="medication-details"><summary>Show more</summary><small>${[e.description,e.notes].filter(Boolean).map(esc).join(' · ')}</small></details>`:details(e);
 return `<div class="list-row care-entry"><div class="row-main"><div class="entry-heading"><div class="icon ${e.type==='vitals'?'peach':e.type==='nutrition'?'yellow':'lavender'}">${lineIcon(e.type==='vitals'?'vitals':e.type==='nutrition'?'nutrition':e.type==='shower'||e.type==='refusal'?'history':'medications')}</div><strong>${title(e)}</strong></div><div class="entry-detail">${detailMarkup}</div>${statusInfo}<small>${dateText(e.occurredAt||e.recordedAt)} · recorded by ${esc(e.recordedBy)}${e.occurredAt && e.occurredAt!==e.recordedAt?' · saved '+dateText(e.recordedAt):''}</small></div><div class="entry-actions">${primaryAction}<button class="text-button" data-notes="${esc(e.id)}">Notes</button><button class="text-button" data-photos="${esc(e.id)}">Photos</button>${medicationActions?`<details class="entry-more"><summary>More ⋯</summary><div class="entry-more-menu">${medicationActions}</div></details>`:''}</div></div>`;
}

function list(items,empty='Nothing here yet. Add the first entry to get started.'){return items.length?items.map(row).join(''):`<div class="empty">${empty}</div>`}
function dashboard(){
 const vit=byType('vitals'), nut=byType('nutrition'), allMeds=byType('medication'), meds=medicationStatusesReady?allMeds.filter(m=>medicationState(m.id)==='active'):allMeds, given=byType('given');
 const todayVit=vit.filter(e=>dayKey(e.occurredAt)===today());
 const todayNut=nut.filter(e=>dayKey(e.occurredAt)===today());
 const todayGiven=given.filter(e=>dayKey(e.occurredAt)===today());
 const latest=vit[0];
 const card=(icon,cl,label,value,sub)=>`<div class="card"><div class="card-top"><div class="icon ${cl}">${lineIcon(icon)}</div><span style="color:#bfcede">${lineIcon('arrow-up-right')}</span></div><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
 return `${heading('A little care, every day.','Everything you need for Maria, in one peaceful place.')}
${user && approved && !user.displayName ? '<div class="note-box name-prompt"><span>Add your name so your care team can recognize your recordings and messages.</span><button class="button button-dark small" data-add="profile">Add your name</button></div>' : ''}
<div class="hero"><div><div class="eyebrow">HERE FOR MARIA, TOGETHER</div><h2>Good care starts here.</h2><p>Keep the little details close, and the whole care team in sync.</p></div><button class="button button-dark" data-add="vitals">${lineIcon('plus')} Record vitals</button></div>
 <div class="section-title"><div><h2>Today at a glance</h2><p>A quick look at Maria's day</p></div><span class="tag">${new Date().toLocaleDateString([],{month:'short',day:'numeric'})}</span></div><div class="cards">
 ${card('vitals','peach','Blood pressure',latest?esc(latest.lyingSys)+'/'+esc(latest.lyingDia):'—',latest?'Latest lying · '+dateText(latest.occurredAt):'No readings yet')}
 ${card('history','','BP check-ins',new Set(todayVit.map(e=>e.period)).size+' / 2','AM and PM today')}
 ${card('nutrition','yellow','Nutrition',todayNut.length+' logged','Feedings & meals today')}
 ${card('medications','lavender','Medications',todayGiven.length+' given',medicationStatusesReady?meds.length+' active medication'+(meds.length===1?'':'s'):'Medication status unavailable')}</div>
 <div class="section-title"><div><h2>Personal care</h2><p>Keep track of Maria’s shower routine</p></div><button class="button button-outline small" data-add="shower">${lineIcon('plus')} Log shower</button></div><div class="panel">${list(sorted(entries.filter(e=>e.type==='shower'||(e.type==='refusal'&&e.category==='Shower'))).slice(0,3),'No showers recorded yet.')}</div>
 <div class="section-title"><div><h2>Care, at a glance</h2><p>Stay connected to the daily routine</p></div></div><div class="grid"><div class="panel"><div class="panel-head"><div><h3>Recent activity</h3><p>The latest updates from the care team</p></div><button class="text-button" data-page="history">View all →</button></div>${list(sorted(entries.filter(e=>e.type!=='medication')).slice(0,4))}</div><div class="panel"><div class="panel-head"><div><h3>Medication routine</h3><p>Scheduled medications</p></div><button class="text-button" data-page="medications">View all →</button></div>${list(meds.slice(0,4),'No medications added yet.')}</div></div>`;
}
function renderGate(){
 const root=$('#auth-landing');const app=$('#app');const menu=$('#account-menu');
 const ready=authStatus==='ready' && !!user && approved;
 app.hidden=!ready;root.hidden=ready;
 if(ready)return true;
 if(menu)menu.hidden=true;
 const notificationMenu=$('#notification-menu');if(notificationMenu)notificationMenu.hidden=true;
 $('#content').innerHTML='';
 if(authStatus==='signed-out'){
  root.innerHTML=`<div class="login-shell"><div class="login-intro"><img class="login-logo" src="branding/2gether-logo.png" alt="2gether"><span class="eyebrow">YOUR CARE TEAM, TOGETHER</span><h1>Care feels better<br>when it’s shared.</h1><p>A little more clarity for the people caring for someone they love.</p><div class="login-art"><img src="branding/2gether-icon.png" alt=""></div><span class="login-footnote">Made for the moments that matter.</span></div><div class="login-main"><div class="login-card"><div class="eyebrow">WELCOME TO 2GETHER</div><h2>Welcome back</h2><p>Sign in to your care team’s journal.</p><form data-form="landing-signin" class="login-form"><div class="field"><label for="landing-email">Email address</label><input id="landing-email" name="email" type="email" autocomplete="username" required placeholder="you@example.com"></div><div class="field"><label for="landing-password">Password</label><input id="landing-password" name="password" type="password" autocomplete="current-password" required placeholder="Enter your password"></div><button type="button" class="login-reset" id="landing-reset">Set or reset password</button><button class="button button-dark login-submit" type="submit">Sign in</button></form><div class="login-divider"><span>or</span></div><button class="button button-outline login-google" id="landing-google"><span aria-hidden="true">G</span> Continue with Google</button><p class="login-help">Need access? Ask the care team owner for an invitation.</p></div></div></div>`;
 } else if(authStatus==='denied'){
  root.innerHTML=`<div class="gate-message"><img class="login-logo" src="branding/2gether-logo.png" alt="2gether"><h1>Access not yet approved</h1><p>This account isn’t currently on the care team. Ask the owner for an invitation, or sign in with another account.</p><button class="button button-dark" data-sign-out>Sign out</button></div>`;
 } else if(authStatus==='unavailable'){
  root.innerHTML=`<div class="gate-message"><img class="login-logo" src="branding/2gether-logo.png" alt="2gether"><h1>Unable to connect</h1><p>We couldn’t verify your care team access. Check your connection and try again.</p><button class="button button-dark" id="retry-auth">Try again</button>${user?'<button class="button button-outline" data-sign-out>Sign out</button>':''}</div>`;
 } else {
  root.innerHTML='<div class="gate-message"><img class="login-logo" src="branding/2gether-logo.png" alt="2gether"><p>Checking your care team access…</p></div>';
 }
 return false;
}
function render(){
 if(!renderGate())return;
 $('#user-name').textContent=displayName(); $('#avatar').innerHTML=avatarMarkup();
 const mobileAvatar=$('#mobile-avatar'); if(mobileAvatar) mobileAvatar.innerHTML=avatarMarkup();
 const menuAvatar=$('#menu-avatar'); if(menuAvatar)menuAvatar.innerHTML=avatarMarkup();
 const menuName=$('#menu-name'); if(menuName)menuName.textContent=displayName();
 const menuEmail=$('#menu-email'); if(menuEmail)menuEmail.textContent=user?.email || (firebaseConfig?'Sign in to your account':'Local demo');
 document.querySelectorAll('[data-account-signed-in]').forEach(el=>el.hidden=!user);
 const menuSignin=$('#menu-signin');if(menuSignin)menuSignin.hidden=!firebaseConfig||!!user;
 $('#storage-label').textContent=firebaseConfig?(user?'Shared care team':'Sign in required'):'This browser only';
 $('#mode-label').textContent=firebaseConfig?(user?'Team sync':'Signed out'):'Local demo';
 document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===page));
 const moreButton=$('#mobile-more-button');if(moreButton)moreButton.classList.toggle('active',page==='history'||page==='messages');
 let html='';
 if(page==='dashboard') html=dashboard();
 if(page==='vitals') html=heading('Vitals','Record AM and PM blood pressure in all three positions.',`<div class="toolbar"><button class="button button-outline small" data-add="refusal">Record refusal</button>${action('Record vitals','vitals')}</div>`)+`<div class="note-box">Record readings in the order and timing recommended by Maria’s care team. Add symptoms or context in the notes.</div><div class="panel">${list(sorted(entries.filter(e=>e.type==='vitals'||(e.type==='refusal'&&e.category==='Vitals'))))}</div>`;
 if(page==='nutrition') html=heading('Nutrition','Keep track of tube feeds, supplements, and food by mouth.',`<div class="toolbar"><button class="button button-outline small" data-add="refusal">Record refusal</button>${action('Log nutrition','nutrition')}</div>`)+`<div class="tabs">${['All','G-tube','By mouth'].map(x=>`<button class="${filter===x?'active':''}" data-filter="${x}">${x}</button>`).join('')}</div><div class="panel">${list(sorted(entries.filter(e=>(e.type==='nutrition'&&(filter==='All'||e.route===filter))||(e.type==='refusal'&&e.category==='Nutrition'&&filter==='All'))))}</div>`;
 if(page==='medications') html=medicationsPage();
 if(page==='history') html=heading('Activity log','A shared record of care and who recorded it.')+`<div class="panel">${list(sorted(entries))}</div>`;
 if(page==='profile') html=profilePage();
 if(page==='messages') html=messagesPage();
 if(page==='settings') html=settingsPage();
 const oldMessageList=page==='messages'?$('#message-thread'):null, oldInput=page==='messages'?$('#message-text'):null;
 const searchInput=page==='messages'?$('#conversation-search'):null, searchFocus=searchInput&&document.activeElement===searchInput?{start:searchInput.selectionStart,end:searchInput.selectionEnd}:null;
 const messageFocus=oldInput&&document.activeElement===oldInput?{start:oldInput.selectionStart,end:oldInput.selectionEnd}:null;
 const oldScroll=oldMessageList?.scrollTop, wasAtBottom=oldMessageList && oldMessageList.scrollHeight-oldMessageList.scrollTop-oldMessageList.clientHeight<60;
 $('#content').innerHTML=html;
 if(page==='messages'){const thread=$('#message-thread'), input=$('#message-text');if(thread){if(messageScrollBottom||wasAtBottom)thread.scrollTop=thread.scrollHeight;else if(oldScroll!=null)thread.scrollTop=oldScroll;messageScrollBottom=false}if(messageFocus&&input){input.focus();input.setSelectionRange(messageFocus.start,messageFocus.end)}const search=$('#conversation-search');filterConversations();if(searchFocus&&search){search.focus();search.setSelectionRange(searchFocus.start,searchFocus.end)}loadMessagePhotos()}
 if(page==='settings' && settingsSection==='team' && user && approved && teamMembers===null && !teamLoading && !teamError)loadCareTeam();
 if(page==='settings' && settingsSection==='notifications')notifications?.refresh();
 const profileEmail=$('#profile-email'); if(profileEmail) profileEmail.textContent=user?.email || (firebaseConfig?'Sign in':'Local demo');
}
function clearMessagePhotos(){for(const url of messagePhotoUrls.values())URL.revokeObjectURL(url);messagePhotoUrls.clear();messagePhotoLoads.clear();messagePhotoErrors.clear();messagePhoto=null}
function clearTeamPhotos(){for(const url of teamPhotoUrls.values())URL.revokeObjectURL(url);teamPhotoUrls.clear();teamPhotoLoads.clear()}
function medicationsPage(){
 const all=byType('medication');
 const statusMessage=medicationStatusesError?'Medication status could not be loaded. Reconnect before changing status or logging a dose.':'Checking medication status…';
 const main=medicationStatusesReady?`<div class="grid"><div class="panel"><div class="panel-head"><div><h3>Active medications</h3><p>Scheduled times use Pacific time</p></div></div>${list(all.filter(m=>medicationState(m.id)==='active'),'No active medications.')}</div><div class="panel"><div class="panel-head"><div><h3>Recent medication activity</h3><p>Given and declined are shown separately</p></div></div>${list(sorted(entries.filter(e=>e.type==='given'||(e.type==='refusal'&&e.category==='Medication'))).slice(0,8),'No medication activity logged yet.')}</div></div>${all.some(m=>medicationState(m.id)!=='active')?`<div class="section-title"><div><h2>No longer active</h2><p>Kept for the care team’s records</p></div></div><div class="panel">${list(all.filter(m=>medicationState(m.id)!=='active'))}</div>`:''}`:`<div class="note-box">${statusMessage}</div><div class="panel"><div class="panel-head"><div><h3>Medication list</h3><p>Current status is not available.</p></div></div>${list(all,'No medications added yet.')}</div>`;
 return heading('Medications','Keep the schedule clear and log each administration.',`<div class="toolbar"><button class="button button-outline small" data-add="refusal">Record refusal</button>${action('Add medication','medication')}</div>`)+`<div class="note-box">Medication alerts follow the care team’s settings and scheduled Pacific times. Recording that a dose was given does not cancel an upcoming reminder.</div>${main}`;
}
function settingsPage(){
 const sections=[
  {id:'team',label:'Care team',icon:'profile'},
  {id:'missed',label:'Missed recording alerts',icon:'history'},
  {id:'feeding',label:'Feeding schedule',icon:'nutrition'},
  {id:'notifications',label:'Notifications',icon:'bell'},
  {id:'theme',label:'Theme',icon:'settings'},
  {id:'account',label:'Account & security',icon:'security'},
  {id:'privacy',label:'Storage & privacy',icon:'settings'}
 ];
 if(!settingsSection)return heading('Settings','Choose what you would like to manage.')+`<div class="settings-grid">${sections.map(section=>`<button class="settings-tile" data-settings-section="${section.id}">${lineIcon(section.icon)}<span>${section.label}</span><span class="settings-chevron" aria-hidden="true">›</span></button>`).join('')}</div>`;
 const section=sections.find(item=>item.id===settingsSection);
 let content='';
 if(settingsSection==='team')content=teamSettingsPage();
 if(settingsSection==='missed'||settingsSection==='feeding')content=careSettingsPage(settingsSection);
 if(settingsSection==='notifications')content=`<div class="settings-detail panel"><h3>Notification preferences</h3><p class="settings-description">Choose which updates to receive and manage alerts for this device.</p><div id="settings-notification-content"><div class="empty">${notifications?'Loading notification settings…':'Notification controls are unavailable. Check your connection and reload.'}</div></div></div>`;
 if(settingsSection==='theme')content=themeSettingsPage();
 if(settingsSection==='account')content=`<div class="settings-detail panel"><h3>Care team account</h3><p class="settings-description">Signed in as ${esc(user?.email || '')}.</p><div class="toolbar"><button class="button button-outline small" data-page="profile">View profile</button><button class="button button-outline small" data-password-reset>Password &amp; security</button><button class="button button-outline small" data-sign-out>Sign out</button></div></div>`;
 if(settingsSection==='privacy')content=`<div class="settings-detail panel"><h3>Storage &amp; privacy</h3><p class="settings-description">Shared records are stored in your configured Firebase project. Only approved care team accounts should be allowed access.</p><p class="settings-description">GitHub Pages hosts the app files; it does not provide private storage for health records.</p></div>`;
 return heading(section.label,'Manage this part of your care journal.')+`<button class="settings-back" data-page="settings">← &nbsp; All settings</button>${content}`;
}
function themeSettingsPage(){const selected=currentTheme();return `<div class="settings-detail panel theme-settings"><h3>Choose your theme</h3><p class="settings-description">Pick the look you prefer on this device. Your choice stays here when you return.</p><div class="theme-options"><button type="button" class="theme-option ${selected==='christmas'?'selected':''}" data-theme-choice="christmas" aria-pressed="${selected==='christmas'}"><span class="theme-preview theme-preview-christmas" aria-hidden="true"><span>✦</span><span>♥</span><span>✦</span></span><span class="theme-option-copy"><strong>Christmas</strong><small>Pastel pink, lavender and a little falling snow</small></span><span class="theme-check" aria-hidden="true">${selected==='christmas'?'✓':''}</span></button><button type="button" class="theme-option ${selected==='classic'?'selected':''}" data-theme-choice="classic" aria-pressed="${selected==='classic'}"><span class="theme-preview theme-preview-classic" aria-hidden="true"><span>♥</span></span><span class="theme-option-copy"><strong>Classic</strong><small>The original light blue and pink look</small></span><span class="theme-check" aria-hidden="true">${selected==='classic'?'✓':''}</span></button></div></div>`}
function teamSettingsPage(){
 const teamList=teamLoading?'<div class="empty">Loading care team…</div>':teamError?'<div class="note-box">Could not load the care team. Check that the latest invitation function has been deployed. <button class="text-button" id="refresh-team">Try again</button></div>':teamMembers===null?'':teamMembers.length?teamMembers.map(person=>`<div class="list-row"><div class="avatar">${teamAvatar(person)}</div><div class="row-main"><strong>${esc(person.name||'Name not added yet')}</strong><small>${esc(person.email)}</small></div>${memberRole==='owner'&&person.email?`<button class="text-button" data-reset-link="${esc(person.email)}">Reset link</button>`:''}</div>`).join(''):'<div class="empty">No care team members found.</div>';
 return `<div class="settings-detail panel"><div class="panel-head"><div><h3>Care team</h3><p>People approved to access the care journal.</p></div>${memberRole==='owner'?`<button class="button button-dark small" data-add="invite">${lineIcon('plus')} Invite caregiver</button>`:''}</div>${teamList}</div>`;
}
function careSettingsPage(section){
 const config=missedAlertSettings;const isOwner=memberRole==='owner';
 if(section==='missed'){
  const deadlines=config ? `AM ${esc(timeText(config.amDeadline))} · PM ${esc(timeText(config.pmDeadline))} Pacific` : 'Loading settings…';
  const active=config?(config.enabled?'Enabled':'Not enabled'):'Loading…';
  return `<div class="settings-detail panel"><div class="panel-head"><div><h3>Missed recording alerts</h3><p>${esc(active)} · ${deadlines}</p></div>${isOwner&&config?'<button class="button button-outline small" data-add="missed-settings">Change</button>':''}</div><p class="settings-description">Medication reminders: ${esc(config?.medicationLeadMinutes ?? 10)} min before · Medication overdue: ${esc(config?.medicationGraceMinutes ?? 30)} min after · Feeding overdue: ${esc(config?.feedingGraceMinutes ?? 60)} min after.</p><p class="hint">Alerts indicate that a recording was not linked to its scheduled time.</p></div>`;
 }
 const schedules=feedingSchedulesReady?(feedingSchedules.length?feedingSchedules.slice().sort((a,b)=>a.time.localeCompare(b.time)).map(item=>`<div class="list-row"><div class="row-main"><strong>${esc(item.name)}</strong><small>${esc(item.route)} · ${esc(timeText(item.time))} Pacific · ${item.active?'Active':'Paused'}</small></div>${isOwner?`<button class="text-button" data-feeding-toggle="${esc(item.id)}">${item.active?'Pause':'Resume'}</button>`:''}</div>`).join(''):'<div class="empty">No daily feeding schedules yet.</div>'):'<div class="empty">Loading feeding schedules…</div>';
 return `<div class="settings-detail panel"><div class="panel-head"><div><h3>Daily feeding schedule</h3><p>Set the feedings the care team expects to log.</p></div>${isOwner?`<button class="button button-outline small" data-add="feeding-schedule">${lineIcon('plus')} Add feeding</button>`:''}</div>${schedules}</div>`;
}
function teamAvatar(person){const email=(person.email||'').toLowerCase();const profile=profiles.find(p=>(p.email||'').toLowerCase()===email&&email);const url=profile&&teamPhotoUrls.get(profile.id);return url?`<img src="${esc(url)}" alt="">`:esc((person.name||person.email||'?')[0].toUpperCase())}
function loadTeamPhotos(){
 if(!photoUploadsEnabled||!storage||!approved||!user)return;
 const emails=new Set((teamMembers||[]).map(person=>(person.email||'').toLowerCase()).filter(Boolean));const epoch=authEpoch;
 for(const profile of profiles){
  if((page!=='messages'&&!emails.has((profile.email||'').toLowerCase()))||profile.photoPath!==`profilePhotos/${profile.id}/current`||teamPhotoUrls.has(profile.id)||teamPhotoLoads.has(profile.id))continue;
  teamPhotoLoads.add(profile.id);
  storageApi.getBytes(storageApi.ref(storage,profile.photoPath),5*1024*1024).then(bytes=>{
   if(epoch!==authEpoch||!approved)return;
   const url=URL.createObjectURL(new Blob([bytes]));teamPhotoUrls.set(profile.id,url);if(page==='settings'||page==='messages')render();
  }).catch(()=>{/* Initials remain visible if a photo is unavailable. */});
 }
}
async function loadCareTeam(){
 if(!user || !approved || teamLoading)return;
 const accountId=user.uid;teamLoading=true;if(page==='settings')render();
 try{const api=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js');const callable=api.httpsCallable(api.getFunctions(auth.app,'us-central1'),'listCareTeam');const result=await callable();if(auth.currentUser?.uid!==accountId)return;teamMembers=Array.isArray(result.data?.users)?result.data.users:[];teamError=false;loadTeamPhotos()}
 catch(err){if(auth.currentUser?.uid!==accountId)return;teamError=true}finally{if(auth.currentUser?.uid===accountId){teamLoading=false;if(page==='settings')render()}}
}
function profilePage(){
 if(!user && firebaseConfig) return heading('Profile','Your account details.')+'<div class="panel"><p>Sign in to view your profile.</p><button class="button button-dark" data-add="signin">Sign in</button></div>';
 return `<div class="profile-page"><button class="text-button profile-back" data-page="dashboard">← &nbsp; Back to your workspace</button><div class="profile-cover"></div><div class="profile-identity"><div class="profile-large">${avatarMarkup()}</div><div class="profile-identity-text"><div class="eyebrow">CARE TEAM MEMBER</div><h1>${esc(displayName())}</h1><p>${esc(user?.email || 'Local demo')}</p><button class="button button-outline small" data-add="profile">${lineIcon('edit')} Edit profile</button></div></div><div class="profile-tabs"><span>Overview</span></div><div class="profile-sections"><div class="panel"><h3>Profile details</h3><div class="profile-detail"><span>Name</span><strong>${esc(displayName())}</strong></div><div class="profile-detail"><span>Email</span><strong>${esc(user?.email || 'Not available in demo mode')}</strong></div><p class="hint">Your email is managed by your sign-in provider.</p></div></div>${user?'<div class="profile-footer"><button class="button button-outline small" data-password-reset>Password &amp; security</button> <button class="button button-outline small" data-sign-out>Sign out</button></div>':''}</div>`;
}
function messagesPage(){
 if(!user || !approved) return heading('Messages','Conversations with your care team.')+'<div class="panel"><div class="empty">Sign in with an approved account to use messages.</div></div>';
 const groupId='__care_team__', others=profiles.filter(p=>p.id!==user.uid), known=new Map(others.map(p=>[p.id,p]));
 for(const m of messages){const id=m.senderUid===user.uid?m.recipientUid:m.senderUid;if(id&&!known.has(id))known.set(id,{id,name:'Former caregiver',unavailable:true})}
 const sortMessages=list=>[...list].sort((a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0));
 const ordered=sortMessages(messages), groupOrdered=sortMessages(groupMessages);
 const people=[...known.values()].sort((a,b)=>{const last=id=>ordered.filter(m=>m.senderUid===id||m.recipientUid===id).at(-1)?.createdAt?.seconds||0;return last(b.id)-last(a.id)||(a.name||'').localeCompare(b.name||'')});
 if(messageConversation!==groupId&&!known.has(messageConversation)){messageConversation=groupId;messageReply=''}
 const isGroup=messageConversation===groupId, person=isGroup?{id:groupId,name:'Care team'}:known.get(messageConversation);
 const thread=isGroup?groupOrdered:ordered.filter(m=>m.senderUid===messageConversation||m.recipientUid===messageConversation), reply=thread.find(m=>m.id===messageReply);
 const preview=m=>m?.text|| (m?.photoPath?'📷 Photo':'');
 const name=p=>p?.name||p?.email||'Caregiver', author=m=>m.senderUid===user.uid?{id:user.uid,name:displayName()}:(profiles.find(p=>p.id===m.senderUid)||{id:m.senderUid,name:'Caregiver'});
 const conversationAvatar=p=>{if(p?.id===groupId)return lineIcon('heart');const url=p?.id===user.uid?profilePhotoUrl:teamPhotoUrls.get(p?.id);return url?`<img src="${esc(url)}" alt="">`:esc(name(p).trim().charAt(0).toUpperCase()||'?')};
 const bubbles=thread.map(m=>{const mine=m.senderUid===user.uid,quoted=m.replyTo?thread.find(item=>item.id===m.replyTo):null,sender=author(m);return `<div class="chat-message ${mine?'chat-outgoing':'chat-incoming'}" data-chat-message="${esc(m.id)}"><span class="message-avatar">${conversationAvatar(sender)}</span>${isGroup&&!mine?`<span class="chat-sender">${esc(name(sender))}</span>`:''}${m.replyTo?`<button type="button" class="reply-reference" ${quoted?`data-jump-message="${esc(quoted.id)}"`:'disabled'}><strong>↪ Reply to ${quoted?(quoted.senderUid===user.uid?'you':esc(name(author(quoted)))):'a message'}</strong><span>${quoted?esc(preview(quoted)):'Original message unavailable'}</span></button>`:''}<button type="button" class="chat-bubble" data-message-menu="${esc(m.id)}" aria-label="Message: ${esc(preview(m).slice(0,100))}. Open message options" aria-expanded="${messageMenu===m.id}">${m.photoPath?(messagePhotoUrls.has(m.photoPath)?`<img class="chat-photo" src="${esc(messagePhotoUrls.get(m.photoPath))}" alt="Photo shared in this conversation">`:`<span class="photo-loading">${messagePhotoErrors.has(m.photoPath)?'Photo unavailable':'Loading photo…'}</span>`):''}${m.text?`<span>${esc(m.text)}</span>`:''}</button>${messageMenu===m.id?`<div class="message-options" role="group" aria-label="Message options"><button type="button" data-message-reply="${esc(m.id)}">${lineIcon('reply')} <span>Reply</span></button></div>`:''}<div class="chat-meta"><time>${m.createdAt?.toDate?dateText(m.createdAt.toDate()):'Sending…'}</time></div></div>`}).join('');
 const emoji=['😀','😊','🥰','😂','😍','😘','😢','🙏','❤️','💕','👍','👎','🎉','✨','💐','🤗','💪','✅','👋','🫶','😴','🍽️','💊','🌷'];
 const groupLast=groupOrdered.at(-1);
 return `<div class="messages-page-title"><h1>Messages</h1><p>Care team and private conversations.</p></div><div class="messages-shell ${messageView==='chat'?'show-chat':'show-list'}"><aside class="conversation-list" aria-label="Conversations"><div class="conversation-list-header"><h1>Messages</h1><button type="button" class="messages-done" data-page="dashboard">Done</button></div><label class="conversation-search"><span class="visually-hidden">Search conversations</span><input id="conversation-search" type="search" placeholder="Search" value="${esc(messageSearch)}"></label><p class="conversation-subtitle">Your care team</p><button type="button" class="conversation-item ${isGroup?'selected':''}" data-conversation="${groupId}" aria-pressed="${isGroup}"><span class="conversation-avatar group-avatar">${lineIcon('heart')}</span><span class="conversation-copy"><strong>Care team</strong><small>${groupLast?esc(preview(groupLast)):'Everyone in the care team'}</small></span></button>${people.map(p=>{const last=ordered.filter(m=>m.senderUid===p.id||m.recipientUid===p.id).at(-1);return `<button type="button" class="conversation-item ${p.id===messageConversation?'selected':''}" data-conversation="${esc(p.id)}" aria-pressed="${p.id===messageConversation}"><span class="conversation-avatar">${conversationAvatar(p)}</span><span class="conversation-copy"><strong>${esc(name(p))}</strong><small>${last?esc(preview(last)):'Start a conversation'}</small></span></button>`}).join('')}</aside><section class="conversation-panel" aria-label="Message conversation"><header class="conversation-header"><button type="button" class="chat-back" data-chat-back aria-label="Back to conversations">${lineIcon('chevron-left')} <span>Messages</span></button><span class="conversation-avatar ${isGroup?'group-avatar':''}">${conversationAvatar(person)}</span><div><strong>${esc(name(person))}</strong><small>${isGroup?'Visible to all approved caregivers':'Private conversation'}</small></div></header><div id="message-thread" class="message-thread" aria-label="Messages">${isGroup&&groupMessagesError?'<div class="empty">Care team messages are unavailable. Check the connection and published Firestore rules.</div>':bubbles||'<div class="empty">No messages yet. Say hello!</div>'}</div>${person.unavailable?'<p class="chat-unavailable">This caregiver is no longer available for new messages.</p>':`<form class="chat-compose" data-form="message"><input type="hidden" name="recipient" value="${esc(person.id)}">${reply?`<div class="reply-preview"><span><strong>Replying to ${reply.senderUid===user.uid?'yourself':esc(name(author(reply)))}</strong><small>${esc(preview(reply))}</small></span><button type="button" data-reply-cancel aria-label="Cancel reply">×</button></div>`:''}${messagePhoto?`<div class="message-photo-selection"><span>📷 ${esc(messagePhoto.name)}</span><button type="button" data-photo-cancel aria-label="Remove photo">×</button></div>`:''}${emojiOpen?`<div class="emoji-picker" aria-label="Emoji picker">${emoji.map(e=>`<button type="button" data-emoji="${e}" aria-label="Insert ${e}">${e}</button>`).join('')}</div>`:''}<div class="compose-row"><button type="button" class="photo-toggle" data-photo-choose aria-label="Add photo" ${!photoUploadsEnabled?'disabled title="Photo storage is not configured"':''}>${lineIcon('plus')}</button><input class="visually-hidden" id="message-photo" type="file" accept="image/jpeg,image/png,image/webp"><button type="button" class="emoji-toggle" data-emoji-toggle aria-label="${emojiOpen?'Close emoji picker':'Open emoji picker'}" aria-expanded="${emojiOpen}">${lineIcon('smile')}</button><label class="visually-hidden" for="message-text">Message</label><textarea id="message-text" name="text" rows="1" maxlength="4000" placeholder="${isGroup?'Message care team':'Message'}">${esc(messageDraft)}</textarea><button type="submit" class="chat-send" aria-label="Send message" ${messageSending?'disabled':''}>${lineIcon('send')}</button></div></form>`}</section></div>`;
}
function loadMessagePhotos(){
 if(!storage||!storageApi||!approved||!user||(messageView!=='chat'&&matchMedia('(max-width: 700px)').matches))return;
 const isGroup=messageConversation==='__care_team__',list=isGroup?groupMessages:messages.filter(m=>m.senderUid===messageConversation||m.recipientUid===messageConversation),epoch=authEpoch;
 for(const item of list){const expected=isGroup?`teamMessagePhotos/${item.id}/${item.senderUid}`:`messagePhotos/${item.id}/${item.senderUid}/${item.recipientUid}`;if(item.photoPath!==expected||messagePhotoUrls.has(expected)||messagePhotoLoads.has(expected)||messagePhotoErrors.has(expected))continue;
  messagePhotoLoads.add(expected);storageApi.getBytes(storageApi.ref(storage,expected),5*1024*1024).then(bytes=>{if(epoch!==authEpoch||!approved)return;messagePhotoUrls.set(expected,URL.createObjectURL(new Blob([bytes],{type:item.photoType})));if(page==='messages')render()}).catch(()=>{if(epoch===authEpoch){messagePhotoErrors.add(expected);if(page==='messages')render()}}).finally(()=>messagePhotoLoads.delete(expected));
 }
}
async function loadProfilePhoto(path){
 if(!storage || !path || !user)return;
 const accountId=user.uid;
 try{const bytes=await storageApi.getBytes(storageApi.ref(storage,path),5*1024*1024);if(auth.currentUser?.uid!==accountId)return;if(profilePhotoUrl)URL.revokeObjectURL(profilePhotoUrl);profilePhotoUrl=URL.createObjectURL(new Blob([bytes]));render()}catch{toast('Could not load profile photo. Check storage setup.')}
}
async function showPhotos(id){
 if(!isReady() || !user){toast('Sign in with an approved account first.');return}
 const entry=entries.find(e=>e.id===id);if(!entry)return;
 if(!photoUploadsEnabled || !storage){modal('Photos',title(entry),'<div class="note-box">Photo storage is not set up yet. Your project needs Cloud Storage and the photo access rules before uploads can be used.</div>');return}
 modal('Photos on this recording',title(entry)+' · visible to the care team.',`<div id="photo-list" class="photo-grid"><p>Loading photos…</p></div><form data-form="photo" data-id="${esc(id)}"><div class="field"><label for="photo-file">Choose a photo</label><input id="photo-file" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required><span class="hint">JPEG, PNG, or WebP · up to 5 MB</span></div><div class="modal-actions"><button class="button button-dark">Upload photo</button></div></form>`);
 try{const snapshot=await fs.getDocs(fs.collection(db,'entries',id,'photos'));const photos=snapshot.docs.map(d=>d.data());const container=$('#photo-list');if(!container)return;container.innerHTML=photos.length?'':'<p class="hint">No photos yet.</p>';for(const photo of photos){try{const bytes=await storageApi.getBytes(storageApi.ref(storage,photo.path),5*1024*1024);if(!$('#photo-list') || container!==$('#photo-list'))break;const url=URL.createObjectURL(new Blob([bytes],{type:photo.contentType}));photoUrls.push(url);const image=document.createElement('img');image.src=url;image.alt='Care recording photo';container.appendChild(image)}catch{const error=document.createElement('span');error.textContent='Could not load a photo.';container.appendChild(error)}}}catch{const container=$('#photo-list');if(container)container.textContent='Could not load photos. Check storage setup and access.'}
}
async function showNotes(id){
 if(!isReady()){toast('Sign in with an approved account first.');return}
 const entry=entries.find(e=>e.id===id); if(!entry)return;
 if(!db){toast('Recording notes require shared team storage.');return}
 modal('Notes on this recording',title(entry)+' · visible to the care team.',`<div id="record-notes" class="empty">Loading notes…</div><form data-form="record-note" data-id="${esc(id)}"><div class="field"><label for="note-text">Add a note</label><textarea id="note-text" name="text" required maxlength="4000" placeholder="Add context for the care team"></textarea></div><div class="modal-actions"><button class="button button-dark">Save note</button></div></form>`);
 try{const snapshot=await fs.getDocs(fs.collection(db,'entries',id,'notes'));const notes=snapshot.docs.map(d=>d.data()).sort((a,b)=>(a.createdAt?.seconds||0)-(b.createdAt?.seconds||0));const container=$('#record-notes');if(container)container.innerHTML=notes.length?notes.map(n=>`<div class="list-row"><div class="row-main"><strong>${esc(n.authorName)}</strong><small class="message-text">${esc(n.text)}</small><small>${n.createdAt?.toDate?dateText(n.createdAt.toDate()):''}</small></div></div>`).join(''):'No notes yet.'}catch(err){const container=$('#record-notes');if(container)container.textContent='Could not load notes. Check your access and database rules.'}
}
function modal(title,subtitle,body){runSnowGust();resetCrop();photoUrls.forEach(URL.revokeObjectURL);photoUrls=[];$('#modal-root').innerHTML=`<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div><button class="close" data-close aria-label="Close">×</button></div>${body}</div></div>`; $('#modal-root input, #modal-root select, #modal-root textarea, #modal-root button').focus()}
const field=(label,name,type='text',extra='')=>`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" ${extra}></div>`;
const notes=()=>'<div class="field full"><label for="f-notes">Notes <span class="hint">(optional)</span></label><textarea id="f-notes" name="notes" placeholder="Anything helpful for the care team"></textarea></div>';
const buttons=()=>'<div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button class="button button-dark" type="submit">Save entry</button></div>';
const dateField=()=>field('When did this happen?','occurredAt','datetime-local',`required value="${nowLocal()}"`);
function openForm(kind,id){
 if(!isReady() && kind!=='signin'){toast('Please sign in first.');setPage('settings');return}
 if(kind==='missed-settings'){if(memberRole!=='owner'||!missedAlertSettings)return;const config=missedAlertSettings;modal('Missed recording alerts','Set the daily blood-pressure deadlines for the whole care team.',`<form data-form="missed-settings"><div class="form-grid">${field('AM deadline (Pacific)','amDeadline','time',`required value="${esc(config.amDeadline)}"`)}${field('PM deadline (Pacific)','pmDeadline','time',`required value="${esc(config.pmDeadline)}"`)}${field('Medication reminder (minutes before)','medicationLeadMinutes','number',`required min="0" max="1440" step="1" value="${esc(config.medicationLeadMinutes ?? 10)}"`)}${field('Medication overdue (minutes after)','medicationGraceMinutes','number',`required min="0" max="1440" step="1" value="${esc(config.medicationGraceMinutes ?? 30)}"`)}${field('Feeding overdue (minutes after)','feedingGraceMinutes','number',`required min="0" max="1440" step="1" value="${esc(config.feedingGraceMinutes ?? 60)}"`)}<label class="field full checkbox-field"><span><input type="checkbox" name="enabled" ${config.enabled?'checked':''}> Enable missed-recording alerts</span></label></div><div class="note-box">Before enabling, review medication and feeding schedules and ensure caregivers use the updated app to link each log to its scheduled time. Existing unlinked records cannot be matched.</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button class="button button-dark">Save settings</button></div></form>`);return}
 if(kind==='feeding-schedule'){if(memberRole!=='owner')return;modal('Add a daily feeding','Add one expected feeding time in Pacific time.',`<form data-form="feeding-schedule"><div class="form-grid">${field('Feeding name','name','text','required maxlength="100" placeholder="e.g. afternoon formula"')}<div class="field"><label for="feeding-route">Route</label><select id="feeding-route" name="route"><option>G-tube</option><option>By mouth</option></select></div>${field('Scheduled time (Pacific)','time','time','required')}</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button class="button button-dark">Add feeding</button></div></form>`);return}
 if(kind==='invite'){if(!approved||memberRole!=='owner'){toast('Only the care team owner can invite caregivers.');return}modal('Invite a caregiver','They will receive a password setup email and can choose their own password.',`<form data-form="invite"><div class="form-grid">${field('Caregiver email','email','email','required maxlength="254" placeholder="caregiver@example.com"')}</div><div class="note-box">Only invite someone you want to have access to the care journal. Existing Firebase accounts require administrator review.</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button type="submit" class="button button-dark">Send invitation</button></div></form>`);return}
 if(kind==='profile'){
 const photoField=user && photoUploadsEnabled ? `<div class="field full profile-photo-field"><label for="profile-photo">Profile photo <span class="hint">(optional)</span></label><input id="profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">JPEG, PNG or WebP · up to 5 MB. Choose a photo to adjust it.</span></div><div class="crop-editor field full" id="crop-editor" hidden><p class="hint">Drag the photo to reposition it, or use the controls. The circle shows your profile photo.</p><canvas id="crop-preview" width="320" height="320" aria-label="Profile photo preview"></canvas><div class="crop-slider"><label for="crop-zoom">Zoom</label><input id="crop-zoom" type="range" min="100" max="300" value="100"><output id="crop-zoom-value">100%</output></div><div class="crop-slider"><label for="crop-x">Horizontal position</label><input id="crop-x" type="range" min="0" max="100" value="50"></div><div class="crop-slider"><label for="crop-y">Vertical position</label><input id="crop-y" type="range" min="0" max="100" value="50"></div></div>` : '<div class="note-box">Profile photo uploads require shared photo storage.</div>';
 modal('Edit profile','Update your name and profile photo.',`<form data-form="profile"><div class="form-grid">${field('Name','name','text',`required maxlength="100" placeholder="Your name" value="${esc(user ? (user.displayName||'') : (localStorage.getItem('maria-name')||''))}"`)}${photoField}</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button type="submit" class="button button-dark">Save changes</button></div></form>`);return}

 if(kind==='quick'){modal('What would you like to log?','Choose a type of care entry.',`<div class="toolbar"><button class="button" data-add="vitals">${lineIcon('vitals')} Vitals</button><button class="button" data-add="nutrition">${lineIcon('nutrition')} Nutrition</button><button class="button" data-add="medication">${lineIcon('medications')} Medication</button><button class="button" data-add="shower">${lineIcon('history')} Shower</button><button class="button" data-add="refusal">${lineIcon('history')} Record refusal</button></div>`);return}
 if(kind==='shower'){modal('Log a shower','Record when Maria had a shower.',`<form data-form="shower"><div class="form-grid">${dateField()}<div class="field full"><label for="shower-notes">Notes <span class="hint">(optional)</span></label><textarea id="shower-notes" name="notes" maxlength="4000" placeholder="Add anything helpful for the care team"></textarea></div></div>${buttons()}</form>`);return}
 if(kind==='refusal'){
  const medicine=id?entries.find(item=>item.id===id&&item.type==='medication'):null;
  const initial=medicine?'Medication':page==='medications'?'Medication':page==='nutrition'?'Nutrition':page==='vitals'?'Vitals':'';
  const options=['Medication','Nutrition','Vitals','Shower','Other'].map(value=>`<option value="${value}" ${value===initial?'selected':''}>${value}</option>`).join('');
  modal('Record a refusal','Document what Maria declined so the care team can follow up.',`<form data-form="refusal"><div class="form-grid"><div class="field"><label for="refusal-category">Type of care</label><select id="refusal-category" name="category" required><option value="" disabled ${initial?'':'selected'}>Choose a type</option>${options}</select></div>${dateField()}<div class="field full"><label for="refusal-offered">What was offered?</label><input id="refusal-offered" name="offered" required maxlength="200" value="${esc(medicine?.name||'')}" placeholder="e.g. medication name or feeding"></div><div class="field full"><label for="refusal-notes">Notes <span class="hint">(optional)</span></label><textarea id="refusal-notes" name="notes" maxlength="4000" placeholder="Add any helpful context or follow-up"></textarea></div></div><div class="note-box">This records that care was declined; it does not record care as completed or dismiss a missed-recording alert.</div>${buttons()}</form>`);return
 }
 if(kind==='signin'){modal('Welcome back','Sign in to your care team account.',`<form data-form="signin"><div class="form-grid">${field('Email','email','email','required')}${field('Password','password','password','required')}</div>${buttons()}<button type="button" class="text-button" id="forgot-password">Set or reset password</button><div class="note-box">Or use your approved Google account.</div><button type="button" class="button button-outline" id="google-signin">Sign in with Google</button></form>`);return}
 if(kind==='vitals'){modal('Record blood pressure','Complete each position; pulse and notes are optional.',`<form data-form="vitals"><div class="form-grid"><div class="field"><label for="f-period">Time of day</label><select id="f-period" name="period" required><option>AM</option><option>PM</option></select></div>${dateField()}</div><div class="note-box">Enter readings in mmHg. Pulse is in beats per minute.</div>${['lying','sitting','standing'].map(p=>`<p><strong>${p[0].toUpperCase()+p.slice(1)}</strong></p><div class="bp-grid">${field('Systolic',p+'Sys','number','required min="1" max="300" placeholder="e.g. 120"')}${field('Diastolic',p+'Dia','number','required min="1" max="250" placeholder="e.g. 80"')}${field('Pulse',p+'Pulse','number','min="1" max="250" placeholder="Optional"')}</div>`).join('')}<div class="form-grid" style="margin-top:16px">${field('Oxygen saturation (SpO₂ %)','oxygenSaturation','number','min="1" max="100" step="1" placeholder="Optional, e.g. 97"')}${notes()}</div>${buttons()}</form>`);return}
 if(kind==='nutrition'){
 const active=feedingSchedulesReady?feedingSchedules.filter(item=>item.active):[];
 const link=active.length?`<div class="field full"><label for="feeding-link">Link this log to a scheduled feeding</label><select id="feeding-link" name="feedingSchedule" required><option value="" disabled selected>Choose a feeding or select unscheduled</option>${active.map(item=>`<option value="${esc(item.id)}">${esc(item.name)} · ${esc(timeText(item.time))} Pacific</option>`).join('')}<option value="extra">Unscheduled / extra</option></select><span class="hint">Select the scheduled feeding so it is not marked as unrecorded.</span></div>${field('Scheduled date (Pacific)','scheduledDate','date',`required value="${pacificDay(new Date())}"`)}`:(!feedingSchedulesReady?'<div class="note-box field full">Feeding schedules are unavailable. You can still save this entry, but it will not be linked to a scheduled feeding.</div>':'');
 modal('Log nutrition','Record a G-tube feed, supplement, or food by mouth.',`<form data-form="nutrition"><div class="form-grid">${link}<div class="field"><label for="f-route">How was it given?</label><select id="f-route" name="route"><option>G-tube</option><option>By mouth</option></select></div>${dateField()}${field('Food, formula, or supplement','item','text','required placeholder="e.g. formula or oatmeal"')}${field('Amount and unit','amount','text','required placeholder="e.g. 250 mL or ½ cup"')}${notes()}</div>${buttons()}</form>`);return}

 if(kind==='medication-status'){
  const medicine=entries.find(item=>item.id===id&&item.type==='medication');if(!medicine||!medicationStatusesReady){toast('Medication status is not available.');return}
  const current=medicationState(id);const options=[['active','Currently active'],['no_longer_using','No longer being used'],['no_longer_prescribed','No longer prescribed']].map(([value,label])=>`<option value="${value}" ${value===current?'selected':''}>${label}</option>`).join('');
  modal('Change medication status',esc(medicine.name),`<form data-form="medication-status" data-id="${esc(id)}"><div class="form-grid"><div class="field full"><label for="medication-state">Status</label><select id="medication-state" name="status" required>${options}</select></div><div class="field full"><label for="status-notes">Notes <span class="hint">(optional)</span></label><textarea id="status-notes" name="notes" maxlength="4000" placeholder="Anything helpful for the care team"></textarea></div></div><div class="note-box">Inactive medications stay in the care history and will no longer generate new schedule alerts. Update this status according to the care team’s instructions.</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button type="submit" class="button button-dark">Save status</button></div></form>`);return
 }
 if(kind==='medication'){modal('Add a medication','Enter the instructions provided by Maria’s care team.',`<form data-form="medication"><div class="form-grid"><div class="field medication-picker"><label for="f-name">Medication name</label><div class="medication-picker-input"><input id="f-name" name="name" type="text" required maxlength="200" placeholder="Search or enter a medication" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="medication-name-options" autocomplete="off"><button type="button" data-medication-picker-toggle aria-label="Show saved medications" aria-expanded="false">⌄</button></div><div id="medication-name-options" class="medication-options" role="listbox" aria-label="Saved medications" hidden></div><span class="hint">Choose a saved name or enter a new one.</span></div>${field('Amount per dose','dose','text','required placeholder="e.g. 1 tablet (10 mg)"')}<div class="field"><label for="schedule-picker-open">Scheduled times (Pacific)</label><button class="schedule-picker-button" type="button" id="schedule-picker-open" aria-haspopup="dialog" aria-controls="schedule-dialog"><span id="schedule-summary">Choose times</span><span aria-hidden="true">›</span></button><input type="hidden" name="times" id="f-times" value=""><span class="hint">Select one or more daily times.</span></div><div class="field"><label>Medication information</label><button type="button" class="button button-outline" id="lookup">Look up FDA label ↗</button></div><div class="field full"><label for="f-description">Description <span class="hint">(optional; verify with a clinician)</span></label><textarea id="f-description" name="description" placeholder="What is this medication for?"></textarea><span class="hint" id="lookup-status">Medication reminders follow the care team’s settings. FDA label information may not be available for every product.</span></div>${notes()}${photoUploadsEnabled?'<div class="field full"><label for="medication-photo">Medication photo <span class="hint">(optional)</span></label><input id="medication-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">JPEG, PNG or WebP · up to 5 MB. The care team can view it using Photos.</span></div>':'<div class="field full"><span class="hint">Medication photos are unavailable until shared photo storage is set up.</span></div>'}</div><dialog id="schedule-dialog" class="schedule-dialog" aria-labelledby="schedule-title"><div class="schedule-dialog-head"><div><h2 id="schedule-title">Scheduled times</h2><p>Choose each daily time in Pacific time.</p></div><button type="button" class="close" data-schedule-cancel aria-label="Close">×</button></div><div class="schedule-picker-controls"><div class="field"><label for="schedule-time">Time</label><input type="time" id="schedule-time" step="60"></div><button type="button" class="button button-outline" data-schedule-add>Add time</button></div><p id="schedule-error" class="schedule-error" role="alert" hidden></p><div id="schedule-list" class="schedule-time-list" aria-live="polite"></div><div class="modal-actions"><button type="button" class="button button-outline" data-schedule-cancel>Cancel</button><button type="button" class="button button-dark" data-schedule-done>Done</button></div></dialog>${buttons()}</form>`);return}
 if(kind==='given'){
  const m=entries.find(e=>e.id===id&&e.type==='medication');if(!m)return;
  if(!medicationStatusesReady){toast('Medication status is not available.');return}
  const inactive=medicationState(id)!=='active',changedAt=medicationStatuses[id]?.changedAt?.toDate?.();
  if(inactive&&!changedAt){toast('Wait for the medication status to finish saving.');return}
  const options=m.times.map(time=>`<option value="${esc(time)}">${esc(timeText(time))} Pacific</option>`).join('');
  const localLimit=inactive?new Date(changedAt.getTime()-changedAt.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  const actual=inactive?field('When was it given?','occurredAt','datetime-local',`required max="${localLimit}"`):dateField();
  const explanation=inactive?'<div class="note-box">Only record a dose given before this medication was marked inactive.</div>':'';
  modal(inactive?'Log a past dose':'Log medication given',esc(m.name)+' · scheduled amount: '+esc(m.dose),`<form data-form="given" data-id="${esc(id)}">${explanation}<div class="form-grid"><div class="field"><label for="dose-slot">Scheduled dose</label><select id="dose-slot" name="scheduledTime" required><option value="" disabled selected>Choose a scheduled time</option>${options}<option value="extra">Unscheduled / extra dose</option></select><span class="hint">Choose the scheduled time so it is not marked as unrecorded.</span></div>${field('Scheduled date (Pacific)','scheduledDate','date',`required value="${pacificDay(new Date())}"`)}${field('Amount given','dose','text',`required value="${esc(m.dose)}"`)}${actual}${notes()}</div>${buttons()}</form>`)
 }

}
function validPhoto(file){return file && ['image/jpeg','image/png','image/webp'].includes(file.type) && file.size>0 && file.size<=5*1024*1024}
async function uploadEntryPhoto(entryId,file){
 if(!photoUploadsEnabled || !storage || !approved || !user)throw Error('Photo storage is not available.');
 if(!validPhoto(file))throw Error('Choose a JPEG, PNG, or WebP photo under 5 MB.');
 const id=uid(),path=`photos/${entryId}/${user.uid}/${id}`,fileRef=storageApi.ref(storage,path);
 await storageApi.uploadBytes(fileRef,file,{contentType:file.type});
 try{await fs.setDoc(fs.doc(db,'entries',entryId,'photos',id),{path,contentType:file.type,authorUid:user.uid,createdAt:fs.serverTimestamp()})}catch(err){try{await storageApi.deleteObject(fileRef)}catch{}throw err}
}
async function save(data,photoFile=null){
 const record={...data,id:uid(),recordedAt:new Date().toISOString(),recordedBy:displayName(),recordedByUid:user?.uid||'local'};
 if(db){await fs.setDoc(fs.doc(db,'entries',record.id),record)}else{entries.push(record);localStorage.setItem(localKey,JSON.stringify(entries))}
 if(photoFile){try{await uploadEntryPhoto(record.id,photoFile)}catch{render();modal('Medication saved','The medication was saved, but the photo could not be uploaded.','<div class="note-box">You can add the photo later using the Photos button on the medication.</div><div class="modal-actions"><button type="button" class="button button-dark" data-close>Done</button></div>');return}}
 $('#modal-root').innerHTML='';render();toast(photoFile?'Medication and photo saved':'Saved to the care journal');
}
function resetCrop(){if(cropObjectUrl)URL.revokeObjectURL(cropObjectUrl);cropObjectUrl=null;cropState=null;}
function cropGeometry(width,height,size,zoom,x,y){const scale=Math.max(size/width,size/height)*zoom;const w=width*scale,h=height*scale;return {w,h,left:(size-w)*x/100,top:(size-h)*y/100};}
function drawCrop(canvas,circle){if(!cropState)return;const ctx=canvas.getContext('2d'),size=canvas.width;const g=cropGeometry(cropState.image.naturalWidth,cropState.image.naturalHeight,size,cropState.zoom,cropState.x,cropState.y);ctx.clearRect(0,0,size,size);if(!circle){ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size)}ctx.save();if(circle){ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.clip()}ctx.drawImage(cropState.image,g.left,g.top,g.w,g.h);ctx.restore();}
function updateCrop(){if(!cropState)return;cropState.zoom=Number($('#crop-zoom').value)/100;cropState.x=Number($('#crop-x').value);cropState.y=Number($('#crop-y').value);$('#crop-zoom-value').textContent=Math.round(cropState.zoom*100)+'%';drawCrop($('#crop-preview'),true);}
function cropPhotoBlob(){return new Promise((resolve,reject)=>{const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;drawCrop(canvas,false);canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not process the photo.')),'image/jpeg',0.9)});}
document.addEventListener('change',e=>{if(e.target.id==='feeding-link'){const item=feedingSchedules.find(schedule=>schedule.id===e.target.value);if(item){$('#f-item').value=item.name;$('#f-route').value=item.route}return}if(e.target.id!=='profile-photo')return;resetCrop();const file=e.target.files[0];const editor=$('#crop-editor');if(editor)editor.hidden=true;if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>5*1024*1024){e.target.value='';toast('Choose a JPEG, PNG or WebP photo under 5 MB.');return}const objectUrl=URL.createObjectURL(file);cropObjectUrl=objectUrl;const img=new Image();img.onload=()=>{if(cropObjectUrl!==objectUrl)return;cropState={image:img,zoom:1,x:50,y:50};$('#crop-zoom').value=100;$('#crop-x').value=50;$('#crop-y').value=50;editor.hidden=false;updateCrop()};img.onerror=()=>{if(cropObjectUrl!==objectUrl)return;resetCrop();e.target.value='';toast('Could not open this photo. Please choose another.')};img.src=objectUrl;});
document.addEventListener('input',e=>{if(['crop-zoom','crop-x','crop-y'].includes(e.target.id))updateCrop()});
document.addEventListener('pointerdown',e=>{if(e.target.id!=='crop-preview'||!cropState)return;const canvas=e.target;const startX=e.clientX,startY=e.clientY,startHorizontal=cropState.x,startVertical=cropState.y;const rect=canvas.getBoundingClientRect();const geometry=cropGeometry(cropState.image.naturalWidth,cropState.image.naturalHeight,rect.width,cropState.zoom,50,50);const rangeX=geometry.w-rect.width,rangeY=geometry.h-rect.width;canvas.setPointerCapture(e.pointerId);const move=ev=>{if(!cropState)return;if(rangeX>0)$('#crop-x').value=Math.max(0,Math.min(100,startHorizontal-(ev.clientX-startX)*100/rangeX));if(rangeY>0)$('#crop-y').value=Math.max(0,Math.min(100,startVertical-(ev.clientY-startY)*100/rangeY));updateCrop()};const stop=()=>{canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',stop);canvas.removeEventListener('pointercancel',stop)};canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);});
async function createResetLink(email){
 if(!user || !approved || memberRole!=='owner'){toast('Only the care team owner can create reset links.');return}
 modal('Create password reset link',`For ${esc(email)}. Send the link privately to this person only.`, '<div id="reset-link-result" class="note-box">Creating secure link…</div>');
 try{const api=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js');const callable=api.httpsCallable(api.getFunctions(auth.app,'us-central1'),'createCaregiverResetLink');const result=await callable({email});const container=$('#reset-link-result');if(!container)return;container.className='field';container.innerHTML='<label for="reset-link-value">Password reset link</label><textarea id="reset-link-value" readonly rows="4"></textarea><span class="hint">Anyone with this link may be able to reset the account password. Share it only with the intended caregiver.</span><button type="button" class="button button-dark small" id="copy-reset-link">Copy link</button>';$('#reset-link-value').value=result.data.link}
 catch(err){const container=$('#reset-link-result');if(container)container.textContent=err.message||'Could not create a reset link. Please try again.'}
}
function parseScheduleTimes(value){return [...new Set(String(value||'').split(',').map(time=>time.trim()).filter(time=>/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))].sort()}
function drawScheduleTimes(){const list=$('#schedule-list');if(!list)return;list.innerHTML=scheduleDraft.length?scheduleDraft.map(time=>`<span class="schedule-time-chip"><span>${esc(timeText(time))}</span><button type="button" data-remove-schedule-time="${esc(time)}" aria-label="Remove ${esc(timeText(time))}">×</button></span>`).join(''):'<p class="hint">No times added yet.</p>'}
function scheduleError(message){const el=$('#schedule-error');if(el){el.textContent=message;el.hidden=!message}}
let medicationSuggestions=[], medicationSuggestionIndex=-1;
function savedMedicationNames(){
 const unique=new Map();for(const item of entries){if(item.type!=='medication'||typeof item.name!=='string')continue;const name=item.name.trim();if(name&&!unique.has(name.toLocaleLowerCase()))unique.set(name.toLocaleLowerCase(),name)}
 return [...unique.values()].sort((a,b)=>a.localeCompare(b));
}
function closeMedicationPicker(){const input=$('#f-name'),list=$('#medication-name-options'),toggle=$('[data-medication-picker-toggle]');if(!list)return;list.hidden=true;input?.setAttribute('aria-expanded','false');input?.removeAttribute('aria-activedescendant');toggle?.setAttribute('aria-expanded','false');medicationSuggestionIndex=-1}
function drawMedicationPicker(){
 const input=$('#f-name'),list=$('#medication-name-options'),toggle=$('[data-medication-picker-toggle]');if(!input||!list||!toggle)return;
 const query=input.value.trim().toLocaleLowerCase();medicationSuggestions=savedMedicationNames().filter(name=>name.toLocaleLowerCase().includes(query));medicationSuggestionIndex=-1;
 list.innerHTML=medicationSuggestions.length?medicationSuggestions.map((name,i)=>`<div id="medication-option-${i}" role="option" aria-selected="false" data-medication-option="${i}" class="medication-option">${esc(name)}</div>`).join(''):`<div class="medication-option-empty">${query?'No saved names match. Continue typing to add a new medication.':'No saved medications yet. Enter a name to add one.'}</div>`;
 list.hidden=false;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');toggle.setAttribute('aria-expanded','true');
}
function chooseMedicationName(index){const input=$('#f-name'),name=medicationSuggestions[index];if(!input||name===undefined)return;input.value=name;input.focus();closeMedicationPicker()}
document.addEventListener('focusin',e=>{if(e.target.id==='f-name'&&e.target.closest('[data-form="medication"]'))drawMedicationPicker()});
document.addEventListener('input',e=>{if(e.target.id==='f-name'&&e.target.closest('[data-form="medication"]'))drawMedicationPicker()});
document.addEventListener('keydown',e=>{
 if(e.target.id!=='f-name'||!e.target.closest('[data-form="medication"]'))return;
 const list=$('#medication-name-options');if(!list)return;
 if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopImmediatePropagation();closeMedicationPicker();return}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)drawMedicationPicker();if(!medicationSuggestions.length)return;medicationSuggestionIndex=medicationSuggestionIndex<0?(e.key==='ArrowDown'?0:medicationSuggestions.length-1):(medicationSuggestionIndex+(e.key==='ArrowDown'?1:-1)+medicationSuggestions.length)%medicationSuggestions.length;list.querySelectorAll('[role="option"]').forEach((option,i)=>option.setAttribute('aria-selected',String(i===medicationSuggestionIndex)));const active=$(`#medication-option-${medicationSuggestionIndex}`);e.target.setAttribute('aria-activedescendant',active.id);active.scrollIntoView({block:'nearest'});return}
 if(e.key==='Enter'&&!list.hidden&&medicationSuggestionIndex>=0){e.preventDefault();chooseMedicationName(medicationSuggestionIndex)}
});
document.addEventListener('click',async e=>{
 const medicationToggle=e.target.closest('[data-medication-picker-toggle]');if(medicationToggle){const list=$('#medication-name-options');if(list.hidden){drawMedicationPicker();$('#f-name').focus()}else closeMedicationPicker();return}
 const medicationOption=e.target.closest('[data-medication-option]');if(medicationOption){chooseMedicationName(Number(medicationOption.dataset.medicationOption));return}
 if(!e.target.closest('.medication-picker'))closeMedicationPicker();
 if(e.target.closest('#notification-bell')&&$('#notification-menu')?.hidden)runSnowGust();
 const moreToggle=e.target.closest('[data-mobile-more]'),moreMenu=$('#mobile-more-menu'),moreButton=$('#mobile-more-button');if(moreToggle){if(moreMenu.hidden)runSnowGust();moreMenu.hidden=!moreMenu.hidden;moreToggle.setAttribute('aria-expanded',String(!moreMenu.hidden));return}
 if(moreMenu&&!moreMenu.hidden&&!e.target.closest('#mobile-more-menu')){moreMenu.hidden=true;if(moreButton)moreButton.setAttribute('aria-expanded','false')}
 const trigger=e.target.closest('[data-account-toggle]');const menu=$('#account-menu');if(trigger){if(menu.hidden)runSnowGust();menu.hidden=!menu.hidden;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded',String(!menu.hidden)));return}
 if(menu && !menu.hidden && !e.target.closest('#account-menu')){menu.hidden=true;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded','false'))}
 if(e.target.closest('#schedule-picker-open')){scheduleDraft=parseScheduleTimes($('#f-times').value);scheduleError('');drawScheduleTimes();$('#schedule-time').value='';const dialog=$('#schedule-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');runSnowGust(dialog);return}
 if(e.target.closest('[data-schedule-add]')){const value=$('#schedule-time').value;if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)){scheduleError('Choose a time first.');return}if(scheduleDraft.includes(value)){scheduleError('That time has already been added.');return}scheduleDraft.push(value);scheduleDraft.sort();$('#schedule-time').value='';scheduleError('');drawScheduleTimes();return}
 const removeTime=e.target.closest('[data-remove-schedule-time]');if(removeTime){scheduleDraft=scheduleDraft.filter(time=>time!==removeTime.dataset.removeScheduleTime);scheduleError('');drawScheduleTimes();return}
 if(e.target.closest('[data-schedule-done]')){if(!scheduleDraft.length){scheduleError('Add at least one scheduled time.');return}$('#f-times').value=scheduleDraft.join(', ');$('#schedule-summary').textContent=scheduleDraft.map(timeText).join(', ');const dialog=$('#schedule-dialog');if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');$('#schedule-picker-open').focus();return}
 if(e.target.closest('[data-schedule-cancel]')){const dialog=$('#schedule-dialog');if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');$('#schedule-picker-open').focus();return}
 const conversation=e.target.closest('[data-conversation]');if(conversation){messageConversation=conversation.dataset.conversation;messageDraft='';messageReply='';messagePhoto=null;messageMenu='';emojiOpen=false;messageView='chat';messageScrollBottom=true;render();return}
 if(e.target.closest('[data-chat-back]')){messageView='list';messageReply='';messagePhoto=null;messageMenu='';emojiOpen=false;render();return}
 if(e.target.closest('[data-photo-choose]')){$('#message-photo')?.click();return}
 if(e.target.closest('[data-photo-cancel]')){messagePhoto=null;render();return}
 const jumpMessage=e.target.closest('[data-jump-message]');if(jumpMessage){const target=[...document.querySelectorAll('[data-chat-message]')].find(item=>item.dataset.chatMessage===jumpMessage.dataset.jumpMessage);if(target){target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});target.classList.remove('chat-highlight');void target.offsetWidth;target.classList.add('chat-highlight');setTimeout(()=>target.classList.remove('chat-highlight'),1800)}return}
 const messageBubble=e.target.closest('[data-message-menu]');if(messageBubble){messageMenu=messageMenu===messageBubble.dataset.messageMenu?'':messageBubble.dataset.messageMenu;render();return}
 if(messageMenu&&!e.target.closest('.message-options')){messageMenu='';render()}
 const replyButton=e.target.closest('[data-message-reply]');if(replyButton){messageReply=replyButton.dataset.messageReply;messageMenu='';emojiOpen=false;render();$('#message-text')?.focus();return}
 if(e.target.closest('[data-reply-cancel]')){messageReply='';render();$('#message-text')?.focus();return}
 if(e.target.closest('[data-emoji-toggle]')){emojiOpen=!emojiOpen;render();return}
 const emojiButton=e.target.closest('[data-emoji]');if(emojiButton){const input=$('#message-text');if(input){const start=input.selectionStart,end=input.selectionEnd,emoji=emojiButton.dataset.emoji;input.setRangeText(emoji,start,end,'end');messageDraft=input.value;input.focus()}return}
 const themeChoice=e.target.closest('[data-theme-choice]');if(themeChoice){const theme=themeChoice.dataset.themeChoice;if(!['christmas','classic'].includes(theme))return;try{localStorage.setItem(themeKey,theme)}catch{toast('Could not save your theme on this device.');return}applyTheme(theme);render();toast(theme==='christmas'?'Christmas theme selected':'Classic theme selected');return}
 const section=e.target.closest('[data-settings-section]');if(section){markSnowGust();location.href='settings.html?section='+encodeURIComponent(section.dataset.settingsSection);return}
 const p=e.target.closest('[data-page]'); if(p){setPage(p.dataset.page);return}
 const add=e.target.closest('[data-add]');if(add){openForm(add.dataset.add);return}
 const feedingToggle=e.target.closest('[data-feeding-toggle]');if(feedingToggle){if(!isReady()||memberRole!=='owner')return;const item=feedingSchedules.find(schedule=>schedule.id===feedingToggle.dataset.feedingToggle);if(!item)return;feedingToggle.disabled=true;try{await fs.setDoc(fs.doc(db,'feedingSchedules',item.id),{active:!item.active,activeSince:fs.serverTimestamp(),updatedByUid:user.uid,updatedAt:fs.serverTimestamp()},{merge:true});toast(item.active?'Feeding schedule paused.':'Feeding schedule resumed.')}catch{feedingToggle.disabled=false;toast('Could not update the feeding schedule.')}return}
 const medicationStatusButton=e.target.closest('[data-medication-status]');if(medicationStatusButton){openForm('medication-status',medicationStatusButton.dataset.medicationStatus);return}
 const refusalMedication=e.target.closest('[data-refuse-medication]');if(refusalMedication){openForm('refusal',refusalMedication.dataset.refuseMedication);return}
 const reminder=e.target.closest('[data-reminder-toggle]');if(reminder){if(!isReady()){toast('Sign in first.');return}const id=reminder.dataset.reminderToggle;const medicine=entries.find(item=>item.id===id&&item.type==='medication');if(!medicine)return;reminder.disabled=true;try{const enabled=medicationReminderSettings[id]===false;await fs.setDoc(fs.doc(db,'medicationReminderSettings',id),{enabled,changedByUid:user.uid,updatedAt:fs.serverTimestamp()});toast(enabled?'Schedule alerts resumed for the care team.':'Schedule alerts paused for the care team.')}catch{reminder.disabled=false;toast('Could not update reminders. Check the published rules.')}return}
 const resetLink=e.target.closest('[data-reset-link]');if(resetLink){await createResetLink(resetLink.dataset.resetLink);return}
 if(e.target.id==='copy-reset-link'){const input=$('#reset-link-value');try{await navigator.clipboard.writeText(input.value);toast('Link copied')}catch{input.focus();input.select();toast('Select and copy the link')}return}
 const photo=e.target.closest('[data-photos]');if(photo){await showPhotos(photo.dataset.photos);return}
 const note=e.target.closest('[data-notes]');if(note){await showNotes(note.dataset.notes);return}
 const give=e.target.closest('[data-give]');if(give){openForm('given',give.dataset.give);return}
 const f=e.target.closest('[data-filter]');if(f){filter=f.dataset.filter;render();return}
 if(e.target.closest('[data-close]')||e.target.classList.contains('modal-overlay')){resetCrop();photoUrls.forEach(URL.revokeObjectURL);photoUrls=[];$('#modal-root').innerHTML='';return}
 if(e.target.id==='refresh-team'){teamError=false;loadCareTeam();return}
 if(e.target.closest('#quick-add')){openForm('quick');return}
 if(e.target.id==='retry-auth'){location.reload();return}
 if(e.target.id==='landing-reset'){const email=$('#landing-email')?.value.trim();if(!email){toast('Enter your email first.');return}try{await authApi.sendPasswordResetEmail(auth,email);toast('If the account is eligible, check your email for a reset link.')}catch{toast('Could not request a reset link. Please try again.')}return}
 if(e.target.id==='landing-google'){try{await authApi.signInWithPopup(auth,new authApi.GoogleAuthProvider())}catch{toast('Could not sign in with Google. Please try again.')}return}
 if(e.target.id==='forgot-password'){const email=$('#f-email')?.value.trim();if(!email){toast('Enter your email first.');return}try{await authApi.sendPasswordResetEmail(auth,email);toast('If the account is eligible, check your email for a reset link.')}catch(err){toast('Could not request a reset link. Please try again.')}return}
 if(e.target.id==='reset-password'||e.target.closest('[data-password-reset]')){if(!user?.email){toast('No email is available for this account.');return}try{await authApi.sendPasswordResetEmail(auth,user.email);toast('Password reset email requested. Check your inbox.')}catch(err){toast('Could not send a reset email. Please try again.')}return}
 if(e.target.id==='sign-out'||e.target.closest('[data-sign-out]')){if(menu)menu.hidden=true;if(authApi&&auth){try{await notifications?.disable()}catch{}await authApi.signOut(auth)}return}
 if(e.target.id==='google-signin'){try{await authApi.signInWithPopup(auth,new authApi.GoogleAuthProvider());$('#modal-root').innerHTML='';toast('Signed in')}catch(err){toast(err.message||'Google sign-in failed')}return}
 if(e.target.id==='lookup'){
  const name=$('#f-name').value.trim(), status=$('#lookup-status');if(!name){status.textContent='Enter a medication name first.';return}
  status.textContent='Looking up FDA label information…';
  try{const query=encodeURIComponent('(openfda.brand_name:"'+name.replace(/["\\]/g,'')+'" OR openfda.generic_name:"'+name.replace(/["\\]/g,'')+'")');const res=await fetch('https://api.fda.gov/drug/label.json?search='+query+'&limit=1');if(!res.ok)throw Error();const json=await res.json();const result=json.results[0];$('#f-description').value=(result.indications_and_usage?.[0]||result.purpose?.[0]||'').slice(0,1500);status.textContent='FDA label result. Verify the product and information with a clinician; labels can differ.'}catch{status.textContent='No label found or lookup unavailable. You can enter a description manually.'}
 }
});
function filterConversations(){const term=messageSearch.trim().toLocaleLowerCase();document.querySelectorAll('.conversation-list .conversation-item').forEach(item=>{item.hidden=!!term&&!item.textContent.toLocaleLowerCase().includes(term)})}
document.addEventListener('input',e=>{if(e.target.id==='message-text')messageDraft=e.target.value;if(e.target.id==='conversation-search'){messageSearch=e.target.value;filterConversations()}});
document.addEventListener('change',e=>{if(e.target.id==='message-photo'){const file=e.target.files[0];if(!file)return;if(!validPhoto(file)){toast('Choose a JPEG, PNG, or WebP photo under 5 MB.');return}messagePhoto=file;render()}});
document.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.target;
 if(form.id==='name-form'){localStorage.setItem('maria-name',new FormData(form).get('name').trim());render();toast('Name saved');return}
 const kind=form.dataset.form;if(!kind)return;const values=Object.fromEntries(new FormData(form).entries());
 try{
  if(kind==='missed-settings'){if(!approved||memberRole!=='owner')throw Error('Only the owner can change these settings.');if(!values.amDeadline||!values.pmDeadline||values.amDeadline>=values.pmDeadline)throw Error('The AM deadline must be earlier than the PM deadline.');const minutes={};for(const key of ['medicationLeadMinutes','medicationGraceMinutes','feedingGraceMinutes']){const value=Number(values[key]);if(values[key]===''||!Number.isInteger(value)||value<0||value>1440)throw Error('Enter a whole number of minutes between 0 and 1440.');minutes[key]=value}const enabled=values.enabled==='on';const enabledSince=enabled&&missedAlertSettings?.enabled&&missedAlertSettings.enabledSince?missedAlertSettings.enabledSince:fs.serverTimestamp();await fs.setDoc(fs.doc(db,'careSettings','missedAlerts'),{enabled,amDeadline:values.amDeadline,pmDeadline:values.pmDeadline,...minutes,enabledSince,updatedByUid:user.uid,updatedAt:fs.serverTimestamp()});$('#modal-root').innerHTML='';toast('Missed-recording settings saved.');return}
  if(kind==='feeding-schedule'){if(!approved||memberRole!=='owner')throw Error('Only the owner can change feeding schedules.');const name=values.name.trim();if(!name)throw Error('Enter a feeding name.');const id=uid();await fs.setDoc(fs.doc(db,'feedingSchedules',id),{name,route:values.route,time:values.time,active:true,activeSince:fs.serverTimestamp(),createdByUid:user.uid,createdAt:fs.serverTimestamp(),updatedByUid:user.uid,updatedAt:fs.serverTimestamp()});$('#modal-root').innerHTML='';toast('Feeding schedule added.');return}
 if(kind==='invite'){if(!approved||memberRole!=='owner')throw Error('Only the owner can invite caregivers.');const email=values.email.trim().toLowerCase();const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Sending…';try{const functionsApi=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js');const callable=functionsApi.httpsCallable(functionsApi.getFunctions(auth.app,'us-central1'),'inviteCaregiver');await callable({email});teamMembers=null;teamError=false;try{await authApi.sendPasswordResetEmail(auth,email);$('#modal-root').innerHTML='';render();toast('Account created and password setup email requested.')}catch(err){$('#modal-root').innerHTML='';render();toast('Account created, but email failed. The caregiver can request a reset from sign-in.')}return}catch(err){button.disabled=false;button.textContent='Send invitation';throw err}}

  if(kind==='medication-status'){
   if(!isReady()||!medicationStatusesReady)throw Error('Medication status is unavailable.');
   const medicine=entries.find(item=>item.id===form.dataset.id&&item.type==='medication');
   if(!medicine||!['active','no_longer_using','no_longer_prescribed'].includes(values.status))throw Error('Choose a valid medication status.');
   if(medicationState(medicine.id)===values.status){$('#modal-root').innerHTML='';toast('The medication already has that status.');return}
   const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';
   try{const eventId=uid(),name=displayName().slice(0,100),note=String(values.notes||'').trim();const batch=fs.writeBatch(db);
    batch.set(fs.doc(db,'medicationStatuses',medicine.id),{status:values.status,changedByUid:user.uid,changedByName:name,changedAt:fs.serverTimestamp(),changeId:eventId});
    batch.set(fs.doc(db,'entries',eventId),{id:eventId,type:'medication_status',medicationId:medicine.id,name:medicine.name,status:values.status,notes:note,recordedAt:new Date().toISOString(),recordedBy:name,recordedByUid:user.uid});
    await batch.commit();$('#modal-root').innerHTML='';toast('Medication status updated.');return
   }catch(err){button.disabled=false;button.textContent='Save status';throw err}
  }
  if(kind==='photo'){await uploadEntryPhoto(form.dataset.id,form.elements.photo.files[0]);await showPhotos(form.dataset.id);toast('Photo uploaded');return}
  if(kind==='profile'){const name=values.name.trim();if(!name)throw Error('Please enter a name');const photoInput=form.querySelector('#profile-photo');if(photoInput?.files.length && !cropState)throw Error('Wait for the photo preview or choose another photo.');const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';try{let path;if(cropState){if(!user || !approved || !storage)throw Error('Photo storage is not available.');const blob=await cropPhotoBlob();path=`profilePhotos/${user.uid}/current`;await storageApi.uploadBytes(storageApi.ref(storage,path),blob,{contentType:'image/jpeg'});}if(user){await authApi.updateProfile(user,{displayName:name});const profile={name,email:user.email};if(path)profile.photoPath=path;await fs.setDoc(fs.doc(db,'profiles',user.uid),profile,{merge:true});if(path)await loadProfilePhoto(path);}else localStorage.setItem('maria-name',name);resetCrop();$('#modal-root').innerHTML='';render();toast('Profile updated');return}catch(err){button.disabled=false;button.textContent='Save changes';throw err}}
  if(kind==='message'){
   if(messageSending)return;
   const recipient=values.recipient,isGroup=recipient==='__care_team__';
   if(!approved||(!isGroup&&!profiles.some(p=>p.id===recipient&&p.id!==user.uid)))throw Error('Select an approved caregiver');
   const text=values.text.trim(),file=messagePhoto;if(!text&&!file)throw Error('Enter a message or choose a photo');if(file&&(!photoUploadsEnabled||!storage||!validPhoto(file)))throw Error('Photo storage is unavailable or the photo is invalid.');
   const replyId=messageReply,available=isGroup?groupMessages:messages;
   if(replyId&&!available.some(m=>m.id===replyId&&(isGroup||((m.senderUid===user.uid&&m.recipientUid===recipient)||(m.senderUid===recipient&&m.recipientUid===user.uid)))))throw Error('The message you are replying to is unavailable.');
   const sendButton=form.querySelector('[type=submit]');sendButton.disabled=true;messageSending=true;
   try{const collection=isGroup?'teamMessages':'messages',docRef=fs.doc(fs.collection(db,collection)),payload=isGroup?{senderUid:user.uid,text,createdAt:fs.serverTimestamp()}:{senderUid:user.uid,recipientUid:recipient,participants:[user.uid,recipient],text,createdAt:fs.serverTimestamp()};if(replyId)payload.replyTo=replyId;let photoRef;if(file){const path=isGroup?`teamMessagePhotos/${docRef.id}/${user.uid}`:`messagePhotos/${docRef.id}/${user.uid}/${recipient}`;photoRef=storageApi.ref(storage,path);await storageApi.uploadBytes(photoRef,file,{contentType:file.type});payload.photoPath=path;payload.photoType=file.type}try{await fs.setDoc(docRef,payload)}catch(err){if(photoRef)try{await storageApi.deleteObject(photoRef)}catch{}throw err}messageSending=false;if(messageConversation===recipient){if(messageDraft===values.text)messageDraft='';if(messagePhoto===file)messagePhoto=null;if(messageReply===replyId)messageReply='';emojiOpen=false;messageScrollBottom=true;render();$('#message-text')?.focus()}return}catch(err){messageSending=false;sendButton.disabled=false;const currentSend=$('.chat-send');if(currentSend)currentSend.disabled=false;throw err}
  }
  if(kind==='record-note'){const text=values.text.trim();if(!text)throw Error('Enter a note');await fs.addDoc(fs.collection(db,'entries',form.dataset.id,'notes'),{authorUid:user.uid,authorName:displayName(),text,createdAt:fs.serverTimestamp()});await showNotes(form.dataset.id);toast('Note added');return}
  if(kind==='landing-signin'){const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Signing in…';try{await authApi.signInWithEmailAndPassword(auth,values.email.trim(),values.password)}catch(err){button.disabled=false;button.textContent='Sign in';toast('Could not sign in. Check your email and password.')}return}
  if(kind==='signin'){await authApi.signInWithEmailAndPassword(auth,values.email,values.password);$('#modal-root').innerHTML='';toast('Signed in');return}
  if(kind==='shower'){if(!isReady())throw Error('Please sign in first.');const notes=String(values.notes||'').trim(),when=new Date(values.occurredAt);if(!values.occurredAt||Number.isNaN(when.getTime())||notes.length>4000)throw Error('Enter a valid time and notes.');const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';try{await save({type:'shower',notes,occurredAt:when.toISOString()});return}catch(err){button.disabled=false;button.textContent='Save entry';throw err}}
  if(kind==='refusal'){if(!isReady())throw Error('Please sign in first.');const offered=String(values.offered||'').trim(),notes=String(values.notes||'').trim(),when=new Date(values.occurredAt);if(!['Medication','Nutrition','Vitals','Shower','Other'].includes(values.category)||!offered||offered.length>200||notes.length>4000||Number.isNaN(when.getTime()))throw Error('Choose a type, describe what was offered, and enter a valid time.');const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';try{await save({type:'refusal',category:values.category,offered,notes,occurredAt:when.toISOString()});return}catch(err){button.disabled=false;button.textContent='Save entry';throw err}}
  if(kind==='medication'){const raw=(values.times||'').split(',').map(t=>t.trim());const times=parseScheduleTimes(values.times);if(!times.length||raw.some(time=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))){toast('Choose at least one scheduled time.');return}values.times=times;const file=form.elements.photo?.files?.[0];delete values.photo;if(file&&!validPhoto(file))throw Error('Choose a JPEG, PNG, or WebP photo under 5 MB.');if(file&&(!photoUploadsEnabled||!storage||!approved))throw Error('Photo storage is not available.');const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';try{await save({type:kind,...values},file);return}catch(err){button.disabled=false;button.textContent='Save entry';throw err}}
  if(kind==='given'){const m=entries.find(x=>x.id===form.dataset.id);if(!m)throw Error('Medication not found');if(!medicationStatusesReady)throw Error('Medication status is unavailable.');const occurrence=new Date(values.occurredAt);if(Number.isNaN(occurrence.getTime()))throw Error('Choose when the dose was given.');if(medicationState(m.id)!=='active'){const changedAt=medicationStatuses[m.id]?.changedAt?.toDate?.();if(!changedAt||occurrence>changedAt)throw Error('Only doses given before the medication was marked inactive can be recorded.')}values.occurredTimestamp=occurrence;values.name=m.name;values.medicationId=m.id;if(values.scheduledTime==='extra'){delete values.scheduledTime;delete values.scheduledDate}else{if(!m.times.includes(values.scheduledTime)||!/^\d{4}-\d{2}-\d{2}$/.test(values.scheduledDate))throw Error('Choose the scheduled dose and date.');values.doseKey=`medication_${m.id}_${values.scheduledDate}_${values.scheduledTime.replace(':','')}`}}
  if(kind==='nutrition'&&values.feedingSchedule){if(values.feedingSchedule==='extra'){delete values.feedingSchedule;delete values.scheduledDate}else{const schedule=feedingSchedules.find(item=>item.id===values.feedingSchedule&&item.active);if(!schedule||!/^\d{4}-\d{2}-\d{2}$/.test(values.scheduledDate))throw Error('Choose a valid feeding and date.');values.feedingScheduleId=schedule.id;values.feedingKey=`feeding_${schedule.id}_${values.scheduledDate}`;delete values.feedingSchedule}}
  if(values.occurredAt)values.occurredAt=new Date(values.occurredAt).toISOString();
  await save({type:kind,...values});
 }catch(err){toast(err.message||'Could not save. Please try again.')}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&messageMenu){messageMenu='';render();return}if(e.key==='Escape'){if($('#schedule-dialog')?.open)return;resetCrop();$('#modal-root').innerHTML='';const moreMenu=$('#mobile-more-menu');if(moreMenu)moreMenu.hidden=true;const moreButton=$('#mobile-more-button');if(moreButton)moreButton.setAttribute('aria-expanded','false');const menu=$('#account-menu');if(menu)menu.hidden=true;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded','false'))}});
$('#top-date').textContent=new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'});
render();
if(firebaseConfig){
 try{
  const [appApi,authModule,firestore,storageModule]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),photoUploadsEnabled?import('https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js'):Promise.resolve(null)]);
  const app=appApi.initializeApp(firebaseConfig);authApi=authModule;fs=firestore;auth=authApi.getAuth(app);db=fs.getFirestore(app);if(storageModule){storageApi=storageModule;storage=storageApi.getStorage(app)}try{const module=await import('./notifications.js?v=menu-sound-16');notifications=module.createNotifications({app,auth,fs,publicKey:webPushPublicKey})}catch{console.warn('Notifications are unavailable.')}entries=[];render();
  authApi.onAuthStateChanged(auth,u=>{
   const epoch=++authEpoch;notifications?.clear();
   if(profilePhotoUrl)URL.revokeObjectURL(profilePhotoUrl);profilePhotoUrl=null;
   clearTeamPhotos();clearMessagePhotos();messageView='list';user=u;approved=false;memberRole=null;medicationReminderSettings={};medicationStatuses={};medicationStatusesReady=false;medicationStatusesError=false;missedAlertSettings=null;feedingSchedules=[];feedingSchedulesReady=false;teamMembers=null;teamError=false;teamLoading=false;
   if(unsub){unsub();unsub=null}if(memberUnsub){memberUnsub();memberUnsub=null}
   extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];groupMessages=[];groupMessagesError=false;
   $('#modal-root').innerHTML='';authStatus=u?'checking':'signed-out';render();
   if(!u)return;
   setTimeout(()=>{if(epoch===authEpoch && authStatus==='checking'){authStatus='unavailable';render()}},15000);
   const memberRef=fs.doc(db,'members',u.uid);
   memberUnsub=fs.onSnapshot(memberRef,{includeMetadataChanges:true},async member=>{
    if(epoch!==authEpoch)return;
    if(member.metadata.fromCache){if(!approved){authStatus='checking';render()}return}
    if(!member.exists()){
     notifications?.clear();clearTeamPhotos();clearMessagePhotos();approved=false;memberRole=null;authStatus='denied';if(unsub){unsub();unsub=null}extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];groupMessages=[];groupMessagesError=false;medicationReminderSettings={};medicationStatuses={};medicationStatusesReady=false;medicationStatusesError=false;missedAlertSettings=null;feedingSchedules=[];feedingSchedulesReady=false;render();return;
    }
    const wasApproved=approved;approved=true;memberRole=member.data().role||'caregiver';authStatus='ready';render();
    if(wasApproved)return;
    notifications?.setMember(u);
    unsub=fs.onSnapshot(fs.collection(db,'entries'),snapshot=>{if(epoch!==authEpoch||!approved)return;entries=snapshot.docs.map(d=>d.data());render()},()=>{if(epoch===authEpoch)toast('Could not load shared records. Check your connection.')});
     extraUnsubs.push(fs.onSnapshot(fs.doc(db,'careSettings','missedAlerts'),snapshot=>{if(epoch!==authEpoch||!approved)return;missedAlertSettings=snapshot.exists()?snapshot.data():{enabled:false,amDeadline:'10:00',pmDeadline:'21:00'};if(page==='settings')render()},()=>toast('Missed-recording settings unavailable; check database rules.')));
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'feedingSchedules'),snapshot=>{if(epoch!==authEpoch||!approved)return;feedingSchedules=snapshot.docs.map(d=>({id:d.id,...d.data()}));feedingSchedulesReady=true;if(page==='settings')render()},()=>{feedingSchedulesReady=false;toast('Feeding schedules unavailable; check database rules.')}));
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'medicationStatuses'),snapshot=>{if(epoch!==authEpoch||!approved)return;medicationStatuses=Object.fromEntries(snapshot.docs.map(d=>[d.id,d.data()]));medicationStatusesReady=true;medicationStatusesError=false;if(['dashboard','medications','history'].includes(page))render()},()=>{if(epoch!==authEpoch)return;medicationStatusesReady=false;medicationStatusesError=true;if(['dashboard','medications','history'].includes(page))render();toast('Medication status unavailable; check your connection and rules.')}));
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'medicationReminderSettings'),snapshot=>{if(epoch!==authEpoch||!approved)return;medicationReminderSettings=Object.fromEntries(snapshot.docs.map(d=>[d.id,d.data().enabled]));if(page==='medications'||page==='dashboard')render()},()=>toast('Medication reminder settings unavailable; check database rules.')));
    try{
     await fs.setDoc(fs.doc(db,'profiles',u.uid),{name:u.displayName||u.email||'Caregiver',email:u.email||''},{merge:true});
     if(epoch!==authEpoch||!approved)return;
     if(photoUploadsEnabled){const ownProfile=await fs.getDoc(fs.doc(db,'profiles',u.uid));if(epoch!==authEpoch||!approved)return;if(ownProfile.data()?.photoPath)await loadProfilePhoto(ownProfile.data().photoPath)}
     if(epoch!==authEpoch||!approved)return;
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'profiles'),snapshot=>{if(epoch!==authEpoch||!approved)return;profiles=snapshot.docs.map(d=>({id:d.id,...d.data()}));if(page==='settings'){render();loadTeamPhotos()}else if(page==='messages'){render();loadTeamPhotos()}},()=>toast('Profile directory unavailable; check database rules.')));
     extraUnsubs.push(fs.onSnapshot(fs.query(fs.collection(db,'messages'),fs.where('participants','array-contains',u.uid)),snapshot=>{if(epoch!==authEpoch||!approved)return;messages=snapshot.docs.map(d=>({id:d.id,...d.data()}));if(page==='messages')render()},()=>toast('Messages unavailable; check database rules.')));
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'teamMessages'),snapshot=>{if(epoch!==authEpoch||!approved)return;groupMessages=snapshot.docs.map(d=>({id:d.id,...d.data()}));groupMessagesError=false;if(page==='messages')render()},()=>{if(epoch!==authEpoch||!approved)return;groupMessagesError=true;if(page==='messages')render()}));
    }catch(err){if(epoch===authEpoch&&approved)toast('Profiles unavailable; check the published database rules.')}
   },()=>{if(epoch!==authEpoch)return;notifications?.clear();clearTeamPhotos();clearMessagePhotos();approved=false;memberRole=null;authStatus='unavailable';if(unsub){unsub();unsub=null}extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];groupMessages=[];groupMessagesError=false;render()});
  });
 }catch(err){entries=[];authStatus='unavailable';render()}
}else{authStatus='unavailable';render()}
