import { firebaseConfig, photoUploadsEnabled } from './firebase-config.js?v=photos-enabled-1';

const $ = s => document.querySelector(s);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => crypto.randomUUID();
const localKey = 'maria-care-journal-v1';
let entries = firebaseConfig ? [] : JSON.parse(localStorage.getItem(localKey) || '[]');
let page = ({'index.html':'dashboard','vitals.html':'vitals','nutrition.html':'nutrition','medications.html':'medications','history.html':'history','settings.html':'settings','profile.html':'profile','messages.html':'messages'}[location.pathname.split('/').pop()] || 'dashboard'), filter = 'All', user = null, db = null, auth = null, fs = null, authApi = null, unsub = null;
let approved = false, memberRole = null, profiles = [], messages = [], extraUnsubs = [];
let authStatus = 'loading', memberUnsub = null, authEpoch = 0;
let teamMembers = null, teamLoading = false, teamError = false;
const teamPhotoUrls = new Map(), teamPhotoLoads = new Set();
let storageApi = null, storage = null, photoUrls = [], profilePhotoUrl = null, cropState = null, cropObjectUrl = null;
const nowLocal = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,16); };
const dayKey = d => new Date(d).toLocaleDateString('en-CA');
const today = () => dayKey(new Date());
const dateText = d => new Date(d).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const timeText = t => { if (!t) return ''; const [h,m]=t.split(':'); const d=new Date(); d.setHours(+h,+m); return d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}); };
const sorted = list => [...list].sort((a,b) => (b.recordedAt || '').localeCompare(a.recordedAt || ''));
const byType = type => sorted(entries.filter(e => e.type === type));
const displayName = () => user?.displayName || user?.email || localStorage.getItem('maria-name') || 'Caregiver';
const isReady = () => !!firebaseConfig && !!user && approved && authStatus === 'ready';
const initials = () => { const name=displayName().trim(); if(name.includes('@'))return name[0].toUpperCase(); return name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase(); };
const avatarMarkup = () => profilePhotoUrl ? `<img src="${esc(profilePhotoUrl)}" alt="">` : esc(initials());
function toast(message){ const el=$('#toast'); el.textContent=message; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),3000); }
function setPage(next){location.href = next === 'dashboard' ? 'index.html' : next + '.html'}
function heading(title,subtitle,button=''){return `<div class="page-heading"><div><div class="eyebrow">MARIA'S CARE JOURNAL</div><h1>${title}</h1><p>${subtitle}</p></div>${button}</div>`}
const action = (label,kind) => `<button class="button button-dark small" data-add="${kind}">＋ ${label}</button>`;
function details(e){
 if(e.type==='vitals') return `${e.period} · ${['lying','sitting','standing'].map(p=>`${p[0].toUpperCase()+p.slice(1)}: ${esc(e[p+'Sys'])}/${esc(e[p+'Dia'])}${e[p+'Pulse'] ? ' · pulse '+esc(e[p+'Pulse']) : ''}`).join(' &nbsp; | &nbsp; ')}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='nutrition') return `${esc(e.route)} · ${esc(e.amount)}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='medication') return `${esc(e.dose)} · ${esc(e.times.map(timeText).join(', '))}${e.description?' · '+esc(e.description):''}${e.notes?' · '+esc(e.notes):''}`;
 if(e.type==='given') return `${esc(e.dose)}${e.notes?' · '+esc(e.notes):''}`;
 return esc(e.notes||'');
}
function title(e){return e.type==='vitals'?'Blood pressure':e.type==='nutrition'?esc(e.item):e.type==='medication'?esc(e.name):e.type==='given'?esc(e.name)+' administered':'Care note'}
function row(e){return `<div class="list-row"><div class="icon ${e.type==='vitals'?'peach':e.type==='nutrition'?'yellow':'lavender'}">${e.type==='vitals'?'♡':e.type==='nutrition'?'◉':'✚'}</div><div class="row-main"><strong>${title(e)}</strong><small>${details(e)}</small><small>${dateText(e.occurredAt||e.recordedAt)} · recorded by ${esc(e.recordedBy)}${e.occurredAt && e.occurredAt!==e.recordedAt?' · saved '+dateText(e.recordedAt):''}</small></div><div class="entry-actions"><button class="text-button" data-notes="${esc(e.id)}">Notes</button><button class="text-button" data-photos="${esc(e.id)}">Photos</button>${e.type==='medication'?'<button class="button small" data-give="'+esc(e.id)+'">Log given</button>':''}</div></div>`}
function list(items,empty='Nothing here yet. Add the first entry to get started.'){return items.length?items.map(row).join(''):`<div class="empty">${empty}</div>`}
function dashboard(){
 const vit=byType('vitals'), nut=byType('nutrition'), meds=byType('medication'), given=byType('given');
 const todayVit=vit.filter(e=>dayKey(e.occurredAt)===today());
 const todayNut=nut.filter(e=>dayKey(e.occurredAt)===today());
 const todayGiven=given.filter(e=>dayKey(e.occurredAt)===today());
 const latest=vit[0];
 const card=(icon,cl,label,value,sub)=>`<div class="card"><div class="card-top"><div class="icon ${cl}">${icon}</div><span style="color:#bfcede">↗</span></div><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
 return `${heading('A little care, every day.','Everything you need for Maria, in one peaceful place.')}
${user && approved && !user.displayName ? '<div class="note-box name-prompt"><span>Add your name so your care team can recognize your recordings and messages.</span><button class="button button-dark small" data-add="profile">Add your name</button></div>' : ''}
<div class="hero"><div><div class="eyebrow">HERE FOR MARIA, TOGETHER</div><h2>Good care starts here.</h2><p>Keep the little details close, and the whole care team in sync.</p></div><button class="button button-dark" data-add="vitals">＋ Record vitals</button></div>
 <div class="section-title"><div><h2>Today at a glance</h2><p>A quick look at Maria's day</p></div><span class="tag">${new Date().toLocaleDateString([],{month:'short',day:'numeric'})}</span></div><div class="cards">
 ${card('♡','peach','Blood pressure',latest?esc(latest.lyingSys)+'/'+esc(latest.lyingDia):'—',latest?'Latest lying · '+dateText(latest.occurredAt):'No readings yet')}
 ${card('◷','','BP check-ins',new Set(todayVit.map(e=>e.period)).size+' / 2','AM and PM today')}
 ${card('◉','yellow','Nutrition',todayNut.length+' logged','Feedings & meals today')}
 ${card('✚','lavender','Medications',todayGiven.length+' given',meds.length+' active medication'+(meds.length===1?'':'s'))}</div>
 <div class="section-title"><div><h2>Care, at a glance</h2><p>Stay connected to the daily routine</p></div></div><div class="grid"><div class="panel"><div class="panel-head"><div><h3>Recent activity</h3><p>The latest updates from the care team</p></div><button class="text-button" data-page="history">View all →</button></div>${list(sorted(entries.filter(e=>e.type!=='medication')).slice(0,4))}</div><div class="panel"><div class="panel-head"><div><h3>Medication routine</h3><p>Scheduled medications</p></div><button class="text-button" data-page="medications">View all →</button></div>${list(meds.slice(0,4),'No medications added yet.')}</div></div>`;
}
function renderGate(){
 const root=$('#auth-landing');const app=$('#app');const menu=$('#account-menu');
 const ready=authStatus==='ready' && !!user && approved;
 app.hidden=!ready;root.hidden=ready;
 if(ready)return true;
 if(menu)menu.hidden=true;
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
 if(page==='vitals') html=heading('Vitals','Record AM and PM blood pressure in all three positions.',action('Record vitals','vitals'))+`<div class="note-box">Record readings in the order and timing recommended by Maria’s care team. Add symptoms or context in the notes.</div><div class="panel">${list(byType('vitals'))}</div>`;
 if(page==='nutrition') html=heading('Nutrition','Keep track of tube feeds, supplements, and food by mouth.',action('Log nutrition','nutrition'))+`<div class="tabs">${['All','G-tube','By mouth'].map(x=>`<button class="${filter===x?'active':''}" data-filter="${x}">${x}</button>`).join('')}</div><div class="panel">${list(byType('nutrition').filter(e=>filter==='All'||e.route===filter))}</div>`;
 if(page==='medications') html=heading('Medications','Keep the schedule clear and log each administration.',action('Add medication','medication'))+`<div class="note-box">The schedule is a reference, not a reminder or a substitute for the prescribed instructions. Confirm every dose with Maria’s care team.</div><div class="grid"><div class="panel"><div class="panel-head"><div><h3>Medication list</h3><p>Times shown in your device’s local time</p></div></div>${list(byType('medication'),'No medications added yet.')}</div><div class="panel"><div class="panel-head"><div><h3>Recently given</h3><p>Administration history</p></div></div>${list(byType('given').slice(0,8),'No administrations logged yet.')}</div></div>`;
 if(page==='history') html=heading('Activity log','A shared record of care and who recorded it.')+`<div class="panel">${list(sorted(entries))}</div>`;
 if(page==='profile') html=profilePage();
 if(page==='messages') html=messagesPage();
 if(page==='settings') html=heading('Settings & access','Manage your identity and care team access.')+`<div class="settings-block"><div class="panel"><h3>${firebaseConfig?'Care team account':'Your name'}</h3><p>${firebaseConfig?(user?'Signed in as '+esc(user.email)+'. Your account name is attached to new records.':'Sign in with an account approved by the care team.'):'This name is attached to entries saved in this browser. Demo data stays on this device and is not shared.'}</p>${firebaseConfig?(user?'<button class="button button-outline" id="sign-out">Sign out</button>':'<button class="button button-dark" data-add="signin">Sign in</button>'):`<form id="name-form" class="toolbar"><input aria-label="Your name" name="name" required placeholder="Your name" value="${esc(localStorage.getItem('maria-name')||'')}" style="padding:11px;border:1px solid #d9e5f2;border-radius:8px"><button class="button button-dark">Save name</button></form>`}</div><div class="panel"><h3>Storage & privacy</h3><p>${firebaseConfig?'Shared records are stored in your configured Firebase project. Only approved accounts should be allowed access.':'Local demo mode is for trying the app. It does not sync, and anyone with access to this browser can see the entries. Follow the README to set up private team access before entering real health information.'}</p><p>GitHub Pages hosts the app files; it does not provide private storage for health records.</p></div></div>`;
 if(page==='settings' && user && approved){const teamList=teamLoading?'<div class="empty">Loading care team…</div>':teamError?'<div class="note-box">Could not load the care team. Check that the latest invitation function has been deployed. <button class="text-button" id="refresh-team">Try again</button></div>':teamMembers===null?'':teamMembers.length?teamMembers.map(person=>`<div class="list-row"><div class="avatar">${teamAvatar(person)}</div><div class="row-main"><strong>${esc(person.name||'Name not added yet')}</strong><small>${esc(person.email)}</small></div>${memberRole==='owner'&&person.email?`<button class="text-button" data-reset-link="${esc(person.email)}">Reset link</button>`:''}</div>`).join(''):'<div class="empty">No care team members found.</div>';html+=`<div class="settings-block"><div class="panel"><div class="panel-head"><div><h3>Care team</h3><p>People approved to access the care journal.</p></div>${memberRole==='owner'?'<button class="button button-dark small" data-add="invite">＋ Invite caregiver</button>':''}</div>${teamList}</div></div>`;}
 $('#content').innerHTML=html;
 if(page==='settings' && user && approved && teamMembers===null && !teamLoading && !teamError)loadCareTeam();
 const profileEmail=$('#profile-email'); if(profileEmail) profileEmail.textContent=user?.email || (firebaseConfig?'Sign in':'Local demo');
}
function clearTeamPhotos(){for(const url of teamPhotoUrls.values())URL.revokeObjectURL(url);teamPhotoUrls.clear();teamPhotoLoads.clear()}
function teamAvatar(person){const email=(person.email||'').toLowerCase();const profile=profiles.find(p=>(p.email||'').toLowerCase()===email&&email);const url=profile&&teamPhotoUrls.get(profile.id);return url?`<img src="${esc(url)}" alt="">`:esc((person.name||person.email||'?')[0].toUpperCase())}
function loadTeamPhotos(){
 if(!photoUploadsEnabled||!storage||!approved||!user||!Array.isArray(teamMembers))return;
 const emails=new Set(teamMembers.map(person=>(person.email||'').toLowerCase()).filter(Boolean));const epoch=authEpoch;
 for(const profile of profiles){
  if(!emails.has((profile.email||'').toLowerCase())||profile.photoPath!==`profilePhotos/${profile.id}/current`||teamPhotoUrls.has(profile.id)||teamPhotoLoads.has(profile.id))continue;
  teamPhotoLoads.add(profile.id);
  storageApi.getBytes(storageApi.ref(storage,profile.photoPath),5*1024*1024).then(bytes=>{
   if(epoch!==authEpoch||!approved)return;
   const url=URL.createObjectURL(new Blob([bytes]));teamPhotoUrls.set(profile.id,url);if(page==='settings')render();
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
 return `<div class="profile-page"><button class="text-button profile-back" data-page="dashboard">← &nbsp; Back to your workspace</button><div class="profile-cover"></div><div class="profile-identity"><div class="profile-large">${avatarMarkup()}</div><div class="profile-identity-text"><div class="eyebrow">CARE TEAM MEMBER</div><h1>${esc(displayName())}</h1><p>${esc(user?.email || 'Local demo')}</p><button class="button button-outline small" data-add="profile">✎ &nbsp; Edit profile</button></div></div><div class="profile-tabs"><span>Overview</span></div><div class="profile-sections"><div class="panel"><h3>Profile details</h3><div class="profile-detail"><span>Name</span><strong>${esc(displayName())}</strong></div><div class="profile-detail"><span>Email</span><strong>${esc(user?.email || 'Not available in demo mode')}</strong></div><p class="hint">Your email is managed by your sign-in provider.</p></div></div>${user?'<div class="profile-footer"><button class="button button-outline small" data-password-reset>Password &amp; security</button> <button class="button button-outline small" data-sign-out>Sign out</button></div>':''}</div>`;
}
function messagesPage(){
 if(!user || !approved) return heading('Messages','Private conversations with your care team.')+'<div class="panel"><div class="empty">Sign in with an approved account to use messages.</div></div>';
 const others=profiles.filter(p=>p.id!==user.uid);
 const ordered=[...messages].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
 return heading('Messages','Private messages between approved caregivers.')+`<div class="grid"><div class="panel"><div class="panel-head"><div><h3>New message</h3><p>Only you and the recipient can read it.</p></div></div>${others.length?`<form data-form="message"><div class="form-grid"><div class="field full"><label for="recipient">Send to</label><select name="recipient" id="recipient" required><option value="">Choose a caregiver</option>${others.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.email)}</option>`).join('')}</select></div><div class="field full"><label for="message-text">Message</label><textarea id="message-text" name="text" required maxlength="4000" placeholder="Write a message"></textarea></div></div><div class="modal-actions"><button class="button button-dark">Send message</button></div></form>`:'<div class="empty">Other approved caregivers will appear here after they sign in.</div>'}</div><div class="panel"><div class="panel-head"><div><h3>Your messages</h3><p>Sent and received</p></div></div>${ordered.length?ordered.map(m=>{const other=profiles.find(p=>p.id===(m.senderUid===user.uid?m.recipientUid:m.senderUid));return `<div class="list-row"><div class="row-main"><strong>${m.senderUid===user.uid?'To ':'From '}${esc(other?.name||'Caregiver')}</strong><small class="message-text">${esc(m.text)}</small><small>${m.createdAt?.toDate?dateText(m.createdAt.toDate()):'Sending…'}</small></div></div>`}).join(''):'<div class="empty">No messages yet.</div>'}</div></div>`;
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
function modal(title,subtitle,body){resetCrop();photoUrls.forEach(URL.revokeObjectURL);photoUrls=[];$('#modal-root').innerHTML=`<div class="modal-overlay"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-head"><div><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div><button class="close" data-close aria-label="Close">×</button></div>${body}</div></div>`; $('#modal-root input, #modal-root select, #modal-root textarea, #modal-root button').focus()}
const field=(label,name,type='text',extra='')=>`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" ${extra}></div>`;
const notes=()=>'<div class="field full"><label for="f-notes">Notes <span class="hint">(optional)</span></label><textarea id="f-notes" name="notes" placeholder="Anything helpful for the care team"></textarea></div>';
const buttons=()=>'<div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button class="button button-dark" type="submit">Save entry</button></div>';
const dateField=()=>field('When did this happen?','occurredAt','datetime-local',`required value="${nowLocal()}"`);
function openForm(kind,id){
 if(!isReady() && kind!=='signin'){toast('Please sign in first.');setPage('settings');return}
 if(kind==='invite'){if(!approved||memberRole!=='owner'){toast('Only the care team owner can invite caregivers.');return}modal('Invite a caregiver','They will receive a password setup email and can choose their own password.',`<form data-form="invite"><div class="form-grid">${field('Caregiver email','email','email','required maxlength="254" placeholder="caregiver@example.com"')}</div><div class="note-box">Only invite someone you want to have access to the care journal. Existing Firebase accounts require administrator review.</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button type="submit" class="button button-dark">Send invitation</button></div></form>`);return}
 if(kind==='profile'){
 const photoField=user && photoUploadsEnabled ? `<div class="field full profile-photo-field"><label for="profile-photo">Profile photo <span class="hint">(optional)</span></label><input id="profile-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp"><span class="hint">JPEG, PNG or WebP · up to 5 MB. Choose a photo to adjust it.</span></div><div class="crop-editor field full" id="crop-editor" hidden><p class="hint">Drag the photo to reposition it, or use the controls. The circle shows your profile photo.</p><canvas id="crop-preview" width="320" height="320" aria-label="Profile photo preview"></canvas><div class="crop-slider"><label for="crop-zoom">Zoom</label><input id="crop-zoom" type="range" min="100" max="300" value="100"><output id="crop-zoom-value">100%</output></div><div class="crop-slider"><label for="crop-x">Horizontal position</label><input id="crop-x" type="range" min="0" max="100" value="50"></div><div class="crop-slider"><label for="crop-y">Vertical position</label><input id="crop-y" type="range" min="0" max="100" value="50"></div></div>` : '<div class="note-box">Profile photo uploads require shared photo storage.</div>';
 modal('Edit profile','Update your name and profile photo.',`<form data-form="profile"><div class="form-grid">${field('Name','name','text',`required maxlength="100" placeholder="Your name" value="${esc(user ? (user.displayName||'') : (localStorage.getItem('maria-name')||''))}"`)}${photoField}</div><div class="modal-actions"><button type="button" class="button button-outline" data-close>Cancel</button><button type="submit" class="button button-dark">Save changes</button></div></form>`);return}

 if(kind==='quick'){modal('What would you like to log?','Choose a type of care entry.',`<div class="toolbar"><button class="button" data-add="vitals">♡ Vitals</button><button class="button" data-add="nutrition">◉ Nutrition</button><button class="button" data-add="medication">✚ Medication</button></div>`);return}
 if(kind==='signin'){modal('Welcome back','Sign in to your care team account.',`<form data-form="signin"><div class="form-grid">${field('Email','email','email','required')}${field('Password','password','password','required')}</div>${buttons()}<button type="button" class="text-button" id="forgot-password">Set or reset password</button><div class="note-box">Or use your approved Google account.</div><button type="button" class="button button-outline" id="google-signin">Sign in with Google</button></form>`);return}
 if(kind==='vitals'){modal('Record blood pressure','Complete each position; pulse and notes are optional.',`<form data-form="vitals"><div class="form-grid"><div class="field"><label for="f-period">Time of day</label><select id="f-period" name="period" required><option>AM</option><option>PM</option></select></div>${dateField()}</div><div class="note-box">Enter readings in mmHg. Pulse is in beats per minute.</div>${['lying','sitting','standing'].map(p=>`<p><strong>${p[0].toUpperCase()+p.slice(1)}</strong></p><div class="bp-grid">${field('Systolic',p+'Sys','number','required min="1" max="300" placeholder="e.g. 120"')}${field('Diastolic',p+'Dia','number','required min="1" max="250" placeholder="e.g. 80"')}${field('Pulse',p+'Pulse','number','min="1" max="250" placeholder="Optional"')}</div>`).join('')}<div class="form-grid" style="margin-top:16px">${notes()}</div>${buttons()}</form>`);return}
 if(kind==='nutrition'){modal('Log nutrition','Record a G-tube feed, supplement, or food by mouth.',`<form data-form="nutrition"><div class="form-grid"><div class="field"><label for="f-route">How was it given?</label><select id="f-route" name="route"><option>G-tube</option><option>By mouth</option></select></div>${dateField()}${field('Food, formula, or supplement','item','text','required placeholder="e.g. formula or oatmeal"')}${field('Amount and unit','amount','text','required placeholder="e.g. 250 mL or ½ cup"')}${notes()}</div>${buttons()}</form>`);return}
 if(kind==='medication'){modal('Add a medication','Enter the instructions provided by Maria’s care team.',`<form data-form="medication"><div class="form-grid">${field('Medication name','name','text','required placeholder="e.g. medication name"')}${field('Amount per dose','dose','text','required placeholder="e.g. 1 tablet (10 mg)"')}${field('Scheduled times','times','text','required placeholder="08:00, 20:00"')}<div class="field"><label>Medication information</label><button type="button" class="button button-outline" id="lookup">Look up FDA label ↗</button></div><div class="field full"><label for="f-description">Description <span class="hint">(optional; verify with a clinician)</span></label><textarea id="f-description" name="description" placeholder="What is this medication for?"></textarea><span class="hint" id="lookup-status">Enter times in 24-hour format, separated by commas. FDA label information may not be available for every product.</span></div>${notes()}</div>${buttons()}</form>`);return}
 if(kind==='given'){const m=entries.find(e=>e.id===id&&e.type==='medication');if(!m)return;modal('Log medication given',esc(m.name)+' · scheduled amount: '+esc(m.dose),`<form data-form="given" data-id="${esc(id)}"><div class="form-grid">${field('Amount given','dose','text',`required value="${esc(m.dose)}"`)}${dateField()}${notes()}</div>${buttons()}</form>`)}
}
async function save(data){
 const record={...data,id:uid(),recordedAt:new Date().toISOString(),recordedBy:displayName(),recordedByUid:user?.uid||'local'};
 if(db){await fs.setDoc(fs.doc(db,'entries',record.id),record)}else{entries.push(record);localStorage.setItem(localKey,JSON.stringify(entries))}
 $('#modal-root').innerHTML='';render();toast('Saved to the care journal');
}
function resetCrop(){if(cropObjectUrl)URL.revokeObjectURL(cropObjectUrl);cropObjectUrl=null;cropState=null;}
function cropGeometry(width,height,size,zoom,x,y){const scale=Math.max(size/width,size/height)*zoom;const w=width*scale,h=height*scale;return {w,h,left:(size-w)*x/100,top:(size-h)*y/100};}
function drawCrop(canvas,circle){if(!cropState)return;const ctx=canvas.getContext('2d'),size=canvas.width;const g=cropGeometry(cropState.image.naturalWidth,cropState.image.naturalHeight,size,cropState.zoom,cropState.x,cropState.y);ctx.clearRect(0,0,size,size);if(!circle){ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size)}ctx.save();if(circle){ctx.beginPath();ctx.arc(size/2,size/2,size/2,0,Math.PI*2);ctx.clip()}ctx.drawImage(cropState.image,g.left,g.top,g.w,g.h);ctx.restore();}
function updateCrop(){if(!cropState)return;cropState.zoom=Number($('#crop-zoom').value)/100;cropState.x=Number($('#crop-x').value);cropState.y=Number($('#crop-y').value);$('#crop-zoom-value').textContent=Math.round(cropState.zoom*100)+'%';drawCrop($('#crop-preview'),true);}
function cropPhotoBlob(){return new Promise((resolve,reject)=>{const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;drawCrop(canvas,false);canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not process the photo.')),'image/jpeg',0.9)});}
document.addEventListener('change',e=>{if(e.target.id!=='profile-photo')return;resetCrop();const file=e.target.files[0];const editor=$('#crop-editor');if(editor)editor.hidden=true;if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>5*1024*1024){e.target.value='';toast('Choose a JPEG, PNG or WebP photo under 5 MB.');return}const objectUrl=URL.createObjectURL(file);cropObjectUrl=objectUrl;const img=new Image();img.onload=()=>{if(cropObjectUrl!==objectUrl)return;cropState={image:img,zoom:1,x:50,y:50};$('#crop-zoom').value=100;$('#crop-x').value=50;$('#crop-y').value=50;editor.hidden=false;updateCrop()};img.onerror=()=>{if(cropObjectUrl!==objectUrl)return;resetCrop();e.target.value='';toast('Could not open this photo. Please choose another.')};img.src=objectUrl;});
document.addEventListener('input',e=>{if(['crop-zoom','crop-x','crop-y'].includes(e.target.id))updateCrop()});
document.addEventListener('pointerdown',e=>{if(e.target.id!=='crop-preview'||!cropState)return;const canvas=e.target;const startX=e.clientX,startY=e.clientY,startHorizontal=cropState.x,startVertical=cropState.y;const rect=canvas.getBoundingClientRect();const geometry=cropGeometry(cropState.image.naturalWidth,cropState.image.naturalHeight,rect.width,cropState.zoom,50,50);const rangeX=geometry.w-rect.width,rangeY=geometry.h-rect.width;canvas.setPointerCapture(e.pointerId);const move=ev=>{if(!cropState)return;if(rangeX>0)$('#crop-x').value=Math.max(0,Math.min(100,startHorizontal-(ev.clientX-startX)*100/rangeX));if(rangeY>0)$('#crop-y').value=Math.max(0,Math.min(100,startVertical-(ev.clientY-startY)*100/rangeY));updateCrop()};const stop=()=>{canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',stop);canvas.removeEventListener('pointercancel',stop)};canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);});
async function createResetLink(email){
 if(!user || !approved || memberRole!=='owner'){toast('Only the care team owner can create reset links.');return}
 modal('Create password reset link',`For ${esc(email)}. Send the link privately to this person only.`, '<div id="reset-link-result" class="note-box">Creating secure link…</div>');
 try{const api=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js');const callable=api.httpsCallable(api.getFunctions(auth.app,'us-central1'),'createCaregiverResetLink');const result=await callable({email});const container=$('#reset-link-result');if(!container)return;container.className='field';container.innerHTML='<label for="reset-link-value">Password reset link</label><textarea id="reset-link-value" readonly rows="4"></textarea><span class="hint">Anyone with this link may be able to reset the account password. Share it only with the intended caregiver.</span><button type="button" class="button button-dark small" id="copy-reset-link">Copy link</button>';$('#reset-link-value').value=result.data.link}
 catch(err){const container=$('#reset-link-result');if(container)container.textContent=err.message||'Could not create a reset link. Please try again.'}
}
document.addEventListener('click',async e=>{
 const moreToggle=e.target.closest('[data-mobile-more]'),moreMenu=$('#mobile-more-menu'),moreButton=$('#mobile-more-button');if(moreToggle){moreMenu.hidden=!moreMenu.hidden;moreToggle.setAttribute('aria-expanded',String(!moreMenu.hidden));return}
 if(moreMenu&&!moreMenu.hidden&&!e.target.closest('#mobile-more-menu')){moreMenu.hidden=true;if(moreButton)moreButton.setAttribute('aria-expanded','false')}
 const trigger=e.target.closest('[data-account-toggle]');const menu=$('#account-menu');if(trigger){menu.hidden=!menu.hidden;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded',String(!menu.hidden)));return}
 if(menu && !menu.hidden && !e.target.closest('#account-menu')){menu.hidden=true;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded','false'))}
 const p=e.target.closest('[data-page]'); if(p){setPage(p.dataset.page);return}
 const add=e.target.closest('[data-add]');if(add){openForm(add.dataset.add);return}
 const resetLink=e.target.closest('[data-reset-link]');if(resetLink){await createResetLink(resetLink.dataset.resetLink);return}
 if(e.target.id==='copy-reset-link'){const input=$('#reset-link-value');try{await navigator.clipboard.writeText(input.value);toast('Link copied')}catch{input.focus();input.select();toast('Select and copy the link')}return}
 const photo=e.target.closest('[data-photos]');if(photo){await showPhotos(photo.dataset.photos);return}
 const note=e.target.closest('[data-notes]');if(note){await showNotes(note.dataset.notes);return}
 const give=e.target.closest('[data-give]');if(give){openForm('given',give.dataset.give);return}
 const f=e.target.closest('[data-filter]');if(f){filter=f.dataset.filter;render();return}
 if(e.target.closest('[data-close]')||e.target.classList.contains('modal-overlay')){resetCrop();photoUrls.forEach(URL.revokeObjectURL);photoUrls=[];$('#modal-root').innerHTML='';return}
 if(e.target.id==='refresh-team'){teamError=false;loadCareTeam();return}
 if(e.target.id==='quick-add'){openForm('quick');return}
 if(e.target.id==='retry-auth'){location.reload();return}
 if(e.target.id==='landing-reset'){const email=$('#landing-email')?.value.trim();if(!email){toast('Enter your email first.');return}try{await authApi.sendPasswordResetEmail(auth,email);toast('If the account is eligible, check your email for a reset link.')}catch{toast('Could not request a reset link. Please try again.')}return}
 if(e.target.id==='landing-google'){try{await authApi.signInWithPopup(auth,new authApi.GoogleAuthProvider())}catch{toast('Could not sign in with Google. Please try again.')}return}
 if(e.target.id==='forgot-password'){const email=$('#f-email')?.value.trim();if(!email){toast('Enter your email first.');return}try{await authApi.sendPasswordResetEmail(auth,email);toast('If the account is eligible, check your email for a reset link.')}catch(err){toast('Could not request a reset link. Please try again.')}return}
 if(e.target.id==='reset-password'||e.target.closest('[data-password-reset]')){if(!user?.email){toast('No email is available for this account.');return}try{await authApi.sendPasswordResetEmail(auth,user.email);toast('Password reset email requested. Check your inbox.')}catch(err){toast('Could not send a reset email. Please try again.')}return}
 if(e.target.id==='sign-out'||e.target.closest('[data-sign-out]')){if(menu)menu.hidden=true;if(authApi&&auth)await authApi.signOut(auth);return}
 if(e.target.id==='google-signin'){try{await authApi.signInWithPopup(auth,new authApi.GoogleAuthProvider());$('#modal-root').innerHTML='';toast('Signed in')}catch(err){toast(err.message||'Google sign-in failed')}return}
 if(e.target.id==='lookup'){
  const name=$('#f-name').value.trim(), status=$('#lookup-status');if(!name){status.textContent='Enter a medication name first.';return}
  status.textContent='Looking up FDA label information…';
  try{const query=encodeURIComponent('(openfda.brand_name:"'+name.replace(/["\\]/g,'')+'" OR openfda.generic_name:"'+name.replace(/["\\]/g,'')+'")');const res=await fetch('https://api.fda.gov/drug/label.json?search='+query+'&limit=1');if(!res.ok)throw Error();const json=await res.json();const result=json.results[0];$('#f-description').value=(result.indications_and_usage?.[0]||result.purpose?.[0]||'').slice(0,1500);status.textContent='FDA label result. Verify the product and information with a clinician; labels can differ.'}catch{status.textContent='No label found or lookup unavailable. You can enter a description manually.'}
 }
});
document.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.target;
 if(form.id==='name-form'){localStorage.setItem('maria-name',new FormData(form).get('name').trim());render();toast('Name saved');return}
 const kind=form.dataset.form;if(!kind)return;const values=Object.fromEntries(new FormData(form).entries());
 try{
  if(kind==='invite'){if(!approved||memberRole!=='owner')throw Error('Only the owner can invite caregivers.');const email=values.email.trim().toLowerCase();const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Sending…';try{const functionsApi=await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js');const callable=functionsApi.httpsCallable(functionsApi.getFunctions(auth.app,'us-central1'),'inviteCaregiver');await callable({email});teamMembers=null;teamError=false;try{await authApi.sendPasswordResetEmail(auth,email);$('#modal-root').innerHTML='';render();toast('Account created and password setup email requested.')}catch(err){$('#modal-root').innerHTML='';render();toast('Account created, but email failed. The caregiver can request a reset from sign-in.')}return}catch(err){button.disabled=false;button.textContent='Send invitation';throw err}}

  if(kind==='photo'){if(!photoUploadsEnabled || !storage || !approved)throw Error('Photo storage is not set up');const file=form.elements.photo.files[0];if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024 || file.size===0)throw Error('Choose a JPEG, PNG, or WebP photo under 5 MB');const id=uid(),entryId=form.dataset.id,path=`photos/${entryId}/${user.uid}/${id}`;const fileRef=storageApi.ref(storage,path);await storageApi.uploadBytes(fileRef,file,{contentType:file.type});try{await fs.setDoc(fs.doc(db,'entries',entryId,'photos',id),{path,contentType:file.type,authorUid:user.uid,createdAt:fs.serverTimestamp()})}catch(err){try{await storageApi.deleteObject(fileRef)}catch{}throw err}await showPhotos(entryId);toast('Photo uploaded');return}
  if(kind==='profile'){const name=values.name.trim();if(!name)throw Error('Please enter a name');const photoInput=form.querySelector('#profile-photo');if(photoInput?.files.length && !cropState)throw Error('Wait for the photo preview or choose another photo.');const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Saving…';try{let path;if(cropState){if(!user || !approved || !storage)throw Error('Photo storage is not available.');const blob=await cropPhotoBlob();path=`profilePhotos/${user.uid}/current`;await storageApi.uploadBytes(storageApi.ref(storage,path),blob,{contentType:'image/jpeg'});}if(user){await authApi.updateProfile(user,{displayName:name});const profile={name,email:user.email};if(path)profile.photoPath=path;await fs.setDoc(fs.doc(db,'profiles',user.uid),profile,{merge:true});if(path)await loadProfilePhoto(path);}else localStorage.setItem('maria-name',name);resetCrop();$('#modal-root').innerHTML='';render();toast('Profile updated');return}catch(err){button.disabled=false;button.textContent='Save changes';throw err}}
  if(kind==='message'){if(!approved || !profiles.some(p=>p.id===values.recipient && p.id!==user.uid))throw Error('Select an approved caregiver');const text=values.text.trim();if(!text)throw Error('Enter a message');await fs.addDoc(fs.collection(db,'messages'),{senderUid:user.uid,recipientUid:values.recipient,participants:[user.uid,values.recipient],text,createdAt:fs.serverTimestamp()});form.reset();toast('Message sent');return}
  if(kind==='record-note'){const text=values.text.trim();if(!text)throw Error('Enter a note');await fs.addDoc(fs.collection(db,'entries',form.dataset.id,'notes'),{authorUid:user.uid,authorName:displayName(),text,createdAt:fs.serverTimestamp()});await showNotes(form.dataset.id);toast('Note added');return}
  if(kind==='landing-signin'){const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Signing in…';try{await authApi.signInWithEmailAndPassword(auth,values.email.trim(),values.password)}catch(err){button.disabled=false;button.textContent='Sign in';toast('Could not sign in. Check your email and password.')}return}
  if(kind==='signin'){await authApi.signInWithEmailAndPassword(auth,values.email,values.password);$('#modal-root').innerHTML='';toast('Signed in');return}
  if(kind==='medication'){const times=values.times.split(',').map(t=>t.trim());if(!times.length||times.some(t=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))){toast('Use times like 08:00, 20:00');return}values.times=times}
  if(kind==='given'){const m=entries.find(x=>x.id===form.dataset.id);if(!m)throw Error('Medication not found');values.name=m.name;values.medicationId=m.id}
  if(values.occurredAt)values.occurredAt=new Date(values.occurredAt).toISOString();
  await save({type:kind,...values});
 }catch(err){toast(err.message||'Could not save. Please try again.')}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){resetCrop();$('#modal-root').innerHTML='';const moreMenu=$('#mobile-more-menu');if(moreMenu)moreMenu.hidden=true;const moreButton=$('#mobile-more-button');if(moreButton)moreButton.setAttribute('aria-expanded','false');const menu=$('#account-menu');if(menu)menu.hidden=true;document.querySelectorAll('[data-account-toggle]').forEach(el=>el.setAttribute('aria-expanded','false'))}});
$('#top-date').textContent=new Date().toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'});
render();
if(firebaseConfig){
 try{
  const [appApi,authModule,firestore,storageModule]=await Promise.all([import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),photoUploadsEnabled?import('https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js'):Promise.resolve(null)]);
  const app=appApi.initializeApp(firebaseConfig);authApi=authModule;fs=firestore;auth=authApi.getAuth(app);db=fs.getFirestore(app);if(storageModule){storageApi=storageModule;storage=storageApi.getStorage(app)}entries=[];render();
  authApi.onAuthStateChanged(auth,u=>{
   const epoch=++authEpoch;
   if(profilePhotoUrl)URL.revokeObjectURL(profilePhotoUrl);profilePhotoUrl=null;
   clearTeamPhotos();user=u;approved=false;memberRole=null;teamMembers=null;teamError=false;teamLoading=false;
   if(unsub){unsub();unsub=null}if(memberUnsub){memberUnsub();memberUnsub=null}
   extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];
   $('#modal-root').innerHTML='';authStatus=u?'checking':'signed-out';render();
   if(!u)return;
   setTimeout(()=>{if(epoch===authEpoch && authStatus==='checking'){authStatus='unavailable';render()}},15000);
   const memberRef=fs.doc(db,'members',u.uid);
   memberUnsub=fs.onSnapshot(memberRef,{includeMetadataChanges:true},async member=>{
    if(epoch!==authEpoch)return;
    if(member.metadata.fromCache){if(!approved){authStatus='checking';render()}return}
    if(!member.exists()){
     clearTeamPhotos();approved=false;memberRole=null;authStatus='denied';if(unsub){unsub();unsub=null}extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];render();return;
    }
    const wasApproved=approved;approved=true;memberRole=member.data().role||'caregiver';authStatus='ready';render();
    if(wasApproved)return;
    unsub=fs.onSnapshot(fs.collection(db,'entries'),snapshot=>{if(epoch!==authEpoch||!approved)return;entries=snapshot.docs.map(d=>d.data());render()},()=>{if(epoch===authEpoch)toast('Could not load shared records. Check your connection.')});
    try{
     await fs.setDoc(fs.doc(db,'profiles',u.uid),{name:u.displayName||u.email||'Caregiver',email:u.email||''},{merge:true});
     if(epoch!==authEpoch||!approved)return;
     if(photoUploadsEnabled){const ownProfile=await fs.getDoc(fs.doc(db,'profiles',u.uid));if(epoch!==authEpoch||!approved)return;if(ownProfile.data()?.photoPath)await loadProfilePhoto(ownProfile.data().photoPath)}
     if(epoch!==authEpoch||!approved)return;
     extraUnsubs.push(fs.onSnapshot(fs.collection(db,'profiles'),snapshot=>{if(epoch!==authEpoch||!approved)return;profiles=snapshot.docs.map(d=>({id:d.id,...d.data()}));if(page==='settings'){render();loadTeamPhotos()}else if(page==='messages')render()},()=>toast('Profile directory unavailable; check database rules.')));
     extraUnsubs.push(fs.onSnapshot(fs.query(fs.collection(db,'messages'),fs.where('participants','array-contains',u.uid)),snapshot=>{if(epoch!==authEpoch||!approved)return;messages=snapshot.docs.map(d=>({id:d.id,...d.data()}));if(page==='messages')render()},()=>toast('Messages unavailable; check database rules.')));
    }catch(err){if(epoch===authEpoch&&approved)toast('Profiles unavailable; check the published database rules.')}
   },()=>{if(epoch!==authEpoch)return;clearTeamPhotos();approved=false;memberRole=null;authStatus='unavailable';if(unsub){unsub();unsub=null}extraUnsubs.forEach(stop=>stop());extraUnsubs=[];entries=[];profiles=[];messages=[];render()});
  });
 }catch(err){entries=[];authStatus='unavailable';render()}
}else{authStatus='unavailable';render()}
