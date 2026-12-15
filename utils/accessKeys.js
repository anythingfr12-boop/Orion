// ─────────────────────────────────────────────────────────────────────────────
//   utils/accessKeys.js — owner-issued dashboard credentials
//   • password = 24 random chars (~120 bits), shown ONCE, never stored
//   • stored as scrypt(N=2^15) + per-key random salt, compared in constant time
// ─────────────────────────────────────────────────────────────────────────────
'use strict';

const crypto = require('crypto');
const AccessKey = require('../models/AccessKey');
const sessions  = require('../dashboard/sessions');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';        // no 0/O/1/I
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function generatePassword() {
  const chars = Array.from({ length: 24 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]);
  return chars.join('').match(/.{4}/g).join('-');
}
const normalize = pw => String(pw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// scrypt uses ~32 MB each — cap concurrency so a flood of logins cannot exhaust a small (512 MB) host
let running = 0; const queue = [];
function limited(fn) {
  return new Promise((resolve, reject) => {
    if (queue.length >= 40) return reject(new Error('busy'));
    const run = () => { running++; fn().then(resolve, reject).finally(() => { running--; queue.shift()?.(); }); };
    running < 2 ? run() : queue.push(run);
  });
}
const scrypt = (pw, salt) => limited(() => new Promise((res, rej) =>
  crypto.scrypt(normalize(pw), salt, 64, SCRYPT, (e, k) => (e ? rej(e) : res(k)))));

async function hashPassword(pw) {
  const salt = crypto.randomBytes(32);
  return { salt: salt.toString('hex'), hash: (await scrypt(pw, salt)).toString('hex') };
}
async function verifyPassword(pw, saltHex, hashHex) {
  const got  = await scrypt(pw, Buffer.from(saltHex, 'hex'));
  const want = Buffer.from(hashHex, 'hex');
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Used when the user ID is unknown so the response time does not reveal which IDs exist
let dummy;
async function dummyVerify(pw) {
  dummy ??= await hashPassword('DUMMY-DUMMY-DUMMY-DUMMY-DUMMY');
  await verifyPassword(pw, dummy.salt, dummy.hash).catch(() => {});
}

const isActive = k => !k.revoked && k.expiresAt > new Date();

/** Issue a key. Any previous active key for the same user is revoked first. */
async function grant({ userId, grantedBy, guildIds, days, label }) {
  await revokeForUser(userId, grantedBy);
  const password = generatePassword();
  const { salt, hash } = await hashPassword(password);
  const doc = await AccessKey.create({
    userId, grantedBy, guildIds, label: (label || '').slice(0, 60), salt, hash,
    expiresAt: new Date(Date.now() + days * 86_400_000),
  });
  return { doc, password };
}

async function revoke(keyId, by) {
  const doc = await AccessKey.findOneAndUpdate({ _id: keyId, revoked: false }, { $set: { revoked: true, revokedAt: new Date(), revokedBy: by } }, { new: true });
  if (doc) sessions.killKey(String(doc._id));
  return doc;
}
async function revokeForUser(userId, by) {
  const docs = await AccessKey.find({ userId, revoked: false });
  for (const d of docs) await revoke(d._id, by);
  return docs.length;
}
async function revokeAll(by) {
  const docs = await AccessKey.find({ revoked: false });
  for (const d of docs) await revoke(d._id, by);
  return docs.length;
}
async function stats() {
  const now = new Date();
  const [active, expired, revoked] = await Promise.all([
    AccessKey.countDocuments({ revoked: false, expiresAt: { $gt: now } }),
    AccessKey.countDocuments({ revoked: false, expiresAt: { $lte: now } }),
    AccessKey.countDocuments({ revoked: true }),
  ]);
  return { active, expired, revoked, total: active + expired + revoked };
}

module.exports = { generatePassword, hashPassword, verifyPassword, dummyVerify, normalize, grant, revoke, revokeForUser, revokeAll, stats, isActive };
