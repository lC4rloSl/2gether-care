/* Background notifications contain no care details or message text. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const page = event.notification.data?.kind === 'message' ? '/messages.html' : event.notification.data?.kind === 'appointment' ? '/appointments.html' : event.notification.data?.kind === 'medication' ? '/medications.html' : '/history.html';
  const destination = new URL(page, self.location.origin).href;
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
    body: kind === 'message' ? 'You have a new message.' : kind === 'appointment' ? 'You have an appointment assignment.' : kind === 'medication' ? (Number.isSafeInteger(Number(payload.data?.count)) && Number(payload.data.count)>1 ? `${Number(payload.data.count)} medications are scheduled.` : 'A scheduled medication is coming up.') : kind === 'missed' ? 'A scheduled care recording needs review.' : 'A care journal update is available.',
    icon: '/branding/icon-192.png',
    silent: false,
    data: { kind }
  });
});
