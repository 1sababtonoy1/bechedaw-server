import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const DUPLICATE_KEY = 11000;

export const notFound = (req, res, next) =>
  next(new ApiError(404, `No route matches ${req.method} ${req.path}`));

function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (error instanceof multer.MulterError) {
    return error.code === 'LIMIT_FILE_SIZE'
      ? new ApiError(413, 'The file is too large')
      : new ApiError(400, 'The file could not be uploaded');
  }
  if (error.code === DUPLICATE_KEY) return new ApiError(409, 'This record already exists');
  if (error.type === 'entity.parse.failed') {
    return new ApiError(400, 'The request body is not valid JSON');
  }
  // An address with broken percent-encoding.
  if (error instanceof URIError) return new ApiError(400, 'The address is not valid');
  if (error.type === 'entity.too.large') return new ApiError(413, 'The request is too large');
  return null;
}

// Express recognises error handlers by their four parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  const known = toApiError(error);
  if (!known) console.error(`${req.method} ${req.path}`, error);

  res.status(known?.status ?? 500).json({
    success: false,
    message: known?.message ?? 'Something went wrong on our side. Please try again.',
    ...(known?.errors && { errors: known.errors }),
  });
}
