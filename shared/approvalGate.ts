import { getParamDef } from './parameterRegistry.ts';

export type MdsLifecycleStatus =
  | 'draft'
  | 'needs_review'
  | 'abstained'
  | 'overridden'
  | 'open_item'
  | 'not_applicable'
  | 'approved'
  | 'stale';

export interface ApprovalGateClaimInput {
  id: string;
  label: string;
  section: string;
  kind: 'input' | 'derived';
  value: string | number | null;
  unit?: string;
  state: 'draft' | 'flagged' | 'abstained' | 'approved' | 'stale';
  status?: string;
  mdsStatus?: MdsLifecycleStatus;
  /** Explicit override for whether this field counts toward approval readiness (defaults to registry definition, true) */
  required?: boolean;
  requiresEngineerInput?: boolean;
  unitMissing?: boolean;
  warning?: string;
  warningConfirmed?: boolean;
  isNotApplicable?: boolean;
  isOpenItem?: boolean;
}

export interface ApprovalGateRuleInput {
  id: string;
  name: string;
  enabled: boolean;
  targetClaimId: string;
}

export interface ApprovalBlocker {
  claimId: string;
  label: string;
  section: string;
  kind:
    | 'empty_mds'
    | 'missing'
    | 'unit_needed'
    | 'conflict'
    | 'abstained'
    | 'stale'
    | 'unconfirmed_warning'
    | 'disabled_rule'
    | 'critical_waiver_forbidden';
  message: string;
}

export interface ApprovalReadinessResult {
  /** Integer 0..100 computed via Math.floor(100 * resolved / required), or null when required === 0 */
  readiness: number | null;
  /** Number of required items resolved with no open blocker */
  resolved: number;
  /** Total number of required items evaluated */
  required: number;
  /** Ordered list of remaining blockers preventing approval */
  blockers: ApprovalBlocker[];
  /** True iff required > 0 and blockers.length === 0 */
  canApprove: boolean;
  /** Backwards-compatible numeric readiness (0 when readiness is null) */
  readinessScore: number;
  /** Alias for blockers.length */
  unresolvedFlagsCount: number;
  /** Alias for resolved */
  readyCount: number;
  /** Alias for required */
  totalCount: number;
}

export const APPROVAL_READINESS_FORMULA_TOOLTIP =
  'Readiness = floor(100 × resolved required items ÷ total required items). Optional items are excluded. Never rounds up to 100% while any blocker remains.';

export function isClaimRequiredForApproval(c: ApprovalGateClaimInput): boolean {
  if (typeof c.required === 'boolean') return c.required;
  const def = getParamDef(c.id);
  return def.required !== false;
}

export function evaluateApprovalReadiness(
  claims: ApprovalGateClaimInput[],
  rules: ApprovalGateRuleInput[] = []
): ApprovalReadinessResult {
  const requiredClaims = claims.filter(isClaimRequiredForApproval);

  if (requiredClaims.length === 0) {
    return {
      readiness: null,
      resolved: 0,
      required: 0,
      blockers: [],
      canApprove: false,
      readinessScore: 0,
      unresolvedFlagsCount: 0,
      readyCount: 0,
      totalCount: 0,
    };
  }

  const blockers: ApprovalBlocker[] = [];
  let resolved = 0;

  const disabledTargetMap = new Map<string, ApprovalGateRuleInput>();
  for (const r of rules) {
    if (!r.enabled) {
      disabledTargetMap.set(r.targetClaimId, r);
    }
  }

  for (const c of requiredClaims) {
    const def = getParamDef(c.id);
    const isWaived = Boolean(
      c.isNotApplicable ||
        c.mdsStatus === 'not_applicable' ||
        c.isOpenItem ||
        c.mdsStatus === 'open_item'
    );

    // Critical parameters can never be skipped via N/A or Open Item
    if (isWaived && def.critical) {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'critical_waiver_forbidden',
        message: `${c.label} is safety-critical and cannot be waived or left open.`,
      });
      continue;
    }

    if (c.state === 'stale' || c.mdsStatus === 'stale') {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'stale',
        message: `${c.label} is marked Stale after an upstream change and must be re-evaluated.`,
      });
      continue;
    }

    const disabledRule = disabledTargetMap.get(c.id);
    if (disabledRule && !isWaived && c.mdsStatus !== 'overridden' && c.state !== 'approved') {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'disabled_rule',
        message: `${c.label}: rule ${disabledRule.id} (${disabledRule.name}) is disabled; override or re-enable rule.`,
      });
      continue;
    }

    // Non-critical field explicitly marked N/A or Open Item counts as resolved
    if (isWaived) {
      resolved += 1;
      continue;
    }

    if (c.unitMissing) {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'unit_needed',
        message: `${c.label} has value ${c.value ?? ''} without a unit; select a valid unit.`,
      });
      continue;
    }

    if (c.state === 'abstained' || c.mdsStatus === 'abstained') {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'abstained',
        message: `${c.label} has an ambiguous reading; confirm the governing value.`,
      });
      continue;
    }

    if (c.warning && !c.warningConfirmed) {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'unconfirmed_warning',
        message: `${c.label} is outside the typical range and requires confirmation.`,
      });
      continue;
    }

    const hasVal = c.value !== null && c.value !== undefined && String(c.value).trim() !== '';
    if (c.status === 'missing' || !hasVal) {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'missing',
        message: `${c.label} is missing; enter a value${def.allowOpenItem ? ', mark N/A, or accept as an open item' : ''}.`,
      });
      continue;
    }

    if (c.state === 'flagged' || c.mdsStatus === 'needs_review' || c.requiresEngineerInput) {
      blockers.push({
        claimId: c.id,
        label: c.label,
        section: c.section,
        kind: 'conflict',
        message: `${c.label} requires engineering review and resolution.`,
      });
      continue;
    }

    resolved += 1;
  }

  const required = requiredClaims.length;
  const unresolvedFlagsCount = blockers.length;

  // Floor percentage; NEVER report 100 while any blocker remains
  let readiness = Math.floor((100 * resolved) / required);
  if (unresolvedFlagsCount > 0 && readiness >= 100) {
    readiness = 99;
  }

  return {
    readiness,
    resolved,
    required,
    blockers,
    canApprove: unresolvedFlagsCount === 0 && required > 0,
    readinessScore: readiness,
    unresolvedFlagsCount,
    readyCount: resolved,
    totalCount: required,
  };
}
