import React from 'react';
import { BookCheck } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';

interface WhyCitationLinkProps {
  sourceIds: string[];
  topic: string;
  label?: string;
  className?: string;
}

export function WhyCitationLink({
  sourceIds,
  topic,
  label = 'Why?',
  className = '',
}: WhyCitationLinkProps) {
  const { openCitationDrawer } = useAppState();

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openCitationDrawer(sourceIds, topic);
      }}
      title={`Inspect published sources (${sourceIds.join(', ')}) for ${topic}`}
      className={`inline-flex items-center gap-1 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors ${className}`}
    >
      <BookCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
      <span className="font-mono text-[10px] opacity-80">[{sourceIds.join(',')}]</span>
    </button>
  );
}
