const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { randomBytes } = require('node:crypto');

initializeApp();

// Only a member explicitly designated as owner by an administrator can invite.
exports.inviteCaregiver = onCall({ region: 'us-central1', maxInstances: 5 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in first.');
  const db = getFirestore();
  const owner = await db.doc(`members/${request.auth.uid}`).get();
  if (!owner.exists || owner.data().role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the care team owner can invite caregivers.');
  }
  const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  }
  let account;
  try {
    // A random, undisclosed initial password enables Firebase's reset-email flow.
    account = await getAuth().createUser({ email, password: randomBytes(32).toString('base64url') });
  } catch (error) {
    if (error.code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'An account with this email already exists. Ask the administrator to check it.');
    }
    console.error('Unable to create caregiver account', error.code);
    throw new HttpsError('internal', 'Could not create the caregiver account. Please try again.');
  }
  try {
    await db.doc(`members/${account.uid}`).create({ role: 'caregiver', invitedBy: request.auth.uid, createdAt: FieldValue.serverTimestamp() });
  } catch (error) {
    try { await getAuth().deleteUser(account.uid); } catch (cleanupError) { console.error('Account cleanup failed', account.uid, cleanupError.code); }
    console.error('Unable to approve caregiver', error.code);
    throw new HttpsError('internal', 'Could not approve this account. Check Firebase before retrying.');
  }
  return { email };
});

// List only approved care team members, never the full Firebase user directory.
exports.listCareTeam = onCall({ region: 'us-central1', maxInstances: 5 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in first.');
  const db = getFirestore();
  const caller = await db.doc(`members/${request.auth.uid}`).get();
  if (!caller.exists) throw new HttpsError('permission-denied', 'Care team access is required.');
  try {
    const members = await db.collection('members').get();
    const ids = members.docs.map(doc => ({ uid: doc.id }));
    const users = [];
    for (let i = 0; i < ids.length; i += 100) {
      const result = await getAuth().getUsers(ids.slice(i, i + 100));
      for (const account of result.users) {
        users.push({ name: account.displayName || '', email: account.email || '' });
      }
    }
    users.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
    return { users };
  } catch (error) {
    console.error('Unable to list care team', error.code);
    throw new HttpsError('internal', 'Could not load the care team. Please try again.');
  }
});

// Return a Firebase password-reset link only to an approved owner for a team member.
exports.createCaregiverResetLink = onCall({ region: 'us-central1', maxInstances: 5 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in first.');
  const db = getFirestore();
  const owner = await db.doc(`members/${request.auth.uid}`).get();
  if (!owner.exists || owner.data().role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the care team owner can create reset links.');
  }
  const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  }
  try {
    const account = await getAuth().getUserByEmail(email);
    const member = await db.doc(`members/${account.uid}`).get();
    if (!member.exists) throw new HttpsError('failed-precondition', 'This account is not an approved care team member.');
    const link = await getAuth().generatePasswordResetLink(email);
    return { link };
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code === 'auth/user-not-found') throw new HttpsError('not-found', 'No account exists for this email.');
    console.error('Unable to create password reset link', error.code);
    throw new HttpsError('internal', 'Could not create a reset link. Please try again.');
  }
});

// Notifications intentionally contain no health details or message text.
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { getMessaging } = require('firebase-admin/messaging');

async function notifyMember(uid, kind, sourceId, details = {}) {
  const db = getFirestore();
  const member = await db.doc(`members/${uid}`).get();
  if (!member.exists) return;
  const settings = await db.doc(`notificationSettings/${uid}`).get();
  const preference = settings.exists ? settings.data() : {};
  const key = kind === 'message' ? 'messages' : kind === 'medication' ? 'medication' : kind === 'missed' ? 'missed' : 'care';
  if (preference.enabled === false || preference[key] === false) return;
  const note = db.doc(`notifications/${uid}/items/${kind}_${sourceId}`);
  try {
    const noteData = { kind, createdAt: FieldValue.serverTimestamp(), read: false };
    if (kind === 'missed') { noteData.label = String(details.label || 'A recording was not logged by its deadline.').slice(0, 180); noteData.target = ['vitals','medications','nutrition'].includes(details.target) ? details.target : 'history'; }
    await note.create(noteData);
  } catch (err) {
    if (err.code === 6 || err.code === 'already-exists') return;
    throw err;
  }
  const deviceDocs = await db.collection(`pushDevices/${uid}/devices`).get();
  for (let offset = 0; offset < deviceDocs.docs.length; offset += 500) {
    const batch = deviceDocs.docs.slice(offset, offset + 500);
    const valid = batch.filter(doc => typeof doc.data().token === 'string' && doc.data().token.length > 0);
    if (!valid.length) continue;
    try {
      const response = await getMessaging().sendEachForMulticast({ tokens: valid.map(doc => doc.data().token), data: { kind } });
      await Promise.all(response.responses.map((result, index) => {
        if (result.success) return null;
        if (['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(result.error?.code)) return valid[index].ref.delete();
        console.error('Push delivery failed', result.error?.code);
        return null;
      }));
    } catch (err) { console.error('Push batch failed', err.code); }
  }
}

exports.notifyNewMessage = onDocumentCreated({ document: 'messages/{messageId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const message = event.data?.data();
  if (!message || typeof message.recipientUid !== 'string' || message.recipientUid === message.senderUid) return;
  await notifyMember(message.recipientUid, 'message', event.params.messageId);
});

exports.notifyNewCareEntry = onDocumentCreated({ document: 'entries/{entryId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const entry = event.data?.data();
  if (!entry || typeof entry.recordedByUid !== 'string') return;
  const members = await getFirestore().collection('members').get();
  await Promise.all(members.docs.filter(member => member.id !== entry.recordedByUid).map(member => notifyMember(member.id, 'care', event.params.entryId)));
});

// Medication times are wall-clock times in Maria's Pacific time zone.
// Evaluate the scheduled instant plus the configured lead time for reminders.
const { onSchedule } = require('firebase-functions/v2/scheduler');
function pacificParts(date) {
  const values = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map(part => [part.type, part.value]));
  return { day: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}`, compactTime: `${values.hour}${values.minute}` };
}
async function sendToCareTeam(kind, id, details) {
  const members = await getFirestore().collection('members').get();
  await Promise.all(members.docs.map(member => notifyMember(member.id, kind, id, details)));
}
function alertMinutes(value, fallback) { return Number.isInteger(value) && value >= 0 && value <= 1440 ? value : fallback; }
// Do not treat a newly changed schedule as if it was in effect in the past.
function scheduleWasEffective(medicine, instant) {
  const changed = medicine.scheduleChangedAt;
  return !changed || (typeof changed.toDate === 'function' && changed.toDate() <= instant);
}
async function checkMissedRecordings(scheduled, config) {
  const db = getFirestore();
  const enabledSince = config.enabledSince?.toDate?.();
  if (config.enabled !== true || !enabledSince || enabledSince > scheduled) return;
  const now = pacificParts(scheduled);
  const deadlines = [['AM', config.amDeadline], ['PM', config.pmDeadline]];
  for (const [period, deadline] of deadlines) {
    if (now.time !== deadline) continue;
    const lower = new Date(scheduled.getTime() - 48 * 60 * 60 * 1000).toISOString();
    const upper = scheduled.toISOString();
    const readings = await db.collection('entries').where('occurredAt', '>=', lower).where('occurredAt', '<=', upper).get();
    const found = readings.docs.some(doc => {
      const item = doc.data();
      if (item.type !== 'vitals' || item.period !== period || !item.occurredAt) return false;
      const occurrence = new Date(item.occurredAt);
      if (Number.isNaN(occurrence.getTime())) return false;
      return pacificParts(occurrence).day === now.day && (!item.recordedAt || item.recordedAt <= upper);
    });
    if (!found) await sendToCareTeam('missed', `bp_${now.day}_${period}`, { target: 'vitals', label: `${period} blood pressure was not logged by ${deadline} Pacific on ${now.day}.` });
  }
  const medicineDue = new Date(scheduled.getTime() - alertMinutes(config.medicationGraceMinutes, 30) * 60 * 1000);
  if (medicineDue >= enabledSince) {
    const due = pacificParts(medicineDue);
    const matches = await db.collection('entries').where('times', 'array-contains', due.time).get();
    const medications = matches.docs.filter(doc => doc.data().type === 'medication' && scheduleWasEffective(doc.data(), medicineDue) && (!doc.data().recordedAt || doc.data().recordedAt <= medicineDue.toISOString()));
    for (const medicine of medications) {
      const [pause, status] = await Promise.all([
        db.doc(`medicationReminderSettings/${medicine.id}`).get(),
        db.doc(`medicationStatuses/${medicine.id}`).get()
      ]);
      if ((pause.exists && pause.data().enabled === false) || (status.exists && status.data().status !== 'active')) continue;
      const key = `medication_${medicine.id}_${due.day}_${due.compactTime}`;
      const logs = await db.collection('entries').where('doseKey', '==', key).get();
      const recorded = logs.docs.some(doc => { const item=doc.data(); return item.type==='given' && (!item.recordedAt || item.recordedAt <= scheduled.toISOString()); });
      if (!recorded) await sendToCareTeam('missed', `dose_${medicine.id}_${due.day}_${due.compactTime}`, {target:'medications',label:`${String(medicine.data().name || 'Medication').slice(0,100)} scheduled for ${due.time} Pacific on ${due.day} was not linked to a log by the deadline.`});
    }
  }
  const feedingDue = new Date(scheduled.getTime() - alertMinutes(config.feedingGraceMinutes, 60) * 60 * 1000);
  if (feedingDue >= enabledSince) {
    const due = pacificParts(feedingDue);
    const matches = await db.collection('feedingSchedules').where('time', '==', due.time).get();
    for (const feeding of matches.docs) {
      const item=feeding.data();
      if (item.active !== true || !item.activeSince?.toDate || item.activeSince.toDate() > feedingDue) continue;
      const key = `feeding_${feeding.id}_${due.day}`;
      const logs = await db.collection('entries').where('feedingKey', '==', key).get();
      const recorded = logs.docs.some(doc => { const entry=doc.data(); return entry.type==='nutrition' && (!entry.recordedAt || entry.recordedAt <= scheduled.toISOString()); });
      if (!recorded) await sendToCareTeam('missed', `feeding_${feeding.id}_${due.day}`, {target:'nutrition',label:`${String(item.name || 'Feeding').slice(0,100)} scheduled for ${due.time} Pacific on ${due.day} was not linked to a log by the deadline.`});
    }
  }
}
async function sendUpcomingMedication(scheduled, config) {
  const due = new Date(scheduled.getTime() + alertMinutes(config.medicationLeadMinutes, 10) * 60 * 1000);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(due).map(part => [part.type, part.value]));
  const time = `${parts.hour}:${parts.minute}`;
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  const db = getFirestore();
  // The array index narrows the read to medications due at this time.
  const entries = await db.collection('entries').where('times', 'array-contains', time).get();
  const candidates = entries.docs.filter(doc => doc.data().type === 'medication' && scheduleWasEffective(doc.data(), scheduled));
  const [settings, statuses] = await Promise.all([
    Promise.all(candidates.map(doc => db.doc(`medicationReminderSettings/${doc.id}`).get())),
    Promise.all(candidates.map(doc => db.doc(`medicationStatuses/${doc.id}`).get()))
  ]);
  const medications = candidates.filter((doc, index) =>
    (!settings[index].exists || settings[index].data().enabled !== false)
    && (!statuses[index].exists || statuses[index].data().status === 'active')
  );
  if (!medications.length) return;
  const members = await db.collection('members').get();
  await Promise.all(medications.flatMap(medication => members.docs.map(member =>
    notifyMember(member.id, 'medication', `${medication.id}_${day}_${parts.hour}${parts.minute}`)
  )));

}
exports.notifyUpcomingMedication = onSchedule({ schedule: '* * * * *', timeZone: 'Etc/UTC', region: 'us-central1', maxInstances: 1 }, async event => {
  const scheduled = new Date(event.scheduleTime || Date.now());
  const configDoc = await getFirestore().doc('careSettings/missedAlerts').get();
  const config = configDoc.exists ? configDoc.data() : {};
  await Promise.all([sendUpcomingMedication(scheduled, config), checkMissedRecordings(scheduled, config)]);
});
