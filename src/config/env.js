import { config } from 'dotenv';

config({ quiet: true });

const isProduction = process.env.NODE_ENV === 'production';

const required = ['DB_USER', 'DB_PASSWORD', 'STRIPE_SECRET_KEY'];
if (isProduction) required.push('CLIENT_URL');

const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}

// This project must never take real money.
if (/^[a-z]+_live_/.test(process.env.STRIPE_SECRET_KEY)) {
  throw new Error('STRIPE_SECRET_KEY is a live key. Use a test key.');
}

// CLIENT_URL may hold several comma-separated origins. The first one is the
// primary frontend: it serves the JWKS and receives payment redirects.
const clientOrigins = (process.env.CLIENT_URL || 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const env = {
  isProduction,
  // 5000 is taken by AirPlay Receiver on macOS.
  port: Number(process.env.PORT) || 5001,
  dbUser: process.env.DB_USER,
  dbPassword: process.env.DB_PASSWORD,
  dbHost: process.env.DB_HOST || 'cluster0.pbjsdhn.mongodb.net',
  dbName: process.env.DB_NAME || 'bechedawdb',
  clientOrigins,
  clientUrl: clientOrigins[0],
  // Stripe returns buyers to this address after payment.
  apiUrl:
    process.env.API_URL?.replace(/\/+$/, '') ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : `http://localhost:${Number(process.env.PORT) || 5001}`),
  stripeSecretKey: process.env.STRIPE_SECRET_KEY,
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  imgbbApiKey: process.env.IMGBB_API_KEY || process.env.NEXT_PUBLIC_IMGBB_API_KEY,
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL,
  // Answers when the main model is overloaded.
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite',
  assistantRequiresLogin: process.env.CHATBOT_REQUIRE_AUTH === 'true',
  // Must match the jwt plugin settings in the client's lib/auth.ts.
  jwtIssuer: 'bechedaw-web',
  jwtAudience: 'bechedaw-api',
};
