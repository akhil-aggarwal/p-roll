# P-ROLL (Next.js)

Attendance, payments and salary for staff. Next.js and React, with Firebase for login and data.
With no Firebase settings, it runs in trial mode with sample staff.

## Put it live

1. **Firebase project.** In the Firebase console, create a new project (keep it separate from MelaMemo). Turn on **Authentication > Sign-in method > Google** (leave Email/Password off) and create a **Firestore Database**.
2. **Rules.** Firestore > Rules: paste all of `firestore.rules` and publish. Do this before entering real data, and again whenever this file changes.
3. **First owner.** Everyone signs in with their own Google account. Only the first owner is added by hand:
   Firestore > Data: start a collection named `users`. Add a document whose ID is your Google email in small letters, with two text fields: `role` = `owner` and `name` = your name.
   After you go live, add the other 4 accounts in the app: More > Accounts and permissions.
4. **GitHub.** Upload these files to a new repo. Do not upload `node_modules`, `.next` or any `.env` file with real values.
5. **Vercel.** Import the repo; it detects Next.js. Under Environment Variables, add the four `NEXT_PUBLIC_` names in `.env.example` with the values from Firebase > Project settings > Your apps > Web app.
6. **Payment check.** Firebase > Project settings > Service accounts > Generate new private key. In Vercel, add `FIREBASE_SERVICE_ACCOUNT` and paste the whole file as its value. This key opens all data, so never put it on GitHub or in a chat. Managers cannot enter payments until this is done.
7. **Deploy.** If you change a variable later, redeploy.
8. **Firebase domain.** Authentication > Settings > Authorized domains: add your Vercel address.
9. **First use.** Sign in as owner. Under More, add items in Roasting rates, then register staff. If you see "Sample staff", step 5 is missing.
10. **App icon.** Open the site on the phone. Android Chrome: menu > Add to Home screen. iPhone Safari: Share > Add to Home Screen.
11. **Notifications (optional).** Firebase > Project settings > Cloud Messaging > Web Push certificates > Generate key pair. In Vercel, add `NEXT_PUBLIC_FIREBASE_VAPID_KEY` with that text (not secret) and redeploy. Then each owner opens Alerts on their own phone and taps **Turn on notifications**. On an iPhone, do step 10 first. If nothing arrives, check that "Firebase Cloud Messaging API (V1)" shows Enabled on the same page.

## Check once before real use

Sign in as a manager and confirm that you cannot see Home, Salary or Staff. Enter a payment of Rs. 1 and one that is far too large. The large one must become a request, not a payment.

## Who sees what

- Only Google accounts listed under More > Accounts and permissions get in. Owners can add or remove accounts, but not their own.
- `owner`: everything.
- Every other account has a **role**. Owners make roles under More > Accounts and permissions and tick View, Edit and Delete for each item, plus extra rights such as Give money or Mark a month as paid. A tick counts at once. The role Manager starts with attendance, roasting and giving money. Firestore rules and the server enforce every tick.
- A payment changed or deleted by someone who is not an owner is kept in `paylog` with the old values and a reason, and shows under Alerts.
- When a manager adds a person, every owner sees "Set pay" on Home and under Alerts until it is set.
- Always owners only: accounts, roles and the backup.
- Signing out clears the copy kept on that device.

## Payments

- Limits are based on what the person has earned up to that day.
- Up to 80%: saved. From 80% to 100%: a manager must write a reason, and owners see it under Alerts until they mark it as checked. Above 100%: only a request, which an owner approves or rejects.
- The oldest unpaid month is filled first. Money taken on 5 January is cut from December until December is marked as paid.
- **Mark as paid** (owners, in Salary) records the final payment and closes the month. It needs every day marked. Closed months cannot be changed unless an owner opens the last one again.
- Extra money taken is cut from the next month.

## Attendance

- Phone, today: tap In, then Out. Computer or an earlier date: type 905, 530, A or O and press Enter. Nobody can be present without an In time.
- Late by the limit in Settings (2 hours) makes a half day for daily and salaried staff. Only an owner can allow a full day.
- A day without an Out time is on hold: no pay, no money from a manager, and the month cannot be closed. From the next day it stays under **Must finish** for managers until they fill it. Contract work without kg is the same. Owners get no alert; they can look under More > Managers' record.
- Managers' saved entries lock 5 minutes after saving (Settings), counted by the database's clock. They can always fill in what is missing, such as Out or one more roasted item. Any other change goes to the owners as a request with a reason, under Alerts. Days older than 2 days (Settings) that were never marked also need a request.
- The app asks before saving a time that looks like an AM and PM mix-up, or an Out less than half an hour after In.
- Alerts: days not marked (managers and owners, from the next day), and missing out times or roasting work (managers, from 8 PM). They show inside the app. Phone notifications are only for requests that need an approval.
- Working less than the limit in Settings (2 hours) gives no pay for that day to daily wage and salaried staff. For salaried staff it counts as a full off. Only an owner can allow the pay.
- When something already written is changed, the old value, the person and the time are kept. Owners see it by tapping the day in the calendar.

## Without internet

After the app was opened once with internet, it also opens without. Attendance is saved on the device and sent later. Giving money (managers), downloads and signing in need internet.

## Backup

More > Download backup saves everything in one file, including Aadhaar and bank details. Do it once a month and keep the file somewhere safe.

## Pay rules

- Hourly: hours x rate. Lunch is not cut. Daily: full wage, half for a half day. No overtime.
- Salaried: agreed offs are paid on any day. Each one beyond them cuts salary / 30. A half day counts as half an off. If offs are left unused, an owner decides in Salary whether to pay them at salary / 30, before the month can be closed.
- Fixed weekly off (set in the staff form by owners): the day counts as Off by itself and attendance is locked. A manager sends a request with a reason; after an owner allows it, the day is paid extra. The salary already covers these offs, so do not count them again in the paid offs.
- Contract: kg x item rate; a person's own rate replaces the normal one.
- Factory work and roasting on one day: (Out - In - roasting time) x one day's pay / duty hours, plus every kg at the full rate. The factory part stops at one day's pay. Late and short-day limits do not apply on such a day. The kg is saved only with the roasting From and To times.

## Where things are

`lib/pay.mjs` pay, `lib/ledger.mjs` balances, limits and closing, `lib/rules.mjs` late rule and limits, `lib/alerts.mjs` reminders, `lib/perms.mjs` roles and ticks, `lib/server/` the payment check and notifications, `public/sw.js` offline copy, `lib/version.js` the version shown, `lib/store.js` Firebase, `components/` screens. `npm test` checks the rules. On your computer: `npm install`, copy `.env.example` to `.env.local`, `npm run dev`.
