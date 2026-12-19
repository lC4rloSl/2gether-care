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
