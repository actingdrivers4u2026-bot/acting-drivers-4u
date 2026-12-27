# ActingDrivers4U app (Next.js + Capacitor)

Hire a driver for your own car. Customer booking app: Hourly, Multi-day and Hill station packages,
women-driver option, Tamil/English, live price, WhatsApp confirmation, and a bill calculator for after the trip.

> **Status:** the pricing engine, translations, time rules and booking validation are covered by unit tests
> (`npm test`). The React/Next screens and the Android wrapper were written without being able to run
> `npm install` or `next build`, so they have not been compiled or opened in a browser yet.
> First run: `npm install && npm run typecheck && npm test && npm run dev`, and fix anything that shows up.

## Run

```bash
npm install
cp .env.example .env.local     # optional, see Supabase
npm run dev                    # http://localhost:3000
npm test                       # pricing, i18n, booking tests (Node 22+)
npm run typecheck
```

Without Supabase the app works from `src/data/*.json`. Bookings are not stored on a server, but the WhatsApp
message still goes to 8248946539 and the customer sees them under "Bookings" (saved on the phone).

## Where things are

| What | Where |
| --- | --- |
| Rates, slabs, night charge, lead time, phone | `src/data/pricing.json` |
| Texts (English, Tamil) | `src/data/i18n/en.json`, `ta.json` |
| Pickup/drop suggestions | `src/data/locations.json` |
| Price rules (pure TypeScript, tested) | `src/lib/pricing/engine.ts` |
| Server-side validation and price check | `src/lib/booking.ts` |
| API | `src/app/api/{config,quote,bookings}` |
| Screens | `src/app/(app)/*`, `src/components/*` |

The server always recomputes the price from the rates; a price sent by the phone is ignored.

## Supabase (optional, for stored bookings and editable rates)

1. Create a project, open the SQL editor, run `supabase/schema.sql`.
2. `npm run seed:sql`, then run the generated `supabase/seed.sql`. After that you can edit rates and texts in the
   `settings` table (changes show up within about a minute).
3. Put `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (and in your host's environment settings).
   The service-role key is server-only. Never put it in client code or commit it.

Tables have row-level security on with no policies, so the public key cannot read customer data.

## Deploy

Push to GitHub and import into Vercel (or any Node host). Add the two environment variables. The deployed
https URL is what the Android app loads.

## Android app (Capacitor)

The app is a thin shell that loads your deployed site, so web updates reach users without a Play Store update.

```bash
export CAP_SERVER_URL=https://your-site.example.com
npx cap add android            # once
npm run cap:sync
npm run cap:open               # opens Android Studio; build the APK / AAB there
```

Before the Play Store: set the app icon and splash in Android Studio, use your own signing key, and note that
Google may reject apps that only wrap a website. Add native value such as push notifications or call/WhatsApp
intents if that happens.

## Login (mobile OTP)

Customers log in with their mobile number and an OTP, and must be logged in to book. A new number becomes an
account automatically. Their booking history is listed under Bookings. A login is a signed cookie
(`SESSION_SECRET`), so set that to a long random string in production.

- **Now (testing):** `OTP_MODE=fixed` gives everyone the same OTP (`FIXED_OTP`, default 123456).
  **Do not give real users the link while this is on**: anyone can log in as any number and see that person's
  bookings and driver details. If `OTP_MODE` is unset, the live site refuses OTP login rather than run with a known code.
- **When the SMS provider is ready:** fill in `sendSms()` in `src/lib/sms.ts` (one function), set `OTP_MODE=sms`.
  Codes are random, stored hashed, valid 5 minutes, 5 wrong tries max; sending is rate limited per number and IP.
  You will need Supabase on (the `users` and `otps` tables are in `supabase/schema.sql`) and a DLT-approved SMS template.
- The rate limiter is in memory (one server). Before real traffic, put it in a shared store such as Upstash Redis
  and add a captcha (Cloudflare Turnstile) in front of "Send OTP".

## Driver trips, bill and ratings

- An approved driver opens **Profile > Driver dashboard**, sees assigned trips, and on the trip screen taps
  **Start**, **Pause**, **Resume**, **Finish**. Start is allowed from `trip.startEarlyHours` (default 1 hour) before the
  booked time. All times come from the server clock, not the phone.
- **Finish** calculates the final bill. Hourly trips are billed on trip time with paused time left out
  (set `trip.billPaused: true` in `src/data/pricing.json` to charge paused time too). Multi-day and hill trips are billed per
  calendar day and ignore pauses. The driver can enter the real bus fare (single trips) and extra hours (multi-day).
- The customer sees the live timer, then the final bill and the amount to pay the driver directly (cash or UPI).
  The driver taps "Cash received" or "UPI received". The app does not take payments.
- After the trip the customer rates 5 things (safe driving, punctuality, behaviour, care of the car, overall) and may add a
  comment. Drivers see their averages and recent anonymous comments. Customers see the assigned driver's average rating and trips completed.
- Every start/pause/resume/finish is also written to `trip_events` for disputes. To hide an abusive comment,
  set `hidden = true` on that row in `ratings`.
- **Risk to know:** the bill depends on the driver pressing the buttons. The customer sees the timer and bill live and can call
  you if it looks wrong. Check `trip_events` when there is a dispute.
- Re-run the new parts of `supabase/schema.sql` (they are safe to run again).

## Later phases

Google Places autocomplete (needs a domain and API key), driver assignment and admin page, WhatsApp Business API
automation, phone OTP, online payment, cancellation flow.

## Admin

Log in normally with an admin mobile number. **Profile -> Admin panel** appears (only for admins).

- **Dashboard**: trips today, running now (with driving time, refreshed every 30 s), bookings waiting for a driver, drivers to verify, active drivers, user count, 30-day trips and billed amount.
- **Bookings**: list, search, open. Assign or change a driver, cancel with a reason (quick reasons: no driver available, customer asked to cancel).
- **Assign rules**: only approved drivers are offered. A driver on a running trip, or with another booking at an overlapping time (trip length plus 1 hour travel buffer), cannot be assigned. The server checks again when you press Assign.
- **Nearest driver**: the driver list is ordered by who fits and who is closest. Today closeness comes from pincode, city and district (the driver's address against the booking's pickup text). When a maps service is added later, store the pickup point in `bookings.pickup_lat/pickup_lng` and the driver's home point in `drivers.base_lat/base_lng`; the list then shows "12 km away" and sorts by real distance, with no other change. A booking for a woman driver can only be given to a woman driver.
- **Drivers**: Pending, Needs update, Approved, Suspended, Rejected. Review details and documents (viewing is logged). Approve, reject, suspend, or **Ask to update details**. You can also send a plain feedback message at any time. The driver sees messages in the app and, when asked to update, can correct details and photos and send them for review again.
- Suspending a driver moves not-yet-started trips back to New.

**Roles and login.** Everyone uses the same mobile number and OTP login. After login: admins go to the admin dashboard, approved drivers to the driver dashboard, customers to Home. (A page a person asked for, like a booking link, still opens first.)

- **Super admin**: everything, and the only one who can add or remove admins (Admins tab). Your number 8015559213 is created by `schema.sql` and also listed in `SUPER_ADMIN_MOBILES`, so you cannot be locked out.
- **Admin**: all districts, cannot manage admins. **Area admin**: only the districts you choose.
- **Settings (super admin)**: **Rates** (every price and rule: hourly slabs, day and hill packages, night charge, return fare, free-cancel time and fee, bill rounding), **Texts and languages** (edit any English or Tamil text; prices inside texts fill in from Rates automatically), **Districts**. All prices in the app come from here. Changes reach customers within about a minute. Bookings already made keep their price. Every change is logged.
- **Languages (Settings -> Languages)**: add a language (code like `hi`, name in its own letters), switch any language on or off. English is the base and always on; texts not yet translated show in English. Add a new language switched off, translate in **Texts** (one by one, or paste a whole JSON translation with "Import"), then switch it on. Customers get a language button in the app header (it cycles through the languages that are on).
- To add someone: Admins tab, enter their mobile number and name, choose a role. They log in with their own OTP.

Re-run `supabase/schema.sql` (adds `driver_notes`, the new roles and your super admin row). In production the admin area refuses to work while `OTP_MODE=fixed`; `ADMIN_ALLOW_FIXED_OTP=true` is for private testing only.

## Speed notes

- Pages carry only English text. Another language is fetched from `/api/lang/<code>` when a person picks it, then kept on the phone (and refreshed quietly), so adding languages does not slow pages.
- Drivers upload a 256 px thumbnail with their photo; customers see the thumbnail, admins see the full photo. Run the latest `schema.sql` (adds `drivers.thumb_path`). Drivers registered earlier keep working with the full photo.
- Pages that refresh by themselves (booking, trip, dashboard) stop while the app is in the background.
- Put Supabase and Vercel in the same region (for India, Mumbai or Singapore).

## Notifications

Two things work together:

1. **Bell inside the app** (always works). Every notification is saved in the `notifications` table and shown on the bell page. Logged-in users see the number of unread ones on the header bell.
2. **Push to the phone** (Android app, needs Firebase). The same notification is also sent as a phone notification, so people see it even when the app is closed. Tapping it opens the booking or trip.

Who gets what (texts are in English or Tamil, by the customer's booking language, or the driver's languages):

| Event | Who is told |
| --- | --- |
| New booking | admins (area admins only for their districts) |
| Driver assigned / changed | customer, the new driver, and the driver who was removed |
| Booking cancelled (by customer or admin) | admins (customer cancel), customer (admin cancel), assigned driver |
| Trip started | customer |
| Trip finished (with final bill, asks for a rating) | customer |
| Trip starts in about 2 hours | customer and driver (needs the scheduler, see below) |
| Driver registered or sent an update | admins |
| Driver approved / asked to update / rejected / suspended | that driver |

Admin booking page also has two **WhatsApp buttons** after a driver is assigned: "Send to customer" and "Send to driver". WhatsApp opens with the full details ready (English or Tamil), and the admin presses Send. This needs no extra setup.

### Set up push (one time)

1. Run the latest `supabase/schema.sql` (adds `notifications`, `push_tokens`, `bookings.reminded_at`).
2. Firebase console: create a project, add an **Android app** with package name `in.actingdrivers4u.app`, download `google-services.json` and put it in `android/app/`.
3. Firebase > Project settings > Service accounts > **Generate new private key**. Put the JSON in the env var `FCM_SERVICE_ACCOUNT` (one line, or base64) on your hosting. Never commit it.
4. `npm install`, then `npm run cap:sync`. Build the Android app again (the push plugin is native, so an old APK will not receive pushes).
5. On Android 13 and later the phone asks permission the first time a person logs in. If they say no, only the bell works for them.

### Trip reminders

`vercel.json` calls `/api/cron/reminders` every 15 minutes. Set `CRON_SECRET` to any long random text. On Vercel Hobby, cron can run only once a day, so use Pro (or any scheduler such as cron-job.org that calls the URL with the header `Authorization: Bearer <CRON_SECRET>`).

### Notes

- Pushes go only to phones that logged in on the Android app. A normal browser gets the bell only (browser web push is not built).
- Logging out removes that phone from the person's push list. If one phone is used by two people, the latest login gets the notifications.
- A failed push never blocks a booking. Dead phone tokens are deleted automatically when Google reports them invalid.
- iOS needs an Apple developer account and APNs key in Firebase; not set up.

## Business details (one place)

Super admin: Settings > **Business**. Change the mobile/WhatsApp number, the support email and the logo once, and the whole app follows (header call button, WhatsApp links, login help line, profile, booking page, driver registration page, and the logo on every screen). Customers see it within about a minute.

- Logo: PNG, JPG or WebP. It is shrunk to 256 px in the browser. SVG is not accepted (it can carry scripts). "Go back to the built-in logo" removes it.
- Not changed from here: the phone home-screen icon and the Play Store icon belong to the Android app file, so changing them needs a new build (`public/icon.svg` and `android/app/src/main/res`).
- Not changed from here: the name "ActingDrivers4U" and the tagline. The tagline is a text, so edit it in Settings > Texts (key `tag`).
