# Bechedaw.com API

Express API of [Bechedaw.com](https://github.com/1sababtonoy1/bechedaw-client), a community marketplace for pre-owned goods in Bangladesh.

- **Live site:** _add after deployment_
- **Live API:** _add after deployment_
- **Client repository:** https://github.com/1sababtonoy1/bechedaw-client

## Purpose

Buying and selling through chat groups means unknown sellers, no search and risky payments. This API adds what is missing: approved sellers, reviewed listings, verified payments, reviews from real orders, and an assistant that recommends only items that are really on sale.

## Key features

- **Authentication:** verifies BetterAuth JWTs against the client's public keys. Role, approval and ban state come from the database on every request.
- **Access control:** admin, seller and buyer rules, ownership checks, and no seller API for pending sellers.
- **Seller applications:** with private identity documents that only admins can open.
- **Listings:** moderation, search, filters, sorting and pagination in MongoDB, pause, soft delete, wishlist with price-drop notifications.
- **Orders and payments:** Stripe Checkout in test mode. The amount comes from the database, Stripe is asked to confirm each payment, and unique indexes prevent double sales and double payments.
- **Refunds:** requested by the buyer, decided by an admin, returned through Stripe.
- **Reviews:** one per delivered order.
- **Analytics:** aggregation pipelines for all three dashboards.
- **Bechedaw Assistant:** Google Gemini, answers in English and Bangla, cards built from database records.

## Structure

```
index.js              starts the server locally
src/app.js            the Express app; Vercel serves its default export
src/config            environment, database, collections, validators, indexes
src/middleware        authentication, validation, uploads, rate limits, errors
src/modules/<name>    routes, controller, service, queries, validation
scripts               seed and checks
```

Collections: `users`, `categories`, `listings`, `orders`, `payments`, `reviews`, `notifications`, `sellerApplications`. BetterAuth adds `account`, `session`, `verification`, `jwks` and `rateLimit`.

## Run it locally

Needs Node.js 22.24 or newer and a MongoDB Atlas cluster.

```bash
npm install
cp .env.example .env
npm run seed
npm run dev
```

The API runs on http://localhost:5001. The client must run too, because it signs the login tokens.

| Script | What it does |
|---|---|
| `npm run dev` | starts the API and restarts it after changes |
| `npm run seed` | creates collections, indexes, demo accounts, categories and listings; safe to run again |
| `npm run db:setup` | creates collections and indexes only |
| `npm run verify:access` | checks login, roles, applications and bans |
| `npm run verify:marketplace` | checks listings, orders, refunds, reviews and analytics |
| `npm run verify:assistant` | checks the assistant's answers; calls Gemini |
| `npm run verify:payment` | checks real Stripe test payments; someone pays two test checkouts |

Run the checks one at a time, with both apps running in development mode. They remove the records they create.

## Demo accounts

Created by `npm run seed`. They exist for demonstration only.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@bechedaw.example` | `Admin@Demo1` |
| Seller | `seller@bechedaw.example` | `Seller@Demo1` |
| Buyer | `buyer@bechedaw.example` | `Buyer@Demo1` |

Test card for payments: `4242 4242 4242 4242`, any future date, any CVC. Listings, orders and reviews from the seed are invented.

## Environment variables

[`.env.example`](.env.example) lists all of them with explanations. `DB_USER`, `DB_PASSWORD`, `STRIPE_SECRET_KEY`, and in production `CLIENT_URL`, are required.

## API

Every route starts with `/api`. Answers look like `{ success, message, data, meta }`; errors like `{ success: false, message, errors }`.

| Area | Access | Routes |
|---|---|---|
| Listings | public | `GET /listings`, `/listings/featured`, `/listings/:id`; `POST /listings/:id/views` |
| Categories | public | `GET /categories`, `/categories/:id` |
| Reviews | public | `GET /reviews/testimonials`, `/reviews/seller/:id` |
| Account | logged in | `GET, PATCH /users/me`; `GET /notifications`, `/payments`, `/reviews/me`; `POST /uploads/image`, `/assistant/chat` |
| Buying | buyer, seller | `/wishlist`, `/analytics`, `/seller-applications`; `POST /orders/checkout`; `/orders/:id` with `cancel`, `deliver`, `refund-request`, `review` |
| Selling | approved seller | `/seller/listings`, `/seller/orders`, `/seller/payments`, `/seller/analytics` |
| Admin | admin | `/admin/users`, `/admin/sellers`, `/admin/seller-applications`, `/admin/listings`, `/admin/categories`, `/admin/orders`, `/admin/transactions`, `/admin/reviews`, `/admin/analytics` |
| Stripe | Stripe | `GET /payments/callback`; `POST /payments/webhook` |

## Packages

`express`, `mongodb`, `jose`, `stripe`, `@google/genai`, `zod`, `multer`, `helmet`, `cors`, `express-rate-limit`, `dotenv`

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md).
