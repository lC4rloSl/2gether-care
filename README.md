# Maria's care journal

A multi-page care app for recording blood pressure, nutrition, medications and administration history. Each section has its own URL and menu; the interface works on phones as well as computers. The app can be hosted on GitHub Pages and uses Firebase Authentication and Firestore for private team access and shared records.

## Try it locally

Run a local web server in this folder, for example:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000. The workspace requires Firebase configuration and an approved account; without them the app shows an unavailable screen. Use test data until access rules and the deployed app have been verified.

## Set up a shared care team

1. Create a Firebase project and register a web app. Enable Email/Password in Authentication and create a Firestore database. Create the database in a region appropriate for your needs.
2. Copy the web app configuration object from Firebase into `firebase-config.js` in place of `null`. Firebase web configuration is public identification, not a secret; security comes from Authentication and Firestore rules.
3. Publish the contents of `firestore.rules` as your Firestore security rules **before adding any health records**. These rules require an authenticated account and an explicit membership document. They prohibit client updates and deletes.
4. In Firebase Authentication, create an account for each caregiver. For each account, copy its UID and, in the Firestore console, create an empty document at `members/USER_UID`. Only those users can access the journal. Remove a membership document to revoke access. Do not enable public self-registration.
5. Add the deployed domain (and localhost for testing) to Authentication's authorized domains. Each caregiver signs in from Settings & access.
6. Put these files in a private working repository, then enable GitHub Pages from the branch and folder containing `index.html`. GitHub Pages publishes the app files publicly even if repository visibility settings vary; never put patient data, passwords, service account keys, or membership lists in the repository.

Test with two approved accounts and an unapproved account before use. Verify that approved accounts see each other's records and that an unapproved account cannot read or write them. Set up appropriate backups, account recovery, and access management for your circumstances. Firebase services and pricing may change; check your project configuration.

## Notes

- Every journal entry records the signed-in account's display name or email, UID, save time and event time. Event times and medication schedules display in the viewer's local time.
- Blood pressure entries contain all three positions in one AM or PM check-in. Follow the care team's instructions for timing and technique.
- Medication lookup uses the public openFDA drug-label API by name. Results may be missing, may refer to a different product, and must be verified by a clinician. The medication name is sent to openFDA when lookup is used; no patient name is sent.
- Caregivers can mark a medication as no longer used or no longer prescribed, and reactivate it later. Status changes and optional notes are recorded in the activity log. Inactive medications remain visible with their history, but are excluded from future schedule reminders and missed-recording checks. Past administrations may still be recorded with an occurrence time before the status change. Reactivation retains any previous pause on schedule alerts.
- There are no automated reminders, dose recommendations, or medical alerts. A schedule entry does not indicate that a dose was given; use **Log given** to record an administration.
- Entries are append-only in the app. To correct an entry, add another entry with a note explaining the correction. Contact the Firebase project administrator for exceptional data maintenance.

## Profiles, messages, and recording notes

Publish the current `firestore.rules` before using these features. Each approved caregiver appears in the team directory after signing in; the directory contains only their name and email. Users can update their name in Profile. Password reset is offered through Firebase email. Google-account users should manage their Google password with Google.

Messages are private to their sender and recipient under the Firestore rules. Recording notes are visible to approved care team members and are append-only, like the original entries. Neither messages nor notes send notifications. Test all rules using separate approved and unapproved accounts, including attempts to read someone else's message, before entering real information. Account removal in the app is not implemented; remove membership through the Firebase console. Owner invitations require the callable function setup below.

## Photos on recordings

Photo uploads are disabled by default. Cloud Storage for Firebase requires the pay-as-you-go Blaze plan; enabling billing can incur costs. Provision a bucket only after the project owner decides to do so. Publish both `firestore.rules` and `storage.rules`, enable the Firestore cross-service rules permission when prompted, and configure the bucket CORS for your exact app origin to permit authenticated browser downloads. Set `photoUploadsEnabled` to `true` in `firebase-config.js` only after that setup. Test with approved and unapproved users before use. Photos are accessed using authenticated SDK reads, not permanent download URLs; accepted formats are JPEG, PNG and WebP up to 5 MB. Photo metadata and uploads are append-only after saving; there is currently no in-app deletion. Consider device and image metadata privacy when choosing photos.

Caregivers can also upload a profile photo once photo storage is configured. Profile photos are visible to approved care team members; users can replace their own photo. Recording photos are shared with the care team, and the app does not currently provide a delete button for either kind.


## Owner invitations

The owner can invite a new email address from Settings after the `inviteCaregiver` Cloud Function is deployed. The owner's existing `members/UID` document must contain `role: owner`. The server function checks this role before creating an account and a caregiver membership; the browser then requests Firebase's password-reset email so the caregiver can choose a password. The email uses Firebase's password-reset template. If the email request fails or the owner closes the browser, the caregiver can use **Set or reset password** on the sign-in screen. This flow does not adopt pre-existing Firebase accounts; have an administrator review those separately. The app does not provide in-app revocation yet.

Deploy the `invitations` functions codebase on a Blaze project with Firebase CLI, after installing the dependencies in `functions/`. Deploy only that codebase (for example, `firebase deploy --only functions:invitations --project care-logs-8882d`) to avoid changing other codebases. Cloud Functions and builds may incur charges. Test with a new address you control, an approved non-owner and an unapproved user, and verify the password email and private data access before real use.


## Notifications and phone installation

The notification bell lists generic new-message and care-entry events for approved users. Notification previews deliberately omit patient details and message text. Web Push is opt-in per device, and system settings control sound and delivery. It is not an emergency notification service.

Before enabling push, generate a Web Push certificate in Firebase **Project settings → Cloud Messaging** and put only the public VAPID key in `webPushPublicKey` in `firebase-config.js`; never commit private credentials. Publish the current Firestore rules, deploy the `invitations` Cloud Functions codebase including `notifyNewMessage` and `notifyNewCareEntry`, and upload `notifications.js`, `firebase-messaging-sw.js`, `manifest.webmanifest`, both icon files and the app files. Cloud Functions and storage operations may incur usage charges.

On iPhone or iPad, install the site with Share → Add to Home Screen, open it from the Home Screen, then tap the bell and enable notifications. Android users can enable notifications in a supported browser; installing the app is also available. Each user must opt in on each device. Notifications use device defaults for sound and respect silent, Focus, permissions, and power settings. Test foreground, background, signed-out, unapproved and revoked-user behavior with test data before relying on alerts.

Medication reminders are scheduled before each recorded medication time in `America/Los_Angeles`, for every opted-in member. Owners can change the lead time in Settings; the default is 10 minutes. Schedules repeat daily; a logged dose does not cancel a reminder. The **Pause reminders** control on a medication pauses that medication for the whole care team. Each caregiver can independently disable all notifications or selected types in the bell menu. Reminders are best-effort and can be delayed or suppressed by network, browser, or phone settings. The per-minute Cloud Scheduler job, function invocations, and database reads can incur charges.

## Missed-recording alerts

Owners can configure the whole team's missed-recording checks under Settings. Initial blood-pressure deadlines are 10:00 AM and 9:00 PM Pacific; they can be changed. By default, medication logs are checked 30 minutes after each scheduled dose and feeding logs one hour after each active daily feeding. Owners can change both grace periods and the medication reminder lead time in Settings. Alerts are initially disabled and only cover scheduled occurrences after an owner enables them. Add each daily feeding under Settings and pause schedules that are no longer expected.

Caregivers must link a medication or nutrition log to the corresponding scheduled time and Pacific date. Old or unlinked entries cannot be matched and may result in an alert that the scheduled recording was not linked. A recorded entry is not proof that care occurred; conversely, an alert identifies a missing or unlinked entry, not proof that care was missed. An alert remains in the history if a record is entered after its deadline. Users can turn off missed-recording alerts individually in their bell preferences; an owner can disable them for the team. Push delivery is best-effort, may be delayed, and is not a substitute for a clinical care plan.

### Missed-recording cards

When the owner enables missed-recording checks, the scheduled function creates shared cards for blood-pressure deadlines, medication doses, and active feeding schedules that have no matching record by the deadline. These appear alongside care activity. A later matching entry changes the card to “Recorded after deadline”; it does not assert that care was missed. Blood-pressure matching uses the AM/PM period and Pacific calendar date. Medication and feeding matching requires selecting the scheduled dose or feeding and date when recording. Refusals and unlinked entries do not satisfy a scheduled slot. Existing historical notifications are not backfilled as shared cards. Pausing medication schedule alerts also pauses that medication’s missed-recording checks.

Publishing requires the `missedCare` read-only Firestore rule and the updated `notifyUpcomingMedication` function before the updated app. Validate both with fictional data and separate caregiver accounts, including late records, disabled checks, changed schedules, paused medication alerts, disconnected devices, and scheduler failures. The scheduler and push notifications are best-effort and are not a substitute for a clinical care plan.

## Doctor appointments

Approved caregivers can add and edit shared doctor appointments, including their date and time, doctor or clinic, location, notes, status, and up to five assigned caregivers. The date and time are entered and displayed in the device's time zone; the shared value is stored as a timestamp. The picker only offers approved care-team accounts and can leave an appointment unassigned. Appointments can be marked canceled instead of deleted. Newly assigned caregivers receive a generic appointment-assignment notification when their care-update and device notification settings allow it. Notifications contain no doctor, appointment, or patient details; delivery is best-effort.

Publishing requires the `appointments` and `doctors` Firestore rules, the updated `listCareTeam` function (which includes approved member IDs), the `notifyAppointmentAssignees` function, the updated notification service worker, and the app files. Test creation, editing, canceled status, multi-person assignment, a removed member, and access with approved and unapproved test accounts in Firebase before using real information.

The Doctors tab stores a shared directory of names, specialties, and addresses. In an appointment, selecting a saved doctor fills the location only when the location is empty. Changing a saved doctor later does not rewrite previously saved appointments.

### Hospital stay pause

A team member with schedule-management permission can select **Pause care** on Overview and later **Resume home care**. The shared pause suppresses scheduled medication reminders and missed-recording checks for blood pressure, medication, and feedings. Occurrences scheduled before resumption are not checked after the pause. Existing records, individual schedule settings, tasks, and appointments are retained; tasks and appointments are not automatically rescheduled or canceled. Review these and the care plan when home care resumes. Messages, care updates, and appointment-assignment notifications remain available. Deploy the updated Firestore rules, scheduler function, and web files together before using this feature. Scheduler jobs already in progress or push notifications already sent may still arrive.
