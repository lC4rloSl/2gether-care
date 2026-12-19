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
