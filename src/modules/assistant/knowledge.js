import {
  CONDITIONS,
  MAX_PRICE,
  MIN_PRICE,
  REFUND_WINDOW_DAYS,
} from '../../config/constants.js';

// Public facts the assistant may use. Keep this in step with the real rules.
export const knowledge = `
Bechedaw.com is a marketplace for pre-owned goods in Bangladesh. Prices are in Bangladeshi taka (৳, BDT).

Buying: open a listing, choose Buy Now, enter shipping details, and pay by card on Stripe's secure page. Payment is online only. Each item is one of a kind; it is held for one buyer for about 30 minutes during payment. The seller ships it, then the buyer marks it as delivered.
Selling: register with "I want to sell" or apply on the Become a Seller page with a business name, a description and an NID or document. An admin reviews the application. Approved sellers create listings, and an admin approves each listing before it is public. Prices can be from ৳${MIN_PRICE} to ৳${MAX_PRICE.toLocaleString('en-US')}.
Conditions (${CONDITIONS.join(', ')}): new means never used; like-new means used very little with no visible wear; used means normal signs of use; refurbished means repaired or restored to working order.
Refunds: ask from the order page before delivery or within ${REFUND_WINDOW_DAYS} days after it. An admin decides, and approved refunds go back to the card. Unpaid orders can be cancelled any time.
Reviews: only the buyer of a delivered order can review, once per order. Ratings form the seller's score.
Safety: sellers are verified and listings are moderated. Never pay outside Bechedaw. Read the condition, description and seller rating before buying.
Help: use the Contact page for problems with an account or an order.
`.trim();
