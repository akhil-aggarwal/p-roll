# P-ROLL (Next.js)

Attendance, payments and salary for staff. Next.js and React, with Firebase for login and data.
With no Firebase settings, it runs in trial mode with sample staff.

## Put it live

1. **Firebase project.** In the Firebase console, create a new project (keep it separate from MelaMemo). Turn on **Authentication > Sign-in method > Google** (leave Email/Password off) and create a **Firestore Database**.
2. **Rules.** Firestore > Rules: paste all of `firestore.rules` and publish. Do this before entering real data, and again whenever this file changes.
3. **First owner.** Everyone signs in with their own Google account. Only the first owner is added by hand:
   Firestore > Data: start a collection named `users`. Add a document whose ID is your Google email in small letters, with two text fields: `role` = `owner` and `name` = your name.
   After you go live, add the other 4 accounts in the app: More > Settings > Who can sign in.
4. **GitHub.** Upload these files to a new repo. Do not upload `node_modules`, `.next` or any `.env` file with real values.
5. **Vercel.** Import the repo; it detects Next.js. Under Environment Variables, add the four `NEXT_PUBLIC_` names in `.env.example` with the values from Firebase > Project settings > Your apps > Web app.
6. **Payment check.** Firebase > Project settings > Service accounts > Generate new private key. In Vercel, add `FIREBASE_SERVICE_ACCOUNT` and paste the whole file as its value. This key opens all data, so never put it on GitHub or in a chat. Managers cannot enter payments until this is done.
7. **Deploy.** If you change a variable later, redeploy.
8. **Firebase domain.** Authentication > Settings > Authorized domains: add your Vercel address.
9. **First use.** Sign in as owner. Under More, add items in Roasting rates, then register staff. If you see "Sample staff", step 5 is missing.
10. **App icon.** Open the site on the phone. Android Chrome: menu > Add to Home screen. iPhone Safari: Share > Add to Home Screen.

## Check once before real use

Sign in as a manager and confirm that you cannot see Home, Salary or Staff. Enter a payment of Rs. 1 and one that is far too large. The large one must become a request, not a payment.

## Who sees what

- Only Google accounts on the list in Settings get in. Owners can add or remove accounts, but not their own.
- `owner`: everything.
- `staff`: Attendance, Roasting, Payments (what was given, never the balance) and Alerts. The rules block salaries, rates, balances, warnings, phone numbers, address, Aadhaar, PAN and bank details.
- Signing out clears the copy kept on that device.

## Payments

- Limits are based on what the person has earned up to that day.
- Up to 80%: saved. From 80% to 100%: a manager must write a reason, and owners see it under Alerts until they mark it as checked. Above 100%: only a request, which an owner approves or rejects.
- The oldest unpaid month is filled first. Money taken on 5 January is cut from December until December is marked as paid.
- **Mark as paid** (owners, in Salary) records the final payment and closes the month. It needs every day marked. Closed months cannot be changed unless an owner opens the last one again.
- Extra money taken is cut from the next month.

## Attendance

- Phone, today: tap In, then Out. Computer or an earlier date: type 905, 530, A, P, H, O or C and press Enter.
- Late by the limit in Settings (2 hours) makes a half day for daily and salaried staff. Only an owner can allow a full day.
- Alerts: days not marked (from the next day), and missing out times or roasting work (from 8 PM). They show inside the app, not as phone notifications.
- Working less than the limit in Settings (2 hours) gives no pay for that day to daily wage and salaried staff. For salaried staff it counts as a full off. Only an owner can allow the pay.
- When something already written is changed, the old value, the person and the time are kept. Owners see it by tapping the day in the calendar.

## Pay rules

- Hourly: hours x rate. Lunch is not cut. Daily: full wage, half for a half day. No overtime.
- Salaried: agreed offs are paid on any day. Each one beyond them cuts salary / 30. A half day counts as half an off. Unused offs are not paid extra.
- Contract: kg x item rate; a person's own rate replaces the normal one. Wage and contract on one day: wage + contract at the person's share.

## Where things are

`lib/pay.mjs` pay, `lib/ledger.mjs` balances, limits and closing, `lib/rules.mjs` late rule and limits, `lib/alerts.mjs` reminders, `lib/server/payment.mjs` the server check, `lib/store.js` Firebase, `components/` screens. `npm test` checks the rules. On your computer: `npm install`, copy `.env.example` to `.env.local`, `npm run dev`.
