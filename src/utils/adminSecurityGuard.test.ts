import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_IDLE_TIMEOUT_MS,
  ADMIN_INVALID_CREDENTIALS_BN,
  ADMIN_REAUTH_WINDOW_MS,
  computeProgressiveLockoutSeconds,
  evaluateAdminLockoutState,
  isAdminSessionIdleExpired,
  isRecentReauthValid,
  mapAdminLoginErrorGeneric,
  maskEmailForSecurityLog,
  shouldBlockPasswordAdminLoginAfterReset,
} from './adminSecurityGuard';

test('progressive lockout scales cleanly after 2 free attempts', () => {
  assert.equal(computeProgressiveLockoutSeconds(0), 0);
  assert.equal(computeProgressiveLockoutSeconds(1), 0);
  assert.equal(computeProgressiveLockoutSeconds(2), 0);
  assert.equal(computeProgressiveLockoutSeconds(3), 15);
  assert.equal(computeProgressiveLockoutSeconds(4), 60);
  assert.equal(computeProgressiveLockoutSeconds(5), 180);
  assert.equal(computeProgressiveLockoutSeconds(6), 300);
  assert.equal(computeProgressiveLockoutSeconds(8), 900);
});

test('evaluateAdminLockoutState locks while timer active and unlocks once expired', () => {
  const now = 1_700_000_000_000;
  const locked = evaluateAdminLockoutState(
    { failedCount: 3, lockedUntilMs: now + 14_200, lastFailedAtMs: now },
    now
  );
  assert.equal(locked.locked, true);
  assert.equal(locked.remainingSeconds, 15);
  assert.match(locked.messageBn, /15 সেকেন্ড/);

  const unlocked = evaluateAdminLockoutState(
    { failedCount: 3, lockedUntilMs: now - 1000, lastFailedAtMs: now - 20_000 },
    now
  );
  assert.equal(unlocked.locked, false);
  assert.equal(unlocked.remainingSeconds, 0);
});

test('mapAdminLoginErrorGeneric never reveals whether an email exists', () => {
  const userNotFound = mapAdminLoginErrorGeneric({ code: 'auth/user-not-found' }, 'bn');
  const wrongPass = mapAdminLoginErrorGeneric({ code: 'auth/wrong-password' }, 'bn');
  const invalidCred = mapAdminLoginErrorGeneric({ code: 'auth/invalid-credential' }, 'bn');
  const invalidEmail = mapAdminLoginErrorGeneric({ code: 'auth/invalid-email' }, 'bn');
  assert.equal(userNotFound, ADMIN_INVALID_CREDENTIALS_BN);
  assert.equal(wrongPass, ADMIN_INVALID_CREDENTIALS_BN);
  assert.equal(invalidCred, ADMIN_INVALID_CREDENTIALS_BN);
  assert.equal(invalidEmail, ADMIN_INVALID_CREDENTIALS_BN);
});

test('admin idle session timeout triggers strictly at 30 minutes', () => {
  const start = 1_700_000_000_000;
  assert.equal(isAdminSessionIdleExpired(start, start + ADMIN_IDLE_TIMEOUT_MS - 1), false);
  assert.equal(isAdminSessionIdleExpired(start, start + ADMIN_IDLE_TIMEOUT_MS), true);
  assert.equal(isRecentReauthValid(start, start + ADMIN_REAUTH_WINDOW_MS - 1000), true);
  assert.equal(isRecentReauthValid(start, start + ADMIN_REAUTH_WINDOW_MS), false);
});

test('password reset alert blocks password-only admin login until cleared', () => {
  const alert = {
    id: 'r1',
    maskedEmail: 'sa***@gmail.com',
    emailNormalized: 'sadikulislam45974@gmail.com',
    resetAtIso: '2026-12-23T10:00:00.000Z',
    requiresGoogleReauth: true,
    source: 'user_app_reset_link' as const,
  };
  assert.equal(shouldBlockPasswordAdminLoginAfterReset('SADIKULISLAM45974@gmail.com', alert), true);
  assert.equal(shouldBlockPasswordAdminLoginAfterReset('worker@gmail.com', alert), false);
  assert.equal(shouldBlockPasswordAdminLoginAfterReset('sadikulislam45974@gmail.com', null), false);
});

test('maskEmailForSecurityLog hides local-part characters safely', () => {
  assert.equal(maskEmailForSecurityLog('sadikulislam45974@gmail.com'), 'sa***@gmail.com');
  assert.equal(maskEmailForSecurityLog('a@example.com'), 'a***@example.com');
  assert.equal(maskEmailForSecurityLog(''), 'unknown');
});
