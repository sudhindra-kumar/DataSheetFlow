import { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { ENGINEERING_GLOSSARY } from '../data/jargon';

interface JargonTooltipProps {
  term: keyof typeof ENGINEERING_GLOSSARY | string;
  inlineLabel?: string;
}

export function JargonTooltip({ term, inlineLabel }: JargonTooltipProps) {
  const [open, setOpen] = useState(false);
  const entry = ENGINEERING_GLOSSARY[term];
  if (!entry) return inlineLabel ? <span>{inlineLabel}</span> : null;

  return (
    <span className="relative inline-flex items-center gap-1 align-middle">
      {inlineLabel && <span>{inlineLabel}</span>}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onBlur={() => setOpen(false)}
        aria-label={`Explain ${entry.fullName}`}
        className="inline-flex h-4 w-4 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--accent)] transition-colors"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="dsf-surface-strong absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 p-3 text-left text-xs font-normal leading-relaxed text-[var(--text)] shadow-xl"
        >
          <span className="block font-semibold text-[var(--accent)]">
            {entry.term} — {entry.fullName}
          </span>
          <span className="mt-1 block text-[var(--text-muted)]">{entry.definition}</span>
        </span>
      )}
    </span>
  );
}
