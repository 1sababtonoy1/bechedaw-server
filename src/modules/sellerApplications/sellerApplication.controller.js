import * as service from './sellerApplication.service.js';

export async function apply(req, res) {
  const data = await service.apply(req.user, req.valid.body, req.document);
  res.status(201).json({ success: true, message: 'Application sent for review', data });
}

export async function getMine(req, res) {
  res.json({ success: true, data: await service.getLatest(req.user._id) });
}

export async function list(req, res) {
  const { items, meta } = await service.list(req.valid.query);
  res.json({ success: true, data: items, meta });
}

export async function getDocument(req, res) {
  const { data, contentType } = await service.getDocument(req.valid.params.id);
  res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, no-store' }).send(data);
}

export async function approve(req, res) {
  const data = await service.approve(req.valid.params.id, req.user._id);
  res.json({ success: true, message: 'Application approved', data });
}

export async function reject(req, res) {
  const data = await service.reject(req.valid.params.id, req.user._id, req.valid.body.reason);
  res.json({ success: true, message: 'Application rejected', data });
}
