# ActingDrivers4U: test and launch checklist

Do the stages in order. Do not go to the next stage until every box in this one works.
Nothing in this app has been run in a real browser or against a real Supabase yet, so expect to fix some things in Stages 1 to 3. Send me the exact error text and I will fix it.

## Stage 0: tools on your computer
- [ ] Node 22 or newer (`node -v`)
- [ ] Git (optional) and a code editor
- [ ] Unzip `actingdrivers4u-app.zip` into a folder

## Stage 1: run it on your computer (no database yet)
- [ ] `npm install` finishes without errors
- [ ] `npm test` shows 94 tests, 0 failed
- [ ] `npm run typecheck` shows no errors
- [ ] Copy `.env.example` to `.env.local`. Set `SESSION_SECRET` to any 32+ random characters
- [ ] `npm run build` finishes (this is the real check that all screens compile)
- [ ] `npm run dev`, open http://localhost:3000
- [ ] Home, Package, Calculator, Terms pages open. Price breakup modal opens
- [ ] English and Tamil switch works. Text changes
- [ ] Book form: pick Hourly, 4 hours, price matches the calculator
- [ ] Prices: Hourly 4h = 4 x 150. Day = 1,200 per day. Hill = 1,500 per day. Night charge only 10 PM to 6 AM
- [ ] Phone-size view (browser dev tools, 390 px wide): nothing overlaps, header fits

Without Supabase, booking and login will not save. That is expected.

## Stage 2: Supabase TEST project
Use a separate project for testing. Make the real one later.
- [ ] Create project at supabase.com. Region: Mumbai (ap-south-1) if offered
- [ ] SQL editor: paste all of `supabase/schema.sql`, Run. No red errors
- [ ] Run it a second time. It must also finish without errors
- [ ] Table editor shows: bookings, drivers, admins, settings, notifications, push_tokens, driver_notes and others. `admins` has 8015559213 as super
- [ ] Storage has a **private** bucket `driver-docs`
- [ ] In `.env.local` set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (Settings > API), `SUPER_ADMIN_MOBILES=8015559213`, `OTP_MODE=fixed`, `FIXED_OTP=123456`
- [ ] Never put the service role key in any file that goes to GitHub, and never in the Android app

## Stage 3: walk the whole flow on your computer (fixed OTP 123456)
Use a phone-size browser window. Tick each one.

Customer
- [ ] Login with a test mobile (9000000001) and OTP 123456, enter name
- [ ] Make a booking. It shows the booking page with a reference like ADxxxxxx
- [ ] Booking appears in Bookings tab
- [ ] Cancel with a reason works, shows the fee rule
- [ ] Book again (needed for later steps)

Driver
- [ ] Login with another mobile (9000000002), choose "driver" and register: photos, licence, gender Man/Woman
- [ ] Status shows "waiting for approval"
- [ ] Register one more driver as a woman (9000000003)

Admin (login with 8015559213)
- [ ] Lands on the admin dashboard, numbers show
- [ ] Drivers tab: open the pending driver, view documents, Approve
- [ ] Ask one driver to update details with a message. Driver sees the message and can resubmit
- [ ] Bookings tab: open the booking. Only approved drivers can be assigned
- [ ] Booking with "woman driver" preference accepts only the woman driver
- [ ] Assign a driver. WhatsApp buttons appear for customer and driver and open WhatsApp with the details
- [ ] Try to assign the same driver to an overlapping booking. It is blocked
- [ ] Cancel a booking with a reason and reassign
- [ ] Settings > Rates: change hourly rate, save. After about 1 minute the customer price changes
- [ ] Settings > Languages: add a language (off), switch it on and off
- [ ] Admins tab: add an admin by mobile. That mobile can log in and lands on the admin dashboard

Trip
- [ ] Driver dashboard shows the assigned trip. Start, pause, resume, finish
- [ ] Final bill matches the post-trip calculator for the same hours
- [ ] Driver marks payment (cash or UPI)
- [ ] Customer sees final bill and can rate the 5 aspects. Driver sees the rating

Notifications
- [ ] 🔔 bell shows a number after: new booking (admin), assign (customer and driver), trip start and finish (customer)
- [ ] Notifications page opens each booking when tapped. Number goes to 0 after opening

Security spot checks
- [ ] Open a booking link while logged out. It must not show (needs login or the secret link)
- [ ] Logged in as customer, open `/admin`. You must be sent away
- [ ] A pending driver cannot open the driver dashboard
- [ ] Logout, then press back. Private pages must not show

Slow or broken screens
- [ ] Open the browser network tab. No request takes more than about 2 seconds on localhost
- [ ] No red errors in the browser console on any page

## Stage 4: put it online (Vercel or Netlify)
- [ ] Push the code to a private GitHub repository. `.env.local` must NOT be in it (check `.gitignore`)
- [ ] Create the hosting project from the repo. Pick the region nearest Supabase (Mumbai)
- [ ] Add env vars in the hosting dashboard (same as `.env.local`)
- [ ] First deploy builds. If it fails, send me the full build log
- [ ] Repeat the Stage 3 walk on the live https URL, on a real phone
- [ ] `OTP_MODE=fixed` is for testing only. Anyone can log in as anyone, including the super admin. Do not share the URL, and do not let real drivers and customers use it in this mode

Costs (check the pricing pages again before paying): Vercel Hobby is not allowed for a commercial service, so Pro is $20 a month. Netlify Personal is $9 a month.

## Stage 5: real SMS OTP (needed before real users)
- [ ] Choose an SMS provider that supports India DLT (MSG91, Fast2SMS, Twilio and others)
- [ ] Register your business and an OTP template (DLT). This can take days, start early
- [ ] Fill in `sendSms()` in `src/lib/sms.ts` (send me the provider name and I will write it)
- [ ] Set `OTP_MODE=sms` and remove `FIXED_OTP`
- [ ] Test: OTP arrives in under 30 seconds, wrong OTP is refused, too many tries is blocked
- [ ] Admin login works only with real OTP now. Never set `ADMIN_ALLOW_FIXED_OTP=true` on the live site

## Stage 6: Android app
- [ ] Install Android Studio
- [ ] Set `CAP_SERVER_URL` to the live https URL
- [ ] `npx cap add android`, then `npm run cap:sync`, then `npm run cap:open`
- [ ] Run on a real phone. Login, booking, photo upload (driver registration), and the cookie login all work inside the app
- [ ] Push (optional): Firebase project, `google-services.json` in `android/app/`, `FCM_SERVICE_ACCOUNT` env on hosting, rebuild the app. Test on a real phone with the app closed
- [ ] Reminders: set `CRON_SECRET`, and use Vercel Pro cron or cron-job.org
- [ ] Play Store later: app icon, privacy policy page, data safety form (you store mobile numbers, names, driver documents)

## Stage 7: before real customers
- [ ] Use a new, separate Supabase project for production. Run `schema.sql` there. Do not reuse the test data
- [ ] Back up: Supabase Pro has daily backups. At least export now and then
- [ ] Ask a lawyer or CA about keeping driver licence photos and the last 4 digits of Aadhaar, and about the privacy policy and terms text
- [ ] Rates in Settings match what you really charge
- [ ] Your own phone and WhatsApp number in the app (82489 46539) is correct
- [ ] Run a pilot: 5 customers and 3 drivers you know, for 1 to 2 weeks, before advertising

## What I cannot promise
Nobody can promise "100% bug free". What this checklist does is find the bugs before customers do. Tests cover the price logic and rules (94 pass), and the database script ran on a real Postgres. Screens, Supabase requests, uploads, the Android app, SMS and push have not been run on real systems yet. Send me every error message with the page and what you clicked, and I will fix them.
