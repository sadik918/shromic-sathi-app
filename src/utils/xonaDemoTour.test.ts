import test from 'node:test';
import assert from 'node:assert/strict';
import {
  XONA_TOUR_DEFINITIONS,
  computeSpotlightPlacement,
  resolveXonaDemoTour,
} from './xonaDemoTour.ts';

test('Prompt 61: every major tab and More sub-view resolves to a grounded Bangla demo tour with real selectors', () => {
  const mainTabs = ['dashboard', 'attendance', 'overtime', 'salary', 'expenses', 'more'];
  for (const tabId of mainTabs) {
    const tour = resolveXonaDemoTour(tabId);
    assert.equal(tour.tabId, tabId);
    assert.ok(tour.steps.length >= 2, `Expected >=2 steps for ${tabId}`);
    for (const s of tour.steps) {
      assert.ok(s.selectors.length >= 1);
      assert.ok(s.titleBn.length > 0 && s.textBn.length > 10 && s.voiceBn.length > 10);
      assert.ok(s.mockLabelBn.length > 0);
    }
  }

  // Salary tour covers exact owner-requested real sections: hero, breakdown, পেয়েছি যোগ, payslip
  const sal = XONA_TOUR_DEFINITIONS.salary;
  assert.equal(sal.steps.length, 5);
  assert.ok(sal.steps.some((s) => s.selectors.includes('[data-testid="salary-hero-card"]')));
  assert.ok(sal.steps.some((s) => s.selectors.includes('[data-testid="salary-breakdown-card"]')));
  assert.ok(sal.steps.some((s) => s.selectors.includes('[data-testid="add-received-payment-btn"]')));
  assert.ok(sal.steps.some((s) => s.selectors.includes('[data-testid="salary-payslip-checker-card"]')));

  // Sub-views work too
  const subViews = [
    'personal_loans',
    'calculator',
    'documents',
    'reports',
    'subscriptions',
    'contacts',
    'factory',
    'alarm',
    'support',
    'profile',
  ];
  for (const sv of subViews) {
    const t = resolveXonaDemoTour(sv);
    assert.equal(t.tabId, sv);
    assert.ok(t.steps.length >= 2);
  }
});

test('Prompt 61: spotlight tooltip fits 375px mobile above bottom nav and uses side placement on desktop', () => {
  // Mobile 375x812 with target near bottom
  const mobileBottom = computeSpotlightPlacement({
    target: { top: 560, left: 16, width: 343, height: 80 },
    viewportWidth: 375,
    viewportHeight: 812,
    isMobile: true,
    bottomReservedPx: 154,
    tooltipHeight: 196,
  });
  assert.ok(mobileBottom.left >= 12);
  assert.ok(mobileBottom.left + mobileBottom.width <= 363);
  assert.ok(mobileBottom.top >= 12);
  // Tooltip bottom MUST stay above reserved mobile bottom nav + mini bar
  assert.ok(mobileBottom.top + 196 <= 812 - 154);

  // Desktop 1280x800 with room to the right -> prefers side tooltip
  const desktopSide = computeSpotlightPlacement({
    target: { top: 180, left: 120, width: 520, height: 140 },
    viewportWidth: 1280,
    viewportHeight: 800,
    isMobile: false,
    bottomReservedPx: 88,
    tooltipHeight: 196,
  });
  assert.equal(desktopSide.side, 'right');
  assert.ok(desktopSide.left > 640);
  assert.ok(desktopSide.left + desktopSide.width <= 1260);
});
