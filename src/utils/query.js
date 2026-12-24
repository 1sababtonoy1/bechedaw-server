export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Runs one pipeline and returns a page of results with the total count.
export async function paginate(collection, { match, sort, page, limit, stages = [] }) {
  const [result] = await collection
    .aggregate([
      { $match: match },
      {
        $facet: {
          items: [
            { $sort: { ...sort, _id: -1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            ...stages,
          ],
          count: [{ $count: 'total' }],
        },
      },
    ])
    .toArray();

  const total = result.count[0]?.total ?? 0;
  return {
    items: result.items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
