export const LEGACY_OWNER_EMAIL = 'freedommendoza40@gmail.com';
export const LEGACY_STORAGE_KEY = 'sugbolingo_state_freedommendoza40';

export interface LessonCompletion {
  bestAcc: number;
  completedAt: number;
}

export interface SrsEntry {
  reps: number;
  interval: number;
  ef: number;
  nextReview: number;
  lapses: number;
  lastMode?: string;
}

export interface SugboLingoState {
  signedInEmail: string | null;
  username?: string | null;
  xp: number;
  streak: number;
  lastStudyDate: string | null;
  totalReviews: number;
  correctReviews: number;
  completedLessons: Record<string, LessonCompletion>;
  srs: Record<string, SrsEntry>;
  soundEnabled: boolean;
  darkMode: boolean;
  typingMode: boolean;
  activeUnit: number;
  activeTab: string;
  lastSyncedAt: string | null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const USERNAME_PATTERN = /^[a-zA-Z0-9._\- ]*$/;

export function isValidUsername(name: string | null | undefined): boolean {
  if (name === null || name === undefined || name === '') return true;
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  return trimmed.length <= 32 && USERNAME_PATTERN.test(trimmed);
}

export function sanitizeUsername(name: string | null | undefined): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!trimmed) return null;
  return USERNAME_PATTERN.test(trimmed) ? trimmed : null;
}

export function isValidEmail(email: string | null | undefined): boolean {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length >= 3 && trimmed.length <= 100 && EMAIL_PATTERN.test(trimmed);
}

export function isValidUid(uid: string | null | undefined): boolean {
  if (!uid || typeof uid !== 'string') return false;
  const trimmed = uid.trim();
  return trimmed.length >= 1 && trimmed.length <= 128 && UID_PATTERN.test(trimmed);
}

export function getUserStorageKey(accountId: string | null | undefined): string {
  const normalized = String(accountId || 'local')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '_')
    .slice(0, 128);
  return `sugbolingo_state_v2_${normalized || 'local'}`;
}

const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/cancelled-popup-request',
  'auth/web-storage-unsupported',
]);

export function shouldFallbackToRedirect(errorCode: string | null | undefined): boolean {
  if (!errorCode || typeof errorCode !== 'string') return false;
  return REDIRECT_FALLBACK_CODES.has(errorCode);
}

export function computeSM2(prev: SrsEntry | undefined, quality: number, nowMs: number = Date.now()): SrsEntry {
  let reps = prev ? prev.reps : 0;
  let interval = prev ? prev.interval : 0;
  let ef = prev ? prev.ef : 2.5;
  let lapses = prev ? (prev.lapses || 0) : 0;

  if (quality < 3) {
    reps = 0;
    interval = 0;
    lapses += 1;
  } else {
    if (reps === 0) {
      interval = quality === 5 ? 4 : 1;
    } else if (reps === 1) {
      interval = quality === 3 ? 3 : quality === 5 ? 8 : 6;
    } else {
      const mult = quality === 3 ? 0.8 : quality === 5 ? 1.3 : 1.0;
      interval = Math.max(1, Math.round(interval * ef * mult));
    }
    reps += 1;
  }

  ef = Math.max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  const nextReview =
    interval === 0 ? nowMs + 60 * 1000 : nowMs + interval * 24 * 60 * 60 * 1000;

  return { reps, interval, ef: Number(ef.toFixed(2)), nextReview, lapses };
}

export function mergeUserProgress(
  local: SugboLingoState,
  cloud: Partial<SugboLingoState> | null | undefined
): SugboLingoState {
  if (!cloud || typeof cloud !== 'object') {
    return { ...local };
  }

  const localDate = local.lastStudyDate || '';
  const cloudDate = typeof cloud.lastStudyDate === 'string' ? cloud.lastStudyDate : '';
  let lastStudyDate: string | null = local.lastStudyDate || cloud.lastStudyDate || null;
  let streak = local.streak || 0;

  if (cloudDate && (!localDate || cloudDate > localDate)) {
    lastStudyDate = cloudDate;
    streak = typeof cloud.streak === 'number' ? cloud.streak : streak;
  } else if (localDate && cloudDate && localDate === cloudDate) {
    lastStudyDate = localDate;
    streak = Math.max(local.streak || 0, typeof cloud.streak === 'number' ? cloud.streak : 0);
  } else if (!localDate && !cloudDate) {
    streak = Math.max(local.streak || 0, typeof cloud.streak === 'number' ? cloud.streak : 0);
  }

  const completedLessons: Record<string, LessonCompletion> = {
    ...(local.completedLessons || {}),
  };
  if (cloud.completedLessons && typeof cloud.completedLessons === 'object') {
    for (const [lessonKey, cloudEntry] of Object.entries(cloud.completedLessons)) {
      if (!cloudEntry || typeof cloudEntry !== 'object') continue;
      const localEntry = completedLessons[lessonKey];
      if (!localEntry) {
        completedLessons[lessonKey] = {
          bestAcc: Number(cloudEntry.bestAcc) || 0,
          completedAt: Number(cloudEntry.completedAt) || 0,
        };
      } else {
        completedLessons[lessonKey] = {
          bestAcc: Math.max(Number(localEntry.bestAcc) || 0, Number(cloudEntry.bestAcc) || 0),
          completedAt: Math.max(Number(localEntry.completedAt) || 0, Number(cloudEntry.completedAt) || 0),
        };
      }
    }
  }

  const srs: Record<string, SrsEntry> = { ...(local.srs || {}) };
  if (cloud.srs && typeof cloud.srs === 'object') {
    for (const [rankKey, cloudSrs] of Object.entries(cloud.srs)) {
      if (!cloudSrs || typeof cloudSrs !== 'object') continue;
      const localSrs = srs[rankKey];
      if (!localSrs) {
        srs[rankKey] = { ...cloudSrs };
      } else {
        const cloudNext = Number(cloudSrs.nextReview) || 0;
        const localNext = Number(localSrs.nextReview) || 0;
        if (
          cloudNext > localNext ||
          (cloudNext === localNext && (Number(cloudSrs.reps) || 0) > (Number(localSrs.reps) || 0))
        ) {
          srs[rankKey] = { ...cloudSrs };
        }
      }
    }
  }

  const totalReviews = Math.max(local.totalReviews || 0, Number(cloud.totalReviews) || 0);
  const correctReviews = Math.min(
    totalReviews,
    Math.max(local.correctReviews || 0, Number(cloud.correctReviews) || 0)
  );
  const xp = Math.max(local.xp || 0, Number(cloud.xp) || 0);

  const preferCloudPrefs = (local.totalReviews || 0) === 0 && (Number(cloud.totalReviews) || 0) > 0;
  const resolvedEmail =
    (typeof local.signedInEmail === 'string' && isValidEmail(local.signedInEmail) ? local.signedInEmail.trim() : null) ||
    (typeof cloud.signedInEmail === 'string' && isValidEmail(cloud.signedInEmail) ? cloud.signedInEmail.trim() : null);

  const resolvedUsername =
    sanitizeUsername(local.username) ?? sanitizeUsername(cloud.username) ?? null;

  return {
    signedInEmail: resolvedEmail,
    username: resolvedUsername,
    xp,
    streak,
    lastStudyDate,
    totalReviews,
    correctReviews,
    completedLessons,
    srs,
    soundEnabled: preferCloudPrefs && typeof cloud.soundEnabled === 'boolean' ? cloud.soundEnabled : local.soundEnabled,
    darkMode: preferCloudPrefs && typeof cloud.darkMode === 'boolean' ? cloud.darkMode : local.darkMode,
    typingMode: preferCloudPrefs && typeof cloud.typingMode === 'boolean' ? cloud.typingMode : local.typingMode,
    activeUnit:
      preferCloudPrefs && typeof cloud.activeUnit === 'number' && cloud.activeUnit >= 1 && cloud.activeUnit <= 6
        ? cloud.activeUnit
        : local.activeUnit,
    activeTab: local.activeTab || (typeof cloud.activeTab === 'string' ? cloud.activeTab : 'learn'),
    lastSyncedAt: typeof cloud.lastSyncedAt === 'string' ? cloud.lastSyncedAt : local.lastSyncedAt,
  };
}

export function sanitizeFirestorePayload(state: SugboLingoState, ownerUid: string, userEmail?: string | null) {
  const totalReviews = Math.max(0, Math.min(10000000, Math.floor(Number(state.totalReviews) || 0)));
  const correctReviews = Math.max(0, Math.min(totalReviews, Math.floor(Number(state.correctReviews) || 0)));
  const xp = Math.max(0, Math.min(10000000, Math.floor(Number(state.xp) || 0)));
  const streak = Math.max(0, Math.min(100000, Math.floor(Number(state.streak) || 0)));
  const activeUnit = Math.max(1, Math.min(6, Math.floor(Number(state.activeUnit) || 1)));
  const activeTab = String(state.activeTab || 'learn').slice(0, 32);
  const lastStudyDate = state.lastStudyDate ? String(state.lastStudyDate).slice(0, 32) : null;
  const lastSyncedAt = state.lastSyncedAt ? String(state.lastSyncedAt).slice(0, 64) : null;
  const signedInEmail = String(userEmail || state.signedInEmail || '').trim().slice(0, 100);
  const username = sanitizeUsername(state.username);

  return {
    signedInEmail,
    username,
    ownerUid: String(ownerUid).slice(0, 128),
    xp,
    streak,
    lastStudyDate,
    totalReviews,
    correctReviews,
    completedLessons: state.completedLessons && typeof state.completedLessons === 'object' ? state.completedLessons : {},
    srs: state.srs && typeof state.srs === 'object' ? state.srs : {},
    soundEnabled: Boolean(state.soundEnabled),
    darkMode: Boolean(state.darkMode),
    typingMode: Boolean(state.typingMode),
    activeUnit,
    activeTab,
    lastSyncedAt,
  };
}

export function buildSyncFingerprint(state: SugboLingoState): string {
  return JSON.stringify({
    username: sanitizeUsername(state.username),
    xp: state.xp,
    streak: state.streak,
    lastStudyDate: state.lastStudyDate,
    totalReviews: state.totalReviews,
    correctReviews: state.correctReviews,
    completedLessons: state.completedLessons,
    srs: state.srs,
    soundEnabled: state.soundEnabled,
    darkMode: state.darkMode,
    typingMode: state.typingMode,
    activeUnit: state.activeUnit,
  });
}

export function resetUserProgress(state: SugboLingoState): SugboLingoState {
  return {
    ...state,
    xp: 0,
    streak: 0,
    lastStudyDate: null,
    totalReviews: 0,
    correctReviews: 0,
    completedLessons: {},
    srs: {},
    activeUnit: 1,
  };
}
