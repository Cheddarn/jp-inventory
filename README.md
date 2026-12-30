# jp-inventory

Inventory and restock requests for a physiotherapy clinic. Four roles, mobile first, with Firebase as the only backend and Vercel for hosting.

Built with Next.js, React, TypeScript, Tailwind CSS, shadcn/ui-style components on Radix, Lucide, Recharts, Firebase Auth, Cloud Firestore and Firebase Storage.

## Deploy to Vercel

You can do all of this in a browser. No command line is needed.

### 1. Create the Firebase project

In the [Firebase console](https://console.firebase.google.com):

1. **Create a project.** Analytics isn't needed.
2. **Authentication > Get started > Email/Password > Enable.**
3. **Firestore Database > Create database.** Pick a location near you (`asia-southeast1` matches the Singapore region in `vercel.json`) and choose **production mode**. The location can't be changed later.
4. **Storage > Get started**, also in production mode. Firebase asks you to move to the pay-as-you-go **Blaze** plan for this. Small clinics usually stay within or close to the free allowance, but it depends on the bucket's location, so set a budget alert. Without Storage, everything except photos still works.
5. **Project settings > General > Your apps > Web (`</>`).** Register an app and keep the config values open.
6. **Project settings > Service accounts > Generate new private key.** This downloads a JSON file. Treat it like a password and never put it in GitHub.

Production mode blocks all direct browser access. That is what this app wants, and it matches `firestore.rules` and `storage.rules`.

### 2. Import into Vercel

**Add New > Project**, choose this repository, and add these environment variables before you press Deploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `apiKey` from the web app config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_SERVICE_ACCOUNT` | the whole contents of the downloaded JSON file |
| `FIREBASE_STORAGE_BUCKET` | `storageBucket`, for example `my-project.firebasestorage.app` |
| `SETUP_KEY` | a long random phrase you make up, at least 12 characters |

The three `NEXT_PUBLIC_` values are meant to be public. The other three stay on the server.

Vercel's free Hobby plan is for non-commercial use, so check whether your clinic needs Pro.

### 3. Create the first Admin

Open your site. It goes to `/setup` the first time. Enter your details and the `SETUP_KEY`. This creates the Admin account and the Physiotherapy and Cleaning Service departments, then closes for good. You can delete `SETUP_KEY` from Vercel afterwards.

Next: **User Management** to add staff, then **Inventory > Add item**. On a phone, use the browser's **Add to Home Screen** to open it like an app.

Every push to `main` redeploys automatically. After changing an environment variable, redeploy from Vercel's Deployments page.

## Who can do what

| | Admin | Manager | Physiotherapist / Cleaning Service |
| --- | --- | --- | --- |
| See stock | All | All | Own department and shared items |
| Edit items, minimums, categories, departments, users | Yes | | |
| Add or adjust stock directly | Yes | | |
| Record usage | Yes | | Own department |
| Submit a restock request | For a department | Can ask a department to | Own department |
| Approve, reject, mark as sending | Yes | Yes | |
| Confirm received, mark stocked | | | The requesting department only |
| Reports | All | All but user activity | |
| Activity logs, settings | Yes | | |

`PENDING > APPROVED or REJECTED > SENDING > RECEIVED > STOCKED`

Stock goes up once, at STOCKED, by the quantity that actually arrived.

## How it is built

- **Every read and write goes through the server** (`src/app/api`, logic in `src/server`). The browser only talks to Firebase to check a password. The security rules deny all direct access.
- **Roles are read from the `users` document on every request**, so a role change or deactivation applies at once. Roles are also mirrored to Firebase custom claims.
- **One function changes quantities** (`writeQuantity` in `src/server/inventory.ts`). It runs in a Firestore transaction with the movement record, activity log and alerts, so either all of it is saved or none.
- **Nothing is counted twice.** Each form carries an ID that becomes the record's ID, and a request's stock addition has a fixed ID.
- **Low-stock alerts** go out when an item drops into a worse status, not while it stays there. Creating an item that is already low doesn't send one.
- **Photos** are shrunk on the phone, re-encoded on the server (which removes location data), and served only to people allowed to see them.
- **No composite indexes are needed.** Lists sort on a prepared text key (`src/server/paging.ts`), so `firestore.indexes.json` is empty on purpose.
- **Notifications** are in the app and refresh every minute. There is no email or push.

Collections: `users`, `departments`, `categories`, `inventory_items`, `stock_movements`, `restock_requests`, `notifications`, `activity_logs`, plus `photos` (who may see each file) and `system` (settings and the request counter).

## Work on it locally

Needs Node 22.

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

If you ever change the rules files: `npx firebase-tools deploy --only firestore:rules,storage --project YOUR_PROJECT`.

### Tests

```bash
npm test
```

This builds the app and runs `tests/workflow.test.mjs` against it: all four roles, every restock step, refused actions, simultaneous use, repeated taps, photos, reports and alerts. It uses the Firebase Auth emulator and a small local stand-in for Firestore and Storage (`tests/support/local-backend.mjs`), so it never touches your real project.
