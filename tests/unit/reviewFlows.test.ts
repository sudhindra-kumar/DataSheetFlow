import fs from 'fs';
import { afterEach, describe, expect, it } from 'vitest';
import { getDb } from '../../server/db/schema.ts';
import {
  createProjectSnapshot,
  getSnapshotInfo,
  getSnapshotPath,
  restoreSnapshotIntoDb,
} from '../../server/lib/snapshots.ts';
import {
  findDecisionSuggestionsForProject,
  listDecisionMemories,
  recordDecisionMemory,
  setDecisionDoNotSuggest,
} from '../../server/lib/decisionMemory.ts';
import {
  computeScorecardFromClaims,
  getVerifiedTrapDefinitions,
  runPlantedTrap,
} from '../../server/lib/scorecard.ts';
import {
  buildVendorClarificationEmailText,
  buildVendorClarificationRows,
} from '../../shared/vendorClarificationEmail.ts';
import type { VendorEvaluationCell, VendorOffer } from '../../src/types/datasheet.ts';

const tempSnapshotProjectIds: string[] = [];

afterEach(() => {
  while (tempSnapshotProjectIds.length > 0) {
    const pid = tempSnapshotProjectIds.pop()!;
    const p = getSnapshotPath(pid);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
});

describe('Step 5: Cached Demo Mode Snapshots', () => {
  it('saves a snapshot with timestamp and hash, restores offline, and errors clearly when missing', () => {
    const db = getDb(':memory:');
    const now = new Date().toISOString();
    const snapPid = `proj-snap-test-${Date.now()}`;
    tempSnapshotProjectIds.push(snapPid);

    db.prepare(
      `INSERT INTO projects (id, tag, title, client_name, equipment_type, rev_label, mds_approved, created_at)
       VALUES (?, 'P-SNAP', 'Snapshot Pump', 'Clearwater Chemical Works', 'pump', 'Rev A', 0, ?)`
    ).run(snapPid, now);

    db.prepare(
      `INSERT INTO claims (id, project_id, subject, label, section, kind, dimension, value, unit, normalized_value, normalized_unit, display_decimals, source_json, readers_json, agreement, confidence, derived_by_json, depends_on_json, state, status, plain_explanation, expert_explanation, updated_at)
       VALUES ('pds-flow', ?, 'Normal Flow Rate', 'Normal Flow Rate', 'Hydraulic Duty', 'input', 'flow', '500', 'GPM', '113.56', 'm3/h', 2, '{}', '[]', 'agreed', 1, '[]', '[]', 'draft', 'compliant', 'ok', 'ok', ?)`
    ).run(snapPid, now);

    const saved = createProjectSnapshot(db, snapPid, 'Elena Vance');
    expect(saved.exists).toBe(true);
    expect(saved.createdBy).toBe('Elena Vance');
    expect(saved.fileHash).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.claimCount).toBe(1);

    // Clear claims in DB and restore offline from JSON snapshot
    db.prepare('DELETE FROM claims WHERE project_id = ?').run(snapPid);
    expect(
      (db.prepare('SELECT COUNT(*) as c FROM claims WHERE project_id = ?').get(snapPid) as { c: number }).c
    ).toBe(0);

    const restored = restoreSnapshotIntoDb(db, snapPid, 'Elena Vance');
    expect(restored.exists).toBe(true);
    expect(
      (db.prepare('SELECT COUNT(*) as c FROM claims WHERE project_id = ?').get(snapPid) as { c: number }).c
    ).toBe(1);

    // Missing snapshot throws clear error
    expect(getSnapshotInfo('proj-does-not-exist').exists).toBe(false);
    expect(() => restoreSnapshotIntoDb(db, 'proj-does-not-exist')).toThrow(/No cached snapshot/i);
  });
});

describe('Step 6: Decision Memory Across Same-Client Pumps', () => {
  it('suggests P-101A footnote choice on P-102 using P-102 own 105 °C candidate, never crosses clients or auto-applies manual entries', () => {
    const db = getDb(':memory:');
    const now = new Date().toISOString();

    // Seed P-102 temperature conflict (80 °C table vs 105 °C footnote)
    const p102Options = JSON.stringify([
      { id: 'opt-80', label: 'Table: 80 °C', value: 80, unit: '°C', source: 'Table', choiceType: 'table_value' },
      { id: 'opt-105', label: 'Footnote: 105 °C', value: 105, unit: '°C', source: 'Footnote', choiceType: 'footnote_value' },
    ]);
    db.prepare(
      `INSERT INTO claims (id, project_id, subject, label, section, kind, dimension, value, unit, normalized_value, normalized_unit, display_decimals, source_json, readers_json, agreement, confidence, derived_by_json, depends_on_json, state, status, conflict_type, conflict_options_json, plain_explanation, expert_explanation, updated_at)
       VALUES ('pds-temp', 'proj-p102', 'Operating Temperature', 'Operating Temperature', 'Operating Conditions', 'input', 'temperature', '80', '°C', '80', '°C', 1, '{}', '[]', 'disagreed', 0.5, '[]', '[]', 'flagged', 'unclear', 'table_vs_footnote', ?, 'conflict', 'conflict', ?)`
    ).run(p102Options, now);

    // Seed different-client project E-204 with same conflict type
    db.prepare(
      `INSERT INTO claims (id, project_id, subject, label, section, kind, dimension, value, unit, normalized_value, normalized_unit, display_decimals, source_json, readers_json, agreement, confidence, derived_by_json, depends_on_json, state, status, conflict_type, conflict_options_json, plain_explanation, expert_explanation, updated_at)
       VALUES ('pds-temp', 'proj-e204', 'Operating Temperature', 'Operating Temperature', 'Operating Conditions', 'input', 'temperature', '80', '°C', '80', '°C', 1, '{}', '[]', 'disagreed', 0.5, '[]', '[]', 'flagged', 'unclear', 'table_vs_footnote', ?, 'conflict', 'conflict', ?)`
    ).run(p102Options, now);

    // Record P-101A footnote choice (110 °C) for Clearwater Chemical Works
    const mem = recordDecisionMemory(db, {
      clientName: 'Clearwater Chemical Works',
      pumpTag: 'P-101A',
      projectId: 'proj-p101a',
      field: 'pds-temp',
      fieldLabel: 'Operating Temperature',
      conflictType: 'table_vs_footnote',
      choiceType: 'footnote_value',
      chosenValue: '110 °C',
      reason: 'Footnote governs upset regeneration design temperature',
      engineerName: 'Elena Vance',
    });

    // P-102 (same client) gets suggestion pointing to P-102's OWN option opt-105 (105 °C), never 110 °C
    const p102Suggestions = findDecisionSuggestionsForProject(db, 'proj-p102');
    expect(p102Suggestions['pds-temp']).toBeDefined();
    expect(p102Suggestions['pds-temp'].canOneClickApply).toBe(true);
    expect(p102Suggestions['pds-temp'].resolvedOptionId).toBe('opt-105');
    expect(p102Suggestions['pds-temp'].resolvedValueDisplay).toBe('105 °C');
    expect(p102Suggestions['pds-temp'].bannerText).toContain('P-101A');

    // E-204 (Northshore Desalination Plant - DIFFERENT client) gets NO suggestion
    const e204Suggestions = findDecisionSuggestionsForProject(db, 'proj-e204');
    expect(e204Suggestions['pds-temp']).toBeUndefined();

    // "Do not suggest again" suppresses the suggestion
    setDecisionDoNotSuggest(db, mem.id, true);
    expect(findDecisionSuggestionsForProject(db, 'proj-p102')['pds-temp']).toBeUndefined();

    // Manual value is info-only (never one-click applied)
    recordDecisionMemory(db, {
      clientName: 'Clearwater Chemical Works',
      pumpTag: 'P-101A',
      projectId: 'proj-p101a',
      field: 'pds-temp',
      fieldLabel: 'Operating Temperature',
      conflictType: 'table_vs_footnote',
      choiceType: 'manual_value',
      chosenValue: '115 °C',
      reason: 'Custom project override',
      engineerName: 'Elena Vance',
    });
    const manualSugg = findDecisionSuggestionsForProject(db, 'proj-p102')['pds-temp'];
    expect(manualSugg).toBeDefined();
    expect(manualSugg.canOneClickApply).toBe(false);

    // Search by field works
    expect(listDecisionMemories(db, 'Operating Temperature').length).toBe(2);
  });
});

describe('Step 7: Vendor Clarification Email Draft Isolation', () => {
  it('gathers only Unclear and Missing cells for the target vendor and keeps consequences out of email body', () => {
    const vendorB: VendorOffer = {
      id: 'vendor-b',
      name: 'Vendor B · Vortex',
      shortName: 'Vendor B',
      basePriceUsd: 42000,
      deliveryWeeks: 12,
      casingMaterial: '304',
      casingGradeRaw: '304',
      ratedHeadM: 40,
      ratedFlowM3h: 125,
      efficiencyPct: 70,
      motorRatingKw: 22,
      npshRequiredM: 3.8,
      bepFlowM3h: 120,
      maxTempC: 130,
      flangeClass: 'ASME Class 300',
      sealFlushScope: 'by others',
      hydroTestCert: true,
      curvePoints: [],
      coverLetterNotes: '',
      exceptions: [],
    };

    const cells: VendorEvaluationCell[] = [
      {
        requirementId: 'req-mat',
        requirementLabel: 'Casing Material',
        vendorId: 'vendor-b',
        status: 'deviating',
        requiredDisplay: '316L',
        offeredDisplay: '304',
        marginDisplay: 'Mismatch',
        reasonCode: 'MAT_MISMATCH',
        explanation: '304 not equivalent',
        consequence: 'Material mismatch may accelerate corrosion.',
        clauseTag: 'API 610',
        sourceDoc: 'Vendor B',
        sourceQuote: '304',
      },
      {
        requirementId: 'req-temp',
        requirementLabel: 'Max Temperature',
        vendorId: 'vendor-b',
        status: 'missing',
        requiredDisplay: '135 °C',
        offeredDisplay: 'Not stated',
        marginDisplay: 'Blank',
        reasonCode: 'MISSING',
        explanation: 'Not stated',
        consequence: 'Missing temperature rating may cause seal damage.',
        clauseTag: 'MDS-TEMP',
        sourceDoc: 'Vendor B',
        sourceQuote: '—',
      },
      {
        requirementId: 'req-cert',
        requirementLabel: 'CF3M Certificate',
        vendorId: 'vendor-c',
        status: 'unclear',
        requiredDisplay: '316L',
        offeredDisplay: 'CF3M',
        marginDisplay: 'Cert needed',
        reasonCode: 'CERT_REQ',
        explanation: 'Need EN 10204 3.1',
        consequence: 'Unverified cast grade could fail inspection.',
        clauseTag: 'MDS-MAT',
        sourceDoc: 'Vendor C',
        sourceQuote: 'CF3M',
      },
    ];

    const rowsB = buildVendorClarificationRows(vendorB, cells);
    // Only vendor-b's missing cell (NOT deviating, NOT vendor-c's unclear cell)
    expect(rowsB.length).toBe(1);
    expect(rowsB[0].requirementId).toBe('req-temp');
    expect(rowsB[0].offerSays).toBe('not stated');

    const email = buildVendorClarificationEmailText({
      projectTag: 'P-101A',
      vendor: vendorB,
      rows: rowsB,
      engineerName: 'Elena Vance',
    });
    expect(email.body).toContain('MDS-TEMP');
    expect(email.body).toContain('not stated');
    expect(email.body).not.toContain('CF3M');
    expect(email.body).not.toContain('may cause seal damage');
  });
});

describe('Step 8: Blind-Test Scorecard & All 4 Planted Traps', () => {
  it('computes exact hand-verified scorecard counts (answered, correct, left for engineer, silent wrong)', () => {
    const run = computeScorecardFromClaims(
      [
        {
          id: 'pds-flow',
          value: '500',
          normalizedValue: '113.56',
          unit: 'GPM',
          normalizedUnit: 'm3/h',
          state: 'draft',
          status: 'compliant',
        },
        {
          id: 'pds-temp',
          value: '85',
          normalizedValue: '85',
          unit: '°C',
          normalizedUnit: '°C',
          state: 'flagged',
          status: 'unclear',
          conflictOptionsCount: 2,
        },
        {
          id: 'pds-pressure',
          value: '9.9',
          normalizedValue: '9.9',
          unit: 'bar',
          normalizedUnit: 'bar',
          state: 'draft',
          status: 'compliant',
        },
      ],
      [
        { id: 'pds-flow', label: 'Flow', expectedValue: 113.56, expectedUnit: 'm3/h', tolerance: 0.2, plantedError: null },
        { id: 'pds-temp', label: 'Temp', expectedState: 'flagged', plantedError: 'footnote conflict' },
        { id: 'pds-pressure', label: 'Pressure', expectedValue: 4.0, expectedUnit: 'bar', tolerance: 0.1, plantedError: null },
      ],
      { projectId: 'proj-p101a', keyAuthor: 'Test Author', dataTier: 'Tier D' }
    );

    expect(run.answeredFields).toBe(2);
    expect(run.correctFields).toBe(1);
    expect(run.leftForEngineer).toBe(1);
    expect(run.silentWrongAnswers).toBe(1);
    expect(run.misses.length).toBe(1);
    expect(run.misses[0].id).toBe('pds-pressure');
  });

  it('verifies all 4 real Planted Traps against the real parser and physics pipeline', async () => {
    const defs = await getVerifiedTrapDefinitions();
    expect(defs.length).toBe(4);
    for (const def of defs) {
      expect(def.verified, `Trap ${def.id} must pass real pipeline verification`).toBe(true);
      const result = await runPlantedTrap(def.id as 'unit-swap-flow' | 'footnote-temp-conflict' | 'blank-seal-flush' | 'undersized-vendor-motor');
      expect(result.systemOutcome).not.toBe('missed');
      expect(result.consequence.length).toBeGreaterThan(10);
    }
  });
});
