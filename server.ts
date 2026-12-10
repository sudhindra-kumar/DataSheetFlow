import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getDb } from './server/db/schema.ts';
import { ensureDemoSeedFiles } from './server/seed/generateDemoFiles.ts';
import { appendAuditEntry, listAuditEntries } from './server/lib/audit.ts';
import {
  getAiStatus,
  getGeminiClient,
  recordAiFailure,
  recordAiSuccess,
} from './server/lib/aiStatus.ts';
import {
  parsePdsBuffer,
  parseVendorOfferBuffer,
  validateFileMagicBytes,
  type ParsedClaimDraft,
} from './server/lib/parser.ts';
import {
  deriveMdsStatus,
  evaluateProjectRulesDb,
  getProjectRules,
  type ClaimRecord,
} from './server/lib/rules.ts';
import {
  evaluateProjectVendorsDb,
  normalizeWeightsTo100,
  scoreProjectVendorsServer,
} from './server/lib/scoring.ts';
import { propagateRevisionRippleDb, type RippleImpactReport } from './server/lib/ripple.ts';
import {
  buildExportCsv,
  buildExportMarkdown,
  buildExportPdfBuffer,
} from './server/lib/exportPdf.ts';
import {
  ReferenceServiceError,
  checkAllReferenceLinks,
  exportReferencesBibtex,
  exportReferencesCsv,
  exportReferencesMarkdown,
  generateReferencesCitationPdf,
  getReferencesOverview,
  recordReferenceCheck,
  updateDocumentTier,
} from './server/lib/references.ts';
import {
  createProjectSnapshot,
  getSnapshotInfo,
  restoreSnapshotIntoDb,
} from './server/lib/snapshots.ts';
import {
  findDecisionSuggestionsForProject,
  listDecisionMemories,
  recordDecisionMemory,
  setDecisionDoNotSuggest,
} from './server/lib/decisionMemory.ts';
import {
  getLatestScorecardRun,
  getVerifiedTrapDefinitions,
  runAndSaveScorecard,
  runPlantedTrap,
  type PlantedTrapId,
} from './server/lib/scorecard.ts';
import { evaluateApprovalReadiness } from './shared/approvalGate.ts';
import { getParamDef } from './shared/parameterRegistry.ts';
import { validateEngineeringReason, validateParameterInput } from './shared/validation.ts';
import { DEFAULT_TCO_SETTINGS } from './shared/tco.ts';
import { buildConsequenceSentence } from './shared/consequences.ts';
import {
  DEMO_USER,
  type Claim,
  type ClaimHistoryEntry,
  type ClarificationItem,
  type ConflictOption,
  type ReaderResult,
  type ScoringWeights,
  type SourceOrigin,
  type TcoSettings,
  type VendorClarificationDraftDTO,
  type VendorOffer,
} from './src/types/datasheet.ts';
import type Database from 'better-sqlite3';

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
const DEFAULT_WEIGHTS: ScoringWeights = {
  materialCompliance: 35,
  hydraulicPerformance: 30,
  testingCertification: 20,
  deliverySchedule: 15,
};

function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

function mapClaimRecordToDto(row: ClaimRecord): Claim {
  const source = JSON.parse(row.source_json || '{}') as SourceOrigin;
  const readers = JSON.parse(row.readers_json || '[]') as ReaderResult[];
  const derivedBy = JSON.parse(row.derived_by_json || '[]') as string[];
  const dependsOn = JSON.parse(row.depends_on_json || '[]') as string[];
  const history = JSON.parse(row.history_json || '[]') as ClaimHistoryEntry[];
  const conflictOptions = row.conflict_options_json
    ? (JSON.parse(row.conflict_options_json) as ConflictOption[])
    : undefined;
  const candidates = row.candidates_json
    ? (JSON.parse(row.candidates_json) as string[])
    : undefined;

  return {
    id: row.id,
    projectId: row.project_id,
    subject: row.subject,
    label: row.label,
    section: row.section,
    kind: row.kind,
    dimension: row.dimension as Claim['dimension'],
    value: row.value,
    unit: row.unit,
    rawText: row.raw_text ?? undefined,
    normalizedValue: row.normalized_value,
    normalizedUnit: row.normalized_unit,
    converted: Boolean(row.converted),
    convertedFrom: row.converted_from ?? undefined,
    conversionFactor: row.conversion_factor ?? undefined,
    displayDecimals: row.display_decimals,
    source,
    readers,
    agreement: row.agreement,
    confidence: row.confidence,
    derivedBy,
    dependsOn,
    state: row.state,
    status: row.status as Claim['status'],
    mdsStatus: deriveMdsStatus(row),
    requiresEngineerInput: Boolean(row.requires_engineer_input),
    unitMissing: Boolean(row.unit_missing),
    warning: row.warning,
    warningConfirmed: Boolean(row.warning_confirmed),
    isNotApplicable: Boolean(row.is_not_applicable),
    isOpenItem: Boolean(row.is_open_item),
    openItemApprover: row.open_item_approver,
    openItemReason: row.open_item_reason,
    emptyReasonCode: (row.empty_reason_code as Claim['emptyReasonCode']) ?? null,
    emptyReasonText: row.empty_reason_text ?? null,
    candidates,
    consequence: row.consequence ?? null,
    conflictType: row.conflict_type ?? null,
    conflictOptions,
    selectedConflictId: row.selected_conflict_id ?? null,
    plainExplanation: row.plain_explanation,
    expertExplanation: row.expert_explanation,
    manualOverrideReason: row.manual_override_reason,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    version: row.version,
    history,
  };
}

function insertParsedClaims(
  db: Database.Database,
  projectId: string,
  documentId: string,
  claims: ParsedClaimDraft[]
) {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT OR REPLACE INTO claims (
      id, project_id, subject, label, section, kind, dimension, value, unit, raw_text,
      normalized_value, normalized_unit, converted, converted_from, conversion_factor,
      display_decimals, source_json, readers_json, agreement, confidence, derived_by_json,
      depends_on_json, state, status, mds_status, requires_engineer_input, unit_missing,
      warning, warning_confirmed, is_not_applicable, is_open_item, empty_reason_code,
      empty_reason_text, candidates_json, consequence, conflict_type, conflict_options_json,
      selected_conflict_id, plain_explanation, expert_explanation, manual_override_reason,
      approved_by, approved_at, original_snapshot_json, version, history_json, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, '[]',
      '[]', ?, ?, ?, ?, ?,
      ?, 0, 0, 0, ?,
      ?, ?, ?, ?, ?,
      NULL, ?, ?, NULL,
      NULL, NULL, ?, 1, '[]', ?
    )`
  );

  for (const c of claims) {
    const srcWithDoc = { ...c.source, documentId };
    const mdsStatus =
      c.state === 'abstained'
        ? 'abstained'
        : c.state === 'flagged' || c.status === 'missing' || c.unitMissing || c.warning
          ? 'needs_review'
          : 'draft';

    const originalSnapshot = JSON.stringify({
      value: c.value,
      unit: c.unit,
      normalized_value: c.normalizedValue,
      normalized_unit: c.normalizedUnit,
      state: c.state,
      status: c.status,
      mds_status: mdsStatus,
      requires_engineer_input: c.requiresEngineerInput ? 1 : 0,
      unit_missing: c.unitMissing ? 1 : 0,
      warning: c.warning ?? null,
      empty_reason_code: c.emptyReasonCode ?? null,
      empty_reason_text: c.emptyReasonText ?? null,
      consequence: c.consequence ?? null,
      selected_conflict_id: null,
      plain_explanation: c.plainExplanation,
    });

    stmt.run(
      c.id,
      projectId,
      c.subject,
      c.label,
      c.section,
      c.kind,
      c.dimension,
      c.value,
      c.unit,
      c.rawText,
      c.normalizedValue,
      c.normalizedUnit,
      c.converted ? 1 : 0,
      c.convertedFrom ?? null,
      c.conversionFactor ?? null,
      c.displayDecimals,
      JSON.stringify(srcWithDoc),
      JSON.stringify(c.readers),
      c.agreement,
      c.confidence,
      c.state,
      c.status,
      mdsStatus,
      c.requiresEngineerInput ? 1 : 0,
      c.unitMissing ? 1 : 0,
      c.warning ?? null,
      c.emptyReasonCode ?? null,
      c.emptyReasonText ?? null,
      c.candidates ? JSON.stringify(c.candidates) : null,
      c.consequence ?? null,
      c.conflictType ?? null,
      c.conflictOptions ? JSON.stringify(c.conflictOptions) : null,
      c.plainExplanation,
      c.expertExplanation,
      originalSnapshot,
      now
    );
  }
}

function seedQueriesFromEvaluations(db: Database.Database, projectId: string) {
  const evals = db
    .prepare(
      `SELECT e.*, v.name as vendor_name
       FROM evaluations e
       JOIN vendors v ON e.project_id = v.project_id AND e.vendor_id = v.id
       WHERE e.project_id = ? AND e.status IN ('unclear', 'missing', 'deviating')
       ORDER BY e.vendor_id, e.requirement_id`
    )
    .all(projectId) as Array<Record<string, unknown>>;

  const existing = db
    .prepare('SELECT id, prompt_text, status, response_note FROM queries WHERE project_id = ?')
    .all(projectId) as Array<{ id: string; prompt_text: string; status: string; response_note: string | null }>;
  const existingMap = new Map(existing.map((q) => [q.id, q]));

  const now = new Date().toISOString();
  const counters: Record<string, number> = {};

  for (const e of evals) {
    const vendorId = String(e.vendor_id);
    const reqId = String(e.requirement_id);
    const shortCode = vendorId.replace('vendor-', '').toUpperCase();
    // Keep deterministic ID TQ-C-01 for vendor-c temp so closed-loop reply works consistently
    let qid: string;
    if (vendorId === 'vendor-c' && reqId === 'temp') {
      qid = 'TQ-C-01';
    } else {
      counters[shortCode] = (counters[shortCode] ?? (shortCode === 'C' ? 1 : 0)) + 1;
      qid = `TQ-${shortCode}-${String(counters[shortCode]).padStart(2, '0')}`;
    }

    const prev = existingMap.get(qid);
    const defaultPrompt =
      e.status === 'missing'
        ? `Please provide the missing ${String(e.requirement_label)} (${String(e.required_display)}) which was not stated in your offer.`
        : e.status === 'unclear'
          ? `Please clarify ${String(e.requirement_label)}: MDS requires ${String(e.required_display)}, while your offer states "${String(e.offered_display)}".`
          : `Your offer deviates on ${String(e.requirement_label)} (MDS requires ${String(e.required_display)}; offered ${String(e.offered_display)}). Please confirm compliance or provide a priced revision.`;

    const closingCondition =
      String(e.min_compliance_action ?? '') ||
      `Written vendor confirmation meeting ${String(e.required_display)}.`;

    db.prepare(
      `INSERT OR REPLACE INTO queries
       (id, project_id, vendor_id, vendor_name, requirement_id, mds_tag, clause_tag, status, prompt_text, closing_condition, response_note, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      qid,
      projectId,
      vendorId,
      String(e.vendor_name),
      reqId,
      String(e.requirement_label),
      String(e.clause_tag),
      prev?.status ?? 'Open',
      prev?.prompt_text ?? defaultPrompt,
      closingCondition,
      prev?.response_note ?? null,
      now
    );
  }
}

function parseStoredWeights(raw: unknown): ScoringWeights {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Partial<ScoringWeights>;
      return normalizeWeightsTo100({
        materialCompliance: Number(parsed.materialCompliance ?? DEFAULT_WEIGHTS.materialCompliance),
        hydraulicPerformance: Number(parsed.hydraulicPerformance ?? DEFAULT_WEIGHTS.hydraulicPerformance),
        testingCertification: Number(parsed.testingCertification ?? DEFAULT_WEIGHTS.testingCertification),
        deliverySchedule: Number(parsed.deliverySchedule ?? DEFAULT_WEIGHTS.deliverySchedule),
      });
    } catch {
      return DEFAULT_WEIGHTS;
    }
  }
  return DEFAULT_WEIGHTS;
}

function parseStoredTcoSettings(raw: unknown): TcoSettings {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Partial<TcoSettings>;
      const currency =
        parsed.currency && ['USD', 'EUR', 'GBP', 'INR'].includes(parsed.currency)
          ? parsed.currency
          : DEFAULT_TCO_SETTINGS.currency;
      return {
        tariffPerKwh: Number.isFinite(Number(parsed.tariffPerKwh))
          ? Math.max(0.01, Number(parsed.tariffPerKwh))
          : DEFAULT_TCO_SETTINGS.tariffPerKwh,
        operatingHoursPerYear: Number.isFinite(Number(parsed.operatingHoursPerYear))
          ? Math.max(100, Math.min(8760, Number(parsed.operatingHoursPerYear)))
          : DEFAULT_TCO_SETTINGS.operatingHoursPerYear,
        assetLifeYears: Number.isFinite(Number(parsed.assetLifeYears))
          ? Math.max(1, Math.min(40, Number(parsed.assetLifeYears)))
          : DEFAULT_TCO_SETTINGS.assetLifeYears,
        currency,
      };
    } catch {
      return DEFAULT_TCO_SETTINGS;
    }
  }
  return DEFAULT_TCO_SETTINGS;
}

function parseStoredRippleReport(raw: unknown): RippleImpactReport | null {
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return JSON.parse(raw) as RippleImpactReport;
    } catch {
      return null;
    }
  }
  return null;
}

function buildProjectState(
  db: Database.Database,
  projectId: string,
  weightsOverride?: ScoringWeights,
  tcoOverride?: TcoSettings
) {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
    | Record<string, unknown>
    | undefined;
  if (!project) return null;

  const weights = weightsOverride ?? parseStoredWeights(project.weights_json);
  const tco = tcoOverride ?? parseStoredTcoSettings(project.tco_settings_json);
  const cachedActive = Boolean(project.cached_mode);
  const cachedSnapshotDate = project.cached_snapshot_date ? String(project.cached_snapshot_date) : null;
  const rippleReport = parseStoredRippleReport(project.last_ripple_json);

  const projects = (
    db.prepare('SELECT * FROM projects ORDER BY id ASC').all() as Array<Record<string, unknown>>
  ).map((p) => ({
    id: String(p.id),
    tag: String(p.tag),
    title: String(p.title),
    clientName: String(p.client_name ?? 'Clearwater Chemical Works'),
    equipmentType: String(p.equipment_type) as 'pump' | 'heat_exchanger',
    revLabel: String(p.rev_label ?? 'Rev A'),
    mdsApproved: Boolean(p.mds_approved),
  }));

  const claimRows = db
    .prepare('SELECT * FROM claims WHERE project_id = ? ORDER BY kind DESC, id ASC')
    .all(projectId) as ClaimRecord[];
  const claims = claimRows.map(mapClaimRecordToDto);
  const rules = getProjectRules(db, projectId);

  const docs = (
    db.prepare('SELECT * FROM documents WHERE project_id = ? ORDER BY created_at DESC').all(projectId) as Array<
      Record<string, unknown>
    >
  ).map((d) => ({
    id: String(d.id),
    projectId: String(d.project_id),
    filename: String(d.filename),
    mimeType: String(d.mime_type),
    sizeBytes: Number(d.size_bytes ?? 0),
    docKind: String(d.doc_kind),
    provenance: String(d.provenance),
    dataTier: (d.data_tier ? String(d.data_tier) : null) as 'A' | 'B' | 'C' | 'D' | null,
    contentHash: d.content_hash ? String(d.content_hash) : null,
    uploadedBy: String(d.uploaded_by),
    createdAt: String(d.created_at),
  }));

  const vendorRows = db
    .prepare(
      `SELECT vo.*, v.name, v.short_name, v.base_price_usd, v.price_is_synthetic, v.delivery_weeks
       FROM vendor_offers vo
       JOIN vendors v ON vo.project_id = v.project_id AND vo.vendor_id = v.id
       WHERE vo.project_id = ?
       ORDER BY v.id ASC`
    )
    .all(projectId) as Array<Record<string, unknown>>;

  const vendors: VendorOffer[] = vendorRows.map((v) => ({
    id: String(v.vendor_id),
    name: String(v.name),
    shortName: String(v.short_name),
    basePriceUsd: Number(v.base_price_usd),
    priceIsSynthetic: Boolean(v.price_is_synthetic ?? 1),
    deliveryWeeks: Number(v.delivery_weeks),
    casingMaterial: String(v.casing_material),
    casingGradeRaw: String(v.casing_grade_raw),
    ratedHeadM: Number(v.rated_head_m),
    ratedFlowM3h: Number(v.rated_flow_m3h),
    efficiencyPct: v.efficiency_pct !== null && v.efficiency_pct !== undefined ? Number(v.efficiency_pct) : null,
    motorRatingKw: Number(v.motor_rating_kw),
    npshRequiredM: Number(v.npsh_required_m),
    bepFlowM3h: Number(v.bep_flow_m3h),
    maxTempC: v.max_temp_c !== null && v.max_temp_c !== undefined ? Number(v.max_temp_c) : null,
    flangeClass: String(v.flange_class),
    sealFlushScope: String(v.seal_flush_scope),
    hydroTestCert: Boolean(v.hydro_test_cert),
    curvePoints: JSON.parse(String(v.curve_points_json || '[]')),
    coverLetterNotes: String(v.cover_letter_notes ?? ''),
    exceptions: JSON.parse(String(v.exceptions_json || '[]')),
    clarificationResolved: Boolean(v.clarification_resolved),
  }));

  const evaluations = evaluateProjectVendorsDb(db, projectId);
  const { scores, tcoSummary, normalizedWeights } = scoreProjectVendorsServer(
    db,
    projectId,
    weights,
    tco
  );

  const queryRows = db
    .prepare('SELECT * FROM queries WHERE project_id = ? ORDER BY vendor_id, id ASC')
    .all(projectId) as Array<Record<string, unknown>>;
  const evalMap = new Map(evaluations.map((e) => [`${e.vendorId}:${e.requirementId}`, e]));
  const queries: ClarificationItem[] = queryRows.map((q) => {
    const cell = evalMap.get(`${String(q.vendor_id)}:${String(q.requirement_id)}`);
    return {
      id: String(q.id),
      vendorId: String(q.vendor_id),
      vendorName: String(q.vendor_name),
      requirementId: String(q.requirement_id),
      mdsTag: String(q.mds_tag),
      clauseTag: String(q.clause_tag),
      status: String(q.status) as ClarificationItem['status'],
      requirementDisplay: cell?.requiredDisplay,
      offeredDisplay: cell?.offeredDisplay,
      cellStatus: (cell?.status === 'unclear' || cell?.status === 'missing' || cell?.status === 'deviating')
        ? cell.status
        : undefined,
      consequence: cell?.consequence,
      promptText: String(q.prompt_text),
      closingCondition: String(q.closing_condition),
      responseNote: q.response_note ? String(q.response_note) : undefined,
    };
  });

  const approvalReadiness = evaluateApprovalReadiness(
    claims.map((c) => ({
      id: c.id,
      label: c.label,
      section: c.section,
      kind: c.kind,
      value: c.value,
      unit: c.unit,
      state: c.state,
      status: c.status,
      mdsStatus: c.mdsStatus,
      requiresEngineerInput: c.requiresEngineerInput,
      unitMissing: c.unitMissing,
      warning: c.warning ?? undefined,
      warningConfirmed: c.warningConfirmed,
      isNotApplicable: c.isNotApplicable,
      isOpenItem: c.isOpenItem,
    })),
    rules.map((r) => ({
      id: r.id,
      name: r.name,
      enabled: r.enabled,
      targetClaimId: r.targetClaimId,
    }))
  );

  const auditTrail = listAuditEntries(db, projectId);
  const decisionSuggestions = findDecisionSuggestionsForProject(db, projectId);
  const snapshotInfo = getSnapshotInfo(projectId);

  const draftRows = db
    .prepare('SELECT * FROM clarification_drafts WHERE project_id = ? ORDER BY vendor_id ASC')
    .all(projectId) as Array<Record<string, unknown>>;
  const clarificationDrafts: Record<string, VendorClarificationDraftDTO> = {};
  for (const row of draftRows) {
    let customQuestions: Record<string, string> = {};
    try {
      customQuestions = JSON.parse(String(row.custom_questions_json || '{}')) as Record<string, string>;
    } catch {
      customQuestions = {};
    }
    const vid = String(row.vendor_id);
    clarificationDrafts[vid] = {
      vendorId: vid,
      customQuestions,
      openingText: row.opening_text !== null && row.opening_text !== undefined ? String(row.opening_text) : null,
      closingText: row.closing_text !== null && row.closing_text !== undefined ? String(row.closing_text) : null,
      reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
      reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
      updatedAt: String(row.updated_at),
    };
  }

  return {
    project: {
      id: String(project.id),
      tag: String(project.tag),
      title: String(project.title),
      clientName: String(project.client_name ?? 'Clearwater Chemical Works'),
      equipmentType: String(project.equipment_type) as 'pump' | 'heat_exchanger',
      revLabel: String(project.rev_label ?? 'Rev A'),
      mdsApproved: Boolean(project.mds_approved),
    },
    projects,
    session: DEMO_USER,
    aiStatus: getAiStatus(),
    documents: docs,
    claims,
    rules,
    vendors,
    evaluations,
    scores,
    tcoSummary,
    normalizedWeights,
    weights,
    tcoSettings: tco,
    queries,
    clarificationDrafts,
    auditTrail,
    approval: {
      approved: Boolean(project.mds_approved),
      approvedBy: project.approved_by ? String(project.approved_by) : null,
      approvedRole: project.approved_role ? String(project.approved_role) : null,
      approvedAt: project.approved_at ? String(project.approved_at) : null,
    },
    approvalReadiness,
    decisionSuggestions,
    snapshotInfo,
    cachedMode: cachedActive,
    cachedSnapshotDate,
    rippleReport,
  };
}

export async function createAppServer(options: { dbPath?: string } = {}) {
  const db = getDb(options.dbPath);
  ensureUploadsDir();
  const seedPaths = await ensureDemoSeedFiles();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Request-ID correlation middleware for debugging & error logs
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.header('X-Request-Id');
    const requestId =
      incomingId && /^[a-zA-Z0-9_-]{4,40}$/.test(incomingId)
        ? incomingId
        : `req-${crypto.randomUUID().slice(0, 8)}`;
    res.locals.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  const getRequestId = (res: Response): string =>
    typeof res.locals.requestId === 'string' ? res.locals.requestId : 'req-unknown';

  const sendErr = (res: Response, status: number, payload: Record<string, unknown>) => {
    res.status(status).json({ ...payload, requestId: getRequestId(res) });
  };

  const buildIdempKey = (
    action: string,
    projectId: string,
    claimId: string,
    choicePart: string,
    expectedVersion?: number,
    clickId?: string
  ): string | null => {
    const cleanClick = (clickId ?? '').trim();
    if (!cleanClick) return null;
    const verPart = Number.isFinite(expectedVersion) ? `v${expectedVersion}` : 'v0';
    return `${action}:${projectId}:${claimId}:${choicePart}:${verPart}:${cleanClick}`;
  };

  const getIdempotentResponse = (key: string | null): Record<string, unknown> | null => {
    if (!key) return null;
    const row = db
      .prepare('SELECT response_json FROM idempotency_keys WHERE key = ?')
      .get(key) as { response_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.response_json) as Record<string, unknown>;
    } catch {
      return null;
    }
  };

  const storeIdempotentResponse = (key: string | null, payload: Record<string, unknown>) => {
    if (!key) return;
    db.prepare(
      `INSERT OR REPLACE INTO idempotency_keys (key, response_json, created_at) VALUES (?, ?, ?)`
    ).run(key, JSON.stringify(payload), new Date().toISOString());
  };

  const enforceExpectedVersion = (
    res: Response,
    claim: ClaimRecord,
    expectedVersion?: number
  ): boolean => {
    if (
      expectedVersion !== undefined &&
      expectedVersion !== null &&
      Number.isFinite(Number(expectedVersion)) &&
      claim.version !== Number(expectedVersion)
    ) {
      sendErr(res, 409, {
        error: 'Someone changed this value, reload to continue.',
        code: 'VERSION_CONFLICT',
        hint: 'Reload to fetch the latest claim version before saving.',
        currentVersion: claim.version,
        expectedVersion: Number(expectedVersion),
      });
      return false;
    }
    return true;
  };

  const applyPostEditDerivedAndRipple = (
    projectId: string,
    changedClaimId: string,
    beforeDisplay: string,
    afterDisplay: string,
    wasApproved: boolean
  ) => {
    evaluateProjectRulesDb(db, projectId);
    if (!wasApproved) {
      return;
    }

    // Editing a resolved value after MDS approval invalidates approval and flags downstream (or the edited item if leaf) as Stale
    const nowStale = new Date().toISOString();
    const edges = db
      .prepare('SELECT from_claim_id, to_claim_id, rule_id FROM claim_edges WHERE project_id = ?')
      .all(projectId) as Array<{ from_claim_id: string; to_claim_id: string; rule_id: string }>;

    const downstreamIds = new Set<string>();
    const frontier = new Set<string>([changedClaimId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const edge of edges) {
        if (frontier.has(edge.from_claim_id) && !downstreamIds.has(edge.to_claim_id)) {
          downstreamIds.add(edge.to_claim_id);
          frontier.add(edge.to_claim_id);
          grew = true;
        }
      }
    }
    // Mirror edge for seal flush
    if (changedClaimId === 'pds-seal-flush') {
      const hasMdsSeal = db
        .prepare(`SELECT 1 FROM claims WHERE project_id = ? AND id = 'mds-seal-flush'`)
        .get(projectId);
      if (hasMdsSeal) downstreamIds.add('mds-seal-flush');
    }

    // Generate full ripple impact report (this also clears mds_approved)
    const ripple = propagateRevisionRippleDb(db, projectId, changedClaimId, beforeDisplay, afterDisplay);

    // If downstream derived claims exist, keep the edited source claim's new value ready while marking downstream claims stale;
    // if leaf claim (no downstream claims), keep the edited claim itself stale until re-verified.
    if (downstreamIds.size > 0) {
      db.prepare(
        `UPDATE claims SET state = 'draft', status = 'compliant', mds_status = 'overridden', updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(nowStale, projectId, changedClaimId);
      for (const dsId of downstreamIds) {
        const dsRow = db
          .prepare('SELECT label FROM claims WHERE project_id = ? AND id = ?')
          .get(projectId, dsId) as { label: string } | undefined;
        db.prepare(
          `UPDATE claims SET state = 'stale', status = 'stale', mds_status = 'stale', consequence = ?, updated_at = ?
           WHERE project_id = ? AND id = ?`
        ).run(
          buildConsequenceSentence('stale', { label: dsRow?.label ?? dsId }),
          nowStale,
          projectId,
          dsId
        );
      }
    } else {
      const leafRow = db
        .prepare('SELECT label FROM claims WHERE project_id = ? AND id = ?')
        .get(projectId, changedClaimId) as { label: string } | undefined;
      db.prepare(
        `UPDATE claims SET state = 'stale', status = 'stale', mds_status = 'stale', consequence = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        buildConsequenceSentence('stale', { label: leafRow?.label ?? changedClaimId }),
        nowStale,
        projectId,
        changedClaimId
      );
    }

    db.prepare(
      `UPDATE projects SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL, last_ripple_json = ? WHERE id = ?`
    ).run(JSON.stringify(ripple), projectId);
    evaluateProjectVendorsDb(db, projectId);
  };

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024 },
  });

  // ---------------------------------------------------------------------------
  // Step 0.9: Health Check (5 components only: server, database, documentReader, aiReader, cachedMode)
  // ---------------------------------------------------------------------------
  app.get('/health', (_req: Request, res: Response) => {
    let dbOk = false;
    let projectCount = 0;
    let cachedActive = false;
    let activeSnapDate: string | null = null;
    try {
      const r = db.prepare('SELECT COUNT(*) as c FROM projects').get() as { c: number };
      dbOk = true;
      projectCount = r.c;
      const cachedRow = db
        .prepare('SELECT cached_snapshot_date FROM projects WHERE cached_mode = 1 LIMIT 1')
        .get() as { cached_snapshot_date: string | null } | undefined;
      if (cachedRow) {
        cachedActive = true;
        activeSnapDate = cachedRow.cached_snapshot_date ?? null;
      }
    } catch {
      dbOk = false;
    }

    const ai = getAiStatus();
    const p101aSnap = getSnapshotInfo('proj-p101a');
    if (!activeSnapDate) {
      activeSnapDate = p101aSnap.createdAt ?? null;
    }

    res.json({
      ok: dbOk,
      timestamp: new Date().toISOString(),
      components: {
        server: {
          label: 'Server',
          ok: true,
          detail: 'Node.js + Express API running on port 3000',
        },
        database: {
          label: 'Database',
          ok: dbOk,
          detail: dbOk ? `SQLite connected (${projectCount} projects)` : 'SQLite unavailable',
        },
        documentReader: {
          label: 'Document Reader',
          ok: true,
          detail: 'Deterministic PDF text-layer, Excel (xlsx), and CSV parser active (scanned PDFs rejected)',
        },
        aiReader: {
          label: 'AI Reader',
          ok: ai.ok,
          enabled: ai.aiReady,
          detail: ai.aiReady ? 'On — Gemini second-reader & phrasing available' : 'Off — one deterministic reader active',
        },
        cachedMode: {
          label: 'Cached Mode',
          ok: true,
          enabled: cachedActive,
          snapshotDate: activeSnapDate,
          detail: cachedActive
            ? `On — reading from snapshot (${activeSnapDate?.slice(0, 10) ?? 'saved'})`
            : p101aSnap.exists
              ? `Off — live mode (snapshot available from ${p101aSnap.createdAt?.slice(0, 10)})`
              : 'Off — live mode (no snapshot saved yet)',
        },
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Projects & State
  // ---------------------------------------------------------------------------
  app.get('/api/projects', (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT * FROM projects ORDER BY id ASC').all() as Array<Record<string, unknown>>;
    res.json({
      projects: rows.map((p) => ({
        id: String(p.id),
        tag: String(p.tag),
        title: String(p.title),
        clientName: String(p.client_name ?? 'Clearwater Chemical Works'),
        equipmentType: String(p.equipment_type),
        revLabel: String(p.rev_label ?? 'Rev A'),
        mdsApproved: Boolean(p.mds_approved),
      })),
    });
  });

  app.get('/api/projects/:id/state', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const state = buildProjectState(db, projectId);
    if (!state) {
      res.status(404).json({ error: `Project "${projectId}" not found.` });
      return;
    }
    res.json(state);
  });

  async function handleLoadDemo(req: Request, res: Response, isReset = false) {
    const projectId = String(req.params.id);
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
      | Record<string, unknown>
      | undefined;
    if (!project) {
      res.status(404).json({ error: `Project "${projectId}" not found.` });
      return;
    }

    const mode = !isReset && req.body?.mode === 'cached' ? 'cached' : 'live';
    if (mode === 'cached') {
      try {
        restoreSnapshotIntoDb(db, projectId, DEMO_USER.name);
        const state = buildProjectState(db, projectId);
        res.json(state);
        return;
      } catch (err) {
        res.status(404).json({
          error: err instanceof Error ? err.message : 'No cached snapshot available.',
          code: 'SNAPSHOT_MISSING',
        });
        return;
      }
    }

    try {
      const ai = getAiStatus();
      const now = new Date().toISOString();
      const equipType = String(project.equipment_type) as 'pump' | 'heat_exchanger';
      const pdsFile =
        projectId === 'proj-e204'
          ? seedPaths.hxPds
          : projectId === 'proj-p102'
            ? seedPaths.pdsP102
            : seedPaths.pdsRevA;
      const pdsFilename = path.basename(pdsFile);
      const pdsBuf = fs.readFileSync(pdsFile);
      const pdsHash = crypto.createHash('sha256').update(pdsBuf).digest('hex');

      const parsed = await parsePdsBuffer(pdsBuf, pdsFilename, {
        expectedEquipment: equipType,
        aiEnabled: ai.aiReady,
      });

      const docId = `doc-${projectId}-pds`;
      const tx = db.transaction(() => {
        db.prepare('DELETE FROM claims WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM documents WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM vendors WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM vendor_offers WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM evaluations WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM queries WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM clarification_drafts WHERE project_id = ?').run(projectId);
        db.prepare('DELETE FROM idempotency_keys WHERE key LIKE ?').run(`%:${projectId}:%`);
        db.prepare(
          `UPDATE projects
           SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL,
               rev_label = 'Rev A', cached_mode = 0, cached_snapshot_date = NULL,
               last_ripple_json = NULL, weights_json = NULL, tco_settings_json = NULL
           WHERE id = ?`
        ).run(projectId);

        db.prepare(
          `INSERT INTO documents (id, project_id, filename, stored_path, mime_type, size_bytes, doc_kind, provenance, data_tier, content_hash, uploaded_by, created_at)
           VALUES (?, ?, ?, ?, 'application/pdf', ?, 'pds', 'Synthetic (Demo)', 'D', ?, ?, ?)`
        ).run(docId, projectId, pdsFilename, pdsFile, pdsBuf.length, pdsHash, DEMO_USER.name, now);

        insertParsedClaims(db, projectId, docId, parsed.claims);
      });
      tx();

      evaluateProjectRulesDb(db, projectId);

      // Parse & load the 3 synthetic vendor offers for pump projects
      if (equipType === 'pump') {
        const vendorSeeds: Array<{ id: string; filePath: string }> = [
          { id: 'vendor-a', filePath: seedPaths.vendorA },
          { id: 'vendor-b', filePath: seedPaths.vendorB },
          { id: 'vendor-c', filePath: seedPaths.vendorC },
        ];
        for (const vs of vendorSeeds) {
          const vBuf = fs.readFileSync(vs.filePath);
          const vFilename = path.basename(vs.filePath);
          const vHash = crypto.createHash('sha256').update(vBuf).digest('hex');
          const vDocId = `doc-${projectId}-${vs.id}`;
          const parsedOffer = await parseVendorOfferBuffer(vBuf, vFilename, vs.id);

          db.prepare(
            `INSERT OR REPLACE INTO documents (id, project_id, filename, stored_path, mime_type, size_bytes, doc_kind, provenance, data_tier, content_hash, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, 'application/pdf', ?, 'vendor_offer', 'Synthetic (Demo)', 'D', ?, ?, ?)`
          ).run(vDocId, projectId, vFilename, vs.filePath, vBuf.length, vHash, DEMO_USER.name, now);

          db.prepare(
            `INSERT OR REPLACE INTO vendors (id, project_id, name, short_name, base_price_usd, price_is_synthetic, delivery_weeks, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
          ).run(
            vs.id,
            projectId,
            parsedOffer.vendorName,
            parsedOffer.shortName,
            parsedOffer.basePriceUsd,
            parsedOffer.deliveryWeeks,
            now
          );

          db.prepare(
            `INSERT OR REPLACE INTO vendor_offers (
              id, project_id, vendor_id, document_id, casing_material, casing_grade_raw,
              rated_head_m, rated_flow_m3h, efficiency_pct, motor_rating_kw, npsh_required_m,
              bep_flow_m3h, max_temp_c, flange_class, seal_flush_scope, hydro_test_cert,
              curve_points_json, cover_letter_notes, exceptions_json, clarification_resolved
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          ).run(
            `offer-${vs.id}`,
            projectId,
            vs.id,
            vDocId,
            parsedOffer.casingMaterial,
            parsedOffer.casingGradeRaw,
            parsedOffer.ratedHeadM,
            parsedOffer.ratedFlowM3h,
            parsedOffer.efficiencyPct,
            parsedOffer.motorRatingKw,
            parsedOffer.npshRequiredM,
            parsedOffer.bepFlowM3h,
            parsedOffer.maxTempC,
            parsedOffer.flangeClass,
            parsedOffer.sealFlushScope,
            parsedOffer.hydroTestCert ? 1 : 0,
            JSON.stringify(parsedOffer.curvePoints),
            parsedOffer.coverLetterNotes,
            JSON.stringify(parsedOffer.exceptions)
          );
        }
        evaluateProjectVendorsDb(db, projectId);
        seedQueriesFromEvaluations(db, projectId);
      }

      appendAuditEntry(db, {
        projectId,
        actionKey: isReset ? `reset-demo:${projectId}:${pdsHash}` : `load-demo:${projectId}:${pdsHash}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'ingest',
        field: 'PDS Package',
        summary: isReset
          ? `Reset demo project to clean ${pdsFilename} (${parsed.claims.length} extracted parameters)`
          : `Loaded demo package ${pdsFilename} (${parsed.claims.length} extracted parameters)`,
        beforeValue: isReset ? 'Previous workspace state' : 'Empty workspace',
        afterValue: `${pdsFilename} (${parsed.claims.length} fields)`,
        reason: isReset
          ? 'Engineer reset demo project back to clean baseline'
          : 'Demo package loaded and normalized with deterministic unit conversions',
        sourceRef: pdsFilename,
      });

      const state = buildProjectState(db, projectId);
      res.json(state);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load demo package.' });
    }
  }

  // Load demo package (real PDF parsing of seed files, or cached snapshot if mode === 'cached')
  app.post('/api/projects/:id/load-demo', async (req: Request, res: Response) => {
    await handleLoadDemo(req, res, false);
  });

  // Reset demo project cleanly back to initial Rev A baseline (idempotent)
  app.post('/api/projects/:id/reset-demo', async (req: Request, res: Response) => {
    await handleLoadDemo(req, res, true);
  });

  app.post('/api/projects/:id/clear', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const tx = db.transaction(() => {
      db.prepare('DELETE FROM claims WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM documents WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM vendors WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM vendor_offers WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM evaluations WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM queries WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM clarification_drafts WHERE project_id = ?').run(projectId);
      db.prepare('DELETE FROM idempotency_keys WHERE key LIKE ?').run(`%:${projectId}:%`);
      db.prepare(
        `UPDATE projects
         SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL,
             rev_label = 'Rev A', cached_mode = 0, cached_snapshot_date = NULL,
             last_ripple_json = NULL, weights_json = NULL, tco_settings_json = NULL
         WHERE id = ?`
      ).run(projectId);
    });
    tx();
    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  // ---------------------------------------------------------------------------
  // Document Upload, Serving & Deletion
  // ---------------------------------------------------------------------------
  app.post('/api/documents', upload.single('file'), async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file attached.' });
        return;
      }

      const projectId = String(req.body.projectId || 'proj-p101a');
      const docKind = String(req.body.docKind || 'pds');
      const provenance = String(req.body.provenance || 'Uploaded');
      const vendorId = String(req.body.vendorId || 'vendor-a');
      const dataTier = req.body.dataTier ? String(req.body.dataTier) : null;
      const confirmMismatch = req.body.confirmMismatch === 'true' || req.body.confirmMismatch === true;
      const replaceExisting =
        req.body.replaceExisting === 'true' ||
        req.body.replaceExisting === true ||
        req.body.confirmDuplicate === 'true' ||
        req.body.confirmDuplicate === true;

      const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
        | Record<string, unknown>
        | undefined;
      if (!project) {
        res.status(404).json({ error: `Project "${projectId}" not found.` });
        return;
      }

      // Approval gate for vendor offers
      if (docKind === 'vendor_offer' && !project.mds_approved) {
        res.status(403).json({
          error: 'Approve the Mechanical Data Sheet in Step 2 before uploading vendor offers.',
          code: 'APPROVAL_GATE_LOCKED',
        });
        return;
      }

      const ext = path.extname(file.originalname).toLowerCase().replace(/^\./, '');
      const magic = validateFileMagicBytes(file.buffer, ext);
      if (!magic.ok) {
        res.status(400).json({ error: magic.error, code: 'INVALID_FILE_TYPE' });
        return;
      }

      const contentHash = crypto.createHash('sha256').update(file.buffer).digest('hex');

      // Duplicate file check (idempotent unless user chooses replace)
      const duplicate = db
        .prepare('SELECT id, filename FROM documents WHERE project_id = ? AND content_hash = ? AND doc_kind = ?')
        .get(projectId, contentHash, docKind) as { id: string; filename: string } | undefined;

      if (duplicate && !replaceExisting) {
        res.status(409).json({
          error: `This file matches an already uploaded document (${duplicate.filename}).`,
          code: 'DUPLICATE_DOCUMENT',
          existingDocId: duplicate.id,
          existingFilename: duplicate.filename,
        });
        return;
      }

      const now = new Date().toISOString();
      const safeName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const storedPath = path.join(UPLOADS_DIR, safeName);

      if (docKind === 'pds') {
        const ai = getAiStatus();
        const parsed = await parsePdsBuffer(file.buffer, file.originalname, {
          confirmMismatch,
          expectedEquipment: String(project.equipment_type) as 'pump' | 'heat_exchanger',
          aiEnabled: ai.aiReady,
        });

        if (parsed.isScannedPdf) {
          res.status(422).json({
            error: parsed.scannedMessage,
            code: 'SCANNED_PDF_UNSUPPORTED',
          });
          return;
        }

        if (parsed.wrongDocType) {
          res.status(422).json({
            error: parsed.wrongDocReason,
            code: 'WRONG_DOC_TYPE',
            detectedType: parsed.detectedType,
            reason: parsed.wrongDocReason,
          });
          return;
        }

        fs.writeFileSync(storedPath, file.buffer);
        const docId = duplicate?.id ?? `doc-${crypto.randomUUID().slice(0, 8)}`;

        const tx = db.transaction(() => {
          db.prepare('DELETE FROM claims WHERE project_id = ?').run(projectId);
          db.prepare('DELETE FROM documents WHERE project_id = ? AND doc_kind = ?').run(projectId, 'pds');
          db.prepare(
            `INSERT INTO documents (id, project_id, filename, stored_path, mime_type, size_bytes, doc_kind, provenance, data_tier, content_hash, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'pds', ?, ?, ?, ?, ?)`
          ).run(
            docId,
            projectId,
            file.originalname,
            storedPath,
            file.mimetype || 'application/octet-stream',
            file.size,
            provenance,
            dataTier ?? 'D',
            contentHash,
            DEMO_USER.name,
            now
          );
          insertParsedClaims(db, projectId, docId, parsed.claims);
          db.prepare(
            `UPDATE projects
             SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL,
                 cached_mode = 0, cached_snapshot_date = NULL, last_ripple_json = NULL
             WHERE id = ?`
          ).run(projectId);
        });
        tx();

        evaluateProjectRulesDb(db, projectId);

        appendAuditEntry(db, {
          projectId,
          actionKey: `upload:pds:${projectId}:${contentHash}`,
          actor: DEMO_USER.name,
          role: DEMO_USER.title,
          action: 'ingest',
          field: 'Process Data Sheet',
          summary: `Uploaded and parsed ${file.originalname} (${parsed.claims.length} fields)`,
          beforeValue: duplicate ? duplicate.filename : 'None',
          afterValue: file.originalname,
          reason: 'Process Data Sheet uploaded for normalization',
          sourceRef: file.originalname,
        });

        const state = buildProjectState(db, projectId);
        res.json({
          ...state,
          ok: true,
          documentId: docId,
          filename: file.originalname,
          extractedCount: parsed.claims.length,
          claimsExtracted: parsed.claims.length,
          uploadedDocument: state?.documents.find((d) => d.id === docId),
        });
        return;
      }

      // Vendor offer upload
      const parsedOffer = await parseVendorOfferBuffer(file.buffer, file.originalname, vendorId);
      if (parsedOffer.isScannedPdf) {
        res.status(422).json({
          error: parsedOffer.scannedMessage,
          code: 'SCANNED_PDF_UNSUPPORTED',
        });
        return;
      }

      fs.writeFileSync(storedPath, file.buffer);
      const docId = `doc-${crypto.randomUUID().slice(0, 8)}`;

      db.prepare(
        `INSERT INTO documents (id, project_id, filename, stored_path, mime_type, size_bytes, doc_kind, provenance, data_tier, content_hash, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'vendor_offer', ?, ?, ?, ?, ?)`
      ).run(
        docId,
        projectId,
        file.originalname,
        storedPath,
        file.mimetype || 'application/pdf',
        file.size,
        provenance,
        dataTier ?? 'D',
        contentHash,
        DEMO_USER.name,
        now
      );

      db.prepare(
        `INSERT OR REPLACE INTO vendors (id, project_id, name, short_name, base_price_usd, price_is_synthetic, delivery_weeks, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(
        vendorId,
        projectId,
        parsedOffer.vendorName,
        parsedOffer.shortName,
        parsedOffer.basePriceUsd,
        parsedOffer.deliveryWeeks,
        now
      );

      db.prepare(
        `INSERT OR REPLACE INTO vendor_offers (
          id, project_id, vendor_id, document_id, casing_material, casing_grade_raw,
          rated_head_m, rated_flow_m3h, efficiency_pct, motor_rating_kw, npsh_required_m,
          bep_flow_m3h, max_temp_c, flange_class, seal_flush_scope, hydro_test_cert,
          curve_points_json, cover_letter_notes, exceptions_json, clarification_resolved
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        `offer-${vendorId}`,
        projectId,
        vendorId,
        docId,
        parsedOffer.casingMaterial,
        parsedOffer.casingGradeRaw,
        parsedOffer.ratedHeadM,
        parsedOffer.ratedFlowM3h,
        parsedOffer.efficiencyPct,
        parsedOffer.motorRatingKw,
        parsedOffer.npshRequiredM,
        parsedOffer.bepFlowM3h,
        parsedOffer.maxTempC,
        parsedOffer.flangeClass,
        parsedOffer.sealFlushScope,
        parsedOffer.hydroTestCert ? 1 : 0,
        JSON.stringify(parsedOffer.curvePoints),
        parsedOffer.coverLetterNotes,
        JSON.stringify(parsedOffer.exceptions)
      );

      evaluateProjectVendorsDb(db, projectId);
      seedQueriesFromEvaluations(db, projectId);

      appendAuditEntry(db, {
        projectId,
        actionKey: `upload:vendor:${projectId}:${vendorId}:${contentHash}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'vendor',
        field: `${parsedOffer.shortName} Offer`,
        summary: `Uploaded vendor offer ${file.originalname} for ${parsedOffer.shortName}`,
        beforeValue: 'Previous offer',
        afterValue: file.originalname,
        reason: 'Vendor technical bid ingested and evaluated against approved MDS',
        sourceRef: file.originalname,
      });

      const state = buildProjectState(db, projectId);
      res.json({
        ...state,
        ok: true,
        documentId: docId,
        filename: file.originalname,
        vendorId,
        uploadedDocument: state?.documents.find((d) => d.id === docId),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Document upload failed.' });
    }
  });

  app.get('/api/documents/:docId/file', (req: Request, res: Response) => {
    const docId = String(req.params.docId);
    const doc = db
      .prepare('SELECT filename, stored_path, mime_type FROM documents WHERE id = ?')
      .get(docId) as { filename: string; stored_path: string | null; mime_type: string } | undefined;

    if (!doc || !doc.stored_path || !fs.existsSync(doc.stored_path)) {
      res.status(404).json({ error: 'Stored source file not found.' });
      return;
    }

    res.setHeader('Content-Type', doc.mime_type || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${doc.filename.replace(/"/g, '')}"`);
    fs.createReadStream(doc.stored_path).pipe(res);
  });

  app.delete('/api/documents/:docId', (req: Request, res: Response) => {
    const docId = String(req.params.docId);
    const doc = db
      .prepare('SELECT id, project_id, doc_kind, filename FROM documents WHERE id = ?')
      .get(docId) as { id: string; project_id: string; doc_kind: string; filename: string } | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    db.prepare('DELETE FROM documents WHERE id = ?').run(docId);
    if (doc.doc_kind === 'pds') {
      db.prepare('DELETE FROM claims WHERE project_id = ?').run(doc.project_id);
      db.prepare(
        `UPDATE projects SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL WHERE id = ?`
      ).run(doc.project_id);
    }

    appendAuditEntry(db, {
      projectId: doc.project_id,
      actionKey: `delete:doc:${doc.id}`,
      actor: DEMO_USER.name,
      role: DEMO_USER.title,
      action: 'ingest',
      field: 'Document',
      summary: `Removed document ${doc.filename}`,
      beforeValue: doc.filename,
      afterValue: 'Deleted',
      reason: 'Removed by engineer',
      sourceRef: doc.filename,
    });

    res.json({ ok: true });
  });

  app.patch('/api/documents/:docId/tier', (req: Request, res: Response) => {
    const docId = String(req.params.docId);
    const tier = String(req.body?.dataTier ?? '').toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(tier)) {
      res.status(400).json({ error: 'Data tier must be A, B, C, or D.' });
      return;
    }
    const updated = updateDocumentTier(db, docId, tier as 'A' | 'B' | 'C' | 'D', DEMO_USER.name, DEMO_USER.title);
    if (!updated) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ ok: true, dataTier: tier });
  });

  // ---------------------------------------------------------------------------
  // Claim Edits, Revert, Resolve, Conflict Resolution (Transactional + Idempotent)
  // ---------------------------------------------------------------------------
  const claimEditSchema = z.object({
    value: z.union([z.string(), z.number()]).nullable().optional(),
    unit: z.string().optional().default(''),
    reason: z.string().optional().default(''),
    reasonCategory: z.string().optional(),
    confirmWarning: z.boolean().optional().default(false),
    expectedVersion: z.number().int().positive().optional(),
    clickId: z.string().max(120).optional(),
    markNotApplicable: z.boolean().optional().default(false),
    markOpenItem: z.boolean().optional().default(false),
  });

  app.patch('/api/projects/:id/claims/:claimId', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const claimId = String(req.params.claimId);
    const parsed = claimEditSchema.safeParse(req.body);
    if (!parsed.success) {
      sendErr(res, 400, {
        error: 'Invalid claim edit payload.',
        code: 'INVALID_PAYLOAD',
        hint: parsed.error.issues[0]?.message,
      });
      return;
    }

    const {
      value,
      unit,
      reason,
      reasonCategory,
      confirmWarning,
      expectedVersion,
      clickId,
      markNotApplicable,
      markOpenItem,
    } = parsed.data;

    const choicePart = markNotApplicable
      ? 'waive-na'
      : markOpenItem
        ? 'waive-open'
        : `${String(value ?? '')}:${unit}`;
    const idempKey = buildIdempKey('edit-claim', projectId, claimId, choicePart, expectedVersion, clickId);
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const claim = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, claimId) as ClaimRecord | undefined;
    if (!claim) {
      sendErr(res, 404, { error: `Claim "${claimId}" not found.`, code: 'CLAIM_NOT_FOUND' });
      return;
    }

    if (!enforceExpectedVersion(res, claim, expectedVersion)) return;

    const project = db
      .prepare('SELECT tag, client_name, mds_approved FROM projects WHERE id = ?')
      .get(projectId) as { tag: string; client_name: string; mds_approved: number } | undefined;
    if (!project) {
      sendErr(res, 404, { error: `Project "${projectId}" not found.`, code: 'PROJECT_NOT_FOUND' });
      return;
    }

    const reasonCheck = validateEngineeringReason(reason, reasonCategory, false);
    if (!reasonCheck.ok) {
      sendErr(res, 400, {
        error: reasonCheck.error ?? 'Please enter a valid engineering reason.',
        code: 'INVALID_REASON',
        hint: 'Use at least 10 characters and 3 words explaining the engineering basis.',
      });
      return;
    }

    if (markNotApplicable || markOpenItem) {
      const def = getParamDef(claimId);
      if (def.critical) {
        sendErr(res, 400, {
          error: `${claim.label} is safety-critical and cannot be marked N/A or accepted as an open item.`,
          code: 'CRITICAL_WAIVER_FORBIDDEN',
        });
        return;
      }

      const tx = db.transaction(() => {
        const nowWaive = new Date().toISOString();
        const isNa = Boolean(markNotApplicable);
        const beforeDisplay = `${claim.value ?? '(blank)'} ${claim.unit}`.trim();
        const afterDisplay = isNa ? 'Not Applicable' : 'Open Item';
        const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
        prevHistory.push({
          timestamp: nowWaive,
          actor: DEMO_USER.name,
          action: isNa ? 'Marked Not Applicable' : 'Marked Open Item',
          beforeValue: beforeDisplay,
          afterValue: afterDisplay,
          reason: reasonCheck.combinedReason,
        });

        db.prepare(
          `UPDATE claims
           SET is_not_applicable = ?, is_open_item = ?,
               open_item_approver = ?, open_item_reason = ?,
               state = 'draft', status = 'compliant',
               mds_status = ?, requires_engineer_input = 0,
               empty_reason_code = NULL, empty_reason_text = NULL, consequence = NULL,
               manual_override_reason = ?, plain_explanation = ?,
               version = version + 1, history_json = ?, updated_at = ?
           WHERE project_id = ? AND id = ?`
        ).run(
          isNa ? 1 : 0,
          isNa ? 0 : 1,
          DEMO_USER.name,
          reasonCheck.combinedReason,
          isNa ? 'not_applicable' : 'open_item',
          reasonCheck.combinedReason,
          `Marked ${afterDisplay} by ${DEMO_USER.name}. Reason: ${reasonCheck.combinedReason}`,
          JSON.stringify(prevHistory),
          nowWaive,
          projectId,
          claimId
        );

        if (project.mds_approved) {
          applyPostEditDerivedAndRipple(projectId, claimId, beforeDisplay, afterDisplay, true);
        }

        appendAuditEntry(db, {
          projectId,
          actionKey: idempKey ?? `waive:${projectId}:${claimId}:v${claim.version + 1}:${isNa ? 'na' : 'open'}`,
          actor: DEMO_USER.name,
          role: DEMO_USER.title,
          action: 'override',
          field: claim.label,
          summary: `Marked ${claim.label} as ${isNa ? 'Not Applicable' : 'Approved Open Item'}`,
          beforeValue: claim.value ?? '(blank)',
          afterValue: afterDisplay,
          reason: reasonCheck.combinedReason,
          sourceRef: claim.id,
        });

        const stateWaived = buildProjectState(db, projectId)!;
        const payload = {
          ...stateWaived,
          updatedClaim: stateWaived.claims.find((c) => c.id === claimId) ?? null,
          approvalSummary: stateWaived.approvalReadiness,
          requestId: getRequestId(res),
        };
        storeIdempotentResponse(idempKey, payload);
        return payload;
      });

      res.json(tx());
      return;
    }

    const rawValueStr = String(value ?? '').trim();
    const effectiveUnit = unit.trim() || claim.unit || '';
    const check = validateParameterInput(claim.id, rawValueStr, effectiveUnit, confirmWarning);

    if (!check.ok) {
      sendErr(res, 400, {
        error: check.error || 'Validation failed.',
        code: check.errorCode ?? 'VALIDATION_FAILED',
        fieldError: check.error,
        warning: check.warning,
        needsWarningConfirmation: check.needsWarningConfirmation,
      });
      return;
    }

    const tx = db.transaction(() => {
      const now = new Date().toISOString();
      const beforeDisplay = `${claim.value ?? '(blank)'} ${claim.unit}`.trim();
      const afterDisplay = `${check.value} ${check.normalizedUnit || effectiveUnit}`.trim();
      const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
      prevHistory.push({
        timestamp: now,
        actor: DEMO_USER.name,
        action: 'Manual edit',
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: reasonCheck.combinedReason,
      });

      const wasFlaggedOrMissing =
        claim.state === 'flagged' || claim.state === 'abstained' || claim.status === 'missing';
      const cleanNormVal = check.normalizedValue || check.value;

      db.prepare(
        `UPDATE claims
         SET value = ?, unit = ?, normalized_value = ?, normalized_unit = ?,
             converted = ?, converted_from = ?, conversion_factor = ?,
             state = 'draft', status = 'compliant', mds_status = 'overridden',
             requires_engineer_input = 0, unit_missing = 0,
             warning = ?, warning_confirmed = ?,
             is_not_applicable = 0, is_open_item = 0,
             empty_reason_code = NULL, empty_reason_text = NULL, consequence = NULL,
             manual_override_reason = ?, plain_explanation = ?,
             version = version + 1, history_json = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        check.value,
        check.unit || effectiveUnit,
        cleanNormVal,
        check.normalizedUnit || effectiveUnit,
        check.converted ? 1 : 0,
        check.converted ? check.convertedFrom ?? `${rawValueStr} ${effectiveUnit}`.trim() : null,
        check.converted ? check.conversionFactor ?? null : null,
        check.warning ?? null,
        check.warning ? (confirmWarning ? 1 : 0) : 0,
        reasonCheck.combinedReason,
        `Updated by ${DEMO_USER.name}: ${afterDisplay}. Reason: ${reasonCheck.combinedReason}`,
        JSON.stringify(prevHistory),
        now,
        projectId,
        claimId
      );

      if (wasFlaggedOrMissing) {
        recordDecisionMemory(db, {
          clientName: project.client_name,
          pumpTag: project.tag,
          projectId,
          field: claim.id,
          fieldLabel: claim.label,
          conflictType: claim.conflict_type || (claim.status === 'missing' ? 'missing_field' : 'flagged_field'),
          choiceType: 'manual_value',
          chosenValue: afterDisplay,
          reason: reasonCheck.combinedReason,
          engineerName: DEMO_USER.name,
          timestamp: now,
        });
      }

      applyPostEditDerivedAndRipple(
        projectId,
        claimId,
        beforeDisplay,
        afterDisplay,
        Boolean(project.mds_approved)
      );

      appendAuditEntry(db, {
        projectId,
        actionKey: idempKey ?? `override:${projectId}:${claimId}:v${claim.version + 1}:${afterDisplay}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'override',
        field: claim.label,
        summary: `Updated ${claim.label} to ${afterDisplay}`,
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: reasonCheck.combinedReason,
        sourceRef: `${claim.id} (Manual edit)`,
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  app.post('/api/projects/:id/claims/:claimId/revert', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const claimId = String(req.params.claimId);
    const expectedVersion =
      req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;
    const clickId = req.body?.clickId ? String(req.body.clickId) : undefined;

    const idempKey = buildIdempKey('revert', projectId, claimId, 'original', expectedVersion, clickId);
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const claim = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, claimId) as ClaimRecord | undefined;
    if (!claim || !claim.original_snapshot_json) {
      sendErr(res, 404, {
        error: 'Original snapshot not available for this claim.',
        code: 'SNAPSHOT_NOT_AVAILABLE',
      });
      return;
    }

    if (!enforceExpectedVersion(res, claim, expectedVersion)) return;

    const tx = db.transaction(() => {
      const snap = JSON.parse(claim.original_snapshot_json!) as Record<string, unknown>;
      const now = new Date().toISOString();
      const beforeDisplay = `${claim.value ?? '(blank)'} ${claim.unit}`.trim();
      const afterDisplay = `${String(snap.value ?? '(blank)')} ${String(snap.unit ?? '')}`.trim();
      const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
      prevHistory.push({
        timestamp: now,
        actor: DEMO_USER.name,
        action: 'Reverted to extracted value',
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: 'Reverted to original extracted source reading',
      });

      db.prepare(
        `UPDATE claims
         SET value = ?, unit = ?, normalized_value = ?, normalized_unit = ?,
             state = ?, status = ?, mds_status = ?, requires_engineer_input = ?,
             unit_missing = ?, warning = ?, warning_confirmed = 0,
             is_not_applicable = 0, is_open_item = 0,
             empty_reason_code = ?, empty_reason_text = ?, consequence = ?,
             selected_conflict_id = ?, manual_override_reason = NULL,
             plain_explanation = ?, version = version + 1, history_json = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        snap.value ?? null,
        String(snap.unit ?? ''),
        snap.normalized_value ?? null,
        String(snap.normalized_unit ?? ''),
        String(snap.state ?? 'draft'),
        String(snap.status ?? 'compliant'),
        String(snap.mds_status ?? 'draft'),
        Number(snap.requires_engineer_input ?? 0),
        Number(snap.unit_missing ?? 0),
        snap.warning ?? null,
        snap.empty_reason_code ?? null,
        snap.empty_reason_text ?? null,
        snap.consequence ?? null,
        snap.selected_conflict_id ?? null,
        String(snap.plain_explanation ?? ''),
        JSON.stringify(prevHistory),
        now,
        projectId,
        claimId
      );

      db.prepare(
        `UPDATE projects SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL WHERE id = ?`
      ).run(projectId);
      evaluateProjectRulesDb(db, projectId);
      if (claimId === 'pds-seal-flush' && !snap.value) {
        db.prepare(`DELETE FROM claims WHERE project_id = ? AND id = 'mds-seal-flush'`).run(projectId);
      }

      appendAuditEntry(db, {
        projectId,
        actionKey: idempKey ?? `revert:${projectId}:${claimId}:v${claim.version + 1}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'override',
        field: claim.label,
        summary: `Reverted ${claim.label} to original extracted reading`,
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: 'Reverted to source extraction',
        sourceRef: claim.id,
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  const resolveAbstainedSchema = z.object({
    mode: z.enum(['not_applicable', 'open_item', '']).optional().default(''),
    chosenValue: z.union([z.string(), z.number()]).nullable().optional(),
    unit: z.string().optional().default(''),
    reason: z.string().optional().default(''),
    reasonCategory: z.string().optional(),
    expectedVersion: z.number().int().positive().optional(),
    clickId: z.string().max(120).optional(),
  });

  app.post('/api/projects/:id/claims/:claimId/resolve', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const claimId = String(req.params.claimId);
    const parsed = resolveAbstainedSchema.safeParse(req.body);
    if (!parsed.success) {
      sendErr(res, 400, {
        error: 'Invalid resolution payload.',
        code: 'INVALID_PAYLOAD',
        hint: parsed.error.issues[0]?.message,
      });
      return;
    }

    const { mode, chosenValue, unit, reason, reasonCategory, expectedVersion, clickId } = parsed.data;
    const hasChosenValue =
      chosenValue !== undefined && chosenValue !== null && String(chosenValue).trim() !== '';
    const isWaiverMode = mode === 'not_applicable' || mode === 'open_item';

    if (!hasChosenValue && !isWaiverMode) {
      sendErr(res, 400, {
        error: 'Choose a value first.',
        code: 'MISSING_CHOICE',
        hint: 'Pick one of the extracted candidates or enter a verified value.',
      });
      return;
    }

    const choicePart = hasChosenValue ? `${String(chosenValue).trim()}:${unit.trim()}` : `mode:${mode}`;
    const idempKey = buildIdempKey('resolve', projectId, claimId, choicePart, expectedVersion, clickId);
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const reasonCheck = validateEngineeringReason(reason, reasonCategory, false);
    if (!reasonCheck.ok) {
      sendErr(res, 400, {
        error: reasonCheck.error ?? 'Please enter a valid engineering reason.',
        code: 'INVALID_REASON',
        hint: 'Provide a reason with at least 10 characters and 3 words.',
      });
      return;
    }

    const claim = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, claimId) as ClaimRecord | undefined;
    if (!claim) {
      sendErr(res, 404, { error: 'Claim not found.', code: 'CLAIM_NOT_FOUND' });
      return;
    }

    if (!enforceExpectedVersion(res, claim, expectedVersion)) return;

    const project = db
      .prepare('SELECT tag, client_name, mds_approved FROM projects WHERE id = ?')
      .get(projectId) as { tag: string; client_name: string; mds_approved: number } | undefined;
    if (!project) {
      sendErr(res, 404, { error: 'Project not found.', code: 'PROJECT_NOT_FOUND' });
      return;
    }

    // Branch A: Concrete value resolution
    if (hasChosenValue) {
      const valStr = String(chosenValue).trim();
      const effUnit = unit.trim() || claim.unit || '';
      const check = validateParameterInput(claim.id, valStr, effUnit, true);
      if (!check.ok) {
        sendErr(res, 400, {
          error: check.error || 'Invalid chosen value.',
          code: check.errorCode ?? 'INVALID_VALUE',
        });
        return;
      }

      const tx = db.transaction(() => {
        const now = new Date().toISOString();
        const beforeDisplay = `${claim.value ?? '(abstained)'} ${claim.unit}`.trim();
        const afterDisplay = `${check.value} ${check.normalizedUnit || effUnit}`.trim();
        const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
        prevHistory.push({
          timestamp: now,
          actor: DEMO_USER.name,
          action: 'Abstained field resolved',
          beforeValue: beforeDisplay,
          afterValue: afterDisplay,
          reason: reasonCheck.combinedReason,
        });

        db.prepare(
          `UPDATE claims
           SET value = ?, unit = ?, normalized_value = ?, normalized_unit = ?,
               converted = ?, converted_from = ?, conversion_factor = ?,
               state = 'draft', status = 'compliant', mds_status = 'overridden',
               requires_engineer_input = 0, unit_missing = 0,
               is_not_applicable = 0, is_open_item = 0,
               empty_reason_code = NULL, empty_reason_text = NULL, consequence = NULL,
               manual_override_reason = ?, plain_explanation = ?,
               version = version + 1, history_json = ?, updated_at = ?
           WHERE project_id = ? AND id = ?`
        ).run(
          check.value,
          check.unit || effUnit,
          check.normalizedValue || check.value,
          check.normalizedUnit || effUnit,
          check.converted ? 1 : 0,
          check.converted ? check.convertedFrom ?? null : null,
          check.converted ? check.conversionFactor ?? null : null,
          reasonCheck.combinedReason,
          `Resolved by ${DEMO_USER.name}: ${afterDisplay}. Reason: ${reasonCheck.combinedReason}`,
          JSON.stringify(prevHistory),
          now,
          projectId,
          claimId
        );

        recordDecisionMemory(db, {
          clientName: project.client_name,
          pumpTag: project.tag,
          projectId,
          field: claim.id,
          fieldLabel: claim.label,
          conflictType: claim.empty_reason_code ?? 'abstained_field',
          choiceType: 'manual_value',
          chosenValue: afterDisplay,
          reason: reasonCheck.combinedReason,
          engineerName: DEMO_USER.name,
          timestamp: now,
        });

        applyPostEditDerivedAndRipple(
          projectId,
          claimId,
          beforeDisplay,
          afterDisplay,
          Boolean(project.mds_approved)
        );

        appendAuditEntry(db, {
          projectId,
          actionKey: idempKey ?? `resolve-abstained:${projectId}:${claimId}:v${claim.version + 1}:${afterDisplay}`,
          actor: DEMO_USER.name,
          role: DEMO_USER.title,
          action: 'override',
          field: claim.label,
          summary: `Resolved ${claim.label} to ${afterDisplay}`,
          beforeValue: claim.value ?? '(abstained)',
          afterValue: afterDisplay,
          reason: reasonCheck.combinedReason,
          sourceRef: claim.id,
        });

        const state = buildProjectState(db, projectId)!;
        const payload = {
          ...state,
          updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
          approvalSummary: state.approvalReadiness,
          requestId: getRequestId(res),
        };
        storeIdempotentResponse(idempKey, payload);
        return payload;
      });

      res.json(tx());
      return;
    }

    // Branch B: Mark Not Applicable / Approved Open Item
    const def = getParamDef(claimId);
    if (def.critical) {
      sendErr(res, 400, {
        error: `${claim.label} is safety-critical and cannot be marked N/A or accepted as an open item.`,
        code: 'CRITICAL_WAIVER_FORBIDDEN',
      });
      return;
    }

    const tx = db.transaction(() => {
      const now = new Date().toISOString();
      const isNa = mode === 'not_applicable';
      const afterDisplay = isNa ? 'Not Applicable' : 'Open Item';
      const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
      prevHistory.push({
        timestamp: now,
        actor: DEMO_USER.name,
        action: isNa ? 'Marked Not Applicable' : 'Marked Open Item',
        beforeValue: claim.value ?? '(blank)',
        afterValue: afterDisplay,
        reason: reasonCheck.combinedReason,
      });

      db.prepare(
        `UPDATE claims
         SET is_not_applicable = ?, is_open_item = ?,
             open_item_approver = ?, open_item_reason = ?,
             state = 'draft', status = 'compliant',
             mds_status = ?, requires_engineer_input = 0,
             empty_reason_code = NULL, empty_reason_text = NULL, consequence = NULL,
             manual_override_reason = ?, plain_explanation = ?,
             version = version + 1, history_json = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        isNa ? 1 : 0,
        isNa ? 0 : 1,
        DEMO_USER.name,
        reasonCheck.combinedReason,
        isNa ? 'not_applicable' : 'open_item',
        reasonCheck.combinedReason,
        `Marked ${afterDisplay} by ${DEMO_USER.name}. Reason: ${reasonCheck.combinedReason}`,
        JSON.stringify(prevHistory),
        now,
        projectId,
        claimId
      );

      if (project.mds_approved) {
        applyPostEditDerivedAndRipple(projectId, claimId, claim.value ?? '(blank)', afterDisplay, true);
      }

      appendAuditEntry(db, {
        projectId,
        actionKey: idempKey ?? `waive:${projectId}:${claimId}:v${claim.version + 1}:${mode}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'override',
        field: claim.label,
        summary: `Marked ${claim.label} as ${isNa ? 'Not Applicable' : 'Approved Open Item'}`,
        beforeValue: claim.value ?? '(blank)',
        afterValue: afterDisplay,
        reason: reasonCheck.combinedReason,
        sourceRef: claim.id,
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  const resolveConflictSchema = z.object({
    optionId: z.string().optional().default(''),
    reason: z.string().optional().default(''),
    reasonCategory: z.string().optional(),
    expectedVersion: z.number().int().positive().optional(),
    clickId: z.string().max(120).optional(),
    appliedFromMemoryId: z.string().nullable().optional(),
    appliedFromTag: z.string().nullable().optional(),
    appliedFromEngineer: z.string().nullable().optional(),
  });

  app.post('/api/projects/:id/claims/:claimId/resolve-conflict', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const claimId = String(req.params.claimId);
    const parsed = resolveConflictSchema.safeParse(req.body);
    if (!parsed.success) {
      sendErr(res, 400, {
        error: 'Invalid conflict resolution payload.',
        code: 'INVALID_PAYLOAD',
        hint: parsed.error.issues[0]?.message,
      });
      return;
    }

    const {
      optionId: rawOptionId,
      reason,
      reasonCategory,
      expectedVersion,
      clickId,
      appliedFromMemoryId,
      appliedFromTag: rawAppliedTag,
      appliedFromEngineer: rawAppliedEngineer,
    } = parsed.data;
    const optionId = rawOptionId.trim();

    if (!optionId) {
      sendErr(res, 400, {
        error: 'Choose a value first.',
        code: 'MISSING_CHOICE',
        hint: 'Select one of the candidate options before confirming.',
      });
      return;
    }

    // Check idempotency BEFORE version check so retries of the same click return the cached success
    const idempKey = buildIdempKey(
      'resolve-conflict',
      projectId,
      claimId,
      optionId,
      expectedVersion,
      clickId
    );
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const reasonCheck = validateEngineeringReason(reason, reasonCategory, false);
    if (!reasonCheck.ok) {
      sendErr(res, 400, {
        error: reasonCheck.error ?? 'Please provide a valid engineering reason for selecting this value.',
        code: 'INVALID_REASON',
        hint: 'Write at least 10 characters and 3 words explaining why this value governs.',
      });
      return;
    }

    const claim = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, claimId) as ClaimRecord | undefined;
    if (!claim) {
      sendErr(res, 404, { error: 'Claim not found.', code: 'CLAIM_NOT_FOUND' });
      return;
    }

    if (!enforceExpectedVersion(res, claim, expectedVersion)) return;

    const options = claim.conflict_options_json
      ? (JSON.parse(claim.conflict_options_json) as ConflictOption[])
      : [];
    const chosen = options.find((o) => o.id === optionId);
    if (!chosen) {
      sendErr(res, 400, {
        error: 'Selected conflict option not found on this claim.',
        code: 'INVALID_OPTION',
        hint: 'Reload the page to view the available conflict options.',
      });
      return;
    }

    const project = db
      .prepare('SELECT tag, client_name, mds_approved FROM projects WHERE id = ?')
      .get(projectId) as { tag: string; client_name: string; mds_approved: number } | undefined;
    if (!project) {
      sendErr(res, 404, { error: 'Project not found.', code: 'PROJECT_NOT_FOUND' });
      return;
    }

    const tx = db.transaction(() => {
      let appliedFromTag = rawAppliedTag ?? null;
      let appliedFromEngineer = rawAppliedEngineer ?? null;
      if (appliedFromMemoryId && !appliedFromTag) {
        const memRow = db
          .prepare('SELECT pump_tag, engineer_name FROM decision_memory WHERE id = ?')
          .get(appliedFromMemoryId) as { pump_tag: string; engineer_name: string } | undefined;
        if (memRow) {
          appliedFromTag = memRow.pump_tag;
          appliedFromEngineer = memRow.engineer_name;
        }
      }

      const now = new Date().toISOString();
      const choiceType: 'table_value' | 'footnote_value' | 'manual_value' =
        chosen.choiceType ??
        (/footnote|upset/i.test(chosen.id + ' ' + chosen.label) ? 'footnote_value' : 'table_value');

      const fullReason =
        appliedFromTag && !reasonCheck.combinedReason.includes(appliedFromTag)
          ? `${reasonCheck.combinedReason} (Applied from earlier decision on ${appliedFromTag} by ${appliedFromEngineer ?? DEMO_USER.name})`
          : reasonCheck.combinedReason;

      const beforeDisplay = `${claim.value ?? 'Conflict'} ${claim.unit}`.trim();
      const afterDisplay = `${chosen.value} ${chosen.unit}`.trim();
      const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
      prevHistory.push({
        timestamp: now,
        actor: DEMO_USER.name,
        action: 'Conflict resolved',
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: fullReason,
      });

      db.prepare(
        `UPDATE claims
         SET value = ?, unit = ?, normalized_value = ?, normalized_unit = ?,
             selected_conflict_id = ?, state = 'draft', status = 'compliant',
             mds_status = 'overridden', requires_engineer_input = 0,
             consequence = NULL, manual_override_reason = ?,
             plain_explanation = ?, version = version + 1, history_json = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        String(chosen.value),
        chosen.unit,
        String(chosen.value),
        chosen.unit,
        chosen.id,
        fullReason,
        `Resolved by ${DEMO_USER.name}: ${afterDisplay}, ${chosen.source}. Reason: ${fullReason}`,
        JSON.stringify(prevHistory),
        now,
        projectId,
        claimId
      );

      recordDecisionMemory(db, {
        clientName: project.client_name,
        pumpTag: project.tag,
        projectId,
        field: claim.id,
        fieldLabel: claim.label,
        conflictType: claim.conflict_type || 'table_vs_footnote',
        choiceType,
        chosenValue: afterDisplay,
        reason: fullReason,
        engineerName: DEMO_USER.name,
        timestamp: now,
      });

      applyPostEditDerivedAndRipple(
        projectId,
        claimId,
        beforeDisplay,
        afterDisplay,
        Boolean(project.mds_approved)
      );

      appendAuditEntry(db, {
        projectId,
        actionKey:
          idempKey ?? `conflict:${projectId}:${claimId}:v${claim.version + 1}:${chosen.id}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'conflict',
        field: claim.label,
        summary: `Resolved conflict on ${claim.label}: selected ${afterDisplay}`,
        beforeValue: beforeDisplay,
        afterValue: afterDisplay,
        reason: fullReason,
        sourceRef: chosen.source,
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  const sealFlushSchema = z.object({
    flushPlan: z.string().optional(),
    plan: z.string().optional(),
    reason: z.string().optional().default(''),
    reasonCategory: z.string().optional(),
    expectedVersion: z.number().int().positive().optional(),
    clickId: z.string().max(120).optional(),
  });

  app.post('/api/projects/:id/claims/:claimId/seal-flush', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const claimId = String(req.params.claimId);
    const parsed = sealFlushSchema.safeParse(req.body);
    if (!parsed.success) {
      sendErr(res, 400, {
        error: 'Invalid seal flush payload.',
        code: 'INVALID_PAYLOAD',
        hint: parsed.error.issues[0]?.message,
      });
      return;
    }

    const plan = String(parsed.data.flushPlan ?? parsed.data.plan ?? '').trim();
    const { reason, reasonCategory, expectedVersion, clickId } = parsed.data;

    if (!plan) {
      sendErr(res, 400, {
        error: 'Choose a value first.',
        code: 'MISSING_CHOICE',
        hint: 'Select an API seal flush plan before saving.',
      });
      return;
    }

    const idempKey = buildIdempKey('seal-flush', projectId, claimId, plan, expectedVersion, clickId);
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const reasonCheck = validateEngineeringReason(reason, reasonCategory, false);
    if (!reasonCheck.ok) {
      sendErr(res, 400, {
        error: reasonCheck.error ?? 'Please enter a valid engineering reason for the seal flush plan.',
        code: 'INVALID_REASON',
        hint: 'Provide at least 10 characters and 3 words explaining the seal flush selection.',
      });
      return;
    }

    const claim = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, claimId) as ClaimRecord | undefined;
    if (!claim) {
      sendErr(res, 404, { error: 'Claim not found.', code: 'CLAIM_NOT_FOUND' });
      return;
    }

    if (!enforceExpectedVersion(res, claim, expectedVersion)) return;

    const project = db
      .prepare('SELECT tag, client_name, mds_approved FROM projects WHERE id = ?')
      .get(projectId) as { tag: string; client_name: string; mds_approved: number } | undefined;
    if (!project) {
      sendErr(res, 404, { error: 'Project not found.', code: 'PROJECT_NOT_FOUND' });
      return;
    }

    const tx = db.transaction(() => {
      const now = new Date().toISOString();
      const beforeDisplay = claim.value ?? '(blank)';
      const prevHistory = JSON.parse(claim.history_json || '[]') as ClaimHistoryEntry[];
      prevHistory.push({
        timestamp: now,
        actor: DEMO_USER.name,
        action: 'Seal flush selected',
        beforeValue: beforeDisplay,
        afterValue: plan,
        reason: reasonCheck.combinedReason,
      });

      db.prepare(
        `UPDATE claims
         SET value = ?, normalized_value = ?, state = 'draft', status = 'compliant',
             mds_status = 'overridden', requires_engineer_input = 0,
             is_not_applicable = 0, is_open_item = 0,
             empty_reason_code = NULL, empty_reason_text = NULL, consequence = NULL,
             manual_override_reason = ?, plain_explanation = ?,
             version = version + 1, history_json = ?, updated_at = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        plan,
        plan,
        reasonCheck.combinedReason,
        `Resolved by ${DEMO_USER.name}: ${plan}. Reason: ${reasonCheck.combinedReason}`,
        JSON.stringify(prevHistory),
        now,
        projectId,
        claimId
      );

      recordDecisionMemory(db, {
        clientName: project.client_name,
        pumpTag: project.tag,
        projectId,
        field: claim.id,
        fieldLabel: claim.label,
        conflictType: 'missing_field',
        choiceType: 'manual_value',
        chosenValue: plan,
        reason: reasonCheck.combinedReason,
        engineerName: DEMO_USER.name,
        timestamp: now,
      });

      applyPostEditDerivedAndRipple(
        projectId,
        claimId,
        beforeDisplay,
        plan,
        Boolean(project.mds_approved)
      );

      appendAuditEntry(db, {
        projectId,
        actionKey: idempKey ?? `seal-flush:${projectId}:${claimId}:v${claim.version + 1}:${plan}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'override',
        field: claim.label,
        summary: `Set ${claim.label} to ${plan}`,
        beforeValue: beforeDisplay,
        afterValue: plan,
        reason: reasonCheck.combinedReason,
        sourceRef: 'Engineer Input',
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        updatedClaim: state.claims.find((c) => c.id === claimId) ?? null,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  // ---------------------------------------------------------------------------
  // Rules, Approval Gate, Revisions
  // ---------------------------------------------------------------------------
  app.patch('/api/projects/:id/rules/:ruleId', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const ruleId = String(req.params.ruleId);
    const rule = db
      .prepare('SELECT * FROM rules WHERE project_id = ? AND id = ?')
      .get(projectId, ruleId) as Record<string, unknown> | undefined;
    if (!rule) {
      sendErr(res, 404, { error: `Rule "${ruleId}" not found.`, code: 'RULE_NOT_FOUND' });
      return;
    }

    const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : Number(rule.enabled);
    const paramValue =
      req.body?.paramValue !== undefined && Number.isFinite(Number(req.body.paramValue))
        ? Number(req.body.paramValue)
        : (rule.param_value as number | null);
    const clauseVerified =
      req.body?.clauseVerified !== undefined
        ? req.body.clauseVerified
          ? 1
          : 0
        : Number(rule.clause_verified ?? 0);

    const tx = db.transaction(() => {
      db.prepare(
        `UPDATE rules SET enabled = ?, param_value = ?, clause_verified = ?, clause_verified_by = ?
         WHERE project_id = ? AND id = ?`
      ).run(
        enabled,
        paramValue,
        clauseVerified,
        clauseVerified ? DEMO_USER.name : null,
        projectId,
        ruleId
      );

      evaluateProjectRulesDb(db, projectId);
      evaluateProjectVendorsDb(db, projectId);

      appendAuditEntry(db, {
        projectId,
        actionKey: `rule:${projectId}:${ruleId}:${enabled}:${paramValue}:${clauseVerified}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'rule',
        field: `Rule ${ruleId}`,
        summary: `Updated rule ${ruleId} (${String(rule.name)})`,
        beforeValue: `enabled=${rule.enabled}, param=${rule.param_value ?? '—'}`,
        afterValue: `enabled=${enabled}, param=${paramValue ?? '—'}`,
        reason: clauseVerified ? 'Clause verified by engineer' : 'Rule parameter adjusted',
        sourceRef: String(rule.clause_tag),
        ruleId,
      });

      const state = buildProjectState(db, projectId)!;
      return { ...state, approvalSummary: state.approvalReadiness, requestId: getRequestId(res) };
    });

    res.json(tx());
  });

  app.post('/api/projects/:id/approve', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const reason = String(req.body?.reason ?? 'Verified all extracted values, units, and rule outputs.').trim();
    const clickId = req.body?.clickId ? String(req.body.clickId) : undefined;

    const idempKey = buildIdempKey('approve', projectId, 'mds', 'baseline', 1, clickId);
    const cached = getIdempotentResponse(idempKey);
    if (cached) {
      res.json({ ...cached, idempotentReplay: true, requestId: getRequestId(res) });
      return;
    }

    const stateBefore = buildProjectState(db, projectId);
    if (!stateBefore) {
      sendErr(res, 404, { error: 'Project not found.', code: 'PROJECT_NOT_FOUND' });
      return;
    }

    // Idempotent double-click guard: if already approved with zero blockers, return existing state with 0 extra audit rows
    if (stateBefore.approval.approved && stateBefore.approvalReadiness.canApprove) {
      const payload = {
        ...stateBefore,
        approvalSummary: stateBefore.approvalReadiness,
        idempotentReplay: true,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      res.json(payload);
      return;
    }

    if (!stateBefore.approvalReadiness.canApprove) {
      sendErr(res, 409, {
        error: `Cannot approve MDS: ${stateBefore.approvalReadiness.blockers.length} item(s) still require engineer resolution.`,
        code: 'APPROVAL_BLOCKED',
        blockers: stateBefore.approvalReadiness.blockers,
        approvalSummary: stateBefore.approvalReadiness,
      });
      return;
    }

    const tx = db.transaction(() => {
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE projects SET mds_approved = 1, approved_by = ?, approved_role = ?, approved_at = ?, last_ripple_json = NULL WHERE id = ?`
      ).run(DEMO_USER.name, DEMO_USER.title, now, projectId);

      db.prepare(
        `UPDATE claims SET state = 'approved', mds_status = 'approved', approved_by = ?, approved_at = ?, updated_at = ?
         WHERE project_id = ? AND is_not_applicable = 0 AND is_open_item = 0`
      ).run(DEMO_USER.name, now, now, projectId);

      evaluateProjectVendorsDb(db, projectId);
      seedQueriesFromEvaluations(db, projectId);

      appendAuditEntry(db, {
        projectId,
        actionKey: idempKey ?? `approve:${projectId}:${now.slice(0, 16)}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'approval',
        field: 'MDS Baseline',
        summary: `Approved Mechanical Data Sheet baseline (${stateBefore.claims.length} fields locked)`,
        beforeValue: 'Draft / Under Review',
        afterValue: `Approved by ${DEMO_USER.name}`,
        reason,
        sourceRef: `${stateBefore.project.tag} MDS Approval Gate`,
      });

      const state = buildProjectState(db, projectId)!;
      const payload = {
        ...state,
        approvalSummary: state.approvalReadiness,
        requestId: getRequestId(res),
      };
      storeIdempotentResponse(idempKey, payload);
      return payload;
    });

    res.json(tx());
  });

  app.post('/api/projects/:id/rev-b', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const temp = db
      .prepare('SELECT * FROM claims WHERE project_id = ? AND id = ?')
      .get(projectId, 'pds-temp') as ClaimRecord | undefined;
    if (!temp) {
      res.status(400).json({ error: 'Load the pump PDS before applying Rev B.' });
      return;
    }

    const beforeStr = `${temp.normalized_value ?? temp.value ?? '110'} °C`;
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE claims
       SET value = '125', unit = '°C', normalized_value = '125', normalized_unit = '°C',
           state = 'stale', status = 'stale', mds_status = 'stale',
           consequence = ?,
           plain_explanation = 'PDS Rev B updated upset operating temperature from 110 °C to 125 °C.',
           updated_at = ?
       WHERE project_id = ? AND id = 'pds-temp'`
    ).run(
      buildConsequenceSentence('stale', { label: 'Operating Temperature' }),
      now,
      projectId
    );

    const ripple = propagateRevisionRippleDb(db, projectId, 'pds-temp', beforeStr, '125 °C');
    db.prepare(`UPDATE projects SET rev_label = 'Rev B', mds_approved = 0, last_ripple_json = ? WHERE id = ?`).run(
      JSON.stringify(ripple),
      projectId
    );
    evaluateProjectRulesDb(db, projectId);
    evaluateProjectVendorsDb(db, projectId);

    appendAuditEntry(db, {
      projectId,
      actionKey: `rev-b:${projectId}:125C`,
      actor: DEMO_USER.name,
      role: DEMO_USER.title,
      action: 'ripple',
      field: 'Operating Temperature',
      summary: `Applied PDS Rev B (110 → 125 °C); marked ${ripple.staleClaimIds.length} dependent claims Stale`,
      beforeValue: beforeStr,
      afterValue: '125 °C (Rev B)',
      reason: 'Process revision Rev B received',
      sourceRef: 'P-101A_PDS_RevB.pdf',
    });

    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  app.post('/api/projects/:id/rerun-stale', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const staleRows = db
      .prepare(`SELECT id FROM claims WHERE project_id = ? AND state = 'stale'`)
      .all(projectId) as Array<{ id: string }>;
    const staleSet = new Set(staleRows.map((r) => r.id));

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE claims SET state = 'draft', status = 'compliant', mds_status = 'draft', consequence = NULL, updated_at = ?
       WHERE project_id = ? AND state = 'stale'`
    ).run(now, projectId);

    evaluateProjectRulesDb(db, projectId, staleSet.size > 0 ? staleSet : undefined);
    evaluateProjectVendorsDb(db, projectId);

    appendAuditEntry(db, {
      projectId,
      actionKey: `rerun-stale:${projectId}:${Array.from(staleSet).sort().join(',')}`,
      actor: DEMO_USER.name,
      role: DEMO_USER.title,
      action: 'ripple',
      field: 'Stale Claims',
      summary: `Re-evaluated ${staleSet.size} stale item(s) without altering unaffected fields`,
      beforeValue: `${staleSet.size} stale`,
      afterValue: '0 stale',
      reason: 'Selective re-run completed',
      sourceRef: 'Revision Ripple Engine',
    });

    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  // ---------------------------------------------------------------------------
  // Vendor Scoring, TCO, Remediation, Clarifications & Exports
  // ---------------------------------------------------------------------------
  app.post('/api/projects/:id/score', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) as { id: string } | undefined;
    if (!project) {
      res.status(404).json({ error: `Project "${projectId}" not found.` });
      return;
    }

    const weights: ScoringWeights = normalizeWeightsTo100(req.body?.weights ?? DEFAULT_WEIGHTS);
    const tcoRaw = req.body?.tcoSettings ?? req.body?.tco ?? {};
    const validCurrency =
      tcoRaw?.currency && ['USD', 'EUR', 'GBP', 'INR'].includes(String(tcoRaw.currency))
        ? (String(tcoRaw.currency) as TcoSettings['currency'])
        : DEFAULT_TCO_SETTINGS.currency;
    const tco: TcoSettings = {
      tariffPerKwh: Number.isFinite(Number(tcoRaw?.tariffPerKwh))
        ? Math.max(0.01, Number(tcoRaw.tariffPerKwh))
        : DEFAULT_TCO_SETTINGS.tariffPerKwh,
      operatingHoursPerYear: Number.isFinite(Number(tcoRaw?.operatingHoursPerYear))
        ? Math.max(100, Math.min(8760, Number(tcoRaw.operatingHoursPerYear)))
        : DEFAULT_TCO_SETTINGS.operatingHoursPerYear,
      assetLifeYears: Number.isFinite(Number(tcoRaw?.assetLifeYears))
        ? Math.max(1, Math.min(40, Number(tcoRaw.assetLifeYears)))
        : DEFAULT_TCO_SETTINGS.assetLifeYears,
      currency: validCurrency,
    };

    db.prepare(`UPDATE projects SET weights_json = ?, tco_settings_json = ? WHERE id = ?`).run(
      JSON.stringify(weights),
      JSON.stringify(tco),
      projectId
    );

    const result = scoreProjectVendorsServer(db, projectId, weights, tco);
    res.json({ ...result, weights, tcoSettings: tco });
  });

  app.patch('/api/projects/:id/remediation', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const vendorId = String(req.body?.vendorId ?? '');
    const requirementId = String(req.body?.requirementId ?? '');
    const costUsd = Math.max(0, Number(req.body?.costUsd ?? 0));
    const weeks = Math.max(0, Number(req.body?.weeks ?? 0));

    db.prepare(
      `UPDATE evaluations SET remediation_cost_usd = ?, remediation_weeks = ?, updated_at = ?
       WHERE project_id = ? AND vendor_id = ? AND requirement_id = ?`
    ).run(costUsd, weeks, new Date().toISOString(), projectId, vendorId, requirementId);

    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  app.patch('/api/projects/:id/queries/:queryId', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const queryId = String(req.params.queryId);
    const promptText = String(req.body?.promptText ?? '').trim();
    const status = req.body?.status ? String(req.body.status) : undefined;

    if (promptText) {
      db.prepare('UPDATE queries SET prompt_text = ?, updated_at = ? WHERE project_id = ? AND id = ?').run(
        promptText,
        new Date().toISOString(),
        projectId,
        queryId
      );
    }
    if (status) {
      db.prepare('UPDATE queries SET status = ?, updated_at = ? WHERE project_id = ? AND id = ?').run(
        status,
        new Date().toISOString(),
        projectId,
        queryId
      );
    }
    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  const clarificationDraftSchema = z.object({
    customQuestions: z.record(z.string(), z.string().max(4000)).optional(),
    openingText: z.string().max(4000).nullable().optional(),
    closingText: z.string().max(4000).nullable().optional(),
    reviewed: z.boolean().optional(),
  });

  app.put('/api/projects/:id/clarification-drafts/:vendorId', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const vendorId = String(req.params.vendorId);
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId) as { id: string } | undefined;
    if (!project) {
      res.status(404).json({ error: `Project "${projectId}" not found.` });
      return;
    }

    const parsed = clarificationDraftSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid clarification draft payload.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM clarification_drafts WHERE project_id = ? AND vendor_id = ?')
      .get(projectId, vendorId) as Record<string, unknown> | undefined;

    let prevQuestions: Record<string, string> = {};
    if (existing?.custom_questions_json) {
      try {
        prevQuestions = JSON.parse(String(existing.custom_questions_json)) as Record<string, string>;
      } catch {
        prevQuestions = {};
      }
    }

    const nextQuestions =
      parsed.data.customQuestions !== undefined ? parsed.data.customQuestions : prevQuestions;
    const nextOpening =
      parsed.data.openingText !== undefined
        ? parsed.data.openingText
        : existing?.opening_text !== undefined
          ? (existing.opening_text as string | null)
          : null;
    const nextClosing =
      parsed.data.closingText !== undefined
        ? parsed.data.closingText
        : existing?.closing_text !== undefined
          ? (existing.closing_text as string | null)
          : null;

    const now = new Date().toISOString();
    let reviewedBy = existing?.reviewed_by ? String(existing.reviewed_by) : null;
    let reviewedAt = existing?.reviewed_at ? String(existing.reviewed_at) : null;
    if (parsed.data.reviewed === true) {
      reviewedBy = DEMO_USER.name;
      reviewedAt = now;
    } else if (parsed.data.reviewed === false) {
      reviewedBy = null;
      reviewedAt = null;
    }

    db.prepare(
      `INSERT INTO clarification_drafts
         (project_id, vendor_id, custom_questions_json, opening_text, closing_text, reviewed_by, reviewed_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(project_id, vendor_id) DO UPDATE SET
         custom_questions_json = excluded.custom_questions_json,
         opening_text = excluded.opening_text,
         closing_text = excluded.closing_text,
         reviewed_by = excluded.reviewed_by,
         reviewed_at = excluded.reviewed_at,
         updated_at = excluded.updated_at`
    ).run(
      projectId,
      vendorId,
      JSON.stringify(nextQuestions),
      nextOpening,
      nextClosing,
      reviewedBy,
      reviewedAt,
      now
    );

    if (parsed.data.reviewed === true) {
      const vendorRow = db
        .prepare('SELECT name FROM vendors WHERE project_id = ? AND id = ?')
        .get(projectId, vendorId) as { name: string } | undefined;
      const vendorLabel = vendorRow?.name ?? vendorId;
      appendAuditEntry(db, {
        projectId,
        actionKey: `draft-signoff:${projectId}:${vendorId}:${now.slice(0, 16)}`,
        actor: DEMO_USER.name,
        role: DEMO_USER.title,
        action: 'approval',
        field: `Clarification Email (${vendorLabel})`,
        summary: `Signed off vendor clarification email for ${vendorLabel}`,
        beforeValue: 'Draft unreviewed',
        afterValue: `Reviewed by ${DEMO_USER.name}`,
        reason: 'Engineer confirmed vendor clarification email before sending',
        sourceRef: vendorLabel,
      });
    }

    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  app.post('/api/projects/:id/simulate-vendor-c-reply', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE vendor_offers SET max_temp_c = 140, clarification_resolved = 1
       WHERE project_id = ? AND vendor_id = 'vendor-c'`
    ).run(projectId);

    db.prepare(
      `UPDATE queries SET status = 'Closed', response_note = 'Vendor C signed reply: confirmed 140 °C max working temperature rating.', updated_at = ?
       WHERE project_id = ? AND id = 'TQ-C-01'`
    ).run(now, projectId);

    evaluateProjectVendorsDb(db, projectId);

    appendAuditEntry(db, {
      projectId,
      actionKey: `vendor-reply:${projectId}:vendor-c:temp`,
      actor: DEMO_USER.name,
      role: DEMO_USER.title,
      action: 'vendor',
      field: 'Vendor C Design Temp',
      summary: 'Closed TQ-C-01: Vendor C confirmed 140 °C rating (Unclear → Compliant)',
      beforeValue: 'Omitted (Unclear)',
      afterValue: '140 °C (Compliant)',
      reason: 'Signed vendor clarification response received',
      sourceRef: 'TQ-C-01',
    });

    const state = buildProjectState(db, projectId);
    res.json(state);
  });

  app.get('/api/projects/:id/export', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const projectId = String(req.params.id);
      const format = String(req.query.format || 'pdf').toLowerCase();
      const project = db.prepare('SELECT mds_approved, tag FROM projects WHERE id = ?').get(projectId) as
        | { mds_approved: number; tag: string }
        | undefined;

      if (!project) {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      if (!project.mds_approved) {
        res.status(403).json({ error: 'Approve the Mechanical Data Sheet before exporting.' });
        return;
      }

      if (format === 'csv') {
        const csv = buildExportCsv(db, projectId);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="DataSheetFlow-${project.tag}-TBE.csv"`);
        res.send(csv);
        return;
      }
      if (format === 'md') {
        const md = buildExportMarkdown(db, projectId);
        res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="DataSheetFlow-${project.tag}-Pack.md"`);
        res.send(md);
        return;
      }
      const pdfBuf = await buildExportPdfBuffer(db, projectId);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="DataSheetFlow-${project.tag}-Pack.pdf"`);
      res.send(pdfBuf);
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Step 5: Cached Demo Mode Snapshots
  // ---------------------------------------------------------------------------
  app.get('/api/projects/:id/snapshot', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const row = db
      .prepare('SELECT cached_mode, cached_snapshot_date FROM projects WHERE id = ?')
      .get(projectId) as { cached_mode: number; cached_snapshot_date: string | null } | undefined;
    res.json({
      snapshot: getSnapshotInfo(projectId),
      cachedMode: Boolean(row?.cached_mode),
      cachedSnapshotDate: row?.cached_snapshot_date ?? null,
    });
  });

  app.post('/api/projects/:id/snapshot', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    try {
      const info = createProjectSnapshot(db, projectId, DEMO_USER.name);
      res.json({ ok: true, snapshot: info });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Could not create snapshot.' });
    }
  });

  app.post('/api/projects/:id/snapshot/restore', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    try {
      restoreSnapshotIntoDb(db, projectId, DEMO_USER.name);
      const state = buildProjectState(db, projectId);
      res.json(state);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Snapshot not found.',
        code: 'SNAPSHOT_MISSING',
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Step 6: Decision Memory
  // ---------------------------------------------------------------------------
  app.get('/api/decision-memory', (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ memories: listDecisionMemories(db, q) });
  });

  app.patch('/api/decision-memory/:memoryId', (req: Request, res: Response) => {
    const memoryId = String(req.params.memoryId);
    const doNotSuggest = Boolean(req.body?.doNotSuggest);
    const updated = setDecisionDoNotSuggest(db, memoryId, doNotSuggest);
    if (!updated) {
      res.status(404).json({ error: 'Decision memory record not found.' });
      return;
    }
    res.json({ ok: true, memory: updated });
  });

  // ---------------------------------------------------------------------------
  // Step 8: Blind-Test Scorecard & Plant a Trap
  // ---------------------------------------------------------------------------
  app.get('/api/projects/:id/scorecard', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const projectId = String(req.params.id);
      const latestRun = getLatestScorecardRun(db, projectId);
      const traps = await getVerifiedTrapDefinitions();
      res.json({ latestRun, traps });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/projects/:id/scorecard/run', (req: Request, res: Response) => {
    const projectId = String(req.params.id);
    const keyAuthor = req.body?.keyAuthor ? String(req.body.keyAuthor) : 'Demo Answer Key (Synthetic P-101A)';
    const run = runAndSaveScorecard(db, projectId, keyAuthor);
    res.json({ run });
  });

  app.post('/api/projects/:id/traps/run', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trapId = String(req.body?.trapId ?? '') as PlantedTrapId;
      const validIds: PlantedTrapId[] = [
        'unit-swap-flow',
        'footnote-temp-conflict',
        'blank-seal-flush',
        'undersized-vendor-motor',
      ];
      if (!validIds.includes(trapId)) {
        res.status(400).json({ error: `Unknown trap ID "${trapId}".` });
        return;
      }
      const result = await runPlantedTrap(trapId);
      res.json({ result });
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // References & Proof
  // ---------------------------------------------------------------------------
  app.get('/api/references', (_req: Request, res: Response) => {
    res.json(getReferencesOverview(db));
  });

  app.post('/api/references/:sourceId/check', (req: Request, res: Response) => {
    const sourceId = String(req.params.sourceId);
    const status = String(req.body?.status ?? 'Opened') as 'Unverified' | 'Opened' | 'Verified' | 'Rejected';
    const note = req.body?.note ? String(req.body.note) : undefined;
    const fileName = req.body?.fileName ? String(req.body.fileName) : undefined;
    const fileHash = req.body?.fileHash ? String(req.body.fileHash) : undefined;
    const expectedVersion =
      req.body?.expectedVersion !== undefined ? Number(req.body.expectedVersion) : undefined;

    try {
      recordReferenceCheck(db, {
        sourceId,
        status,
        reviewerId: DEMO_USER.id,
        reviewerName: DEMO_USER.name,
        role: DEMO_USER.title,
        note,
        expectedVersion,
        fileHash,
        fileName,
      });
      res.json(getReferencesOverview(db));
    } catch (err) {
      if (err instanceof ReferenceServiceError) {
        res.status(err.httpStatus).json({ error: err.message, code: err.code });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reference check failed.' });
    }
  });

  app.post('/api/references/check-links', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await checkAllReferenceLinks(db, { name: DEMO_USER.name, role: DEMO_USER.title });
      res.json(getReferencesOverview(db));
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/references/export', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawFormat = String(req.query.format ?? 'md').toLowerCase();
      if (rawFormat === 'csv') {
        const csv = exportReferencesCsv(db);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="DataSheetFlow-References-Log.csv"');
        res.send(csv);
        return;
      }
      if (rawFormat === 'bib') {
        const bib = exportReferencesBibtex(db);
        res.setHeader('Content-Type', 'application/x-bibtex; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="DataSheetFlow-References.bib"');
        res.send(bib);
        return;
      }
      if (rawFormat === 'pdf') {
        const pdfBuf = await generateReferencesCitationPdf(db);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="DataSheetFlow-Citations-Sheet.pdf"');
        res.send(pdfBuf);
        return;
      }
      const md = exportReferencesMarkdown(db);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="DataSheetFlow-References-Log.md"');
      res.send(md);
    } catch (err) {
      next(err);
    }
  });

  // ---------------------------------------------------------------------------
  // Optional AI phrasing helper (never performs arithmetic; template fallback when off)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/phrase', async (req: Request, res: Response) => {
    const client = getGeminiClient();
    if (!client) {
      res.json({ fallback: true, text: null });
      return;
    }
    const prompt = String(req.body?.prompt ?? '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }
    try {
      const response = await client.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Rewrite the following engineering clarification question concisely and politely without changing any numbers, units, or tags:\n\n${prompt}`,
      });
      recordAiSuccess();
      res.json({ fallback: false, text: response.text?.trim() || null });
    } catch (err) {
      recordAiFailure(err);
      res.json({ fallback: true, text: null });
    }
  });

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    console.error(`[DataSheetFlow ${getRequestId(res)}] Unhandled route error:`, err);
    sendErr(res, 500, { error: message, code: 'INTERNAL_SERVER_ERROR' });
  });

  // Frontend serving (Vite middleware in dev, static dist in production)
  if (process.env.NODE_ENV !== 'test') {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

if (process.env.NODE_ENV !== 'test') {
  process.on('unhandledRejection', (reason) => {
    console.error('[DataSheetFlow] Unhandled promise rejection:', reason);
  });

  const portFlagIdx = process.argv.indexOf('--port');
  const cliPort = portFlagIdx !== -1 ? Number(process.argv[portFlagIdx + 1]) : NaN;
  const PORT = (Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT)) || 3000;

  createAppServer()
    .then((app) => {
      const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`DataSheetFlow server running on http://localhost:${PORT}`);
      });

      const shutdown = () => {
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 2000).unref();
      };
      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start DataSheetFlow server:', err);
      process.exit(1);
    });
}
