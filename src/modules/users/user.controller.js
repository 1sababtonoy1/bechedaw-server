import * as userService from './user.service.js';

export function getMe(req, res) {
  const data = { ...userService.toAccount(req.user), wishlist: req.user.wishlist ?? [] };
  res.json({ success: true, data });
}

export async function updateMe(req, res) {
  const data = await userService.updateAccount(req.user._id, req.valid.body);
  res.json({ success: true, message: 'Profile updated', data });
}

export async function updateBusiness(req, res) {
  const data = await userService.updateAccount(req.user._id, req.valid.body);
  res.json({ success: true, message: 'Business details updated', data });
}

export async function listUsers(req, res) {
  const { items, meta } = await userService.listUsers(req.valid.query);
  res.json({ success: true, data: items, meta });
}

export async function listSellers(req, res) {
  const { items, meta } = await userService.listSellers(req.valid.query);
  res.json({ success: true, data: items, meta });
}

export async function getUser(req, res) {
  res.json({ success: true, data: await userService.getAccount(req.valid.params.id) });
}

export async function banUser(req, res) {
  const { isBanned } = req.valid.body;
  const data = await userService.setBanned(req.valid.params.id, isBanned);
  res.json({ success: true, message: isBanned ? 'Account banned' : 'Account unbanned', data });
}

export async function suspendSeller(req, res) {
  const { isSuspended } = req.valid.body;
  const data = await userService.setSuspended(req.valid.params.id, isSuspended);
  res.json({ success: true, message: isSuspended ? 'Seller suspended' : 'Seller restored', data });
}

export async function promoteUser(req, res) {
  const data = await userService.promoteToSeller(req.valid.params.id, req.user._id);
  res.json({ success: true, message: 'User promoted to seller', data });
}
