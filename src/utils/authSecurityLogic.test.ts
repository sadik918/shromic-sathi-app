import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN,
  MIN_ACCOUNT_PASSWORD_LENGTH,
  canUnlinkProvider,
  classifyMfaAvailabilityError,
  classifyTotpVerificationError,
  evaluatePasswordStrength,
  extractProviderIds,
  isValidTotpCode,
  resolveLoginMethodsState,
  resolveRoleIndependentlyOfLoginMethod,
  sanitizeTotpCodeInput,
  validateChangePasswordInput,
  validateSetPasswordInput,
} from './authSecurityLogic';
import { PRIMARY_SUPER_ADMIN_EMAIL } from './cloudSyncHelpers';

test('authSecurityLogic: evaluatePasswordStrength scores empty, weak, medium, and strong passwords', () => {
  assert.equal(evaluatePasswordStrength('').level, 'empty');
  assert.equal(evaluatePasswordStrength('12345').level, 'weak');
  assert.equal(evaluatePasswordStrength('abcdef').level, 'weak');
  assert.equal(evaluatePasswordStrength('abc12345').level, 'medium');
  assert.equal(evaluatePasswordStrength('Strong@Pass2026').level, 'strong');
});

test('authSecurityLogic: resolveLoginMethodsState surfaces true googleEmail when linked', () => {
  const linked = resolveLoginMethodsState({
    uid: 'uid_g',
    email: 'new@gmail.com',
    emailVerified: true,
    providerData: [
      { providerId: 'password', email: 'new@gmail.com' },
      { providerId: 'google.com', email: 'linked-google@gmail.com' },
    ],
    enrolledFactors: [],
  });
  assert.equal(linked.googleEmail, 'linked-google@gmail.com');

  const unlinked = resolveLoginMethodsState({
    uid: 'uid_p',
    email: 'onlypass@gmail.com',
    emailVerified: true,
    providerData: [{ providerId: 'password', email: 'onlypass@gmail.com' }],
    enrolledFactors: [],
  });
  assert.equal(unlinked.googleEmail, '');
});

test('authSecurityLogic: extractProviderIds and resolveLoginMethodsState accurately reflect connected methods', () => {
  assert.deepEqual(extractProviderIds(null), []);
  assert.deepEqual(
    extractProviderIds([
      { providerId: 'password' },
      { providerId: 'google.com' },
      { providerId: 'password' },
    ]),
    ['password', 'google.com']
  );

  // Email+password only account
  const passwordOnly = resolveLoginMethodsState({
    uid: 'uid_1',
    email: 'worker@example.com',
    emailVerified: false,
    providerData: [{ providerId: 'password' }],
    enrolledFactors: [],
  });
  assert.equal(passwordOnly.hasGoogle, false);
  assert.equal(passwordOnly.hasPassword, true);
  assert.equal(passwordOnly.googleStatusLabelBn, 'সংযুক্ত নয়');
  assert.equal(passwordOnly.passwordStatusLabelBn, 'সেট করা আছে');
  assert.equal(passwordOnly.canLinkGoogle, true);
  assert.equal(passwordOnly.canUnlinkGoogle, false);
  assert.equal(passwordOnly.canSetPassword, false);
  assert.equal(passwordOnly.canChangePassword, true);
  assert.equal(passwordOnly.isTotpEnrolled, false);

  // Google-only account (can set password, CANNOT unlink Google because it is the only method)
  const googleOnly = resolveLoginMethodsState({
    uid: 'uid_2',
    email: 'worker@gmail.com',
    emailVerified: true,
    providerData: [{ providerId: 'google.com' }],
    enrolledFactors: [],
  });
  assert.equal(googleOnly.hasGoogle, true);
  assert.equal(googleOnly.hasPassword, false);
  assert.equal(googleOnly.googleStatusLabelBn, 'সংযুক্ত');
  assert.equal(googleOnly.passwordStatusLabelBn, 'সেট করা নেই');
  assert.equal(googleOnly.canLinkGoogle, false);
  assert.equal(googleOnly.canUnlinkGoogle, false);
  assert.equal(googleOnly.canSetPassword, true);
  assert.equal(googleOnly.canChangePassword, false);

  // Both connected + TOTP enrolled
  const linkedAccount = resolveLoginMethodsState({
    uid: 'uid_3',
    email: 'both@gmail.com',
    emailVerified: true,
    providerData: [{ providerId: 'google.com' }, { providerId: 'password' }],
    enrolledFactors: [{ uid: 'mfa_totp_1', factorId: 'totp', displayName: 'Authenticator' }],
  });
  assert.equal(linkedAccount.hasGoogle, true);
  assert.equal(linkedAccount.hasPassword, true);
  assert.equal(linkedAccount.canUnlinkGoogle, true);
  assert.equal(linkedAccount.canSetPassword, false);
  assert.equal(linkedAccount.canChangePassword, true);
  assert.equal(linkedAccount.isTotpEnrolled, true);
});

test('authSecurityLogic: at least one login method always remains (unlink guard)', () => {
  assert.equal(canUnlinkProvider('google.com', ['google.com']), false);
  assert.equal(canUnlinkProvider('password', ['password']), false);
  assert.equal(canUnlinkProvider('google.com', ['password']), false);
  assert.equal(canUnlinkProvider('google.com', ['google.com', 'password']), true);
  assert.equal(canUnlinkProvider('password', ['google.com', 'password']), true);
});

test('authSecurityLogic: password validation enforces minimum 6 characters cleanly in Bangla', () => {
  assert.equal(MIN_ACCOUNT_PASSWORD_LENGTH, 6);

  const tooShortSet = validateSetPasswordInput({
    newPassword: '12345',
    confirmPassword: '12345',
  });
  assert.equal(tooShortSet.valid, false);
  assert.match(tooShortSet.errorBn || '', /৬ অক্ষরের/);

  const mismatchSet = validateSetPasswordInput({
    newPassword: 'abcdef',
    confirmPassword: 'abcdeg',
  });
  assert.equal(mismatchSet.valid, false);

  const validSixCharSet = validateSetPasswordInput({
    newPassword: 'secret',
    confirmPassword: 'secret',
  });
  assert.equal(validSixCharSet.valid, true);

  // Change password validation
  const missingCurrent = validateChangePasswordInput({
    requiresCurrentPassword: true,
    currentPassword: '',
    newPassword: 'newpass',
    confirmPassword: 'newpass',
  });
  assert.equal(missingCurrent.valid, false);

  const sameAsOld = validateChangePasswordInput({
    requiresCurrentPassword: true,
    currentPassword: 'old123',
    newPassword: 'old123',
    confirmPassword: 'old123',
  });
  assert.equal(sameAsOld.valid, false);

  const shortNew = validateChangePasswordInput({
    requiresCurrentPassword: true,
    currentPassword: 'old123',
    newPassword: '12345',
    confirmPassword: '12345',
  });
  assert.equal(shortNew.valid, false);
  assert.match(shortNew.errorBn || '', /৬ অক্ষরের/);

  const validChange = validateChangePasswordInput({
    requiresCurrentPassword: true,
    currentPassword: 'old123',
    newPassword: 'new123',
    confirmPassword: 'new123',
  });
  assert.equal(validChange.valid, true);
});

test('authSecurityLogic: MFA classifier detects disabled Identity Platform and returns exact honest Bangla note', () => {
  const opNotAllowed = classifyMfaAvailabilityError({ code: 'auth/operation-not-allowed' });
  assert.equal(opNotAllowed.status, 'identity_platform_required');
  assert.equal(opNotAllowed.mfaAvailable, false);
  assert.equal(opNotAllowed.messageBn, IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN);

  const totpMsg = classifyMfaAvailabilityError({
    message: 'FirebaseError: TOTP MFA is not enabled for this project.',
  });
  assert.equal(totpMsg.mfaAvailable, false);
  assert.equal(totpMsg.messageBn, IDENTITY_PLATFORM_MFA_REQUIRED_NOTE_BN);

  const unverifiedEmail = classifyMfaAvailabilityError({ code: 'auth/unverified-email' });
  assert.equal(unverifiedEmail.status, 'unverified_email');
  assert.equal(unverifiedEmail.mfaAvailable, true);

  assert.match(
    classifyTotpVerificationError({ code: 'auth/invalid-verification-code' }, 'bn'),
    /৬ সংখ্যার কোড/
  );
  assert.equal(sanitizeTotpCodeInput('12a 34b5678'), '123456');
  assert.equal(isValidTotpCode('123456'), true);
  assert.equal(isValidTotpCode('12345'), false);
});

test('authSecurityLogic: user/admin role comes strictly from Firestore/identity record, independent of login method', () => {
  // Super Admin signing in with Google -> admin
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'admin_uid_1',
      email: PRIMARY_SUPER_ADMIN_EMAIL,
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }],
      hasAdminsDoc: true,
    }),
    'admin'
  );

  // Same Super Admin UID signing in with email+password -> still admin
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'admin_uid_1',
      email: PRIMARY_SUPER_ADMIN_EMAIL,
      emailVerified: true,
      providerData: [{ providerId: 'password' }, { providerId: 'google.com' }],
      hasAdminsDoc: true,
    }),
    'admin'
  );

  // Admin listed in /admins/{uid} -> admin regardless of provider
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'mod_uid_2',
      email: 'ops@example.com',
      emailVerified: true,
      providerData: [{ providerId: 'password' }],
      hasAdminsDoc: true,
    }),
    'admin'
  );

  // Ordinary worker using Google or email+password -> user
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'worker_uid_3',
      email: 'worker@gmail.com',
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }, { providerId: 'password' }],
      hasAdminsDoc: false,
    }),
    'user'
  );
});
