import { collections, withTransaction } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { paginate } from '../../utils/query.js';
import { createNotification } from '../notifications/notification.service.js';

// The document itself only leaves the database through getDocument().
const withoutDocument = { 'nidOrDocument.data': 0 };

export async function apply(user, details, document) {
  if (user.role === 'admin') throw new ApiError(403, 'Admin accounts cannot sell');
  if (user.role === 'seller' && user.sellerStatus === 'approved') {
    throw new ApiError(409, 'You are already an approved seller');
  }

  const application = {
    userId: user._id,
    ...details,
    nidOrDocument: document,
    status: 'pending',
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };

  return withTransaction(async (session) => {
    // The unique partial index is the real guard against double submission.
    const open = await collections.sellerApplications.findOne(
      { userId: user._id, status: 'pending' },
      { session, projection: { _id: 1 } },
    );
    if (open) throw new ApiError(409, 'You already have an application under review');

    const { insertedId } = await collections.sellerApplications.insertOne(
      { ...application },
      { session },
    );
    // People who registered to sell go back to pending when they apply again.
    await collections.users.updateOne(
      { _id: user._id, role: 'seller' },
      { $set: { sellerStatus: 'pending', updatedAt: new Date() } },
      { session },
    );

    const { nidOrDocument, ...rest } = application;
    return { _id: insertedId, ...rest };
  });
}

export function getLatest(userId) {
  return collections.sellerApplications.findOne(
    { userId },
    { sort: { createdAt: -1 }, projection: { nidOrDocument: 0, reviewedBy: 0 } },
  );
}

export function list({ status, user, page, limit }) {
  return paginate(collections.sellerApplications, {
    match: { ...(status && { status }), ...(user && { userId: user }) },
    sort: { createdAt: -1 },
    page,
    limit,
    stages: [
      { $project: withoutDocument },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          pipeline: [{ $project: { name: 1, email: 1, profileImage: 1, role: 1 } }],
          as: 'applicant',
        },
      },
      { $set: { applicant: { $first: '$applicant' } } },
    ],
  });
}

export async function getDocument(applicationId) {
  const application = await collections.sellerApplications.findOne(
    { _id: applicationId },
    { projection: { nidOrDocument: 1 } },
  );
  if (!application) throw new ApiError(404, 'Application not found');
  const { data, contentType } = application.nidOrDocument;
  return { data: Buffer.from(data.buffer), contentType };
}

// Settles the application, the account and the notification together.
function review(applicationId, adminId, decision) {
  return withTransaction(async (session) => {
    const now = new Date();
    const application = await collections.sellerApplications.findOneAndUpdate(
      { _id: applicationId, status: 'pending' },
      { $set: { ...decision.application, reviewedBy: adminId, reviewedAt: now } },
      { session, returnDocument: 'after', projection: withoutDocument },
    );
    if (!application) {
      throw new ApiError(409, 'This application does not exist or was already reviewed');
    }

    await decision.updateUser(application, now, session);
    await createNotification({ userId: application.userId, ...decision.notification }, session);
    return application;
  });
}

export function approve(applicationId, adminId) {
  return review(applicationId, adminId, {
    application: { status: 'approved' },
    updateUser: ({ userId, businessName, businessDescription }, now, session) =>
      collections.users.updateOne(
        { _id: userId },
        {
          $set: {
            role: 'seller',
            sellerStatus: 'approved',
            businessName,
            businessDescription,
            updatedAt: now,
          },
        },
        { session },
      ),
    notification: {
      type: 'seller-approved',
      title: 'Seller application approved',
      message: 'You can now create listings on Bechedaw.',
      link: '/dashboard/seller',
    },
  });
}

export function reject(applicationId, adminId, reason) {
  return review(applicationId, adminId, {
    application: { status: 'rejected', rejectionReason: reason },
    // Buyers who applied stay buyers; only sign-ups with the seller role change.
    updateUser: ({ userId }, now, session) =>
      collections.users.updateOne(
        { _id: userId, role: 'seller' },
        { $set: { sellerStatus: 'rejected', updatedAt: now } },
        { session },
      ),
    notification: {
      type: 'seller-rejected',
      title: 'Seller application not approved',
      message: `Reason: ${reason}`,
      link: '/become-seller',
    },
  });
}
