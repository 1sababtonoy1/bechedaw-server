import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { uploadLimiter } from '../../middleware/rateLimit.js';
import { uploadImage } from '../../middleware/uploadFile.js';
import { ApiError } from '../../utils/ApiError.js';

const unavailable = () => new ApiError(502, 'Image upload is unavailable. Please try again later.');

const INVALID_KEY = 100;

// https://api.imgbb.com/: POST with the key in the address and the image as
// multipart form data.
async function sendToImgbb({ data, contentType }) {
  if (!env.imgbbApiKey) throw unavailable();

  const form = new FormData();
  const extension = contentType.split('/')[1];
  form.set('image', new Blob([data], { type: contentType }), `photo.${extension}`);
  const response = await fetch(`https://api.imgbb.com/1/upload?key=${env.imgbbApiKey}`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);

  const result = await response?.json().catch(() => null);
  if (result?.success) return result.data.url;

  console.error('ImgBB refused the upload:', result?.error ?? 'no response');
  // ImgBB also answers 400 when it refuses this one picture. Its message, "You
  // have been forbidden to use this website" (code 103), sounds like a blocked
  // account, but any other picture works.
  if (response?.status === 400 && result?.error && result.error.code !== INVALID_KEY) {
    throw new ApiError(400, 'This image was refused. Choose a different photo.');
  }
  throw unavailable();
}

// /api/uploads
export const uploadRoutes = Router().post(
  '/image',
  requireAuth,
  uploadLimiter,
  uploadImage,
  async (req, res) => {
    const url = await sendToImgbb(req.upload);
    res.status(201).json({ success: true, message: 'Image uploaded', data: { url } });
  },
);
