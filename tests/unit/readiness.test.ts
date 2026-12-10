import { describe, expect, it } from 'vitest';
import {
  evaluateApprovalReadiness,
  isClaimRequiredForApproval,
  type ApprovalGateClaimInput,
} from '../../shared/approvalGate.ts';
import { validateEngineeringReason } from '../../shared/validation.ts';

function makeClaim(
  overrides: Partial<ApprovalGateClaimInput> & { id: string }
): ApprovalGateClaimInput {
  return {
    label: overrides.id,
    section: 'Operating Conditions',
    kind: 'input',
    value: '85',
    unit: '°C',
    state: 'draft',
    status: 'compliant',
    mdsStatus: 'draft',
    ...overrides,
  };
}

describe('Step 6.1: Approval Readiness Gate unit tests', () => {
  it('returns null readiness and canApprove=false when 0 required items exist', () => {
    const res = evaluateApprovalReadiness([]);
    expect(res.required).toBe(0);
    expect(res.resolved).toBe(0);
    expect(res.readiness).toBeNull();
    expect(res.readinessScore).toBe(0);
    expect(res.blockers).toHaveLength(0);
    expect(res.canApprove).toBe(false);
    expect(res.unresolvedFlagsCount).toBe(0);
  });

  it('computes 0/3 -> 0%, 1/3 -> 33%, 2/3 -> 66% (floored), 3/3 -> 100%', () => {
    const c1 = makeClaim({
      id: 'pds-temp',
      state: 'flagged',
      status: 'unclear',
      mdsStatus: 'needs_review',
    });
    const c2 = makeClaim({
      id: 'pds-viscosity',
      state: 'abstained',
      status: 'unclear',
      value: null,
      mdsStatus: 'abstained',
    });
    const c3 = makeClaim({
      id: 'pds-seal-flush',
      status: 'missing',
      value: null,
      mdsStatus: 'needs_review',
    });

    const r0 = evaluateApprovalReadiness([c1, c2, c3]);
    expect(r0.resolved).toBe(0);
    expect(r0.required).toBe(3);
    expect(r0.readiness).toBe(0);
    expect(r0.blockers).toHaveLength(3);
    expect(r0.unresolvedFlagsCount).toBe(3);
    expect(r0.canApprove).toBe(false);

    const c1Done = makeClaim({
      id: 'pds-temp',
      state: 'draft',
      status: 'compliant',
      mdsStatus: 'overridden',
      value: '110',
    });
    const r1 = evaluateApprovalReadiness([c1Done, c2, c3]);
    expect(r1.resolved).toBe(1);
    expect(r1.required).toBe(3);
    expect(r1.readiness).toBe(33); // floor(33.33)
    expect(r1.blockers).toHaveLength(2);
    expect(r1.canApprove).toBe(false);

    const c2Done = makeClaim({
      id: 'pds-viscosity',
      state: 'draft',
      status: 'compliant',
      mdsStatus: 'overridden',
      value: '3.2',
      unit: 'cP',
    });
    const r2 = evaluateApprovalReadiness([c1Done, c2Done, c3]);
    expect(r2.resolved).toBe(2);
    expect(r2.required).toBe(3);
    expect(r2.readiness).toBe(66); // floor(66.66) — NEVER rounds to 67
    expect(r2.blockers).toHaveLength(1);
    expect(r2.canApprove).toBe(false);

    const c3Done = makeClaim({
      id: 'pds-seal-flush',
      state: 'draft',
      status: 'compliant',
      mdsStatus: 'overridden',
      value: 'API Plan 32',
      unit: '',
    });
    const r3 = evaluateApprovalReadiness([c1Done, c2Done, c3Done]);
    expect(r3.resolved).toBe(3);
    expect(r3.required).toBe(3);
    expect(r3.readiness).toBe(100);
    expect(r3.blockers).toHaveLength(0);
    expect(r3.canApprove).toBe(true);
  });

  it('never rounds up to 100 while any blocker exists (caps at 99%)', () => {
    const claims: ApprovalGateClaimInput[] = [];
    for (let i = 0; i < 199; i++) {
      claims.push(makeClaim({ id: `req-ok-${i}`, value: '10' }));
    }
    claims.push(
      makeClaim({
        id: 'pds-seal-flush',
        status: 'missing',
        value: null,
        mdsStatus: 'needs_review',
      })
    );

    const res = evaluateApprovalReadiness(claims);
    expect(res.required).toBe(200);
    expect(res.resolved).toBe(199);
    expect(res.blockers).toHaveLength(1);
    expect(res.readiness).toBe(99);
    expect(res.canApprove).toBe(false);
  });

  it('ignores optional items (required: false) even when missing or flagged', () => {
    const reqOk = makeClaim({ id: 'pds-flow', value: '113.56' });
    const optionalMissing = makeClaim({
      id: 'opt-note',
      required: false,
      status: 'missing',
      value: null,
      mdsStatus: 'needs_review',
    });
    expect(isClaimRequiredForApproval(optionalMissing)).toBe(false);
    const res = evaluateApprovalReadiness([reqOk, optionalMissing]);
    expect(res.required).toBe(1);
    expect(res.resolved).toBe(1);
    expect(res.readiness).toBe(100);
    expect(res.blockers).toHaveLength(0);
    expect(res.canApprove).toBe(true);
  });

  it('allows Open Item and N/A waivers on non-critical fields, but blocks N/A on critical fields', () => {
    const nonCritOpen = makeClaim({
      id: 'pds-seal-flush',
      value: 'Open Item (TBC)',
      mdsStatus: 'open_item',
      isOpenItem: true,
    });
    const nonCritNa = makeClaim({
      id: 'pds-viscosity',
      value: 'N/A',
      mdsStatus: 'not_applicable',
      isNotApplicable: true,
    });
    const resOk = evaluateApprovalReadiness([nonCritOpen, nonCritNa]);
    expect(resOk.resolved).toBe(2);
    expect(resOk.required).toBe(2);
    expect(resOk.readiness).toBe(100);
    expect(resOk.canApprove).toBe(true);

    // Critical field marked N/A must remain a blocker
    const critNa = makeClaim({
      id: 'pds-temp',
      value: 'N/A',
      mdsStatus: 'not_applicable',
      isNotApplicable: true,
    });
    const resBlocked = evaluateApprovalReadiness([critNa]);
    expect(resBlocked.resolved).toBe(0);
    expect(resBlocked.readiness).toBe(0);
    expect(resBlocked.blockers).toHaveLength(1);
    expect(resBlocked.blockers[0].kind).toBe('critical_waiver_forbidden');
    expect(resBlocked.canApprove).toBe(false);
  });

  it('counts stale items as unresolved blockers', () => {
    const cOk = makeClaim({ id: 'pds-flow', value: '113.56' });
    const cStale = makeClaim({
      id: 'mds-design-temp',
      state: 'stale',
      status: 'stale',
      mdsStatus: 'stale',
      value: '135',
    });
    const res = evaluateApprovalReadiness([cOk, cStale]);
    expect(res.resolved).toBe(1);
    expect(res.required).toBe(2);
    expect(res.readiness).toBe(50);
    expect(res.blockers).toHaveLength(1);
    expect(res.blockers[0].kind).toBe('stale');
    expect(res.canApprove).toBe(false);
  });

  it('keeps canApprove === (blockers.length === 0 && required > 0) and badge === blockers.length', () => {
    const sets: ApprovalGateClaimInput[][] = [
      [],
      [makeClaim({ id: 'pds-flow' })],
      [
        makeClaim({ id: 'pds-flow' }),
        makeClaim({ id: 'pds-temp', state: 'flagged', mdsStatus: 'needs_review' }),
      ],
    ];
    for (const s of sets) {
      const r = evaluateApprovalReadiness(s);
      expect(r.canApprove).toBe(r.blockers.length === 0 && r.required > 0);
      expect(r.unresolvedFlagsCount).toBe(r.blockers.length);
    }
  });
});

describe('Reason validation rules', () => {
  it('rejects filler, repeated chars, short notes, and single words', () => {
    for (const bad of [
      'done',
      'ok',
      'asdf',
      'aaaaaaaaaa',
      'too short',
      'done ok asdf',
      'same same same',
    ]) {
      const check = validateEngineeringReason(bad, 'Source checked', true);
      expect(check.ok, `Expected "${bad}" to be rejected`).toBe(false);
      expect(check.error).toBeTruthy();
    }
  });

  it('accepts clear plain-English engineering reasons', () => {
    const ok = validateEngineeringReason(
      'Footnote gives the upset condition, so it governs',
      'Source checked',
      true
    );
    expect(ok.ok).toBe(true);
    expect(ok.charCount).toBeGreaterThanOrEqual(10);
    expect(ok.wordCount).toBeGreaterThanOrEqual(3);
    expect(ok.combinedReason).toBe(
      'Source checked: Footnote gives the upset condition, so it governs'
    );
  });
});
