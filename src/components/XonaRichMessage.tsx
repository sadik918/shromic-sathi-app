import React, { useMemo, useState } from 'react';
import { Check, Copy, AlertTriangle, Info } from 'lucide-react';
import type { Language } from '../types';
import { normalizeTextForXonaTts, type XonaRichBlock } from '../utils/xonaGuide';

interface XonaRichMessageProps {
  text: string;
  lang: Language;
  richBlocks?: XonaRichBlock[];
  isStreaming?: boolean;
  isLongCopyable?: boolean;
}

type ParsedBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'divider' }
  | { kind: 'quote'; text: string; tone: 'note' | 'warning' }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: Array<{ marker: string; text: string }> }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'paragraph'; text: string };

const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;
const DIVIDER_RE = /^\s*([-*_]){3,}\s*$/;
const HEADING_RE = /^\s{0,3}(#{1,4})\s+(.+?)\s*#*$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;
const UL_RE = /^\s*[-*•]\s+(.+)$/;
const OL_RE = /^\s*([0-9০-৯]+)[.)]\s+(.+)$/;

function splitTableRow(line: string): string[] {
  let clean = line.trim();
  if (clean.startsWith('|')) clean = clean.slice(1);
  if (clean.endsWith('|')) clean = clean.slice(0, -1);
  return clean.split('|').map((cell) => cell.trim());
}

/**
 * Pure, XSS-safe markdown block parser tailored for Bangla/English Xona responses.
 * Never outputs raw markdown tokens into the DOM.
 */
function parseRichBlocks(raw: string): ParsedBlock[] {
  const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (DIVIDER_RE.test(trimmed)) {
      blocks.push({ kind: 'divider' });
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(HEADING_RE);
    if (headingMatch) {
      blocks.push({
        kind: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      i += 1;
      continue;
    }

    // Markdown table detection (header row + separator row)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      TABLE_SEP_RE.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        if (!TABLE_SEP_RE.test(lines[i].trim())) {
          rows.push(splitTableRow(lines[i]));
        }
        i += 1;
      }
      if (headers.length > 0) {
        blocks.push({ kind: 'table', headers, rows });
        continue;
      }
    }

    if (QUOTE_RE.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i].trim())) {
        const m = lines[i].trim().match(QUOTE_RE);
        if (m) quoteLines.push(m[1].trim());
        i += 1;
      }
      const joined = quoteLines.join(' ').trim();
      const isWarning = /(⚠️|সতর্কতা|সাবধান|warning|caution|বিঃদ্রঃ)/i.test(joined);
      blocks.push({
        kind: 'quote',
        text: joined,
        tone: isWarning ? 'warning' : 'note',
      });
      continue;
    }

    if (OL_RE.test(trimmed)) {
      const items: Array<{ marker: string; text: string }> = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(OL_RE);
        if (!m) break;
        items.push({ marker: m[1], text: m[2].trim() });
        i += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    if (UL_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(UL_RE);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    // Standalone warning note without `>`
    if (/^(?:⚠️|সতর্কতা\s*:|warning\s*:)/i.test(trimmed)) {
      blocks.push({ kind: 'quote', text: trimmed, tone: 'warning' });
      i += 1;
      continue;
    }

    // Paragraph (collapse contiguous plain lines until a structural line starts)
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        DIVIDER_RE.test(next) ||
        HEADING_RE.test(next) ||
        QUOTE_RE.test(next) ||
        UL_RE.test(next) ||
        OL_RE.test(next) ||
        (next.includes('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1].trim()))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    blocks.push({ kind: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

/**
 * Safe inline renderer for **bold**, `code`, and stray mid-stream markdown tokens.
 * Strips dangling `*` or `` ` `` while streaming so raw markdown never flickers visually.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const input = String(text || '');
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const plain = input.slice(lastIndex, match.index).replace(/\*\*/g, '').replace(/`/g, '');
      if (plain) nodes.push(plain);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-extrabold text-[#064E3B] dark:text-emerald-200"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-[#047857] dark:text-emerald-200 text-[13.5px] font-semibold tabular-nums"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else {
      nodes.push(
        <strong
          key={`${keyPrefix}-em-${idx}`}
          className="font-bold text-slate-900 dark:text-white"
        >
          {token.slice(1, -1)}
        </strong>
      );
    }
    lastIndex = tokenRe.lastIndex;
    idx += 1;
  }

  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex).replace(/\*\*/g, '').replace(/`/g, '');
    if (tail) nodes.push(tail);
  }

  return nodes;
}

const PROGRESS_TONE_BAR: Record<NonNullable<Extract<XonaRichBlock, { type: 'progress' }>['tone']>, string> = {
  emerald: 'bg-[#059669]',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
};

const CHART_TONE_BAR: Record<NonNullable<Extract<XonaRichBlock, { type: 'mini_chart' }>['items'][number]['tone']>, string> = {
  emerald: 'bg-[#059669]',
  teal: 'bg-teal-500',
  amber: 'bg-amber-500',
  sky: 'bg-sky-500',
  rose: 'bg-rose-500',
};

const CHART_TONE_HEX: Record<NonNullable<Extract<XonaRichBlock, { type: 'mini_chart' }>['items'][number]['tone']>, string> = {
  emerald: '#059669',
  teal: '#14b8a6',
  amber: '#f59e0b',
  sky: '#0ea5e9',
  rose: '#f43f5e',
};

const StructuredBlockView: React.FC<{ block: XonaRichBlock; index: number }> = ({ block, index }) => {
  if (block.type === 'table') {
    return (
      <div
        data-testid="xona-rich-table"
        className="mt-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-900/70 overflow-hidden"
      >
        {block.title && (
          <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-700/80 text-[12.5px] font-extrabold text-[#064E3B] dark:text-emerald-300">
            {block.title}
          </div>
        )}
        <div className="overflow-x-auto max-w-full">
          <table className="w-full min-w-[220px] text-left border-collapse text-[13.5px]">
            <thead>
              <tr className="bg-emerald-50/80 dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200">
                {block.headers.map((h, hi) => (
                  <th
                    key={`h-${index}-${hi}`}
                    className={`px-3 py-2 font-extrabold whitespace-nowrap border-b border-slate-200/80 dark:border-slate-700/80 ${
                      hi > 0 ? 'text-right' : ''
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, ri) => {
                const isLastHighlight = block.highlightLastRow && ri === block.rows.length - 1;
                return (
                  <tr
                    key={`r-${index}-${ri}`}
                    className={`${
                      isLastHighlight
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/35 font-extrabold text-[#064E3B] dark:text-emerald-200'
                        : 'text-slate-800 dark:text-slate-100'
                    } ${ri > 0 ? 'border-t border-slate-100 dark:border-slate-800' : ''}`}
                  >
                    {row.map((cell, ci) => (
                      <td
                        key={`c-${index}-${ri}-${ci}`}
                        className={`px-3 py-2 whitespace-nowrap ${
                          ci > 0 ? 'text-right tabular-nums font-semibold' : ''
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (block.type === 'progress') {
    const pct = Math.max(0, Math.min(100, Math.round(block.percent)));
    const barClass = PROGRESS_TONE_BAR[block.tone || 'emerald'];
    return (
      <div
        data-testid="xona-rich-progress"
        className="mt-2.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-900/70 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 text-[13px]">
          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
            {block.label}
          </span>
          <span className="font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums shrink-0">
            {block.valueLabel}
          </span>
        </div>
        <div className="w-full h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${barClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        {block.subtext && (
          <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-snug">
            {block.subtext}
          </p>
        )}
      </div>
    );
  }

  if (block.variant === 'donut') {
    const totalVal = Math.max(
      1,
      block.items.reduce((acc, it) => acc + Math.max(0, Number(it.value) || 0), 0)
    );
    const radius = 33;
    const circumference = 2 * Math.PI * radius;
    let accumOffset = 0;

    return (
      <div
        data-testid="xona-rich-chart"
        className="mt-2.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-900/70 space-y-2.5"
      >
        <div className="text-[12.5px] font-extrabold text-[#064E3B] dark:text-emerald-300">
          {block.title}
        </div>
        <div className="flex items-center gap-3">
          <div className="relative w-[84px] h-[84px] shrink-0 flex items-center justify-center">
            <svg
              data-testid="xona-rich-donut-svg"
              viewBox="0 0 88 88"
              className="w-full h-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-slate-200/80 dark:text-slate-700"
              />
              {block.items.map((item, ii) => {
                const share = Math.max(0, Number(item.value) || 0) / totalVal;
                const arcLen = Math.max(share * circumference, share > 0 ? 3 : 0);
                const offset = -accumOffset;
                accumOffset += share * circumference;
                const strokeHex = CHART_TONE_HEX[item.tone || 'emerald'];
                return (
                  <circle
                    key={`dn-${index}-${ii}`}
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    stroke={strokeHex}
                    strokeWidth="12"
                    strokeDasharray={`${arcLen} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                  />
                );
              })}
            </svg>
            {(block.centerValue || block.centerLabel) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-1 pointer-events-none">
                {block.centerLabel && (
                  <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-none">
                    {block.centerLabel}
                  </span>
                )}
                {block.centerValue && (
                  <span className="text-[10.5px] font-extrabold text-[#064E3B] dark:text-emerald-300 tabular-nums leading-tight mt-0.5 whitespace-nowrap">
                    {block.centerValue}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-1.5">
            {block.items.map((item, ii) => {
              const pct = Math.max(4, Math.min(100, Math.round(item.percent)));
              const barClass = CHART_TONE_BAR[item.tone || 'emerald'];
              return (
                <div key={`dl-${index}-${ii}`} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-semibold min-w-0 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${barClass}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="text-slate-900 dark:text-white font-bold tabular-nums shrink-0">
                      {item.valueLabel}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200/75 dark:bg-slate-700/90 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="xona-rich-chart"
      className="mt-2.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-900/70 space-y-2.5"
    >
      <div className="text-[12.5px] font-extrabold text-[#064E3B] dark:text-emerald-300">
        {block.title}
      </div>
      {/* Compact vertical column mini bar chart */}
      <div
        data-testid="xona-rich-bar-chart"
        className="grid gap-2 pt-2 px-1 items-end"
        style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(block.items.length, 5))}, minmax(0, 1fr))` }}
      >
        {block.items.slice(0, 5).map((item, ii) => {
          const pct = Number(item.value) <= 0 ? 0 : Math.max(8, Math.min(100, Math.round(item.percent)));
          const barClass = CHART_TONE_BAR[item.tone || 'emerald'];
          return (
            <div key={`bc-${index}-${ii}`} className="flex flex-col items-center min-w-0">
              <span className="text-[10px] font-extrabold text-slate-800 dark:text-slate-100 tabular-nums whitespace-nowrap mb-1">
                {item.valueLabel}
              </span>
              <div className="w-full max-w-[36px] h-[64px] rounded-xl bg-slate-200/70 dark:bg-slate-800 flex items-end justify-center p-1 overflow-hidden">
                <div
                  className={`w-full rounded-lg transition-all duration-500 ${barClass}`}
                  style={{ height: `${pct}%` }}
                />
              </div>
              <span className="mt-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-full text-center">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const XonaRichMessage: React.FC<XonaRichMessageProps> = ({
  text,
  lang,
  richBlocks,
  isStreaming = false,
  isLongCopyable,
}) => {
  const isBn = lang === 'bn';
  const [copied, setCopied] = useState(false);

  const parsedBlocks = useMemo(() => parseRichBlocks(text), [text]);
  const hasRichBlocks = Array.isArray(richBlocks) && richBlocks.length > 0;
  const hasMarkdownTable = parsedBlocks.some((b) => b.kind === 'table');
  const showCopy =
    !isStreaming &&
    (isLongCopyable ?? (text.length >= 140 || hasRichBlocks || hasMarkdownTable));

  const handleCopy = async () => {
    try {
      const plain = normalizeTextForXonaTts(text);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plain);
      } else {
        const ta = document.createElement('textarea');
        ta.value = plain;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-2 text-[15px] leading-[1.62] select-text break-words min-w-0">
      {parsedBlocks.map((block, idx) => {
        if (block.kind === 'divider') {
          return (
            <hr
              key={`blk-${idx}`}
              className="border-t border-slate-200/90 dark:border-slate-700/90 my-1.5"
            />
          );
        }

        if (block.kind === 'heading') {
          return (
            <h4
              key={`blk-${idx}`}
              className={`${
                block.level <= 2 ? 'text-[15.5px]' : 'text-[14.5px]'
              } font-extrabold text-[#064E3B] dark:text-emerald-300 leading-snug ${
                idx > 0 ? 'pt-1' : ''
              }`}
            >
              {renderInline(block.text, `hd-${idx}`)}
            </h4>
          );
        }

        if (block.kind === 'quote') {
          const isWarn = block.tone === 'warning';
          return (
            <div
              key={`blk-${idx}`}
              className={`px-3 py-2 rounded-xl border text-[13.5px] leading-[1.52] flex items-start gap-2 ${
                isWarn
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200'
                  : 'bg-[#ECFDF5]/80 dark:bg-emerald-950/40 border-[#A7F3D0] dark:border-emerald-800/70 text-[#064E3B] dark:text-emerald-200'
              }`}
            >
              {isWarn ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              ) : (
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#059669] dark:text-emerald-400" />
              )}
              <div className="min-w-0 flex-1">{renderInline(block.text, `qt-${idx}`)}</div>
            </div>
          );
        }

        if (block.kind === 'ol') {
          return (
            <ol key={`blk-${idx}`} className="space-y-1.5 pl-0.5">
              {block.items.map((item, ii) => (
                <li key={`ol-${idx}-${ii}`} className="flex items-start gap-2">
                  <span className="mt-0.5 w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-[#064E3B] dark:text-emerald-200 text-[12px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                    {item.marker}
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderInline(item.text, `ol-${idx}-${ii}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        if (block.kind === 'ul') {
          return (
            <ul key={`blk-${idx}`} className="space-y-1 pl-1">
              {block.items.map((item, ii) => (
                <li key={`ul-${idx}-${ii}`} className="flex items-start gap-2">
                  <span className="mt-[9px] w-1.5 h-1.5 rounded-full bg-[#059669] dark:bg-emerald-400 shrink-0" />
                  <span className="min-w-0 flex-1">
                    {renderInline(item, `ul-${idx}-${ii}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.kind === 'table') {
          return (
            <div
              key={`blk-${idx}`}
              className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-[#FFFBF2] dark:bg-slate-900/70 overflow-hidden"
            >
              <div className="overflow-x-auto max-w-full">
                <table className="w-full min-w-[220px] text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="bg-emerald-50/80 dark:bg-emerald-950/50 text-[#064E3B] dark:text-emerald-200">
                      {block.headers.map((h, hi) => (
                        <th
                          key={`mh-${idx}-${hi}`}
                          className="px-3 py-2 font-extrabold whitespace-nowrap border-b border-slate-200/80 dark:border-slate-700/80"
                        >
                          {renderInline(h, `mhi-${idx}-${hi}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr
                        key={`mr-${idx}-${ri}`}
                        className={`text-slate-800 dark:text-slate-100 ${
                          ri > 0 ? 'border-t border-slate-100 dark:border-slate-800' : ''
                        }`}
                      >
                        {row.map((cell, ci) => (
                          <td
                            key={`mc-${idx}-${ri}-${ci}`}
                            className={`px-3 py-2 whitespace-nowrap ${
                              ci > 0 ? 'tabular-nums' : ''
                            }`}
                          >
                            {renderInline(cell, `mci-${idx}-${ri}-${ci}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }

        return (
          <p key={`blk-${idx}`} className="leading-[1.62]">
            {renderInline(block.text, `p-${idx}`)}
            {isStreaming && idx === parsedBlocks.length - 1 && (
              <span
                aria-hidden="true"
                className="inline-block w-[2px] h-[16px] ml-0.5 align-middle bg-[#059669] dark:bg-emerald-400 animate-pulse"
              />
            )}
          </p>
        );
      })}

      {/* Structured rich cards (table / progress / mini chart) appear once text reaches end */}
      {!isStreaming &&
        hasRichBlocks &&
        richBlocks!.map((block, idx) => (
          <StructuredBlockView key={`rb-${idx}`} block={block} index={idx} />
        ))}

      {/* Copy action on longer / structured replies */}
      {showCopy && (
        <div className="pt-1 flex justify-end">
          <button
            type="button"
            data-testid="xona-copy-btn"
            onClick={handleCopy}
            className="min-h-[30px] px-2.5 rounded-full bg-slate-100 dark:bg-slate-700/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-600 dark:text-slate-300 hover:text-[#064E3B] dark:hover:text-emerald-200 text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#059669]" />
                <span>{isBn ? 'কপি হয়েছে' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{isBn ? 'কপি' : 'Copy'}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
