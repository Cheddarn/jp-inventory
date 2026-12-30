import "server-only";

/** A copy of firestore.rules, so an Admin can publish it from Settings. A test keeps the two the same. */
export const FIRESTORE_RULES = `rules_version = '2';

// The browser never reads or writes clinic data directly. Everything goes through the app's
// server, which checks the signed-in user's role and department (src/server) and uses the
// Admin SDK, which is not subject to these rules.
//
// The one exception is "signals": a counter per department that goes up when something
// changes, so open screens know to reload. It holds no clinic data. The server gives each
// signed-in person a token that names the one signal they may listen to.
service cloud.firestore {
  match /databases/{database}/documents {
    match /signals/{scope} {
      allow get: if request.auth != null && request.auth.token.scope == scope;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
`;
