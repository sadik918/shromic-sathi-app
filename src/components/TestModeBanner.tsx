import React from 'react';
import { isTestHostname, TEST_MODE_BANNER_TEXT_BN } from '../utils/firebaseEnvironment';

export const TestModeBanner: React.FC = () => {
  if (!isTestHostname()) {
    return null;
  }

  return (
    <div
      role="status"
      data-testid="test-mode-banner"
      aria-label={TEST_MODE_BANNER_TEXT_BN}
      className="sticky top-0 z-[100] h-8 min-h-[32px] max-h-[32px] w-full bg-[#F59E0B] text-slate-950 flex items-center justify-center px-2 border-b border-amber-600/25 select-none no-print shrink-0 overflow-hidden"
    >
      <span className="text-[13px] font-bold leading-none whitespace-nowrap tracking-normal text-center">
        {TEST_MODE_BANNER_TEXT_BN}
      </span>
    </div>
  );
};
