import { isValidEmail, isValidUid } from './sugbolingoLogic.ts';

export type InstallPlatform = 'installed' | 'android' | 'ios' | 'desktop';

export interface VerifiedSessionRecord {
  email: string;
  uid: string;
  signedInAt: number;
}

export type StartupAuthDecision =
  | 'enter_preview'
  | 'enter_firebase'
  | 'enter_persisted_session'
  | 'enter_local'
  | 'show_gate';

const BYPASS_HOSTS = new Set([
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firestore.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'accounts.google.com',
  'apis.google.com',
  'oauth2.googleapis.com',
]);

export function shouldBypassServiceWorker(urlStr: string, method: string): boolean {
  if (method.toUpperCase() !== 'GET') return true;
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    return true;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;
  if (url.pathname.startsWith('/__/auth/')) return true;
  if (BYPASS_HOSTS.has(url.hostname)) return true;
  if (url.hostname.endsWith('.firebaseapp.com') || url.hostname.endsWith('.firebaseio.com')) {
    return true;
  }
  return false;
}

export function detectInstallPlatform(userAgent: string, isStandalone: boolean): InstallPlatform {
  if (isStandalone) return 'installed';
  const ua = (userAgent || '').toLowerCase();
  if (/android/.test(ua)) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function getThemeColor(darkMode: boolean): string {
  return darkMode ? '#131f24' : '#58cc02';
}

export function isValidVerifiedSession(record: unknown): record is VerifiedSessionRecord {
  if (!record || typeof record !== 'object') return false;
  const candidate = record as Partial<VerifiedSessionRecord>;
  if (!isValidEmail(candidate.email)) return false;
  if (!isValidUid(candidate.uid)) return false;
  if (typeof candidate.signedInAt !== 'number' || !Number.isFinite(candidate.signedInAt) || candidate.signedInAt <= 0) {
    return false;
  }
  return true;
}

export function resolveStartupAuthDecision(params: {
  autoStartPreview: boolean;
  hasFirebaseConfig: boolean;
  firebaseUserEmail: string | null;
  persistedSession: unknown;
  localSignedInEmail: string | null;
}): StartupAuthDecision {
  if (params.autoStartPreview) return 'enter_preview';

  if (params.hasFirebaseConfig) {
    if (isValidEmail(params.firebaseUserEmail)) {
      return 'enter_firebase';
    }
    if (isValidVerifiedSession(params.persistedSession)) {
      return 'enter_persisted_session';
    }
    return 'show_gate';
  }

  if (isValidEmail(params.localSignedInEmail)) {
    return 'enter_local';
  }
  return 'show_gate';
}
