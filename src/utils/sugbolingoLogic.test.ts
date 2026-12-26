import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGACY_OWNER_EMAIL,
  isValidEmail,
  isValidUid,
  getUserStorageKey,
  shouldFallbackToRedirect,
  computeSM2,
  mergeUserProgress,
  sanitizeFirestorePayload,
  buildSyncFingerprint,
  resetUserProgress,
  type SugboLingoState,
} from './sugbolingoLogic';

const BASE_STATE: SugboLingoState = {
  signedInEmail: 'maria.cebu@gmail.com',
  xp: 0,
  streak: 0,
  lastStudyDate: null,
  totalReviews: 0,
  correctReviews: 0,
  completedLessons: {},
  srs: {},
  soundEnabled: true,
  darkMode: false,
  typingMode: false,
  activeUnit: 1,
  activeTab: 'learn',
  lastSyncedAt: null,
};

test('isValidEmail and isValidUid accept any valid public user account and reject malformed inputs', () => {
  assert.equal(isValidEmail(LEGACY_OWNER_EMAIL), true);
  assert.equal(isValidEmail('maria.cebu@gmail.com'), true);
  assert.equal(isValidEmail('  Juan.Bisaya@example.org '), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('missing@domain'), false);
  assert.equal(isValidEmail(null), false);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail(`${'a'.repeat(95)}@test.com`), false);

  assert.equal(isValidUid('uid-maria-001'), true);
  assert.equal(isValidUid('AbC_123-xyz'), true);
  assert.equal(isValidUid(''), false);
  assert.equal(isValidUid('../bad/uid'), false);
  assert.equal(isValidUid('user@gmail.com'), false);
});

test('getUserStorageKey produces deterministic isolated keys per user account', () => {
  assert.equal(getUserStorageKey('uid-maria-001'), 'sugbolingo_state_v2_uid-maria-001');
  assert.equal(getUserStorageKey('uid-juan-002'), 'sugbolingo_state_v2_uid-juan-002');
  assert.notEqual(getUserStorageKey('uid-maria-001'), getUserStorageKey('uid-juan-002'));
  assert.equal(getUserStorageKey('Maria@Example.com'), 'sugbolingo_state_v2_maria_example.com');
});

test('shouldFallbackToRedirect classifies popup-blocked and iframe/mobile restrictions accurately', () => {
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked'), true);
  assert.equal(shouldFallbackToRedirect('auth/operation-not-supported-in-this-environment'), true);
  assert.equal(shouldFallbackToRedirect('auth/cancelled-popup-request'), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-closed-by-user'), false);
  assert.equal(shouldFallbackToRedirect('auth/network-request-failed'), false);
});

test('computeSM2 preserves exact SM-2 intervals and ease factor bounds', () => {
  const now = 1770000000000;
  const firstGood = computeSM2(undefined, 4, now);
  assert.equal(firstGood.reps, 1);
  assert.equal(firstGood.interval, 1);
  assert.equal(firstGood.ef, 2.5);
  assert.equal(firstGood.nextReview, now + 86400000);

  const secondGood = computeSM2(firstGood, 4, now);
  assert.equal(secondGood.reps, 2);
  assert.equal(secondGood.interval, 6);

  const firstEasy = computeSM2(undefined, 5, now);
  assert.equal(firstEasy.interval, 4);
  assert.equal(firstEasy.ef, 2.6);

  const lapse = computeSM2(secondGood, 1, now);
  assert.equal(lapse.reps, 0);
  assert.equal(lapse.interval, 0);
  assert.equal(lapse.lapses, 1);
  assert.equal(lapse.nextReview, now + 60000);
});

test('mergeUserProgress merges lessons, SRS cards, XP, and streaks while preserving the active user email', () => {
  const local: SugboLingoState = {
    ...BASE_STATE,
    signedInEmail: 'maria.cebu@gmail.com',
    xp: 150,
    streak: 2,
    lastStudyDate: '2026-12-06',
    totalReviews: 12,
    correctReviews: 10,
    completedLessons: {
      '1': { bestAcc: 80, completedAt: 1000 },
      '2': { bestAcc: 90, completedAt: 2000 },
    },
    srs: {
      '1': { reps: 1, interval: 1, ef: 2.5, nextReview: 5000, lapses: 0 },
      '2': { reps: 2, interval: 6, ef: 2.6, nextReview: 9000, lapses: 0 },
    },
  };

  const cloud: Partial<SugboLingoState> = {
    signedInEmail: 'maria.cebu@gmail.com',
    xp: 220,
    streak: 4,
    lastStudyDate: '2026-12-07',
    totalReviews: 18,
    correctReviews: 16,
    completedLessons: {
      '1': { bestAcc: 100, completedAt: 3000 },
      '3': { bestAcc: 85, completedAt: 4000 },
    },
    srs: {
      '1': { reps: 3, interval: 15, ef: 2.6, nextReview: 12000, lapses: 0 },
      '5': { reps: 1, interval: 1, ef: 2.5, nextReview: 6000, lapses: 0 },
    },
  };

  const merged = mergeUserProgress(local, cloud);
  assert.equal(merged.signedInEmail, 'maria.cebu@gmail.com');
  assert.equal(merged.xp, 220);
  assert.equal(merged.streak, 4);
  assert.equal(merged.lastStudyDate, '2026-12-07');
  assert.equal(merged.totalReviews, 18);
  assert.equal(merged.correctReviews, 16);
  assert.equal(merged.completedLessons['1'].bestAcc, 100);
  assert.equal(merged.completedLessons['2'].bestAcc, 90);
  assert.equal(merged.completedLessons['3'].bestAcc, 85);
  assert.equal(merged.srs['1'].interval, 15);
  assert.equal(merged.srs['2'].interval, 6);
  assert.equal(merged.srs['5'].interval, 1);
});

test('sanitizeFirestorePayload enforces schema constraints per user and buildSyncFingerprint detects changes', () => {
  const dirty: SugboLingoState = {
    ...BASE_STATE,
    xp: -50,
    totalReviews: 5,
    correctReviews: 99,
    activeUnit: 12,
    activeTab: 'a'.repeat(80),
  };

  const clean = sanitizeFirestorePayload(dirty, 'uid-maria-001', 'maria.cebu@gmail.com');
  assert.equal(clean.xp, 0);
  assert.equal(clean.correctReviews, 5);
  assert.equal(clean.activeUnit, 6);
  assert.equal(clean.activeTab.length, 32);
  assert.equal(clean.ownerUid, 'uid-maria-001');
  assert.equal(clean.signedInEmail, 'maria.cebu@gmail.com');

  const fp1 = buildSyncFingerprint(BASE_STATE);
  const fp2 = buildSyncFingerprint({ ...BASE_STATE, lastSyncedAt: '7:00 PM' });
  const fp3 = buildSyncFingerprint({ ...BASE_STATE, xp: 10 });
  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fp3);
});

test('resetUserProgress clears XP, streak, lessons, and SRS while preserving account and UI settings', () => {
  const active: SugboLingoState = {
    ...BASE_STATE,
    signedInEmail: 'juan.bisaya@example.org',
    xp: 480,
    streak: 9,
    lastStudyDate: '2026-12-25',
    totalReviews: 45,
    correctReviews: 41,
    completedLessons: { '1': { bestAcc: 100, completedAt: 1000 } },
    srs: { '1': { reps: 3, interval: 14, ef: 2.6, nextReview: 99999, lapses: 0 } },
    soundEnabled: false,
    darkMode: true,
    typingMode: true,
    activeUnit: 4,
    activeTab: 'stats',
  };

  const cleared = resetUserProgress(active);
  assert.equal(cleared.xp, 0);
  assert.equal(cleared.streak, 0);
  assert.equal(cleared.lastStudyDate, null);
  assert.equal(cleared.totalReviews, 0);
  assert.equal(cleared.correctReviews, 0);
  assert.deepEqual(cleared.completedLessons, {});
  assert.deepEqual(cleared.srs, {});
  assert.equal(cleared.activeUnit, 1);

  assert.equal(cleared.signedInEmail, 'juan.bisaya@example.org');
  assert.equal(cleared.soundEnabled, false);
  assert.equal(cleared.darkMode, true);
  assert.equal(cleared.typingMode, true);
  assert.equal(cleared.activeTab, 'stats');

  const payload = sanitizeFirestorePayload(cleared, 'uid-juan-002');
  assert.equal(payload.signedInEmail, 'juan.bisaya@example.org');
  assert.equal(payload.xp, 0);
  assert.equal(payload.correctReviews, 0);
  assert.deepEqual(payload.completedLessons, {});
  assert.deepEqual(payload.srs, {});
});

test('username is sanitized, synced in fingerprint, and preserved across progress resets', () => {
  const withUser: SugboLingoState = {
    ...BASE_STATE,
    username: '  Juan Bisaya  ',
  };
  const payload = sanitizeFirestorePayload(withUser, 'uid-juan-002', 'juan@example.org');
  assert.equal(payload.username, 'Juan Bisaya');

  const invalidPayload = sanitizeFirestorePayload(
    { ...BASE_STATE, username: '<bad>' },
    'uid-juan-002',
    'juan@example.org'
  );
  assert.equal(invalidPayload.username, null);

  assert.notEqual(buildSyncFingerprint(BASE_STATE), buildSyncFingerprint(withUser));
  assert.equal(resetUserProgress(withUser).username, '  Juan Bisaya  ');
});
