import { describe, expect, it } from 'vitest';
import { getDb } from '../../server/db/schema.ts';
import { normalizeUnitValueServer } from '../../server/lib/units.ts';
import { calculateVendorPhysicsServer } from '../../server/lib/physics.ts';
import { appendAuditEntry, listAuditEntries } from '../../server/lib/audit.ts';
import { resolveMaterialRules } from '../../server/lib/materials.ts';
import { getAiStatus, resetAiRuntimeStatusForTests } from '../../server/lib/aiStatus.ts';
import {
  ReferenceServiceError,
  exportReferencesBibtex,
  exportReferencesCsv,
  exportReferencesMarkdown,
  getReferencesOverview,
  recordReferenceCheck,
} from '../../server/lib/references.ts';
import {
  SCANNED_PDF_UNSUPPORTED_MESSAGE,
  parsePdsBuffer,
  validateFileMagicBytes,
} from '../../server/lib/parser.ts';
import { evaluateProjectRulesDb } from '../../server/lib/rules.ts';
import {
  evaluateProjectVendorsDb,
  normalizeWeightsTo100,
  scoreProjectVendorsServer,
} from '../../server/lib/scoring.ts';
import {
  normalizeUnitValueShared,
  validateParameterInput,
  validateStructuredReason,
} from '../../shared/validation.ts';
import {
  normalizeNumericString,
  parseAmbiguousCandidatePair,
  parseSmartNumberAndUnit,
} from '../../shared/numberParser.ts';
import { evaluateApprovalReadiness } from '../../shared/approvalGate.ts';
import {
  DEFAULT_TCO_SETTINGS,
  computeLifetimeEnergyCost,
  computeVendorTcoSummary,
} from '../../shared/tco.ts';
import {
  ALL_FLAG_CONSEQUENCE_TYPES,
  buildConsequenceSentence,
  countWords,
} from '../../shared/consequences.ts';
import {
  ALL_EMPTY_REASON_CODES,
  buildEmptyReason,
  validateReasonSentence,
} from '../../shared/reasonLabels.ts';

function createMemoryDb() {
  return getDb(':memory:');
}

describe('Step 0: Deterministic Unit Conversions & Parameter Guards', () => {
  it('converts 500 GPM (US) accurately to m3/h, 212 °F to 100 °C, and rejects dimension mismatch', () => {
    const flow = normalizeUnitValueServer(500, 'GPM (US)', 'flow');
    expect(flow.ok).toBe(true);
    expect(flow.normalizedUnit).toBe('m3/h');
    expect(flow.normalizedValue).toBeCloseTo(113.56, 1);

    const temp = normalizeUnitValueServer(212, '°F', 'temperature');
    expect(temp.ok).toBe(true);
    expect(temp.normalizedValue).toBeCloseTo(100, 1);

    const press = normalizeUnitValueServer(58.015, 'psi', 'pressure');
    expect(press.ok).toBe(true);
    expect(press.normalizedValue).toBeCloseTo(4.0, 2);

    const mismatch = normalizeUnitValueServer(500, 'psi', 'flow');
    expect(mismatch.ok).toBe(false);
    expect(mismatch.normalizedValue).toBeNull();
    expect(mismatch.error).toBe('DIMENSION_MISMATCH');
  });

  it('validates dimensionless pH, hard bounds, plausible warnings, text parameters, and structured reasons', () => {
    for (const unit of ['', '-', 'pH', 'ph']) {
      const ok = validateParameterInput('pds-ph', '3.5', unit);
      expect(ok.ok).toBe(true);
      expect(ok.normalizedUnit).toBe('pH');
    }
    expect(validateParameterInput('pds-ph', '14.5', '').ok).toBe(false);
    expect(validateParameterInput('pds-density', '67666', 'kg/m3').ok).toBe(false);
    expect(validateParameterInput('pds-density', '300', 'kg/m3', false).needsWarningConfirmation).toBe(true);
    expect(validateParameterInput('pds-density', '300', 'kg/m3', true).ok).toBe(true);
    expect(validateParameterInput('pds-fluid', '333 kg/m3', '').ok).toBe(false);
    expect(validateParameterInput('pds-fluid', 'Acidic Wastewater', '').ok).toBe(true);
    expect(validateStructuredReason({ reasonCategory: 'Other', reasonNote: 'fvv' }).ok).toBe(false);
    expect(
      validateStructuredReason({
        reasonCategory: 'Source checked',
        reasonNote: 'Verified against process stream table',
      }).ok
    ).toBe(true);
  });

  it('parses numbers cleanly and never misreads slash units as ambiguous pairs', () => {
    expect(normalizeNumericString('1,5')).toBeCloseTo(1.5, 4);
    expect(normalizeNumericString('1,234.56')).toBeCloseTo(1234.56, 4);
    expect(parseSmartNumberAndUnit('500 GPM').value).toBe(500);
    expect(parseAmbiguousCandidatePair('100 m3/h').isAmbiguous).toBe(false);
    const ambig = parseAmbiguousCandidatePair('1.2 / 1.8?');
    expect(ambig.isAmbiguous).toBe(true);
    expect(ambig.candidateA).toBe('1.2');
    expect(ambig.candidateB).toBe('1.8');
  });
});

describe('Step 0.3: Append-Only Idempotent History Log (No Hash Chain)', () => {
  it('writes plain-language entries and deduplicates identical idempotency keys', () => {
    const db = createMemoryDb();
    const first = appendAuditEntry(db, {
      projectId: 'proj-p101a',
      actor: 'Elena Vance',
      role: 'Process Engineer',
      action: 'conflict',
      field: 'Operating Temperature',
      summary: 'Resolved temperature conflict to 110 °C',
      beforeValue: '85 °C / 110 °C',
      afterValue: '110 °C',
      reason: 'Footnote governs upset regeneration',
      sourceRef: 'P-101A_PDS_RevA.pdf p.1',
      actionKey: 'conflict:proj-p101a:pds-temp:opt-110',
    });

    const duplicate = appendAuditEntry(db, {
      projectId: 'proj-p101a',
      actor: 'Elena Vance',
      role: 'Process Engineer',
      action: 'conflict',
      field: 'Operating Temperature',
      summary: 'Resolved temperature conflict to 110 °C',
      beforeValue: '85 °C / 110 °C',
      afterValue: '110 °C',
      reason: 'Footnote governs upset regeneration',
      sourceRef: 'P-101A_PDS_RevA.pdf p.1',
      actionKey: 'conflict:proj-p101a:pds-temp:opt-110',
    });

    expect(duplicate.id).toBe(first.id);
    const list = listAuditEntries(db, 'proj-p101a');
    expect(list.length).toBe(1);
    expect(list[0].actor).toBe('Elena Vance');
    expect(list[0].action).toBe('conflict');
  });
});

describe('Step 0.6: Scanned PDF Refusal (No OCR) & File Magic Bytes', () => {
  it('validates file magic bytes and rejects scanned/blank-text PDFs with the exact Step 0.6 message', async () => {
    expect(validateFileMagicBytes(Buffer.from('%PDF-1.7\n...'), '.pdf').ok).toBe(true);
    expect(validateFileMagicBytes(Buffer.from('not a pdf'), '.pdf').ok).toBe(false);
    expect(validateFileMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]), '.xlsx').ok).toBe(true);

    // Minimal valid PDF with zero text layer (simulated scanned image PDF)
    const blankPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF',
      'utf-8'
    );
    const parsed = await parsePdsBuffer(blankPdf, 'scanned_pds.pdf');
    expect(parsed.isScannedPdf).toBe(true);
    expect(parsed.scannedMessage).toBe(SCANNED_PDF_UNSUPPORTED_MESSAGE);
    expect(parsed.claims.length).toBe(0);
  });
});

describe('Step 0.7: Reduced Materials Seed List (Not a Standard)', () => {
  it('enforces the 3 demo rules and labels the table as a seed list', () => {
    const accept316L = resolveMaterialRules('m1', 'Vendor A', '316L', '304L or better');
    expect(accept316L.verdict).toBe('Identical');
    expect(accept316L.seedListNotice?.toLowerCase()).toContain('seed list');

    const reject304 = resolveMaterialRules('m2', 'Vendor B', '304', '304L or better');
    expect(reject304.verdict).toBe('Not equivalent');

    const cf3m = resolveMaterialRules('m3', 'Vendor C', 'ASTM A351 CF3M', '316L');
    expect(cf3m.verdict).toBe('Equivalent with conditions');
    expect(cf3m.conditions?.toLowerCase()).toContain('certificate');

    const unknown = resolveMaterialRules('m4', 'Vendor X', 'Hastelloy C276', '316L');
    expect(unknown.verdict).toBe('Unclear');
  });
});

describe('Step 0.4 & Step 1: Normalized Weighted Scoring & 10-Year Lifetime Energy Cost (TCO)', () => {
  it('computes exact 10-year energy cost formula and updates when assumptions change', () => {
    // 1.0 kW * 8000 h/yr * 10 yrs * 8.00 = 640,000
    const base = computeLifetimeEnergyCost(1.0, DEFAULT_TCO_SETTINGS);
    expect(base).toBe(640000);

    const doubled = computeLifetimeEnergyCost(1.0, {
      ...DEFAULT_TCO_SETTINGS,
      tariffPerKwh: 16.0,
    });
    expect(doubled).toBe(1280000);

    // Missing shaft power (missing efficiency) -> null, never estimated
    expect(computeLifetimeEnergyCost(null, DEFAULT_TCO_SETTINGS)).toBeNull();
  });

  it('flags Cheapest to buy vs Lowest 10-year total and handles missing vendor efficiency cleanly', () => {
    const summary = computeVendorTcoSummary(
      [
        {
          vendorId: 'v-a',
          vendorName: 'Vendor A',
          shortName: 'Vendor A',
          purchasePrice: 48500,
          shaftPowerKw: 16.72,
          efficiencyPct: 74,
        },
        {
          vendorId: 'v-b',
          vendorName: 'Vendor B',
          shortName: 'Vendor B',
          purchasePrice: 42000,
          shaftPowerKw: 18.8,
          efficiencyPct: 70,
        },
        {
          vendorId: 'v-c',
          vendorName: 'Vendor C',
          shortName: 'Vendor C',
          purchasePrice: 45000,
          shaftPowerKw: null,
          efficiencyPct: null,
        },
      ],
      DEFAULT_TCO_SETTINGS
    );

    const a = summary.rows.find((r) => r.vendorId === 'v-a')!;
    const b = summary.rows.find((r) => r.vendorId === 'v-b')!;
    const c = summary.rows.find((r) => r.vendorId === 'v-c')!;

    expect(b.isCheapestToBuy).toBe(true);
    expect(a.isLowest10YrTotal).toBe(true);
    expect(a.deltaVsLowestTotal).toBe(0);
    expect((b.deltaVsLowestTotal ?? 0) > 0).toBe(true);
    expect(c.energyCost10Yr).toBeNull();
    expect(c.energyCostNote).toContain('Not enough data');
    expect(summary.summarySentence).toContain('Vendor B');
    expect(summary.summarySentence).toContain('Vendor A');
  });

  it('normalizes scoring weights to sum to 100 and scores SQLite vendors deterministically', () => {
    const norm = normalizeWeightsTo100({
      materialCompliance: 50,
      hydraulicPerformance: 50,
      testingCertification: 50,
      deliverySchedule: 50,
    });
    expect(
      norm.materialCompliance +
        norm.hydraulicPerformance +
        norm.testingCertification +
        norm.deliverySchedule
    ).toBe(100);

    const db = createMemoryDb();
    const now = new Date().toISOString();
    const insertClaim = db.prepare(
      `INSERT INTO claims (id, project_id, subject, label, section, kind, dimension, value, unit, normalized_value, normalized_unit, display_decimals, source_json, readers_json, agreement, confidence, derived_by_json, depends_on_json, state, status, plain_explanation, expert_explanation, updated_at)
       VALUES (?, 'proj-p101a', ?, ?, 'Conditions', ?, ?, ?, ?, ?, ?, 1, '{}', '[]', 'agreed', 1.0, '[]', '[]', 'draft', 'compliant', 'ok', 'ok', ?)`
    );
    insertClaim.run('pds-flow', 'Normal Flow Rate', 'Normal Flow Rate', 'input', 'flow', '500', 'GPM (US)', '113.562', 'm3/h', now);
    insertClaim.run('pds-temp', 'Operating Temp', 'Operating Temp', 'input', 'temperature', '110', '°C', '110', '°C', now);
    insertClaim.run('pds-ph', 'Fluid pH', 'Fluid pH', 'input', 'ph', '3.5', 'pH', '3.5', 'pH', now);
    insertClaim.run('pds-fluid', 'Fluid', 'Fluid', 'input', 'text', 'Acidic Wastewater', '', 'Acidic Wastewater', '', now);
    insertClaim.run('pds-pressure', 'Pressure', 'Pressure', 'input', 'pressure', '4.0', 'bar', '4.0', 'bar', now);
    insertClaim.run('pds-head', 'Head', 'Head', 'input', 'head', '40', 'm', '40', 'm', now);
    insertClaim.run('pds-density', 'Density', 'Density', 'input', 'density', '1000', 'kg/m3', '1000', 'kg/m3', now);
    insertClaim.run('pds-npsh', 'NPSHa', 'NPSHa', 'input', 'head', '6.2', 'm', '6.2', 'm', now);

    evaluateProjectRulesDb(db, 'proj-p101a');

    db.prepare(
      `INSERT INTO vendors (id, project_id, name, short_name, base_price_usd, delivery_weeks, created_at)
       VALUES (?, 'proj-p101a', ?, ?, ?, ?, ?)`
    ).run('vendor-a', 'Apex Flow Systems', 'Vendor A', 48500, 14, now);
    db.prepare(
      `INSERT INTO vendors (id, project_id, name, short_name, base_price_usd, delivery_weeks, created_at)
       VALUES (?, 'proj-p101a', ?, ?, ?, ?, ?)`
    ).run('vendor-b', 'Kestrel Pumps Ltd', 'Vendor B', 42000, 12, now);

    const insertOffer = db.prepare(
      `INSERT INTO vendor_offers (id, project_id, vendor_id, casing_material, casing_grade_raw, rated_head_m, rated_flow_m3h, efficiency_pct, motor_rating_kw, npsh_required_m, bep_flow_m3h, max_temp_c, flange_class, seal_flush_scope, hydro_test_cert, curve_points_json, cover_letter_notes, exceptions_json, clarification_resolved)
       VALUES (?, 'proj-p101a', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASME Class 300', ?, ?, '[]', '', '[]', 0)`
    );
    insertOffer.run('vo-a', 'vendor-a', '316L', '316L', 40, 125, 74, 22, 3.2, 120, 140, 'API Plan 53A', 1);
    insertOffer.run('vo-b', 'vendor-b', '304 SS', '304', 40, 125, 70, 22, 3.8, 120, 130, 'by others', 1);
    evaluateProjectVendorsDb(db, 'proj-p101a');

    const scored = scoreProjectVendorsServer(db, 'proj-p101a', norm, DEFAULT_TCO_SETTINGS);
    expect(scored.scores.length).toBe(2);
    expect(scored.scores[0].vendorId).toBe('vendor-a');
    expect(scored.scores[0].energyCost10Yr).not.toBeNull();
  });
});

describe('Step 2: Consequence Sentences Coverage (Every Flag Type)', () => {
  it('provides a hedged, <= 25 word consequence sentence with no invented numbers for every flag type', () => {
    for (const flagType of ALL_FLAG_CONSEQUENCE_TYPES) {
      const sentence = buildConsequenceSentence(flagType, {
        label: 'Operating Temperature',
        offered: '304',
        required: '316L',
      });
      expect(sentence.length).toBeGreaterThan(10);
      expect(countWords(sentence)).toBeLessThanOrEqual(25);
      expect(/\b(may|could|might|cannot)\b/i.test(sentence)).toBe(true);
      expect(/\$\d|\d+%/.test(sentence)).toBe(false);
    }
  });
});

describe('Step 3: Structured Reason Labels for Empty & Abstained Fields', () => {
  it('generates clean, well-formed sentences for all 7 reason codes', () => {
    for (const code of ALL_EMPTY_REASON_CODES) {
      const reason = buildEmptyReason(code, {
        fieldId: 'pds-viscosity',
        label: 'Dynamic Viscosity',
        reader1Value: '1.2 cP',
        reader2Value: '1.8 cP',
        value: '1.8',
        unit: 'cP',
        candidates: ['1.2', '1.8'],
      });
      expect(reason.sentence.length).toBeGreaterThan(10);
      const valid = validateReasonSentence(reason.sentence);
      expect(valid.ok, `${code}: ${valid.issues.join(', ')}`).toBe(true);
    }
  });
});

describe('Physics, Approval Gate, AI Status & References', () => {
  it('catches Vendor C 15 kW motor self-contradiction and handles missing efficiency without estimating', () => {
    const phy = calculateVendorPhysicsServer(
      {
        vendorId: 'vendor-c',
        vendorName: 'Vendor C',
        shortName: 'Vendor C',
        ratedHeadM: 40,
        ratedFlowM3h: 113.5,
        efficiencyPct: 72,
        motorRatingKw: 15,
        npshRequiredM: 3.1,
        bepFlowM3h: 115,
      },
      {
        densityKgM3: 1000,
        normalFlowM3h: 113.56,
        ratedFlowM3h: 124.9,
        diffHeadM: 40,
        npshAvailableM: 6.2,
        requiredMotorMarginPct: 15,
        bepMinPct: 70,
        bepMaxPct: 120,
      }
    );
    expect(phy.absorbedPowerKw).toBeCloseTo(17.19, 1);
    expect(phy.selfContradiction).toBe(true);
    expect(phy.motorPass).toBe(false);

    const missingEff = calculateVendorPhysicsServer(
      {
        vendorId: 'vendor-d',
        vendorName: 'Vendor D',
        shortName: 'Vendor D',
        ratedHeadM: 40,
        ratedFlowM3h: 113.5,
        efficiencyPct: null,
        motorRatingKw: 22,
        npshRequiredM: 3.1,
        bepFlowM3h: 115,
      },
      {
        densityKgM3: 1000,
        normalFlowM3h: 113.56,
        ratedFlowM3h: 124.9,
        diffHeadM: 40,
        npshAvailableM: 6.2,
        requiredMotorMarginPct: 15,
        bepMinPct: 70,
        bepMaxPct: 120,
      }
    );
    expect(missingEff.absorbedPowerKw).toBeNull();
    expect(missingEff.missingEfficiency).toBe(true);
  });

  it('enforces approval readiness gate blockers', () => {
    const blocked = evaluateApprovalReadiness([
      {
        id: 'pds-temp',
        label: 'Operating Temperature',
        section: 'Conditions',
        kind: 'input',
        value: '85',
        unit: '°C',
        state: 'flagged',
        status: 'unclear',
        mdsStatus: 'needs_review',
      },
    ]);
    expect(blocked.canApprove).toBe(false);
    expect(blocked.blockers.length).toBe(1);
  });

  it('reports unified AI status modes cleanly', () => {
    const prevKey = process.env.GEMINI_API_KEY;
    try {
      delete process.env.GEMINI_API_KEY;
      resetAiRuntimeStatusForTests();
      expect(getAiStatus().aiReady).toBe(false);
      process.env.GEMINI_API_KEY = 'test_valid_mock_key_1234567890';
      resetAiRuntimeStatusForTests();
      expect(getAiStatus().aiReady).toBe(true);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
      else delete process.env.GEMINI_API_KEY;
      resetAiRuntimeStatusForTests();
    }
  });

  it('enforces honest References & Proof verification rules', () => {
    const db = createMemoryDb();
    const overview = getReferencesOverview(db);
    expect(overview.sources.length).toBe(34);
    expect(overview.progress.verifiedCount).toBe(0);

    expect(() =>
      recordReferenceCheck(db, {
        sourceId: 'S33',
        status: 'Verified',
        reviewerId: 'u-elena',
        reviewerName: 'Elena Vance',
        role: 'Process Engineer',
        note: 'Attempt verify without link',
        expectedVersion: 1,
      })
    ).toThrow(ReferenceServiceError);

    expect(exportReferencesCsv(db)).toContain('S1');
    expect(exportReferencesMarkdown(db)).toContain('Vendor claim');
    expect(exportReferencesBibtex(db)).toContain('datasheetflow_s1');
  });
});
