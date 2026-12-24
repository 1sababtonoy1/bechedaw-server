import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const MAX_BYTES = 1024 * 1024;

// The browser's declared type can be faked, so read the file signature.
const signatures = [
  { type: 'image/jpeg', matches: (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  { type: 'image/png', matches: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) },
  { type: 'application/pdf', matches: (b) => b.subarray(0, 5).toString('latin1') === '%PDF-' },
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
}).single('document');

export const uploadDocument = [
  upload,
  (req, res, next) => {
    if (!req.file) throw new ApiError(400, 'Upload your NID or a business document');
    const match = signatures.find(({ matches }) => matches(req.file.buffer));
    if (!match) throw new ApiError(400, 'The document must be a JPG, PNG or PDF file');
    req.document = { data: req.file.buffer, contentType: match.type, size: req.file.size };
    next();
  },
];
