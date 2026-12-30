# jp-inventory

Inventory and restock requests for Jade Physio. Four roles, mobile first, with Firebase as the only backend and Vercel for hosting.

Built with Next.js, React, TypeScript, Tailwind CSS, shadcn/ui-style components on Radix, Lucide, Recharts, Firebase Auth, Cloud Firestore and Firebase Storage.

## Deploy to Vercel

You can do all of this in a browser. No command line is needed.

### 1. Create the Firebase project

In the [Firebase console](https://console.firebase.google.com):

1. **Create a project.** Analytics isn't needed.
2. **Authentication > Get started > Email/Password > Enable.** Then **Users > Add user** with your own email and a password. This will be the first Admin.
3. **Firestore Database > Create database.** Pick a location near you (`asia-southeast1` matches the Singapore region in `vercel.json`) and choose **production mode**. The location can't be changed later.
4. **Storage > Get started**, also in production mode. Firebase asks you to move to the pay-as-you-go **Blaze** plan for this. Small clinics usually stay within or close to the free allowance, but it depends on the bucket's location, so set a budget alert. Without Storage, everything except photos still works.
5. **Project settings > General > Your apps > Web (`</>`).** Register an app and keep the config values open.
6. **Project settings > Service accounts > Generate new private key.** This downloads a JSON file. Treat it like a password and never put it in GitHub.

Production mode blocks all direct browser access, which is what this app wants. After the first sign-in, turn on **Pengaturan > Pembaruan langsung** once: it allows signed-in staff to listen to a change counter, and nothing else.

### 2. Import into Vercel

**Add New > Project**, choose this repository, and add these environment variables before you press Deploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | `apiKey` from the web app config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | `projectId` |
| `FIREBASE_SERVICE_ACCOUNT` | the whole contents of the downloaded JSON file |
| `FIREBASE_STORAGE_BUCKET` | `storageBucket`, for example `my-project.firebasestorage.app` |

The three `NEXT_PUBLIC_` values are meant to be public. The other two stay on the server.

Vercel's free Hobby plan is for non-commercial use, so check whether your clinic needs Pro.

### 3. Sign in as Admin

Open your site and sign in with the account you added in Firebase. The first time, the account whose UID is set as `FIRST_ADMIN_UID` in `src/server/users.ts` becomes the Admin, and the Physiotherapy and Cleaning Service departments are created. This happens once; after that the setting has no effect. To use a different account, set `ADMIN_UID` in Vercel before the first sign-in.

Next: **User Management** to add staff (not in the Firebase console, because the app needs their role), then **Inventory > Add item**. On a phone, use the browser's **Add to Home Screen** to open it like an app.

Every push to `main` redeploys automatically. After changing an environment variable, redeploy from Vercel's Deployments page.

## Try it with demo data

**Settings > Load demo data** adds 16 items with a month of history, restock requests at every step, and five staff accounts with a random password that is shown once. **Remove demo data** takes it all out again and leaves your own records alone.

## SKUs

New items get their SKU automatically: the department's code and the next number, such as `PHY-0001`. Items shared by several departments start with `SHR`. An Admin can still change it when editing an item.

## Purchase plan

**Rencana Pembelian** (Admin and Manager) suggests how much to buy, as a shopping list grouped by department. **Ekspor PDF** gives a one-look list: item and amount. A second PDF with stock, usage, suppliers, costs and signature lines is under **Ekspor lainnya**, next to CSV.

- Target = the item's minimum + average daily use over the last 30 days x the period you choose (2, 4 or 8 weeks). An item with no recorded use is topped up to twice its minimum, and only once it is low.
- To buy = target - stock - goods already on the way, but never less than departments have asked for.
- Price and supplier are optional details on each item. Departments can't see them.

The maths is in `src/lib/procurement.ts`. Changes you make on the page are for that export only and aren't saved.

## Push notifications

Each person turns them on for their own device under **Notifications**. On iPhone, add the app to the Home Screen first and open it from there. The signing keys are created automatically and stay in Firestore (`system/push`), where only the server can read them.

## Live updates

When anyone approves, sends, receives or uses something, every open screen it concerns reloads within about a second. An Admin turns this on once under **Pengaturan > Pembaruan langsung**, which publishes `firestore.rules` to the Firebase project. Until then, screens refresh every 20 seconds.

The server raises a counter in `signals/<department>` and `signals/management` after each saved change, and browsers listen to their own counter only. The counter carries no clinic data: the screens then reload through the server, with the usual permission checks. See `src/server/realtime.ts` and `src/lib/realtime.ts`.

## Languages

Indonesian is the default. Anyone can switch to English on the sign-in page, in the menu or under **Profile**, and each device remembers its choice. Notifications, exports and error messages follow the reader's language. The wording lives in `src/lib/i18n-id.ts`: English on the left, Indonesian on the right. `npm test` fails if a text has no Indonesian version.

## Signing in

People can't register. An Admin creates every account under **User Management**, and the server refuses any other account. Sign-in lasts a year and renews itself. It ends when the person signs out, is deactivated, or their password changes. To also stop strangers from creating unused accounts in Firebase, turn off **Authentication > Settings > User actions > Enable create (sign-up)**.

## Who can do what

Access goes by department, not by person. Everyone in a department sees the same stock, requests and alerts, and any of them can confirm a delivery and mark it stocked, whoever asked for it. The history records who did each step.

| | Admin | Manager | Physiotherapist / Cleaning Service |
| --- | --- | --- | --- |
| See stock | All | All | Own department and shared items |
| Edit items, minimum stock, departments, categories, users | Yes | | |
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

- **Every read and write goes through the server** (`src/app/api`, logic in `src/server`). The browser only talks to Firebase to check a password and to listen to a change counter. The security rules deny everything else.
- **Roles are read from the `users` document on every request**, so a role change or deactivation applies at once. Roles are also mirrored to Firebase custom claims.
- **One function changes quantities** (`writeQuantity` in `src/server/inventory.ts`). It runs in a Firestore transaction with the movement record, activity log and alerts, so either all of it is saved or none.
- **Nothing is counted twice.** Each form carries an ID that becomes the record's ID, and a request's stock addition has a fixed ID.
- **Low-stock alerts** go out when an item drops into a worse status, not while it stays there. Creating an item that is already low doesn't send one.
- **Photos** are shrunk on the phone, re-encoded on the server (which removes location data), and served only to people allowed to see them.
- **No composite indexes are needed.** Lists sort on a prepared text key (`src/server/paging.ts`), so `firestore.indexes.json` is empty on purpose.
- **Notifications** are saved in Firestore and pushed to devices only after the change they describe is saved. There is no email.

Collections: `users`, `departments`, `categories`, `inventory_items`, `stock_movements`, `restock_requests`, `notifications`, `activity_logs`, plus `photos` (who may see each file), `push_subscriptions` (devices) and `system` (settings, keys and the request counter).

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
