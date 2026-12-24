import * as service from './review.service.js';

const sendPage = (res, { items, meta }) => res.json({ success: true, data: items, meta });

export async function createReview(req, res) {
  const data = await service.create(req.resource, req.valid.body);
  res.status(201).json({ success: true, message: 'Review posted', data });
}

export async function listMine(req, res) {
  sendPage(res, await service.listByReviewer(req.user._id, req.valid.query));
}

export async function listBySeller(req, res) {
  sendPage(res, await service.listBySeller(req.valid.params.id, req.valid.query));
}

export async function listTestimonials(req, res) {
  res.json({ success: true, data: await service.listTestimonials() });
}

export async function listAll(req, res) {
  sendPage(res, await service.listForAdmin(req.valid.query));
}

export async function remove(req, res) {
  await service.remove(req.valid.params.id);
  res.json({ success: true, message: 'Review removed' });
}
