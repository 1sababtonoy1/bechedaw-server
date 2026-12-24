import * as query from './listing.query.js';
import * as service from './listing.service.js';

const sendPage = (res, { items, meta }) => res.json({ success: true, data: items, meta });

export async function browse(req, res) {
  sendPage(res, await query.browse(req.valid.query));
}

export async function featured(req, res) {
  res.json({ success: true, data: await query.featured(req.valid.query.limit) });
}

export async function getPublic(req, res) {
  res.json({ success: true, data: await service.getPublic(req.valid.params.id) });
}

export async function addView(req, res) {
  await service.addView(req.valid.params.id);
  res.status(204).end();
}

export async function listOwn(req, res) {
  sendPage(res, await query.manage({ ...req.valid.query, seller: req.user._id }));
}

export function getOwn(req, res) {
  res.json({ success: true, data: req.resource });
}

export async function create(req, res) {
  const data = await service.create(req.user._id, req.valid.body);
  res.status(201).json({ success: true, message: 'Listing sent for review', data });
}

export async function update(req, res) {
  const data = await service.update(req.resource, req.valid.body);
  const message = data.status === 'pending' ? 'Changes sent for review' : 'Listing updated';
  res.json({ success: true, message, data });
}

export async function pause(req, res) {
  const { isPaused } = req.valid.body;
  const data = await service.setPaused(req.resource, isPaused);
  res.json({ success: true, message: isPaused ? 'Listing paused' : 'Listing resumed', data });
}

export async function removeOwn(req, res) {
  await service.removeOwn(req.resource);
  res.json({ success: true, message: 'Listing deleted' });
}

export async function listAll(req, res) {
  sendPage(res, await query.manage(req.valid.query));
}

export async function getForAdmin(req, res) {
  res.json({ success: true, data: await service.getForAdmin(req.valid.params.id) });
}

export async function approve(req, res) {
  const data = await service.approve(req.valid.params.id);
  res.json({ success: true, message: 'Listing approved', data });
}

export async function reject(req, res) {
  const data = await service.reject(req.valid.params.id, req.valid.body.reason);
  res.json({ success: true, message: 'Listing rejected', data });
}

export async function feature(req, res) {
  const { isFeatured } = req.valid.body;
  const data = await service.setFeatured(req.valid.params.id, isFeatured);
  res.json({ success: true, message: isFeatured ? 'Listing featured' : 'Listing unfeatured', data });
}

export async function removeAsAdmin(req, res) {
  await service.removeAsAdmin(req.valid.params.id, req.valid.body.reason);
  res.json({ success: true, message: 'Listing removed' });
}
