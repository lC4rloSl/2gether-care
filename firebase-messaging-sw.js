/* Care previews contain a caregiver name and update type, not measurements or medication names. */
const careVerbs={vitals:'recorded vitals',measurement:'recorded weight or temperature',nutrition:'recorded nutrition',medication:'added a medication',given:'recorded a medication dose',medication_status:'updated a medication status',medication_schedule:'updated a medication schedule',refusal:'recorded declined care',shower:'recorded a shower'};
function safeNotificationId(value){return typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value)?value:''}
function notificationDestination(data){
 let page='history',params={};if(data?.kind==='care')params.entry=safeNotificationId(data.entryId);
 else if(data?.kind==='message'){page='messages';params={conversation:safeNotificationId(data.conversation),message:safeNotificationId(data.messageId)}}
 else if(data?.kind==='appointment'){page='appointments';params.appointment=safeNotificationId(data.appointmentId)}
 else if(data?.kind==='missed'){page=['vitals','medications','nutrition'].includes(data.target)?data.target:'history';params.slot=safeNotificationId(data.slotId)}
 else if(data?.kind==='medication'){page='medications';params.scheduled=/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(data.scheduledTime||'')?data.scheduledTime:''}
 const result=new URL('/'+page+'.html',self.location.origin);for(const [key,value] of Object.entries(params))if(value)result.searchParams.set(key,value);return result.href;
}
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = notificationDestination(event.notification.data);
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windows => {
    const existing = windows.find(window => new URL(window.url).origin === self.location.origin);
    if (existing) return existing.navigate(destination).then(window => window?.focus());
    return clients.openWindow(destination);
  }));
});
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: 'AIzaSyAbZjUHjZ-6ITvnwC8DypVkDNReKfcGtkM',
  authDomain: 'care-logs-8882d.firebaseapp.com',
  projectId: 'care-logs-8882d',
  storageBucket: 'care-logs-8882d.firebasestorage.app',
  messagingSenderId: '186215624403',
  appId: '1:186215624403:web:3768fec6f281f72bcc2e26'
});
firebase.messaging().onBackgroundMessage(payload => {
  const kind = ['message','appointment','medication','missed'].includes(payload.data?.kind) ? payload.data.kind : 'care';
  return self.registration.showNotification('2gether', {
    body: kind === 'message' ? (typeof payload.data?.messagePreview==='string'&&payload.data.messagePreview ? `${typeof payload.data.senderName==='string'&&payload.data.senderName?payload.data.senderName:'Care team member'}: ${payload.data.messagePreview}` : 'You have a new message.') : kind === 'appointment' ? 'You have an appointment assignment.' : kind === 'medication' ? (Number.isSafeInteger(Number(payload.data?.count)) && Number(payload.data.count)>1 ? `${Number(payload.data.count)} medications are scheduled.` : 'A scheduled medication is coming up.') : kind === 'missed' ? 'A scheduled care recording needs review.' : `${payload.data?.actorName||'A caregiver'} ${Object.hasOwn(careVerbs,payload.data?.entryType)?careVerbs[payload.data.entryType]:'updated the care journal'}.`,
    icon: '/branding/icon-192.png',
    silent: false,
    data: {kind,...Object.fromEntries(['entryId','messageId','conversation','appointmentId','slotId','target','scheduledTime'].filter(key=>typeof payload.data?.[key]==='string').map(key=>[key,payload.data[key]]))}
  });
});
