import { ApiError } from '../utils/ApiError.js';

// Parsed values go to req.valid: Express 5 makes req.query read-only, and
// controllers should never read unchecked input.
export const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const [source, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new ApiError(400, errors[0].message, errors);
    }
    req.valid[source] = result.data;
  }
  next();
};
