import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  EMPTY_SOCIAL_LINKS,
  SOCIAL_URL_MAX_LENGTH,
  getVisibleSocialPlatforms,
  normalizeSocialUrl,
  sanitizeSocialLinks,
  validateSocialLinksForm,
} from './socialLinksHelpers.ts';

describe('Social Links Pure Helpers', () => {
  it('treats empty values and "#" placeholders as empty valid URLs', () => {
    assert.deepEqual(normalizeSocialUrl(''), { value: '', valid: true });
    assert.deepEqual(normalizeSocialUrl('   '), { value: '', valid: true });
    assert.deepEqual(normalizeSocialUrl('#'), { value: '', valid: true });
  });

  it('accepts valid https and http URLs and auto-prefixes bare domains', () => {
    assert.deepEqual(normalizeSocialUrl('https://facebook.com/shromiksathi'), {
      value: 'https://facebook.com/shromiksathi',
      valid: true,
    });
    assert.deepEqual(normalizeSocialUrl('http://youtube.com/@shromiksathi'), {
      value: 'http://youtube.com/@shromiksathi',
      valid: true,
    });
    assert.deepEqual(normalizeSocialUrl('wa.me/8801700000000'), {
      value: 'https://wa.me/8801700000000',
      valid: true,
    });
  });

  it('rejects unsafe protocols, whitespace, malformed strings, and oversized URLs', () => {
    assert.equal(normalizeSocialUrl('javascript:alert(1)').valid, false);
    assert.equal(normalizeSocialUrl('data:text/html,hi').valid, false);
    assert.equal(normalizeSocialUrl('vbscript:msgbox(1)').valid, false);
    assert.equal(normalizeSocialUrl('ftp://example.com').valid, false);
    assert.equal(normalizeSocialUrl('not a valid url').valid, false);
    assert.equal(
      normalizeSocialUrl(`https://example.com/${'a'.repeat(SOCIAL_URL_MAX_LENGTH)}`).valid,
      false
    );
  });

  it('returns an empty list when all four social links are empty', () => {
    assert.deepEqual(getVisibleSocialPlatforms(EMPTY_SOCIAL_LINKS), []);
    assert.deepEqual(
      getVisibleSocialPlatforms({
        facebook: '#',
        youtube: '',
        tiktok: '   ',
        whatsapp: '',
      }),
      []
    );
  });

  it('returns only configured platforms in stable order and ignores invalid values', () => {
    const visible = getVisibleSocialPlatforms(
      sanitizeSocialLinks({
        facebook: 'https://facebook.com/shromiksathi',
        youtube: '',
        tiktok: 'javascript:alert(1)',
        whatsapp: 'wa.me/8801711111111',
      })
    );
    assert.equal(visible.length, 2);
    assert.equal(visible[0].key, 'facebook');
    assert.equal(visible[0].href, 'https://facebook.com/shromiksathi');
    assert.equal(visible[1].key, 'whatsapp');
    assert.equal(visible[1].href, 'https://wa.me/8801711111111');
  });

  it('validates admin form drafts and reports invalid platform keys', () => {
    const res = validateSocialLinksForm({
      facebook: 'https://facebook.com/shromiksathi',
      youtube: 'not-a-domain',
      tiktok: '',
      whatsapp: 'https://wa.me/8801700000000',
    });
    assert.deepEqual(res.invalidKeys, ['youtube']);
    assert.equal(res.links.facebook, 'https://facebook.com/shromiksathi');
    assert.equal(res.links.tiktok, '');
    assert.equal(res.links.whatsapp, 'https://wa.me/8801700000000');
  });
});
