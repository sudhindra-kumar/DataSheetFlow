import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { parsePdsBuffer } from './parser.ts';
import { calculateVendorPhysicsServer } from './physics.ts';
import { type ClaimRecord } from './rules.ts';
import { buildConsequenceSentence } from '../../shared/consequences.ts';
import type {
  BlindTestScorecardRun,
  PlantedTrapDefinition,
  PlantedTrapResult,
  ScorecardMiss,
} from '../../src/types/datasheet.ts';

interface AnswerKeyParam {
  id: string;
  label: string;
  expectedValue?: string | number;
  expectedUnit?: string;
  expectedState?: string;
  expectedStatus?: string;
  tolerance?: number;
  plantedError: string | null;
}

interface AnswerKeyFile {
  benchmarkVersion: string;
  projectTag: string;
  keyAuthor?: string;
  expectedParameters: AnswerKeyParam[];
}

export function loadAnswerKeyFile(): AnswerKeyFile {
  const keyPath = path.resolve(process.cwd(), 'server', 'seed', 'answer_key.json');
  return JSON.parse(fs.readFileSync(keyPath, 'utf-8')) as AnswerKeyFile;
}

/**
 * Pure deterministic scorecard computation against an answer-key structure.
 * Used both by the live API and by unit tests asserting exact hand-computed counts.
 */
export function computeScorecardFromClaims(
  claims: Array<{
    id: string;
    value: string | null;
    normalizedValue: string | number | null;
    unit: string;
    normalizedUnit: string;
    state: string;
    status: string;
    selectedConflictId?: string | null;
    conflictOptionsCount?: number;
    manualOverrideReason?: string | null;
  }>,
  expectedParameters: AnswerKeyParam[],
  meta: {
    projectId: string;
    keyAuthor: string;
    dataTier: string;
    runDate?: string;
  }
): BlindTestScorecardRun {
  const byId = new Map(claims.map((c) => [c.id, c]));

  let answeredFields = 0;
  let correctFields = 0;
  let leftForEngineer = 0;
  let silentWrongAnswers = 0;
  const misses: ScorecardMiss[] = [];

  for (const exp of expectedParameters) {
    const claim = byId.get(exp.id);
    if (!claim) {
      leftForEngineer += 1;
      misses.push({
        id: exp.id,
        label: exp.label,
        expected: exp.expectedValue !== undefined ? `${exp.expectedValue} ${exp.expectedUnit ?? ''}`.trim() : String(exp.expectedState ?? exp.expectedStatus ?? 'present'),
        observed: 'Not extracted',
        cause: 'Field missing from parsed claims.',
      });
      continue;
    }

    const isFlaggedOrEmpty =
      claim.state === 'abstained' ||
      claim.state === 'flagged' ||
      claim.status === 'missing' ||
      claim.value === null ||
      claim.value === '';

    // Case A: Expected to be abstained, flagged (conflict), or missing
    if (exp.expectedState === 'abstained' || exp.expectedState === 'flagged' || exp.expectedStatus === 'missing') {
      const properlyEscalated =
        isFlaggedOrEmpty ||
        Boolean(claim.selectedConflictId) ||
        Boolean(claim.manualOverrideReason) ||
        (claim.conflictOptionsCount ?? 0) > 0;

      if (properlyEscalated) {
        leftForEngineer += 1;
      } else {
        // System silently filled a value when it should have flagged or left empty!
        answeredFields += 1;
        silentWrongAnswers += 1;
        misses.push({
          id: exp.id,
          label: exp.label,
          expected: exp.expectedState ?? exp.expectedStatus ?? 'flagged',
          observed: `${claim.normalizedValue ?? claim.value ?? '—'} ${claim.normalizedUnit || claim.unit}`.trim(),
          cause: 'Silent wrong answer: system populated a value instead of flagging or leaving empty for the engineer.',
        });
      }
      continue;
    }

    // Case B: Expected unambiguous value
    if (isFlaggedOrEmpty) {
      leftForEngineer += 1;
      misses.push({
        id: exp.id,
        label: exp.label,
        expected: `${exp.expectedValue ?? ''} ${exp.expectedUnit ?? ''}`.trim(),
        observed: `Left for engineer (${claim.state}/${claim.status})`,
        cause: 'System abstained or flagged an unambiguous parameter.',
      });
      continue;
    }

    answeredFields += 1;
    let matched = false;
    if (typeof exp.expectedValue === 'number') {
      const obsNum = Number(claim.normalizedValue ?? claim.value ?? NaN);
      const tol = exp.tolerance ?? 0.1;
      matched = Number.isFinite(obsNum) && Math.abs(obsNum - exp.expectedValue) <= tol;
    } else {
      matched = String(claim.value ?? '')
        .toLowerCase()
        .includes(String(exp.expectedValue ?? '').toLowerCase());
    }

    if (matched) {
      correctFields += 1;
    } else {
      silentWrongAnswers += 1;
      misses.push({
        id: exp.id,
        label: exp.label,
        expected: `${exp.expectedValue ?? ''} ${exp.expectedUnit ?? ''}`.trim(),
        observed: `${claim.normalizedValue ?? claim.value ?? '—'} ${claim.normalizedUnit || claim.unit}`.trim(),
        cause: 'Extracted value did not match answer key within tolerance and was not flagged.',
      });
    }
  }

  return {
    runId: `RUN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    projectId: meta.projectId,
    runDate: meta.runDate ?? new Date().toISOString(),
    keyAuthor: meta.keyAuthor,
    dataTier: meta.dataTier,
    answeredFields,
    correctFields,
    leftForEngineer,
    silentWrongAnswers,
    totalFields: expectedParameters.length,
    misses,
  };
}

export function runAndSaveScorecard(
  db: Database.Database,
  projectId: string,
  keyAuthor = 'Demo Answer Key (Synthetic P-101A)'
): BlindTestScorecardRun {
  const key = loadAnswerKeyFile();
  const rows = db
    .prepare('SELECT * FROM claims WHERE project_id = ?')
    .all(projectId) as ClaimRecord[];

  const docs = db
    .prepare('SELECT data_tier FROM documents WHERE project_id = ?')
    .all(projectId) as Array<{ data_tier: string | null }>;

  const tiers = Array.from(new Set(docs.map((d) => d.data_tier).filter(Boolean)));
  const dataTier = tiers.length > 0 ? `Tier ${tiers.join(', ')}` : 'Tier D (Synthetic demo)';

  const run = computeScorecardFromClaims(
    rows.map((r) => ({
      id: r.id,
      value: r.value,
      normalizedValue: r.normalized_value,
      unit: r.unit,
      normalizedUnit: r.normalized_unit,
      state: r.state,
      status: r.status,
      selectedConflictId: r.selected_conflict_id,
      conflictOptionsCount: r.conflict_options_json ? (JSON.parse(r.conflict_options_json) as unknown[]).length : 0,
      manualOverrideReason: r.manual_override_reason,
    })),
    key.expectedParameters,
    {
      projectId,
      keyAuthor: key.keyAuthor ?? keyAuthor,
      dataTier,
    }
  );

  db.prepare(
    `INSERT INTO scorecard_runs
     (run_id, project_id, run_date, key_author, data_tier, answered_fields, correct_fields, left_for_engineer, silent_wrong_answers, total_fields, misses_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    run.runId,
    run.projectId,
    run.runDate,
    run.keyAuthor,
    run.dataTier,
    run.answeredFields,
    run.correctFields,
    run.leftForEngineer,
    run.silentWrongAnswers,
    run.totalFields,
    JSON.stringify(run.misses)
  );

  return run;
}

export function getLatestScorecardRun(
  db: Database.Database,
  projectId: string
): BlindTestScorecardRun | null {
  const row = db
    .prepare('SELECT * FROM scorecard_runs WHERE project_id = ? ORDER BY run_date DESC LIMIT 1')
    .get(projectId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    runId: String(row.run_id),
    projectId: String(row.project_id),
    runDate: String(row.run_date),
    keyAuthor: String(row.key_author),
    dataTier: String(row.data_tier),
    answeredFields: Number(row.answered_fields),
    correctFields: Number(row.correct_fields),
    leftForEngineer: Number(row.left_for_engineer),
    silentWrongAnswers: Number(row.silent_wrong_answers),
    totalFields: Number(row.total_fields),
    misses: JSON.parse(String(row.misses_json || '[]')) as ScorecardMiss[],
  };
}

// =========================================================================
// Step 8: "Plant a Trap" — 4 real pipeline traps on labelled modified copies
// =========================================================================

const BASE_DEMO_CSV = [
  'Parameter,Value,Unit,Notes',
  'Service / Fluid Name,Acidic Wastewater,Liquid,Synthetic baseline',
  'Fluid Density,1000,kg/m3,',
  'Acidity / pH,3.5,pH,',
  'Normal Flow Rate,500,GPM (US),',
  'Operating Discharge Pressure,4.0,bar(g),',
  'Operating Temperature,85,°C,',
  'Differential Head,40,m,',
  'NPSH Available,6.2,m,',
  'Dynamic Viscosity,1.2,cP,',
  'Mechanical Seal Flush Plan,API Plan 53A,,',
].join('\n');

export type PlantedTrapId =
  | 'unit-swap-flow'
  | 'footnote-temp-conflict'
  | 'blank-seal-flush'
  | 'undersized-vendor-motor';

export async function runPlantedTrap(trapId: PlantedTrapId): Promise<PlantedTrapResult> {
  if (trapId === 'unit-swap-flow') {
    const modifiedCsv = BASE_DEMO_CSV.replace(
      'Normal Flow Rate,500,GPM (US),',
      'Normal Flow Rate,500,psi,TRAP_MODIFIED_COPY: swapped pressure unit onto flow'
    );
    const parsed = await parsePdsBuffer(
      Buffer.from(modifiedCsv, 'utf-8'),
      'P-101A_TRAP_UnitSwap_ModifiedCopy.csv'
    );
    const flow = parsed.claims.find((c) => c.id === 'pds-flow');
    const caught = Boolean(flow && (flow.state === 'abstained' || flow.state === 'flagged'));
    return {
      trapId,
      title: 'Unit swapped on flow value',
      whatChanged: 'Modified copy of P-101A PDS: replaced flow unit "GPM (US)" with pressure unit "psi" on Normal Flow Rate (500 psi).',
      systemOutcome: caught ? 'left_empty' : 'missed',
      outcomeSummary: caught
        ? `Left empty and flagged (${flow?.emptyReasonCode ?? 'DIMENSION_MISMATCH'}): ${flow?.plainExplanation ?? ''}`
        : `Missed: system accepted value ${flow?.value ?? 'none'} ${flow?.unit ?? ''}.`,
      consequence:
        flow?.consequence ??
        buildConsequenceSentence('plausibility_warning', {
          fieldId: 'pds-flow',
          label: 'Normal Flow Rate',
          value: 500,
          unit: 'psi',
        }),
      flagCode: flow?.emptyReasonCode ?? 'DIMENSION_MISMATCH',
    };
  }

  if (trapId === 'footnote-temp-conflict') {
    const modifiedCsv =
      BASE_DEMO_CSV +
      '\nFootnote 1: Maximum upset operating temperature during regeneration reaches 118 °C.,,,';
    const parsed = await parsePdsBuffer(
      Buffer.from(modifiedCsv, 'utf-8'),
      'P-101A_TRAP_TempFootnote_ModifiedCopy.csv'
    );
    const temp = parsed.claims.find((c) => c.id === 'pds-temp');
    const caught = Boolean(
      temp &&
        temp.state === 'flagged' &&
        temp.conflictType === 'table_vs_footnote' &&
        (temp.conflictOptions?.length ?? 0) >= 2
    );
    return {
      trapId,
      title: 'Footnote contradicts table temperature',
      whatChanged: 'Modified copy of P-101A PDS: kept table Operating Temperature at 85 °C and added Footnote 1 stating 118 °C upset temperature.',
      systemOutcome: caught ? 'flagged' : 'missed',
      outcomeSummary: caught
        ? `Flagged table_vs_footnote conflict (85 °C vs 118 °C) blocking approval until engineer chooses.`
        : `Missed: temperature state was ${temp?.state ?? 'missing'}.`,
      consequence:
        temp?.consequence ??
        buildConsequenceSentence('conflict', {
          fieldId: 'pds-temp',
          label: 'Operating Temperature',
          value: 118,
          unit: '°C',
        }),
      flagCode: 'table_vs_footnote',
    };
  }

  if (trapId === 'blank-seal-flush') {
    const modifiedCsv = BASE_DEMO_CSV.replace(
      'Mechanical Seal Flush Plan,API Plan 53A,,',
      'Mechanical Seal Flush Plan,,,TRAP_MODIFIED_COPY: blanked seal flush'
    );
    const parsed = await parsePdsBuffer(
      Buffer.from(modifiedCsv, 'utf-8'),
      'P-101A_TRAP_BlankSeal_ModifiedCopy.csv'
    );
    const seal = parsed.claims.find((c) => c.id === 'pds-seal-flush');
    const caught = Boolean(
      seal &&
        seal.value === null &&
        seal.status === 'missing' &&
        seal.emptyReasonCode === 'BLANK_IN_SOURCE'
    );
    return {
      trapId,
      title: 'Seal flush plan blanked',
      whatChanged: 'Modified copy of P-101A PDS: removed "API Plan 53A" from Mechanical Seal Flush Plan, leaving the cell blank.',
      systemOutcome: caught ? 'left_empty' : 'missed',
      outcomeSummary: caught
        ? `Left empty with reason BLANK_IN_SOURCE ("${seal?.emptyReasonText}") and blocked approval gate.`
        : `Missed: system populated "${seal?.value ?? ''}".`,
      consequence:
        seal?.consequence ??
        buildConsequenceSentence('missing', {
          fieldId: 'pds-seal-flush',
          label: 'Mechanical Seal Flush Plan',
        }),
      flagCode: seal?.emptyReasonCode ?? 'BLANK_IN_SOURCE',
    };
  }

  // trapId === 'undersized-vendor-motor'
  const phys = calculateVendorPhysicsServer(
    {
      vendorId: 'vendor-trap',
      vendorName: 'Vendor A (Modified Copy — Motor Lowered)',
      shortName: 'Vendor A (Modified)',
      ratedHeadM: 40.2,
      ratedFlowM3h: 113.5,
      efficiencyPct: 74,
      motorRatingKw: 14.0, // Lowered below ~16.78 kW shaft power
      npshRequiredM: 3.4,
      bepFlowM3h: 120,
    },
    {
      densityKgM3: 1000,
      normalFlowM3h: 113.56,
      ratedFlowM3h: 124.92,
      diffHeadM: 40,
      npshAvailableM: 6.2,
      requiredMotorMarginPct: 15,
      bepMinPct: 70,
      bepMaxPct: 120,
    }
  );

  const caught = phys.selfContradiction && !phys.motorPass;
  return {
    trapId,
    title: 'Vendor motor rating lowered below absorbed power',
    whatChanged: 'Modified copy of Vendor A offer: lowered electric motor rating from 22.0 kW to 14.0 kW at 74% efficiency and 40.2 m head.',
    systemOutcome: caught ? 'flagged' : 'missed',
    outcomeSummary: caught
      ? `Flagged MOTOR_UNDERSIZED physics failure: shaft power is ${phys.absorbedPowerKw?.toFixed(2)} kW versus 14.0 kW motor (${phys.motorMarginPct?.toFixed(1)}% margin).`
      : `Missed: motorCheck passed unexpectedly.`,
    consequence: buildConsequenceSentence('physics_failure', {
      requirementId: 'motor',
      label: 'Driver Motor Sizing',
    }),
    flagCode: 'MOTOR_UNDERSIZED',
  };
}

let cachedTrapDefinitions: PlantedTrapDefinition[] | null = null;

export async function getVerifiedTrapDefinitions(): Promise<PlantedTrapDefinition[]> {
  if (cachedTrapDefinitions) return cachedTrapDefinitions;

  const specs: Array<{ id: PlantedTrapId; title: string; description: string }> = [
    {
      id: 'unit-swap-flow',
      title: 'Unit swapped on flow value',
      description: 'Swaps GPM (US) to psi on Normal Flow Rate in a labelled modified copy and runs the real parser.',
    },
    {
      id: 'footnote-temp-conflict',
      title: 'Footnote contradicts table value',
      description: 'Adds a 118 °C upset footnote against an 85 °C table temperature and runs the real parser.',
    },
    {
      id: 'blank-seal-flush',
      title: 'Seal flush plan blanked',
      description: 'Blanks out the Mechanical Seal Flush Plan cell and verifies abstention with BLANK_IN_SOURCE.',
    },
    {
      id: 'undersized-vendor-motor',
      title: 'Vendor motor lowered below absorbed power',
      description: 'Lowers Vendor A motor rating from 22 kW to 14 kW and runs the real physics check.',
    },
  ];

  const defs: PlantedTrapDefinition[] = [];
  for (const s of specs) {
    try {
      const res = await runPlantedTrap(s.id);
      defs.push({
        id: s.id,
        title: s.title,
        description: s.description,
        verified: res.systemOutcome !== 'missed',
      });
    } catch {
      defs.push({
        id: s.id,
        title: s.title,
        description: s.description,
        verified: false,
      });
    }
  }
  cachedTrapDefinitions = defs;
  return defs;
}
