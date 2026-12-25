import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminRoutePath,
  canUnlinkProvider,
  classifyEmailTransferError,
  isAdminPortalPathname,
  parseAdminRoute,
  resolveRoleIndependentlyOfLoginMethod,
  validateTransferEmailInput,
} from './authSecurityLogic';
import { PRIMARY_SUPER_ADMIN_EMAIL } from './cloudSyncHelpers';

test('isAdminPortalPathname matches /admin-login, /admin, and /admin/* routes strictly', () => {
  assert.equal(isAdminPortalPathname('/admin-login'), true);
  assert.equal(isAdminPortalPathname('/admin-login/'), true);
  assert.equal(isAdminPortalPathname('/admin'), true);
  assert.equal(isAdminPortalPathname('/admin/'), true);
  assert.equal(isAdminPortalPathname('/admin/integrations'), true);
  assert.equal(isAdminPortalPathname('/admin/integrations/payverify'), true);
  assert.equal(isAdminPortalPathname('/ADMIN-LOGIN'), true);
  assert.equal(isAdminPortalPathname('/'), false);
  assert.equal(isAdminPortalPathname('/reset-password'), false);
  assert.equal(isAdminPortalPathname('/admin-help'), false);
  assert.equal(isAdminPortalPathname(''), false);
});

test('parseAdminRoute and buildAdminRoutePath round-trip integration sub-routes cleanly', () => {
  assert.deepEqual(parseAdminRoute('/admin/integrations/payverify'), {
    section: 'integrations',
    integrationId: 'payverify',
  });
  assert.deepEqual(parseAdminRoute('/admin/integrations/sendx_bd'), {
    section: 'integrations',
    integrationId: 'sendx_bd',
  });
  assert.deepEqual(parseAdminRoute('/admin/integrations'), {
    section: 'integrations',
    integrationId: null,
  });
  assert.equal(buildAdminRoutePath('integrations', 'payverify'), '/admin/integrations/payverify');
  assert.equal(buildAdminRoutePath('integrations', null), '/admin/integrations');
  assert.equal(buildAdminRoutePath('overview'), '/admin');
});

test('validateTransferEmailInput rejects empty, invalid, non-Gmail, and unchanged emails', () => {
  assert.equal(validateTransferEmailInput({ currentEmail: 'a@gmail.com', newEmail: '' }).valid, false);
  assert.equal(
    validateTransferEmailInput({ currentEmail: 'a@gmail.com', newEmail: 'not-an-email' }).valid,
    false
  );
  assert.equal(
    validateTransferEmailInput({ currentEmail: 'a@gmail.com', newEmail: 'user@yahoo.com' }).valid,
    false
  );
  assert.equal(
    validateTransferEmailInput({ currentEmail: 'a@gmail.com', newEmail: 'A@gmail.com' }).valid,
    false
  );
  const ok = validateTransferEmailInput({
    currentEmail: 'old@gmail.com',
    newEmail: '  NewWorker@Gmail.com ',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedEmail, 'newworker@gmail.com');
});

test('classifyEmailTransferError returns honest Bangla conflict message without merging', () => {
  const conflictBn = classifyEmailTransferError({ code: 'auth/email-already-in-use' }, 'bn');
  assert.match(conflictBn, /ইতিমধ্যে একটি অ্যাকাউন্ট/);
  assert.match(conflictBn, /একত্র বা মুছে ফেলা হবে না/);

  const reauthBn = classifyEmailTransferError({ code: 'auth/requires-recent-login' }, 'bn');
  assert.match(reauthBn, /পুনরায় লগইন/);

  const opBn = classifyEmailTransferError({ code: 'auth/operation-not-allowed' }, 'bn');
  assert.match(opBn, /Firebase Console/);
});

test('admin role is verified identically for Google and email+password and denied for non-admins', () => {
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'admin-1',
      email: PRIMARY_SUPER_ADMIN_EMAIL,
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }],
      hasAdminsDoc: false,
    }),
    'admin'
  );
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'admin-1',
      email: PRIMARY_SUPER_ADMIN_EMAIL,
      emailVerified: true,
      providerData: [{ providerId: 'password' }],
      hasAdminsDoc: false,
    }),
    'admin'
  );
  // Test/allowlisted admin via /admins/{uid} doc
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'test-admin-uid',
      email: 'test-admin@gmail.com',
      emailVerified: true,
      providerData: [{ providerId: 'password' }],
      hasAdminsDoc: true,
    }),
    'admin'
  );
  // Normal user denied
  assert.equal(
    resolveRoleIndependentlyOfLoginMethod({
      uid: 'worker-1',
      email: 'worker@gmail.com',
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }],
      hasAdminsDoc: false,
    }),
    'user'
  );
});

test('cannot unlink last remaining login method', () => {
  assert.equal(canUnlinkProvider('google.com', ['google.com']), false);
  assert.equal(canUnlinkProvider('password', ['password']), false);
  assert.equal(canUnlinkProvider('google.com', ['google.com', 'password']), true);
  assert.equal(canUnlinkProvider('password', ['google.com', 'password']), true);
});
