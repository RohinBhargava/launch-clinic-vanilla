# Launch Clinic (vanilla)

A small clinic web app that two clinics share: visits, patients, reminders,
price estimates, AI summaries, a front-desk assistant, a shop and medical
coding. Plain Node + TypeScript + Express + PostgreSQL on the back, React +
Vite on the front. No framework beyond those.

**Demo data only.** Every clinic, person, phone number and email address in it
is made up. It is not a real clinic, it holds no real patient data and nothing
in it is medical advice. Do not put real patient information in it.

## Run it

You need Docker, Node 24 and pnpm.

```bash
docker compose up -d     # PostgreSQL on port 55433
pnpm install
pnpm dev                 # API on http://localhost:5601, web on http://localhost:5602
```

`pnpm dev` creates the tables and loads the demo data the first time it starts.
Open http://localhost:5602 and sign in:

| Clinic | Email | Password |
| --- | --- | --- |
| Maple Street Clinic | `frontdesk@maple.example.com` | `demo1234` |
| Harbor Family Practice | `frontdesk@harbor.example.com` | `demo1234` |

Other commands:

| Command | What it does |
| --- | --- |
| `pnpm seed` | Wipes the database and loads the demo data again |
| `pnpm build` | Type-checks the server and builds the web app |
| `docker compose down -v` | Stops PostgreSQL and deletes its data |

## Settings

Everything works with no settings. To use the real services, copy
`.env.example` to `.env` and fill in the keys:

| Setting | Without it |
| --- | --- |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Text reminders are written to the server log |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL` | Email reminders are written to the server log |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | The summary is a canned one and the assistant only understands a few phrases (`find <name>`, `list visits`, `cancel visit <id>`) |
| `STRIPE_SECRET_KEY` | Checkout is simulated and nothing is charged |
| `JWT_SECRET` | A development default is used |

The reminder job runs a few seconds after the API starts and then every
`REMINDER_INTERVAL_MINUTES` (15 by default). It reminds every scheduled visit
that happens tomorrow and has not been reminded yet.

## Where things are

```
server/src/index.ts          Express app
server/src/schema.sql        All tables (run on every start)
server/src/auth.ts           Sign-in and the auth check
server/src/routes/           visits, patients, assistant, shop, coding
server/src/reminders.ts      Twilio + SendGrid reminders and the timer
server/src/pricing.ts        Price estimate
server/src/ai.ts             OpenAI client and the note summary
server/src/seed.ts           Demo data
web/src/                     React app
```

The procedure codes (`V-NEW`, `P-ECG`, …) and pairing rules in
`server/src/routes/coding.ts` are made-up samples, not CPT codes or real payer
rules. The diagnosis codes are a handful of real ICD-10-CM codes.

## The prompts this was built from

1. "Build a clinic app. Two clinics share it. Staff sign in with email and password and see their clinic's visits for today and what is coming up."
2. "Add a patients table. Store each patient's name, date of birth, phone and email."
3. "Let the front desk add a visit, cancel a visit, and add a short note to a visit."
4. "Text and email patients a reminder the day before their visit."
5. "Add a price estimate for a visit: by visit type and length, with a discount if the patient is insured."
6. "Add an AI summary of the visit note, in plain language for the patient."
7. "Add an assistant for the front desk that can look up patients and visits and cancel a visit."
8. "Add a shop: products, a cart, and checkout with Stripe."
9. "Add medical codes to a visit and check a claim before it is billed."
10. "Add demo data: two clinics, a front-desk login for each, a dozen made-up patients and visits."
