# Deploying Bechedaw to Vercel

Two Vercel projects: one for the client, one for this API. Each project needs the other's address, so expect to redeploy once.

## Before you start

1. **MongoDB Atlas:** under Network Access, allow `0.0.0.0/0`. Vercel has no fixed addresses. Use a strong database password.
2. **Stripe:** the sandbox used in development is unclaimed. Claim it in Stripe, or create your own account and use its **test** keys. The API refuses to start with a live key.
3. **Secrets:** use a new `BETTER_AUTH_SECRET` for production: `openssl rand -base64 32`.

If production shares the database with development, an existing `jwks` record made with the old secret can no longer be read. After changing the secret, empty the `jwks` collection once. New keys are created by themselves.

## 1. API

Import `bechedaw-server`. Vercel recognises Express; no build command is needed.

| Variable | Value |
|---|---|
| `DB_USER`, `DB_PASSWORD` | Atlas database user |
| `CLIENT_URL` | address of the client, for example `https://bechedaw.vercel.app`; no trailing slash |
| `API_URL` | address of this API; Stripe sends buyers back to it |
| `STRIPE_SECRET_KEY` | test key |
| `IMGBB_API_KEY` | from https://api.imgbb.com/ |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | from Google AI Studio |
| `CHATBOT_REQUIRE_AUTH` | `true` keeps the assistant for logged-in users |

The first deployment needs a value for `CLIENT_URL`. Use the address you expect and correct it later.

## 2. Client

Import `bechedaw-client` as a Next.js project.

| Variable | Value |
|---|---|
| `BETTER_AUTH_URL` | address of the client; the same as `CLIENT_URL` above |
| `BETTER_AUTH_SECRET` | the new secret |
| `BETTER_AUTH_DB_URI` | MongoDB connection string |
| `NEXT_PUBLIC_API_URL` | address of the API; the build stops without it |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from Google Cloud |

Do not add the Stripe, Gemini or ImgBB keys here. The client does not use them.

`NEXT_PUBLIC_` values are fixed during the build. Redeploy after changing one.

## 3. Connect the parts

1. Set `CLIENT_URL` and `API_URL` in the API project to the real addresses and redeploy it.
2. In Google Cloud, add `https://YOUR-CLIENT/api/auth/callback/google` as an authorised redirect address.
3. Turn off Vercel's deployment protection for the client's production address. The API reads the login keys from `https://YOUR-CLIENT/api/auth/jwks`.
4. Run `npm run seed` on your computer with the production database settings, if it is a different database.

Optional: in Stripe, add a webhook to `https://YOUR-API/api/payments/webhook` for `checkout.session.completed` and `checkout.session.expired`, and set `STRIPE_WEBHOOK_SECRET`. Without it, payments are still confirmed when the buyer returns or opens their orders.

## 4. Check

- [ ] `https://YOUR-API/api/health` answers `ok`
- [ ] The home page shows listings
- [ ] All three demo accounts log in, and stay logged in after a refresh of their dashboard
- [ ] `/dashboard/admin` sends a buyer to the no-access page
- [ ] A purchase with card `4242 4242 4242 4242` ends on "Your order is confirmed"
- [ ] A photo upload works. Test with a real photo: ImgBB refuses the well-known 1-pixel sample images, even the one in its own docs, with a misleading "forbidden" message
- [ ] The assistant answers

## If something fails

| Symptom | Likely cause |
|---|---|
| "Bechedaw cannot be reached", or a CORS error in the console | `CLIENT_URL` differs from the address in the browser. No trailing slash, right domain |
| "Sign-in checks are unavailable" | the API cannot read `CLIENT_URL/api/auth/jwks`: wrong address or deployment protection |
| "Your session has expired" on every request | `BETTER_AUTH_SECRET` was changed: empty the `jwks` collection |
| After payment the browser opens `localhost` | `API_URL` or `CLIENT_URL` is missing |
| 500 or a timeout on every API route | Atlas network access or database password |

## Good to know

- How cookies work: login lives on the client's own domain, so there are no third-party cookies. The API receives a short-lived token in the `Authorization` header.
- Preview deployments have other addresses. To test one, add it to `CLIENT_URL` after a comma. Login tokens are still checked against the first address.
- The API counts request limits per instance, so they are approximate on Vercel. Login limits are counted in the database.
- The demo admin password is public. Anyone can ban accounts or read uploaded documents with it. Do not collect real identity documents while it is active. `npm run seed` resets the three demo accounts.
