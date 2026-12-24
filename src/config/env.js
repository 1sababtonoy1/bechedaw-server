import { config } from 'dotenv';

config({ quiet: true });

const isProduction = process.env.NODE_ENV === 'production';

const required = ['DB_USER', 'DB_PASSWORD'];
if (isProduction) required.push('CLIENT_URL');

const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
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
  // Must match the jwt plugin settings in the client's lib/auth.ts.
  jwtIssuer: 'bechedaw-web',
  jwtAudience: 'bechedaw-api',
};
