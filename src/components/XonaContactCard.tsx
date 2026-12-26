import React from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import type { WorkerContact } from '../types';
import { normalizeBdPhoneForTel, normalizeBdPhoneForWhatsApp } from '../utils/xonaContacts';

interface XonaContactCardProps {
  contact: WorkerContact;
  lang: 'bn' | 'en';
}

/**
 * Simple glassy contact card for Xona chat:
 * Shows ONLY name on top, phone number, and Call / WhatsApp action buttons.
 * Zero extra text or badges.
 */
export const XonaContactCard: React.FC<XonaContactCardProps> = ({ contact, lang }) => {
  const telHref = `tel:${normalizeBdPhoneForTel(contact.phone)}`;
  const waHref = normalizeBdPhoneForWhatsApp(contact.phone);

  return (
    <div
      data-testid="xona-contact-card"
      className="w-full rounded-[20px] bg-white/75 dark:bg-slate-800/75 backdrop-blur-md border border-white/70 dark:border-slate-700/70 shadow-[0_8px_24px_-12px_rgba(6,78,59,0.28)] p-3.5"
    >
      <div className="min-w-0">
        <div
          data-testid="xona-contact-card-name"
          className="text-[15.5px] font-bold text-slate-900 dark:text-slate-100 leading-snug truncate"
        >
          {contact.fullName}
        </div>
        <div
          data-testid="xona-contact-card-phone"
          className="mt-0.5 text-[14px] font-semibold tracking-wide text-slate-700 dark:text-slate-200 tabular-nums"
        >
          {contact.phone}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          href={telHref}
          data-testid="xona-contact-call-btn"
          className="min-h-[42px] px-3 rounded-[14px] bg-gradient-to-br from-[#064E3B] to-[#059669] hover:from-[#047857] hover:to-[#10B981] text-white text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-[0.98]"
        >
          <Phone className="w-4 h-4 shrink-0" />
          <span>{lang === 'bn' ? 'কল করুন' : 'Call'}</span>
        </a>
        <a
          href={waHref || '#'}
          target="_blank"
          rel="noopener noreferrer"
          aria-disabled={!waHref}
          data-testid="xona-contact-whatsapp-btn"
          onClick={(e) => {
            if (!waHref) e.preventDefault();
          }}
          className="min-h-[42px] px-3 rounded-[14px] bg-[#16A34A] hover:bg-[#15803D] text-white text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition-transform active:scale-[0.98] aria-disabled:opacity-50 aria-disabled:pointer-events-none"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
