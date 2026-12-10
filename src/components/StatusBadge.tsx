import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  MinusCircle,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { Claim, SemanticStatus } from '../types/datasheet';

export type PlainMdsStatus = 'ready' | 'check' | 'empty' | 'stale' | 'approved';

export function derivePlainMdsStatus(claim: Claim): PlainMdsStatus {
  if (claim.state === 'stale' || claim.mdsStatus === 'stale') return 'stale';
  if (claim.state === 'approved' || claim.mdsStatus === 'approved') return 'approved';
  if (claim.isNotApplicable || claim.mdsStatus === 'not_applicable') return 'ready';
  if (claim.isOpenItem || claim.mdsStatus === 'open_item') return 'ready';
  if (
    claim.status === 'missing' ||
    claim.value === null ||
    claim.value === undefined ||
    String(claim.value).trim() === ''
  ) {
    return 'empty';
  }
  if (
    claim.state === 'abstained' ||
    claim.state === 'flagged' ||
    claim.mdsStatus === 'abstained' ||
    claim.mdsStatus === 'needs_review' ||
    claim.unitMissing ||
    (claim.warning && !claim.warningConfirmed) ||
    claim.requiresEngineerInput
  ) {
    return 'check';
  }
  return 'ready';
}

interface StatusBadgeProps {
  status: SemanticStatus;
  labelOverride?: string;
  compact?: boolean;
}

const SEMANTIC_STYLE: Record<
  SemanticStatus,
  { label: string; color: string; bg: string; border: string; Icon: typeof CheckCircle2 }
> = {
  compliant: {
    label: 'Compliant',
    color: 'var(--status-compliant)',
    bg: 'var(--status-compliant-bg)',
    border: 'var(--status-compliant-border)',
    Icon: CheckCircle2,
  },
  approved: {
    label: 'Approved',
    color: 'var(--status-compliant)',
    bg: 'var(--status-compliant-bg)',
    border: 'var(--status-compliant-border)',
    Icon: ShieldCheck,
  },
  deviating: {
    label: 'Deviating',
    color: 'var(--status-deviating)',
    bg: 'var(--status-deviating-bg)',
    border: 'var(--status-deviating-border)',
    Icon: XCircle,
  },
  unclear: {
    label: 'Unclear',
    color: 'var(--status-unclear)',
    bg: 'var(--status-unclear-bg)',
    border: 'var(--status-unclear-border)',
    Icon: AlertTriangle,
  },
  missing: {
    label: 'Missing',
    color: 'var(--status-missing)',
    bg: 'var(--status-missing-bg)',
    border: 'var(--status-missing-border)',
    Icon: MinusCircle,
  },
  stale: {
    label: 'Stale',
    color: 'var(--status-stale)',
    bg: 'var(--status-stale-bg)',
    border: 'var(--status-stale-border)',
    Icon: Clock,
  },
};

export function StatusBadge({ status, labelOverride, compact = false }: StatusBadgeProps) {
  const cfg = SEMANTIC_STYLE[status] ?? SEMANTIC_STYLE.unclear;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border font-mono font-medium uppercase tracking-[0.06em] whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px]'
      }`}
      style={{
        color: cfg.color,
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
      }}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{labelOverride ?? cfg.label}</span>
    </span>
  );
}

const PLAIN_MDS_STYLE: Record<
  PlainMdsStatus,
  { label: string; color: string; bg: string; border: string; Icon: typeof CheckCircle2 }
> = {
  ready: {
    label: 'Ready',
    color: 'var(--status-compliant)',
    bg: 'var(--status-compliant-bg)',
    border: 'var(--status-compliant-border)',
    Icon: CheckCircle2,
  },
  approved: {
    label: 'Approved',
    color: 'var(--status-compliant)',
    bg: 'var(--status-compliant-bg)',
    border: 'var(--status-compliant-border)',
    Icon: ShieldCheck,
  },
  check: {
    label: 'Needs review',
    color: 'var(--status-unclear)',
    bg: 'var(--status-unclear-bg)',
    border: 'var(--status-unclear-border)',
    Icon: AlertTriangle,
  },
  empty: {
    label: 'Empty',
    color: 'var(--status-missing)',
    bg: 'var(--status-missing-bg)',
    border: 'var(--status-missing-border)',
    Icon: HelpCircle,
  },
  stale: {
    label: 'Stale',
    color: 'var(--status-stale)',
    bg: 'var(--status-stale-bg)',
    border: 'var(--status-stale-border)',
    Icon: Clock,
  },
};

export function PlainMdsStatusBadge({
  status,
  compact = false,
  labelOverride,
}: {
  status: PlainMdsStatus;
  compact?: boolean;
  labelOverride?: string;
}) {
  const cfg = PLAIN_MDS_STYLE[status] ?? PLAIN_MDS_STYLE.check;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border font-mono font-medium uppercase tracking-[0.06em] whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[10px]'
      }`}
      style={{
        color: cfg.color,
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
      }}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} aria-hidden="true" />
      <span>{labelOverride ?? cfg.label}</span>
    </span>
  );
}
