# Roles and permissions deployment

Deploy these changes together. Until the new rules are published, role settings do not protect data.

1. In Firebase Console, publish the complete contents of `firestore.rules` as Firestore rules and `storage.rules` as Storage rules. These are two different rules editors.
2. From this project directory, run `firebase deploy --only functions --project YOUR_FIREBASE_PROJECT_ID`. Use your own project ID. Do not upload `functions/node_modules`.
3. Upload `app.js`, `notifications.js`, and all ten HTML files in this folder to the same paths in the GitHub repository that publishes the app.
4. After deployment, sign in as the existing care-team owner, open Settings > Permissions, and select Set up permissions. The initializer requires `carlos@dlopezfamily.com` to already be an approved member and makes that account the one super admin. It preserves the existing owner as an admin if that is a different account.
5. In Settings > Permissions, choose the defaults for each role and any individual exceptions. Admins retain full access and can invite members and manage permissions; only the super admin can create reset links.

If initialization reports that there is not exactly one existing owner, do not alter the rules to work around it. Resolve the existing owner configuration first.
