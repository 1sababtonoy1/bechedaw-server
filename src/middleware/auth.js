import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { collections } from '../config/db.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

// BetterAuth signs tokens in the frontend app and publishes its public keys.
const jwks = createRemoteJWKSet(new URL('/api/auth/jwks', env.clientUrl));

async function verifyToken(token) {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      algorithms: ['EdDSA'],
    });
    return payload;
  } catch (error) {
    // Failing to fetch the keys says nothing about the token itself.
    const keysUnavailable =
      !(error instanceof errors.JOSEError) ||
      error.code === 'ERR_JWKS_TIMEOUT' ||
      error.code === 'ERR_JOSE_GENERIC';
    if (keysUnavailable) {
      console.error('JWKS unavailable:', error.message);
      throw new ApiError(503, 'Sign-in checks are unavailable. Please try again shortly.');
    }
    throw new ApiError(401, 'Your session has expired. Please log in again.');
  }
}

// The token only proves identity. Role, seller status and ban state come from
// the database on every request, so an admin's decision applies immediately.
export async function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Please log in to continue');

  const { sub } = await verifyToken(token);
  const user = ObjectId.isValid(sub)
    ? await collections.users.findOne({ _id: new ObjectId(sub) })
    : null;

  if (!user) throw new ApiError(401, 'This account no longer exists');
  if (user.isBanned) throw new ApiError(403, 'This account has been banned');

  req.user = user;
  next();
}

export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, 'You do not have permission to do this');
    }
    next();
  };

// Seller-only APIs. Pending and rejected sellers stop here.
export function requireApprovedSeller(req, res, next) {
  if (req.user.role !== 'seller') throw new ApiError(403, 'Only sellers can do this');
  if (req.user.sellerStatus !== 'approved') {
    throw new ApiError(403, 'Your seller account is not approved yet');
  }
  next();
}

// Use after requireApprovedSeller on anything that puts items on sale.
// Suspended sellers can still fulfil orders that are already paid.
export function requireNotSuspended(req, res, next) {
  if (req.user.isSuspended) throw new ApiError(403, 'Your selling access is suspended');
  next();
}

// Loads a document into req.resource only if it belongs to the current user.
// Someone else's document gets the same 404 as a missing one.
export const requireOwner = (collection, ownerField, label) => async (req, res, next) => {
  const resource = await collection.findOne({
    _id: req.valid.params.id,
    [ownerField]: req.user._id,
  });
  if (!resource) throw new ApiError(404, `${label} not found`);
  req.resource = resource;
  next();
};
