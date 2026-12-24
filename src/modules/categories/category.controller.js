import * as service from './category.service.js';

export async function listActive(req, res) {
  res.json({ success: true, data: await service.listActive() });
}

export async function listAll(req, res) {
  res.json({ success: true, data: await service.listAll() });
}

export async function getActive(req, res) {
  res.json({ success: true, data: await service.getActive(req.valid.params.id) });
}

export async function create(req, res) {
  const data = await service.create(req.valid.body);
  res.status(201).json({ success: true, message: 'Category created', data });
}

export async function update(req, res) {
  const data = await service.update(req.valid.params.id, req.valid.body);
  res.json({ success: true, message: 'Category updated', data });
}

export async function remove(req, res) {
  await service.remove(req.valid.params.id);
  res.json({ success: true, message: 'Category deleted' });
}
