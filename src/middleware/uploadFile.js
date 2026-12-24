import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const MB = 1024 * 1024;

// The browser's declared type can be faked, so read the file signature.
const signatures = {
  'image/jpeg': (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/png': (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/webp': (b) =>
    b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
};

// Puts { data, contentType, size } on req.upload.
const uploadFile = ({ field, maxBytes, types, missing, wrongType }) => [
  multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1 } }).single(field),
  (req, res, next) => {
    if (!req.file) throw new ApiError(400, missing);
    const contentType = types.find((type) => signatures[type](req.file.buffer));
    if (!contentType) throw new ApiError(400, wrongType);
    req.upload = { data: req.file.buffer, contentType, size: req.file.size };
    next();
  },
];

export const uploadDocument = uploadFile({
  field: 'document',
  maxBytes: MB,
  types: ['image/jpeg', 'image/png', 'application/pdf'],
  missing: 'Upload your NID or a business document',
  wrongType: 'The document must be a JPG, PNG or PDF file',
});

// Vercel refuses request bodies above 4.5 MB.
export const uploadImage = uploadFile({
  field: 'image',
  maxBytes: 4 * MB,
  types: ['image/jpeg', 'image/png', 'image/webp'],
  missing: 'Choose an image to upload',
  wrongType: 'The image must be a JPG, PNG or WebP file',
});
