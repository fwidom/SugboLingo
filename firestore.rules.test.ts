import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Policy & Dirty Dozen invariant verification for SugboLingo Public Multi-User Firestore Security Rules.
 * Simulates the exact boolean gates defined in firestore.rules against all 12 adversarial payloads.
 */
interface MockAuth {
  uid: string;
  token: {
    email?: string;
    email_verified?: boolean;
  };
}

interface MockProgress {
  signedInEmail?: unknown;
  username?: unknown;
  ownerUid?: unknown;
  xp?: unknown;
  streak?: unknown;
  lastStudyDate?: unknown;
  totalReviews?: unknown;
  correctReviews?: unknown;
  completedLessons?: unknown;
  srs?: unknown;
  soundEnabled?: unknown;
  darkMode?: unknown;
  typingMode?: unknown;
  activeUnit?: unknown;
  activeTab?: unknown;
  lastSyncedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  [key: string]: unknown;
}

const REQUEST_TIME = 1770000000000;
const LEGACY_OWNER_EMAIL = 'freedommendoza40@gmail.com';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const REQUIRED_KEYS = [
  'signedInEmail', 'ownerUid', 'xp', 'streak', 'totalReviews', 'correctReviews',
  'completedLessons', 'srs', 'soundEnabled', 'darkMode', 'typingMode',
  'activeUnit', 'activeTab', 'createdAt', 'updatedAt',
];
const ALLOWED_KEYS = [...REQUIRED_KEYS, 'username', 'lastStudyDate', 'lastSyncedAt'];
const MUTABLE_KEYS = new Set([
  'username', 'xp', 'streak', 'lastStudyDate', 'totalReviews', 'correctReviews',
  'completedLessons', 'srs', 'soundEnabled', 'darkMode', 'typingMode',
  'activeUnit', 'activeTab', 'lastSyncedAt', 'updatedAt',
]);

function isVerifiedUser(auth: MockAuth | null): boolean {
  return Boolean(
    auth !== null &&
    typeof auth.token.email === 'string' &&
    auth.token.email.length >= 3 &&
    auth.token.email.length <= 100 &&
    auth.token.email_verified === true
  );
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function isOwner(auth: MockAuth | null, userId: string): boolean {
  return isVerifiedUser(auth) && isValidId(userId) && auth!.uid === userId;
}

function canGetLegacyOwnerDoc(auth: MockAuth | null): boolean {
  return isVerifiedUser(auth) && auth!.token.email === LEGACY_OWNER_EMAIL;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidUserProgress(auth: MockAuth | null, data: MockProgress): boolean {
  if (!auth) return false;
  const keys = Object.keys(data);
  if (!REQUIRED_KEYS.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => ALLOWED_KEYS.includes(k))) return false;
  if (typeof data.signedInEmail !== 'string' || data.signedInEmail.length < 3 || data.signedInEmail.length > 100 || data.signedInEmail !== auth.token.email) return false;
  if ('username' in data && data.username !== null && (typeof data.username !== 'string' || data.username.length > 32 || !/^[a-zA-Z0-9._\- ]*$/.test(data.username))) return false;
  if (!isValidId(data.ownerUid) || data.ownerUid !== auth.uid) return false;
  if (typeof data.xp !== 'number' || data.xp < 0 || data.xp > 10000000) return false;
  if (typeof data.streak !== 'number' || data.streak < 0 || data.streak > 100000) return false;
  if ('lastStudyDate' in data && data.lastStudyDate !== null && (typeof data.lastStudyDate !== 'string' || data.lastStudyDate.length > 32)) return false;
  if (typeof data.totalReviews !== 'number' || data.totalReviews < 0 || data.totalReviews > 10000000) return false;
  if (typeof data.correctReviews !== 'number' || data.correctReviews < 0 || data.correctReviews > data.totalReviews) return false;
  if (!isPlainObject(data.completedLessons) || Object.keys(data.completedLessons).length > 500) return false;
  if (!isPlainObject(data.srs) || Object.keys(data.srs).length > 5000) return false;
  if (typeof data.soundEnabled !== 'boolean' || typeof data.darkMode !== 'boolean' || typeof data.typingMode !== 'boolean') return false;
  if (typeof data.activeUnit !== 'number' || data.activeUnit < 1 || data.activeUnit > 6) return false;
  if (typeof data.activeTab !== 'string' || data.activeTab.length > 32) return false;
  if ('lastSyncedAt' in data && data.lastSyncedAt !== null && (typeof data.lastSyncedAt !== 'string' || data.lastSyncedAt.length > 64)) return false;
  if (typeof data.createdAt !== 'number' || typeof data.updatedAt !== 'number') return false;
  return true;
}

function canGet(auth: MockAuth | null, userId: string): boolean {
  return isOwner(auth, userId);
}

function canCreate(auth: MockAuth | null, userId: string, incoming: MockProgress): boolean {
  return (
    isOwner(auth, userId) &&
    isValidUserProgress(auth, incoming) &&
    incoming.createdAt === REQUEST_TIME &&
    incoming.updatedAt === REQUEST_TIME
  );
}

function canUpdate(auth: MockAuth | null, userId: string, existing: MockProgress, incoming: MockProgress): boolean {
  if (!isOwner(auth, userId) || !isValidUserProgress(auth, incoming)) return false;
  if (incoming.ownerUid !== existing.ownerUid) return false;
  if (incoming.signedInEmail !== existing.signedInEmail) return false;
  if (incoming.createdAt !== existing.createdAt) return false;
  if (incoming.updatedAt !== REQUEST_TIME) return false;
  const allKeys = new Set([...Object.keys(existing), ...Object.keys(incoming)]);
  for (const k of allKeys) {
    if (JSON.stringify(existing[k]) !== JSON.stringify(incoming[k]) && !MUTABLE_KEYS.has(k)) {
      return false;
    }
  }
  return true;
}

const ALICE_AUTH: MockAuth = {
  uid: 'uid-alice-123',
  token: { email: 'alice@gmail.com', email_verified: true },
};

const BOB_AUTH: MockAuth = {
  uid: 'uid-bob-456',
  token: { email: 'bob@example.com', email_verified: true },
};

const LEGACY_OWNER_AUTH: MockAuth = {
  uid: 'uid-freedom-789',
  token: { email: LEGACY_OWNER_EMAIL, email_verified: true },
};

const ALICE_DOC: MockProgress = {
  signedInEmail: 'alice@gmail.com',
  ownerUid: 'uid-alice-123',
  xp: 120,
  streak: 3,
  lastStudyDate: '2026-12-07',
  totalReviews: 12,
  correctReviews: 10,
  completedLessons: { '1': { bestAcc: 90, completedAt: 1770000000000 } },
  srs: { '1': { reps: 1, interval: 1, ef: 2.5, nextReview: 1770086400000, lapses: 0 } },
  soundEnabled: true,
  darkMode: false,
  typingMode: false,
  activeUnit: 1,
  activeTab: 'learn',
  lastSyncedAt: '6:20 PM',
  createdAt: REQUEST_TIME,
  updatedAt: REQUEST_TIME,
};

test('firestore rules file contains mandatory public multi-user security gates', () => {
  const rulesPath = fs.existsSync(path.resolve('DRAFT_firestore.rules'))
    ? path.resolve('DRAFT_firestore.rules')
    : path.resolve('firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  assert.match(rulesText, /rules_version\s*=\s*'2'/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /match \/sugbolingo_users\/\{userId\}/);
  assert.match(rulesText, /request\.auth\.uid\s*==\s*userId/);
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesText, /data\.signedInEmail\s*==\s*request\.auth\.token\.email/);
  assert.match(rulesText, /allow list:\s*if false;/);
  assert.match(rulesText, /isValidUserProgress\(incoming\(\)\)/);
});

test('any verified signed-in user can read, create, and update ONLY their own UID document', () => {
  assert.equal(canGet(ALICE_AUTH, 'uid-alice-123'), true);
  assert.equal(canCreate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC), true);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, xp: 200 }), true);

  const bobDoc: MockProgress = { ...ALICE_DOC, signedInEmail: 'bob@example.com', ownerUid: 'uid-bob-456' };
  assert.equal(canCreate(BOB_AUTH, 'uid-bob-456', bobDoc), true);

  // Legacy migration read works strictly for original owner
  assert.equal(canGetLegacyOwnerDoc(LEGACY_OWNER_AUTH), true);
  assert.equal(canGetLegacyOwnerDoc(ALICE_AUTH), false);
  assert.equal(canGetLegacyOwnerDoc(null), false);
});

test('Dirty Dozen #1-5: unauthenticated, cross-user PII isolation, email verification & ID poisoning rejected', () => {
  assert.equal(canGet(null, 'uid-alice-123'), false);
  assert.equal(canCreate(null, 'uid-alice-123', ALICE_DOC), false);
  assert.equal(canGet(BOB_AUTH, 'uid-alice-123'), false);
  assert.equal(canCreate(BOB_AUTH, 'uid-alice-123', ALICE_DOC), false);
  assert.equal(canUpdate(BOB_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, xp: 999 }), false);
  assert.equal(canCreate({ uid: 'uid-alice-123', token: { email: 'alice@gmail.com', email_verified: false } }, 'uid-alice-123', ALICE_DOC), false);
  assert.equal(canCreate(ALICE_AUTH, 'x'.repeat(1500), ALICE_DOC), false);
  assert.equal(canCreate(ALICE_AUTH, '../evil', ALICE_DOC), false);
});

test('Dirty Dozen #6-12: shadow fields, UID/email spoofing, immutability, timestamps, types & bounds rejected', () => {
  assert.equal(canCreate(ALICE_AUTH, 'uid-alice-123', { ...ALICE_DOC, isAdmin: true }), false);
  assert.equal(canCreate(ALICE_AUTH, 'uid-alice-123', { ...ALICE_DOC, ownerUid: 'someone-else' }), false);
  assert.equal(canCreate(ALICE_AUTH, 'uid-alice-123', { ...ALICE_DOC, signedInEmail: 'bob@example.com' }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, createdAt: REQUEST_TIME - 1000 }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, updatedAt: REQUEST_TIME - 1000 }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, xp: '999999' }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, totalReviews: 5, correctReviews: 10 }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, activeTab: 'a'.repeat(5000) }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, activeUnit: 99 }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, username: 'Alice Cebu' }), true);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, username: null }), true);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, username: 'a'.repeat(33) }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, username: '<script>' }), false);
  assert.equal(canUpdate(ALICE_AUTH, 'uid-alice-123', ALICE_DOC, { ...ALICE_DOC, username: 12345 }), false);
});
