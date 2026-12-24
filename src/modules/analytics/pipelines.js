const TIMEZONE = 'Asia/Dhaka';
const MONTHS = 12;

// Months are stored as the first day in UTC, so they can be compared and
// stepped through without time zone drift.
const monthOf = (field) => ({
  $let: {
    vars: { parts: { $dateToParts: { date: field, timezone: TIMEZONE } } },
    in: { $dateFromParts: { year: '$$parts.year', month: '$$parts.month', day: 1 } },
  },
});

function monthRange() {
  const [year, month] = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
  })
    .format(new Date())
    .split('-')
    .map(Number);
  return {
    start: new Date(Date.UTC(year, month - MONTHS, 1)),
    end: new Date(Date.UTC(year, month, 1)),
  };
}

// Groups documents by month for the last 12 months. Months without data are
// filled with zeros in the database, so charts get a complete series.
export function monthlyTrend({ match = {}, dateField = '$createdAt', totals }) {
  const { start, end } = monthRange();
  const zeros = Object.fromEntries(Object.keys(totals).map((key) => [key, { value: 0 }]));
  return [
    { $match: match },
    { $set: { month: monthOf(dateField) } },
    { $match: { month: { $gte: start, $lt: end } } },
    { $group: { _id: '$month', ...totals } },
    { $project: { _id: 0, month: '$_id', ...Object.fromEntries(Object.keys(totals).map((k) => [k, 1])) } },
    { $densify: { field: 'month', range: { step: 1, unit: 'month', bounds: [start, end] } } },
    { $fill: { sortBy: { month: 1 }, output: zeros } },
    { $set: { month: { $dateToString: { date: '$month', format: '%Y-%m' } } } },
    { $sort: { month: 1 } },
  ];
}

export const countIf = (condition) => ({ $sum: { $cond: [condition, 1, 0] } });
export const sumIf = (condition, field) => ({ $sum: { $cond: [condition, field, 0] } });
export const isPaid = { $eq: ['$paymentStatus', 'paid'] };

// Counts per listing status. "active" and "approved" (paused) stay separate.
export const listingTotals = {
  total: { $sum: 1 },
  active: countIf({ $eq: ['$status', 'active'] }),
  paused: countIf({ $eq: ['$status', 'approved'] }),
  pending: countIf({ $eq: ['$status', 'pending'] }),
  sold: countIf({ $eq: ['$status', 'sold'] }),
  rejected: countIf({ $eq: ['$status', 'rejected'] }),
};
