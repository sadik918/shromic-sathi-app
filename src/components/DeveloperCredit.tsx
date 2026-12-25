import React from 'react';

export interface DeveloperCreditProps {
  /** Use 'onDark' on always-dark surfaces such as the deep-emerald login footer or dark admin gate. */
  tone?: 'auto' | 'onDark';
  /** Extra spacing classes supplied by parent container. */
  className?: string;
}

const XADIK_URL = 'https://xadik-bd.web.app';

/**
 * Permanent, hardcoded developer attribution footer line.
 * Pure HTML/CSS geometric wordmark reproducing the owner's XADIK emblem
 * (no image files, no SVG elements, no external assets).
 * Intentionally untranslated across BN/EN modes.
 */
export const DeveloperCredit: React.FC<DeveloperCreditProps> = ({
  tone = 'auto',
  className = '',
}) => {
  const isOnDark = tone === 'onDark';

  const hairlineLeftClass = isOnDark
    ? 'bg-gradient-to-l from-cyan-400/50 via-teal-400/18 to-transparent'
    : 'bg-gradient-to-l from-teal-600/45 via-cyan-600/18 to-transparent dark:from-cyan-400/50 dark:via-teal-400/18 dark:to-transparent';

  const hairlineRightClass = isOnDark
    ? 'bg-gradient-to-r from-cyan-400/50 via-teal-400/18 to-transparent'
    : 'bg-gradient-to-r from-teal-600/45 via-cyan-600/18 to-transparent dark:from-cyan-400/50 dark:via-teal-400/18 dark:to-transparent';

  const labelClass = isOnDark
    ? 'text-[#a3b5b2]/80'
    : 'text-slate-500/90 dark:text-[#a3b5b2]/80';

  const xGlowClass = isOnDark
    ? 'drop-shadow-[0_0_5px_rgba(34,211,238,0.38)]'
    : 'dark:drop-shadow-[0_0_5px_rgba(34,211,238,0.38)]';

  const xMainGradient = isOnDark
    ? 'bg-[linear-gradient(148deg,#e8fffb_0%,#5de8d8_20%,#1fd5f0_48%,#0ab0df_76%,#0783b5_100%)]'
    : 'bg-[linear-gradient(148deg,#14b8a6_0%,#06b6d4_52%,#0e7490_100%)] dark:bg-[linear-gradient(148deg,#e8fffb_0%,#5de8d8_20%,#1fd5f0_48%,#0ab0df_76%,#0783b5_100%)]';

  const xTopRightGradient = isOnDark
    ? 'bg-[linear-gradient(205deg,#e4fdff_0%,#42ddfb_48%,#08b4e3_100%)]'
    : 'bg-[linear-gradient(205deg,#22d3ee_0%,#06b6d4_55%,#0e7490_100%)] dark:bg-[linear-gradient(205deg,#e4fdff_0%,#42ddfb_48%,#08b4e3_100%)]';

  const xBottomLeftGradient = isOnDark
    ? 'bg-[linear-gradient(28deg,#1bd4bc_0%,#12ab99_55%,#0c8694_100%)]'
    : 'bg-[linear-gradient(28deg,#0f766e_0%,#0d9488_55%,#0891b2_100%)] dark:bg-[linear-gradient(28deg,#1bd4bc_0%,#12ab99_55%,#0c8694_100%)]';

  const ivoryGradient = isOnDark
    ? 'bg-[linear-gradient(180deg,#ffffff_0%,#faf8f4_38%,#e0dad0_72%,#b2ada2_100%)]'
    : 'bg-[linear-gradient(180deg,#0f172a_0%,#1e293b_55%,#475569_100%)] dark:bg-[linear-gradient(180deg,#ffffff_0%,#faf8f4_38%,#e0dad0_72%,#b2ada2_100%)]';

  const dMaskBackground = isOnDark
    ? '[background-image:linear-gradient(180deg,#ffffff_0%,#faf8f4_38%,#e0dad0_72%,#b2ada2_100%)] [background-origin:border-box] [background-clip:border-box]'
    : '[background-image:linear-gradient(180deg,#0f172a_0%,#1e293b_55%,#475569_100%)] [background-origin:border-box] [background-clip:border-box] dark:[background-image:linear-gradient(180deg,#ffffff_0%,#faf8f4_38%,#e0dad0_72%,#b2ada2_100%)]';

  const aAccentClass = isOnDark
    ? 'bg-gradient-to-r from-[#2ee6cf] via-[#22d3ee] to-[#06b6d4] shadow-[0_0_4px_rgba(34,211,238,0.55)]'
    : 'bg-gradient-to-r from-[#0d9488] via-[#06b6d4] to-[#0891b2] dark:from-[#2ee6cf] dark:via-[#22d3ee] dark:to-[#06b6d4] dark:shadow-[0_0_4px_rgba(34,211,238,0.55)]';

  const focusOffsetClass = isOnDark
    ? 'focus-visible:ring-offset-[#064E3B]'
    : 'focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-950';

  return (
    <div
      data-testid="developer-credit-footer"
      className={`w-full flex items-center justify-center gap-2.5 sm:gap-3 px-2 pb-[env(safe-area-inset-bottom)] select-none whitespace-nowrap no-print ${className}`}
    >
      {/* Left fading hairline */}
      <span
        aria-hidden="true"
        className={`h-px w-7 min-[380px]:w-10 sm:w-16 shrink-0 ${hairlineLeftClass}`}
      />

      {/* Single-line attribution */}
      <span className="inline-flex items-center gap-2 whitespace-nowrap">
        <span
          className={`text-[10px] sm:text-[10.5px] font-medium tracking-[0.03em] leading-none translate-y-[1px] ${labelClass}`}
        >
          Developed by
        </span>

        <a
          href={XADIK_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="developer-credit-link"
          aria-label="Developed by XADIK — opens in a new tab"
          className={`inline-flex items-end text-[11px] sm:text-[12px] leading-none rounded-sm transition-[filter] duration-150 hover:brightness-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-2 ${focusOffsetClass}`}
        >
          <span className="sr-only">XADIK</span>

          {/* X — taller woven ribbon diagonal X (exact parallel CSS polygons, zero SVG/images) */}
          <span
            aria-hidden="true"
            className={`relative inline-block w-[1.16em] h-[1.2em] mr-[0.11em] shrink-0 ${xGlowClass}`}
          >
            {/* Top-right back arm (mathematically parallel diagonal gap) */}
            <span
              className={`absolute inset-0 [clip-path:polygon(74%_0%,100%_0%,67.1%_44.5%,54.1%_26.9%)] ${xTopRightGradient}`}
            />
            {/* Bottom-left back arm (mathematically parallel diagonal gap) */}
            <span
              className={`absolute inset-0 [clip-path:polygon(32.9%_55.5%,45.9%_73.1%,26%_100%,0%_100%)] ${xBottomLeftGradient}`}
            />
            {/* Front continuous top-left to bottom-right ribbon */}
            <span
              className={`absolute inset-0 [clip-path:polygon(0%_0%,26%_0%,100%_100%,74%_100%)] ${xMainGradient}`}
            />
          </span>

          {/* A — geometric hollow apex with floating glowing cyan crossbar */}
          <span
            aria-hidden="true"
            className="relative inline-block w-[0.98em] h-[0.96em] mr-[0.12em] shrink-0"
          >
            <span
              className={`absolute inset-0 [clip-path:polygon(0%_100%,37%_0%,63%_0%,100%_100%,77%_100%,50%_22%,23%_100%)] ${ivoryGradient}`}
            />
            <span
              className={`absolute left-[31%] right-[31%] bottom-[11.5%] h-[13.5%] rounded-[1px] ${aAccentClass}`}
            />
          </span>

          {/* D — smooth wide geometric D with truly transparent masked counter */}
          <span
            aria-hidden="true"
            className={`relative inline-block w-[0.86em] h-[0.96em] mr-[0.14em] shrink-0 border-[0.18em] border-transparent rounded-r-[0.44em] [-webkit-mask-image:linear-gradient(#fff,#fff),linear-gradient(#fff,#fff)] [mask-image:linear-gradient(#fff,#fff),linear-gradient(#fff,#fff)] [-webkit-mask-clip:padding-box,border-box] [mask-clip:padding-box,border-box] [-webkit-mask-origin:padding-box,border-box] [mask-origin:padding-box,border-box] [-webkit-mask-composite:xor] [mask-composite:exclude] ${dMaskBackground}`}
          />

          {/* I — crisp vertical bar with subtle chamfered top-left corner */}
          <span
            aria-hidden="true"
            className={`relative inline-block w-[0.19em] h-[0.96em] mr-[0.15em] shrink-0 [clip-path:polygon(0%_15%,46%_0%,100%_0%,100%_100%,0%_100%)] ${ivoryGradient}`}
          />

          {/* K — straight left stem + detached geometric chevron */}
          <span
            aria-hidden="true"
            className="relative inline-block w-[0.87em] h-[0.96em] shrink-0"
          >
            <span
              className={`absolute left-0 top-0 bottom-0 w-[22%] ${ivoryGradient}`}
            />
            <span
              className={`absolute left-[29%] right-0 top-0 bottom-0 [clip-path:polygon(70%_0%,100%_0%,33%_50%,100%_100%,70%_100%,0%_50%)] ${ivoryGradient}`}
            />
          </span>
        </a>
      </span>

      {/* Right fading hairline */}
      <span
        aria-hidden="true"
        className={`h-px w-7 min-[380px]:w-10 sm:w-16 shrink-0 ${hairlineRightClass}`}
      />
    </div>
  );
};

export default DeveloperCredit;
