const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { randomBytes } = require('node:crypto');

initializeApp();

// Access is enforced by Firebase rules; these callables are the only writers of roles.
const ACCESS_KEYS=['viewCare','recordCare','manageMedications','manageSchedules','viewAppointments','manageAppointments','useMessages'];
const ACCESS_ROLES=['rna','lvn','cna','caregiver','family'];
const INVITABLE_ROLES=['admin',...ACCESS_ROLES];
const DEFAULT_ROLE_PERMISSIONS=Object.fromEntries(ACCESS_KEYS.map(key=>[key,key!=='manageSchedules']));
function adminFor(member,policy,uid){return !!member && member.active!==false && (policy?((member.role==='admin')||(member.role==='super_admin'&&policy.superAdminUid===uid)):member.role==='owner')}
function validPermissionMap(value,partial=false){return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>ACCESS_KEYS.includes(key)&&typeof value[key]==='boolean')&&(partial||ACCESS_KEYS.every(key=>typeof value[key]==='boolean'))}
async function requireAccessAdmin(uid){const db=getFirestore(),[member,policy]=await Promise.all([db.doc(`members/${uid}`).get(),db.doc('accessControl/global').get()]);if(!member.exists||!adminFor(member.data(),policy.exists?policy.data():null,uid))throw new HttpsError('permission-denied','Only administrators can manage access.');return {db,member:member.data(),policy:policy.exists?policy.data():null}}
exports.initializeAccessControl=onCall({region:'us-central1',maxInstances:5},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Please sign in first.');const db=getFirestore(),uid=request.auth.uid;
 const selected=await getAuth().getUserByEmail('carlos@dlopezfamily.com').catch(error=>{if(error.code==='auth/user-not-found')throw new HttpsError('failed-precondition','The designated super administrator must already have a Firebase account.');throw error});
 const chosen=selected.uid;
 return db.runTransaction(async tx=>{const configRef=db.doc('accessControl/global'),callerRef=db.doc(`members/${uid}`),targetRef=db.doc(`members/${chosen}`);const [config,caller,target,owners]=await Promise.all([tx.get(configRef),tx.get(callerRef),tx.get(targetRef),tx.get(db.collection('members').where('role','==','owner'))]);if(config.exists)throw new HttpsError('failed-precondition','Access control is already initialized.');if(!caller.exists||caller.data().active===false||caller.data().role!=='owner'||owners.size!==1||owners.docs[0].id!==uid)throw new HttpsError('failed-precondition','Exactly one existing owner must initialize access.');if(!target.exists||target.data().active===false)throw new HttpsError('failed-precondition','The selected super administrator must be an active approved member.');const roles=Object.fromEntries(ACCESS_ROLES.map(role=>[role,{...DEFAULT_ROLE_PERMISSIONS}]));tx.set(configRef,{superAdminUid:chosen,roles,revision:1,updatedAt:FieldValue.serverTimestamp(),updatedByUid:uid});tx.set(targetRef,{role:'super_admin',permissionOverrides:{}},{merge:true});if(chosen!==uid)tx.set(callerRef,{role:'admin',permissionOverrides:{}},{merge:true});tx.set(db.collection('accessAudit').doc(),{action:'initialize',actorUid:uid,targetUid:chosen,createdAt:FieldValue.serverTimestamp()});return {initialized:true}})
});
exports.setRolePermissions=onCall({region:'us-central1',maxInstances:5},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Please sign in first.');const role=request.data?.role,permissions=request.data?.permissions;if(!ACCESS_ROLES.includes(role)||!validPermissionMap(permissions))throw new HttpsError('invalid-argument','Choose a role and valid permissions.');const uid=request.auth.uid,{db}=await requireAccessAdmin(uid);
 await db.runTransaction(async tx=>{const policyRef=db.doc('accessControl/global'),callerRef=db.doc(`members/${uid}`),[policy,caller]=await Promise.all([tx.get(policyRef),tx.get(callerRef)]);if(!policy.exists||!caller.exists||!adminFor(caller.data(),policy.data(),uid))throw new HttpsError('permission-denied','Administrator access is required.');tx.update(policyRef,{[`roles.${role}`]:permissions,revision:(policy.data().revision||0)+1,updatedByUid:uid,updatedAt:FieldValue.serverTimestamp()});tx.set(db.collection('accessAudit').doc(),{action:'role_permissions',actorUid:uid,role,permissions,createdAt:FieldValue.serverTimestamp()})});return {saved:true}
});
exports.setMemberAccess=onCall({region:'us-central1',maxInstances:5},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Please sign in first.');const targetUid=request.data?.uid,role=request.data?.role,overrides=request.data?.overrides;if(typeof targetUid!=='string'||!targetUid||targetUid.includes('/')||!INVITABLE_ROLES.includes(role)||!validPermissionMap(overrides,true))throw new HttpsError('invalid-argument','Choose a valid member, role, and exceptions.');const uid=request.auth.uid,{db}=await requireAccessAdmin(uid);
 await db.runTransaction(async tx=>{const policyRef=db.doc('accessControl/global'),callerRef=db.doc(`members/${uid}`),targetRef=db.doc(`members/${targetUid}`),[policy,caller,target]=await Promise.all([tx.get(policyRef),tx.get(callerRef),tx.get(targetRef)]);if(!policy.exists||!caller.exists||!adminFor(caller.data(),policy.data(),uid))throw new HttpsError('permission-denied','Administrator access is required.');if(!target.exists)throw new HttpsError('not-found','Caregiver not found.');if(targetUid===policy.data().superAdminUid||target.data().role==='super_admin')throw new HttpsError('permission-denied','The super administrator cannot be changed here.');tx.update(targetRef,{role,permissionOverrides:overrides});tx.set(db.collection('accessAudit').doc(),{action:'member_access',actorUid:uid,targetUid,role,overrides,createdAt:FieldValue.serverTimestamp()})});return {saved:true}
});
// A per-member lock serializes status changes. Firestore always fails closed while Auth is updated.
exports.setMemberStatus = onCall({ region:'us-central1', maxInstances:5, timeoutSeconds:60 }, async request => {
  if(!request.auth)throw new HttpsError('unauthenticated','Please sign in first.');
  const actor=request.auth.uid, targetUid=request.data?.uid, active=request.data?.active;
  if(typeof targetUid!=='string'||!targetUid||targetUid.includes('/')||typeof active!=='boolean')throw new HttpsError('invalid-argument','Choose a valid member and status.');
  if(targetUid===actor)throw new HttpsError('failed-precondition','You cannot deactivate your own account.');
  const {db}=await requireAccessAdmin(actor), targetRef=db.doc(`members/${targetUid}`), policyRef=db.doc('accessControl/global'), actorRef=db.doc(`members/${actor}`);
  const operationId=randomBytes(16).toString('hex'), now=Date.now();
  await db.runTransaction(async tx=>{
    const [policy,caller,target]=await Promise.all([tx.get(policyRef),tx.get(actorRef),tx.get(targetRef)]);
    if(!policy.exists||!caller.exists||!adminFor(caller.data(),policy.data(),actor))throw new HttpsError('permission-denied','Administrator access is required.');
    if(!target.exists)throw new HttpsError('not-found','Team member not found.');
    if(targetUid===policy.data().superAdminUid||target.data().role==='super_admin')throw new HttpsError('permission-denied','The super administrator cannot be deactivated.');
    const previous=target.data().statusOperation;
    if(previous&&typeof previous.startedAtMs==='number'&&now-previous.startedAtMs<300000)throw new HttpsError('aborted','Another status change is in progress. Try again shortly.');
    tx.update(targetRef,{active:false,statusSyncPending:true,statusOperation:{id:operationId,startedAtMs:now}});
    tx.set(db.collection('accessAudit').doc(),{action:active?'activation_started':'deactivation_started',actorUid:actor,targetUid,createdAt:FieldValue.serverTimestamp()});
  });
  try {
    if(active)await getAuth().revokeRefreshTokens(targetUid);
    await getAuth().updateUser(targetUid,{disabled:!active});
    if(!active)await getAuth().revokeRefreshTokens(targetUid);
    await db.runTransaction(async tx=>{
      const [policy,caller,target]=await Promise.all([tx.get(policyRef),tx.get(actorRef),tx.get(targetRef)]);
      if(!target.exists||target.data().statusOperation?.id!==operationId)throw new HttpsError('aborted','The account status changed; retry.');
      if(active&&(!policy.exists||!caller.exists||!adminFor(caller.data(),policy.data(),actor)||targetUid===policy.data().superAdminUid))throw new HttpsError('permission-denied','Administrator access is required.');
      tx.update(targetRef,{active,statusSyncPending:FieldValue.delete(),statusOperation:FieldValue.delete(),statusChangedAt:FieldValue.serverTimestamp(),statusChangedByUid:actor});
      tx.set(db.collection('accessAudit').doc(),{action:active?'activated':'deactivated',actorUid:actor,targetUid,createdAt:FieldValue.serverTimestamp()});
    });
    return {active};
  } catch(error) {
    // Activation may have enabled Auth before a database failure; leave the member inactive.
    if(active){try{await getAuth().updateUser(targetUid,{disabled:true})}catch(rollback){console.error('Could not restore disabled authentication',rollback.code)}}
    try{await db.runTransaction(async tx=>{const target=await tx.get(targetRef);if(target.exists&&target.data().statusOperation?.id===operationId)tx.update(targetRef,{statusOperation:FieldValue.delete()})})}catch(cleanup){console.error('Could not clear status operation',cleanup.code)}
    console.error('Account status change failed',error.code);
    throw new HttpsError('internal',active?'Could not activate the account. It remains inactive; please retry.':'Account access is blocked, but sign-in could not be fully disabled. Retry deactivation.');
  }
});
// Only a member explicitly designated as owner by an administrator can invite.
exports.inviteCaregiver = onCall({ region: 'us-central1', maxInstances: 5 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in first.');
  const db = getFirestore();
  await requireAccessAdmin(request.auth.uid);
  const role=request.data?.role||'caregiver';if(!INVITABLE_ROLES.includes(role))throw new HttpsError('invalid-argument','Choose a valid role.');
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
    await db.runTransaction(async tx => {
      const policyRef=db.doc('accessControl/global'), callerRef=db.doc(`members/${request.auth.uid}`);
      const [policy,caller]=await Promise.all([tx.get(policyRef),tx.get(callerRef)]);
      if(!caller.exists || !adminFor(caller.data(),policy.exists?policy.data():null,request.auth.uid)) throw new HttpsError('permission-denied','Only administrators can invite members.');
      tx.create(db.doc(`members/${account.uid}`),{ role, invitedBy: request.auth.uid, createdAt: FieldValue.serverTimestamp() });
    });
  } catch (error) {
    try { await getAuth().deleteUser(account.uid); } catch (cleanupError) { console.error('Account cleanup failed', account.uid, cleanupError.code); }
    if(error instanceof HttpsError) throw error;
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
  if (!caller.exists || caller.data().active === false) throw new HttpsError('permission-denied', 'Active care team access is required.');
  try {
    const members = await db.collection('members').get();
    const roleByUid=new Map(members.docs.map(doc=>[doc.id,doc.data()]));
    const policy=await db.doc('accessControl/global').get();const canManage=adminFor(caller.data(),policy.exists?policy.data():null,request.auth.uid);
    const ids=members.docs.filter(doc=>canManage||doc.data().active!==false).map(doc=>({uid:doc.id}));
    const users = [];
    for (let i = 0; i < ids.length; i += 100) {
      const result = await getAuth().getUsers(ids.slice(i, i + 100));
      for (const account of result.users) {
        users.push({ uid: account.uid, name: account.displayName || '', email: account.email || '', ...(canManage?{role:roleByUid.get(account.uid)?.role||'caregiver',permissionOverrides:roleByUid.get(account.uid)?.permissionOverrides||{},active:roleByUid.get(account.uid)?.active!==false,authDisabled:account.disabled===true,statusSyncPending:roleByUid.get(account.uid)?.statusSyncPending===true}:{}) });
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
  const { policy } = await requireAccessAdmin(request.auth.uid);
  if(policy && policy.superAdminUid!==request.auth.uid) throw new HttpsError('permission-denied','Only the super administrator can create reset links.');
  const email = typeof request.data?.email === 'string' ? request.data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'Enter a valid email address.');
  }
  try {
    const account = await getAuth().getUserByEmail(email);
    const member = await db.doc(`members/${account.uid}`).get();
    if (!member.exists) throw new HttpsError('failed-precondition', 'This account is not an approved care team member.');
    if (policy && account.uid === policy.superAdminUid && request.auth.uid !== account.uid) throw new HttpsError('permission-denied', 'Only the super administrator can reset their own account.');
    const link = await getAuth().generatePasswordResetLink(email);
    return { link };
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code === 'auth/user-not-found') throw new HttpsError('not-found', 'No account exists for this email.');
    console.error('Unable to create password reset link', error.code);
    throw new HttpsError('internal', 'Could not create a reset link. Please try again.');
  }
});

// Message push previews are delivered to eligible recipients; phone settings control lock-screen visibility.
const { onDocumentCreated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { getMessaging } = require('firebase-admin/messaging');

async function notifyMember(uid, kind, sourceId, details = {}) {
  const db = getFirestore();
  const member = await db.doc(`members/${uid}`).get();
  if (!member.exists || member.data().active === false) return;
  const policyDoc=await db.doc('accessControl/global').get();
  const policy=policyDoc.exists?policyDoc.data():null, data=member.data();
  const keyForKind=kind==='message'?'useMessages':kind==='appointment'?'viewAppointments':'viewCare';
  if(policy && !adminFor(data,policy,uid)) {
    const role=ACCESS_ROLES.includes(data.role)?data.role:'caregiver';
    const value=Object.prototype.hasOwnProperty.call(data.permissionOverrides||{},keyForKind)?data.permissionOverrides[keyForKind]:policy.roles?.[role]?.[keyForKind];
    if(value!==true)return;
  }
  const settings = await db.doc(`notificationSettings/${uid}`).get();
  const preference = settings.exists ? settings.data() : {};
  const key = kind === 'message' ? 'messages' : kind === 'medication' ? 'medication' : kind === 'missed' ? 'missed' : 'care';
  if (preference.enabled === false || preference[key] === false) return;
  const note = db.doc(`notifications/${uid}/items/${kind}_${sourceId}`);
  try {
    const noteData = { kind, createdAt: FieldValue.serverTimestamp(), read: false };
    if (kind === 'care') {noteData.entryId = sourceId; noteData.actorName=String(details.actorName||'A caregiver').trim().slice(0,100)||'A caregiver'; if (['vitals','measurement','nutrition','medication','given','medication_status','medication_schedule','refusal','shower'].includes(details.entryType)) noteData.entryType = details.entryType;}
    if (kind === 'message' && typeof details.conversation === 'string') {noteData.conversation=details.conversation;noteData.messageId=details.messageId||sourceId;}
    if (kind === 'appointment' && typeof details.appointmentId === 'string') noteData.appointmentId=details.appointmentId;
    if (kind === 'missed') noteData.slotId=sourceId;
    if (kind === 'medication' && typeof details.scheduledTime === 'string') noteData.scheduledTime=details.scheduledTime;
    if (kind === 'medication' && Number.isSafeInteger(details.count) && details.count > 0) noteData.count = details.count;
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
      const response = await getMessaging().sendEachForMulticast({ tokens: valid.map(doc => doc.data().token), data: { kind, ...(kind==='care'?{entryId:sourceId,entryType:details.entryType||'',actorName:String(details.actorName||'A caregiver').trim().slice(0,100)||'A caregiver'}:{}), ...(kind==='message'&&details.conversation?{conversation:details.conversation,messageId:details.messageId||sourceId,messagePreview:details.messagePreview||'',senderName:details.senderName||'Care team member'}:{}), ...(kind==='appointment'&&details.appointmentId?{appointmentId:details.appointmentId}:{}), ...(kind==='missed'?{slotId:sourceId,target:details.target||'history'}:{}), ...(kind==='medication'&&details.scheduledTime?{scheduledTime:details.scheduledTime}:{}), ...(kind === 'medication' && Number.isSafeInteger(details.count) && details.count > 0 ? {count:String(details.count)} : {}) } });
      await Promise.all(response.responses.map((result, index) => {
        if (result.success) return null;
        if (['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(result.error?.code)) return valid[index].ref.delete();
        console.error('Push delivery failed', result.error?.code);
        return null;
      }));
    } catch (err) { console.error('Push batch failed', err.code); }
  }
}

async function messagePushDetails(message) {
  const compact=(value,limit)=>Array.from(typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]+/g,' ').trim():'').slice(0,limit).join('');
  let senderName='Care team member';
  try { const profile=await getFirestore().doc(`profiles/${message.senderUid}`).get();if(profile.exists)senderName=compact(profile.data()?.name,80)||senderName; } catch { /* A missing profile must not prevent delivery. */ }
  return {senderName,messagePreview:compact(message.text,180)||(message.photoPath?'Sent a photo':'New message')};
}
exports.notifyNewMessage = onDocumentCreated({ document: 'messages/{messageId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const message = event.data?.data();
  if (!message || typeof message.senderUid !== 'string' || typeof message.recipientUid !== 'string' || message.recipientUid === message.senderUid) return;
  const details=await messagePushDetails(message);
  await notifyMember(message.recipientUid, 'message', event.params.messageId, {...details,conversation:message.senderUid});
});
exports.notifyNewTeamMessage = onDocumentCreated({ document: 'teamMessages/{messageId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const message=event.data?.data();if(!message||typeof message.senderUid!=='string')return;
  const details=await messagePushDetails(message),members=await getFirestore().collection('members').get();
  await Promise.all(members.docs.filter(member=>member.id!==message.senderUid).map(member=>notifyMember(member.id,'message',`team_${event.params.messageId}`,{...details,conversation:'__care_team__',messageId:event.params.messageId})));
});

// Notify only caregivers newly assigned in this appointment change.
exports.notifyAppointmentAssignees = onDocumentWritten({ document: 'appointments/{appointmentId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const before=event.data?.before?.exists?event.data.before.data():null;
  const after=event.data?.after?.exists?event.data.after.data():null;
  if(!after || after.status!=='scheduled')return;
  const previous=new Set(before?.status==='scheduled'&&Array.isArray(before.assigneeUids)?before.assigneeUids:[]);
  const added=[...new Set(Array.isArray(after.assigneeUids)?after.assigneeUids:[])].filter(uid=>typeof uid==='string'&&uid&&!previous.has(uid));
  if(!added.length)return;
  const latest=await getFirestore().doc(`appointments/${event.params.appointmentId}`).get();
  if(!latest.exists||latest.data().status!=='scheduled')return;
  const current=new Set(Array.isArray(latest.data().assigneeUids)?latest.data().assigneeUids:[]);
  await Promise.all(added.filter(uid=>current.has(uid)).map(uid=>notifyMember(uid,'appointment',`${event.params.appointmentId}_${event.id}`,{appointmentId:event.params.appointmentId})));
});

exports.notifyNewCareEntry = onDocumentCreated({ document: 'entries/{entryId}', region: 'us-central1', maxInstances: 5 }, async event => {
  const entry = event.data?.data();
  if (!entry || typeof entry.recordedByUid !== 'string') return;
  // Trusted bulk duplicate cleanups retain audit entries without flooding the care team.
  // Client rules do not allow the notificationSuppressed field.
  if (entry.type === 'medication_status' && entry.status === 'duplicate' && entry.notificationSuppressed === true) return;
  const members = await getFirestore().collection('members').get();
  await Promise.all(members.docs.filter(member => member.id !== entry.recordedByUid).map(member => notifyMember(member.id, 'care', event.params.entryId, {entryType:entry.type,actorName:entry.recordedBy})));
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
// Shared, idempotent evidence that no matching record was found at the deadline.
async function recordMissingCare(id, details) {
  try { await getFirestore().collection('missedCare').doc(id).create({...details, createdAt: FieldValue.serverTimestamp()}); }
  catch (err) { if (err.code !== 6 && err.code !== 'already-exists') throw err; }
}
async function checkMissedRecordings(scheduled, config) {
  const db = getFirestore();
  const enabledSince = config.enabledSince?.toDate?.();
  if (config.enabled !== true || !enabledSince || enabledSince > scheduled) return;
  const bpDue = new Date(scheduled.getTime() - 120 * 60 * 1000);
  const now = pacificParts(bpDue);
  const deadlines = [['AM', config.amDeadline], ['PM', config.pmDeadline]];
  for (const [period, deadline] of deadlines) {
    if (now.time !== deadline || bpDue < enabledSince) continue;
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
    if (!found) {const id=`bp_${now.day}_${period}`;await recordMissingCare(id,{kind:'vitals',period,scheduledDate:now.day,scheduledAt:bpDue,deadlineAt:scheduled});await sendToCareTeam('missed', id, { target: 'vitals', label: `${period} blood pressure scheduled for ${deadline} Pacific on ${now.day} was not logged within two hours.` });}
  }
  const medicineDue = new Date(scheduled.getTime() - Math.max(120, alertMinutes(config.medicationGraceMinutes, 120)) * 60 * 1000);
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
      if (!recorded) {const id=`dose_${medicine.id}_${due.day}_${due.compactTime}`;await recordMissingCare(id,{kind:'medication',name:String(medicine.data().name||'Medication').slice(0,200),medicationId:medicine.id,recordKey:key,scheduledDate:due.day,scheduledAt:medicineDue,deadlineAt:scheduled});await sendToCareTeam('missed', id, {target:'medications',label:`${String(medicine.data().name || 'Medication').slice(0,100)} scheduled for ${due.time} Pacific on ${due.day} was not linked to a log by the deadline.`});}
    }
  }
  const feedingDue = new Date(scheduled.getTime() - Math.max(120, alertMinutes(config.feedingGraceMinutes, 120)) * 60 * 1000);
  if (feedingDue >= enabledSince) {
    const due = pacificParts(feedingDue);
    const matches = await db.collection('feedingSchedules').where('time', '==', due.time).get();
    for (const feeding of matches.docs) {
      const item=feeding.data();
      if (item.active !== true || !item.activeSince?.toDate || item.activeSince.toDate() > feedingDue) continue;
      const key = `feeding_${feeding.id}_${due.day}`;
      const logs = await db.collection('entries').where('feedingKey', '==', key).get();
      const recorded = logs.docs.some(doc => { const entry=doc.data(); return entry.type==='nutrition' && (!entry.recordedAt || entry.recordedAt <= scheduled.toISOString()); });
      if (!recorded) {const id=`feeding_${feeding.id}_${due.day}`;await recordMissingCare(id,{kind:'nutrition',name:String(item.name||'Feeding').slice(0,100),route:item.route||'',feedingId:feeding.id,recordKey:key,scheduledDate:due.day,scheduledAt:feedingDue,deadlineAt:scheduled});await sendToCareTeam('missed', id, {target:'nutrition',label:`${String(item.name || 'Feeding').slice(0,100)} scheduled for ${due.time} Pacific on ${due.day} was not linked to a log by the deadline.`});}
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
  await Promise.all(members.docs.map(member =>
    notifyMember(member.id, 'medication', `schedule_${day}_${parts.hour}${parts.minute}`, {count: medications.length,scheduledTime:time})
  ));

}
exports.notifyUpcomingMedication = onSchedule({ schedule: '* * * * *', timeZone: 'Etc/UTC', region: 'us-central1', maxInstances: 1 }, async event => {
  const scheduled = new Date(event.scheduleTime || Date.now());
  const configDoc = await getFirestore().doc('careSettings/missedAlerts').get();
  const config = configDoc.exists ? configDoc.data() : {};
  await Promise.all([sendUpcomingMedication(scheduled, config), checkMissedRecordings(scheduled, config)]);
});

// Corrections are atomic and preserve the original values in an immutable audit record.
exports.correctCareEntry = onCall({region:'us-central1',maxInstances:5},async request=>{
 if(!request.auth)throw new HttpsError('unauthenticated','Sign in first.');
 const uid=request.auth.uid,id=request.data?.id,version=request.data?.version,changes=request.data?.changes;
 if(typeof id!=='string'||!id||id.includes('/')||!Number.isInteger(version)||version<0||!changes||typeof changes!=='object'||Array.isArray(changes))throw new HttpsError('invalid-argument','Invalid correction.');
 const db=getFirestore(),ref=db.doc(`entries/${id}`),actorName=String(request.auth.token.name||request.auth.token.email||'Caregiver').slice(0,100);
 return db.runTransaction(async tx=>{
  const [member,policy,entry]=await Promise.all([tx.get(db.doc(`members/${uid}`)),tx.get(db.doc('accessControl/global')),tx.get(ref)]);
  if(!member.exists||member.data().active===false)throw new HttpsError('permission-denied','Active care team access is required.');
  const m=member.data(),p=policy.exists?policy.data():null,admin=adminFor(m,p,uid),role=ACCESS_ROLES.includes(m.role)?m.role:'caregiver';
  const allowed=key=>admin||(!p?key!=='manageSchedules':(Object.prototype.hasOwnProperty.call(m.permissionOverrides||{},key)?m.permissionOverrides[key]===true:p.roles?.[role]?.[key]===true));
  if(!allowed('viewCare')||!allowed('recordCare'))throw new HttpsError('permission-denied','Care recording access is required.');
  if(!entry.exists)throw new HttpsError('not-found','The recording was not found.');const before=entry.data(),type=before.type;
  if((before.editVersion||0)!==version)throw new HttpsError('aborted','This recording changed. Close and reopen it.');
  const fields={vitals:['lyingSys','lyingDia','lyingPulse','lyingDeclined','sittingSys','sittingDia','sittingPulse','sittingDeclined','standingSys','standingDia','standingPulse','standingDeclined','oxygenSaturation','weight','weightUnit','temperature','temperatureUnit','notes'],measurement:['weight','weightUnit','temperature','temperatureUnit','notes'],nutrition:['item','amount','notes'],shower:['notes'],given:['dose','notes']}[type];
  if(!fields||Object.keys(changes).some(key=>!fields.includes(key)))throw new HttpsError('invalid-argument','This field cannot be changed.');
  const after={...before,...changes};
  const text=(key,max,required=false)=>{const value=after[key];if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw new HttpsError('invalid-argument',`Enter a valid ${key}.`)};
  text('notes',4000);if(type==='nutrition'){text('item',200,true);text('amount',100,true)}if(type==='given')text('dose',100,true);
  if(type==='vitals'){let measured=0;for(const position of ['lying','sitting','standing']){const declined=after[position+'Declined'];if(declined!=null&&typeof declined!=='boolean')throw new HttpsError('invalid-argument','Invalid declined status.');if(declined===true){if(['Sys','Dia','Pulse'].some(suffix=>after[position+suffix]!=null&&after[position+suffix]!==''))throw new HttpsError('invalid-argument','A declined position cannot have readings.');continue}measured++;for(const [suffix,max,required] of [['Sys',300,true],['Dia',250,true],['Pulse',250,false]]){const v=after[position+suffix];if((v===''||v==null)&&!required)continue;if(typeof v!=='string'||!/^\d+$/.test(v)||Number(v)<=0||Number(v)>max)throw new HttpsError('invalid-argument','Enter valid blood pressure and pulse values.')}}if(!measured)throw new HttpsError('invalid-argument','Use Record refusal when all positions are declined.');const o=after.oxygenSaturation;if(o!==''&&o!=null&&(typeof o!=='string'||!/^\d+$/.test(o)||Number(o)<=0||Number(o)>100))throw new HttpsError('invalid-argument','Enter valid oxygen saturation.');}
  if(type==='measurement'||type==='vitals'){for(const [key,units,max] of [['weight',['lb','kg'],1000],['temperature',['F','C'],150]]){const v=after[key];if(v==null||v===''){if(changes[key]===null){after[key]=null;after[key+'Unit']=null}continue}if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>max||!units.includes(after[key+'Unit']))throw new HttpsError('invalid-argument',`Enter a valid ${key}.`)}if(type==='measurement'&&after.weight==null&&after.temperature==null)throw new HttpsError('invalid-argument','Enter weight or temperature.');}
  const oldValues={},newValues={},patch={};for(const key of Object.keys(changes)){oldValues[key]=before[key]??null;newValues[key]=after[key]??null;patch[key]=after[key]??null}
  if(!Object.keys(patch).length)throw new HttpsError('invalid-argument','No changes supplied.');
  tx.update(ref,{...patch,editVersion:version+1,editedAt:FieldValue.serverTimestamp(),editedByUid:uid,editedByName:actorName});
  tx.create(ref.collection('corrections').doc(),{actorUid:uid,actorName,createdAt:FieldValue.serverTimestamp(),before:oldValues,after:newValues});return {saved:true};
 });
});
