import Stripe from 'stripe';
import { env } from '../../config/env.js';

export const stripe = new Stripe(env.stripeSecretKey, { maxNetworkRetries: 2, timeout: 20000 });

export const CURRENCY = 'bdt';
// Stripe counts in poisha.
export const toMinorUnits = (taka) => Math.round(taka * 100);

// Stripe sessions must stay open for at least 30 minutes.
export const CHECKOUT_MINUTES = 31;
