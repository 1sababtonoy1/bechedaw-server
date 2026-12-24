import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { uploadLimiter } from '../../middleware/rateLimit.js';
import { uploadImage } from '../../middleware/uploadFile.js';
import { ApiError } from '../../utils/ApiError.js';

const unavailable = () => new ApiError(502, 'Image upload is unavailable. Please try again later.');

async function sendToImgbb({ data }) {
  if (!env.imgbbApiKey) throw unavailable();

  const form = new FormData();
  form.set('image', data.toString('base64'));
  const response = await fetch(`https://api.imgbb.com/1/upload?key=${env.imgbbApiKey}`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);

  const result = await response?.json().catch(() => null);
  if (!result?.success) {
    console.error('ImgBB refused the upload:', result?.error?.message ?? 'no response');
    throw unavailable();
  }
  return result.data.url;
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
