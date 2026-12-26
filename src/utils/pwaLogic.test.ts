import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldBypassServiceWorker,
  detectInstallPlatform,
  getThemeColor,
  isValidVerifiedSession,
  resolveStartupAuthDecision,
} from './pwaLogic.ts';
import { LEGACY_OWNER_EMAIL } from './sugbolingoLogic.ts';

describe('PWA service worker bypass rules', () => {
  it('bypasses non-GET requests and all Firebase Auth / Firestore endpoints', () => {
    assert.equal(shouldBypassServiceWorker('https://example.com/', 'POST'), true);
    assert.equal(shouldBypassServiceWorker('https://firestore.googleapis.com/v1/projects/p/databases/d', 'GET'), true);
    assert.equal(shouldBypassServiceWorker('https://identitytoolkit.googleapis.com/v1/accounts', 'GET'), true);
    assert.equal(shouldBypassServiceWorker('https://securetoken.googleapis.com/v1/token', 'GET'), true);
    assert.equal(shouldBypassServiceWorker('https://accounts.google.com/o/oauth2/auth', 'GET'), true);
    assert.equal(shouldBypassServiceWorker('https://flash-rainfall-dk4jk.firebaseapp.com/__/auth/handler', 'GET'), true);
    assert.equal(shouldBypassServiceWorker('https://example.com/__/auth/iframe', 'GET'), true);
  });

  it('allows caching of app shell, icons, and static UI CDNs', () => {
    assert.equal(shouldBypassServiceWorker('https://sugbolingo.app/', 'GET'), false);
    assert.equal(shouldBypassServiceWorker('https://sugbolingo.app/pwa-512x512.png', 'GET'), false);
    assert.equal(shouldBypassServiceWorker('https://cdn.tailwindcss.com/3.4.17', 'GET'), false);
    assert.equal(shouldBypassServiceWorker('https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js', 'GET'), false);
  });
});

describe('Android / iOS / Desktop install platform detection and theme color', () => {
  it('detects standalone installed state before user-agent checks', () => {
    assert.equal(detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)', true), 'installed');
  });

  it('detects Android, iOS, and Desktop browsers cleanly', () => {
    assert.equal(detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)', false), 'android');
    assert.equal(detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', false), 'ios');
    assert.equal(detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', false), 'desktop');
  });

  it('adapts Android status bar theme-color to dark and light modes', () => {
    assert.equal(getThemeColor(false), '#58cc02');
    assert.equal(getThemeColor(true), '#131f24');
  });
});

describe('Public multi-user persistent sign-in session validation', () => {
  it('accepts verified sessions for any valid user email and UID, rejecting malformed records', () => {
    assert.equal(
      isValidVerifiedSession({ email: LEGACY_OWNER_EMAIL, uid: 'uid-owner-123', signedInAt: 1700000000000 }),
      true
    );
    assert.equal(
      isValidVerifiedSession({ email: 'maria.cebu@gmail.com', uid: 'uid-maria-456', signedInAt: 1700000000000 }),
      true
    );
    assert.equal(
      isValidVerifiedSession({ email: 'not-an-email', uid: 'uid-123', signedInAt: 1700000000000 }),
      false
    );
    assert.equal(
      isValidVerifiedSession({ email: 'maria.cebu@gmail.com', uid: '', signedInAt: 1700000000000 }),
      false
    );
    assert.equal(
      isValidVerifiedSession({ email: 'maria.cebu@gmail.com', uid: '../bad/uid', signedInAt: 1700000000000 }),
      false
    );
    assert.equal(isValidVerifiedSession(null), false);
  });

  it('auto-enters the app on subsequent launches for any signed-in user without re-prompting', () => {
    assert.equal(
      resolveStartupAuthDecision({
        autoStartPreview: false,
        hasFirebaseConfig: true,
        firebaseUserEmail: 'maria.cebu@gmail.com',
        persistedSession: null,
        localSignedInEmail: null,
      }),
      'enter_firebase'
    );

    assert.equal(
      resolveStartupAuthDecision({
        autoStartPreview: false,
        hasFirebaseConfig: true,
        firebaseUserEmail: null,
        persistedSession: { email: 'juan.bisaya@example.org', uid: 'uid-juan-789', signedInAt: 1700000000000 },
        localSignedInEmail: null,
      }),
      'enter_persisted_session'
    );

    assert.equal(
      resolveStartupAuthDecision({
        autoStartPreview: false,
        hasFirebaseConfig: false,
        firebaseUserEmail: null,
        persistedSession: null,
        localSignedInEmail: 'local.learner@example.com',
      }),
      'enter_local'
    );

    assert.equal(
      resolveStartupAuthDecision({
        autoStartPreview: false,
        hasFirebaseConfig: true,
        firebaseUserEmail: null,
        persistedSession: null,
        localSignedInEmail: null,
      }),
      'show_gate'
    );
  });
});
