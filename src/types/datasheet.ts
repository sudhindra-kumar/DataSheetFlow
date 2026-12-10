import type { DataTierCode, EvidenceStrength, LinkCheckStatus, ReferenceKind, ReferenceStatus } from '../../shared/referencesData';
import type { MdsLifecycleStatus } from '../../shared/approvalGate';
import type { PhysicalDimension } from '../../shared/parameterRegistry';

export type NavPage =
  | 'dashboard'
  | 'ingest'
  | 'review'
  | 'revisions'
  | 'evaluate'
  | 'export'
  | 'memory'
  | 'prooflab'
  | 'references';

export type ProjectType = 'pump' | 'heat_exchanger';

export type SemanticStatus =
  | 'compliant'
  | 'deviating'
  | 'unclear'
  | 'missing'
  | 'stale'
  | 'approved';

export type ClaimState = 'draft' | 'flagged' | 'abstained' | 'approved' | 'stale';

export type EmptyReasonCode =
  | 'BLANK_IN_SOURCE'
  | 'READERS_DISAGREE'
  | 'ONE_READER_ONLY'
  | 'UNIT_MISSING'
  | 'AMBIGUOUS_VALUE'
  | 'OUT_OF_RANGE'
  | 'NOT_FOUND';

export type UserRole =
  | 'Process Engineer'
  | 'Mechanical Reviewer'
  | 'Procurement Lead'
  | 'QA Auditor'
  | string;

export interface DemoUser {
  id: string;
  name: string;
  title: string;
  role: UserRole;
  email: string;
}

export const DEMO_USER: DemoUser = {
  id: 'u-elena',
  name: 'Elena Vance',
  title: 'Process Engineer',
  role: 'Process Engineer',
  email: 'elena.vance@datasheetflow.demo',
};

export interface BoundingBox {
  /** Normalized 0..100 percentage or 0..1 fraction (handled by shared/sourceOverlay.ts) */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SourceOrigin {
  doc: string;
  documentId?: string;
  page: number;
  section?: string;
  row?: string;
  pointer?: string;
  hasBbox?: boolean;
  bbox?: BoundingBox;
  rawText?: string;
}

export interface ReaderResult {
  reader: 'Deterministic Parser' | 'Gemini AI Reader';
  value: string | null;
  unit?: string;
  confidence: number;
  notes?: string;
}

export interface ConflictOption {
  id: string;
  label: string;
  value: number | string;
  unit: string;
  source: string;
  choiceType?: 'table_value' | 'footnote_value' | 'manual_value';
  bbox?: BoundingBox;
  recommended?: boolean;
}

export interface ClaimHistoryEntry {
  timestamp: string;
  actor: string;
  action: string;
  beforeValue: string;
  afterValue: string;
  reason: string;
}

export interface Claim {
  id: string;
  projectId?: string;
  subject: string;
  label: string;
  section: string;
  kind: 'input' | 'derived';
  dimension: PhysicalDimension;
  value: string | number | null;
  unit: string;
  rawText?: string;
  normalizedValue: number | string | null;
  normalizedUnit: string;
  converted?: boolean;
  convertedFrom?: string;
  conversionFactor?: string;
  displayDecimals?: number;
  source: SourceOrigin;
  readers: ReaderResult[];
  agreement: 'agreed' | 'disagreed' | 'single_reader';
  confidence: number;
  derivedBy: string[];
  dependsOn: string[];
  state: ClaimState;
  status: SemanticStatus;
  mdsStatus: MdsLifecycleStatus;
  requiresEngineerInput?: boolean;
  unitMissing?: boolean;
  warning?: string | null;
  warningConfirmed?: boolean;
  isNotApplicable?: boolean;
  isOpenItem?: boolean;
  openItemApprover?: string | null;
  openItemReason?: string | null;
  emptyReasonCode?: EmptyReasonCode | null;
  emptyReasonText?: string | null;
  candidates?: string[];
  consequence?: string | null;
  conflictType?: string | null;
  conflictOptions?: ConflictOption[];
  selectedConflictId?: string | null;
  plainExplanation: string;
  expertExplanation?: string;
  manualOverrideReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  version?: number;
  history: ClaimHistoryEntry[];
}

export interface EngineeringRule {
  id: string;
  name: string;
  description: string;
  expression: string;
  clauseTag: string;
  labelType: 'standard' | 'assumption' | 'verify';
  labelNote: string;
  clauseVerified?: boolean;
  clauseVerifiedBy?: string | null;
  enabled: boolean;
  paramKey?: string;
  paramLabel?: string;
  paramValue?: number;
  paramUnit?: string;
  minParam?: number;
  maxParam?: number;
  stepParam?: number;
  targetClaimId: string;
  sourceClaimIds: string[];
}

export interface PumpCurvePoint {
  flowM3h: number;
  headM: number;
}

export interface VendorException {
  id: string;
  sourceDoc: string;
  page: number;
  bbox: BoundingBox;
  quotedText: string;
  type: 'hidden_exception' | 'self_contradiction';
  severity: 'High' | 'Medium' | 'Low';
  summary: string;
  consequence?: string;
  affectedRequirementId: string;
}

export interface VendorOffer {
  id: string;
  name: string;
  shortName: string;
  basePriceUsd: number;
  priceIsSynthetic?: boolean;
  deliveryWeeks: number;
  casingMaterial: string;
  casingGradeRaw: string;
  ratedHeadM: number;
  ratedFlowM3h: number;
  efficiencyPct: number | null;
  motorRatingKw: number;
  npshRequiredM: number;
  bepFlowM3h: number;
  maxTempC: number | null;
  flangeClass: string;
  sealFlushScope: string;
  hydroTestCert: boolean;
  curvePoints: PumpCurvePoint[];
  coverLetterNotes: string;
  exceptions: VendorException[];
  clarificationResolved?: boolean;
}

export interface PhysicsCheckResult {
  vendorId: string;
  vendorName: string;
  hydraulicPowerKw: number;
  absorbedPowerKw: number | null;
  motorRatingKw: number;
  motorMarginPct: number | null;
  motorPass: boolean;
  npshAvailableM: number;
  npshRequiredM: number;
  npshMarginM: number;
  npshPass: boolean;
  bepRatioPct: number;
  bepPass: boolean;
  selfContradiction: boolean;
  contradictionDetail?: string;
  consequence?: string;
  missingEfficiency?: boolean;
  thresholdNote?: string;
}

export interface MaterialResolution {
  id: string;
  vendorName: string;
  offeredDesignation: string;
  requiredDesignation: string;
  verdict: 'Identical' | 'Equivalent with conditions' | 'Not equivalent' | 'Unclear';
  reason: string;
  sourceStandard: string;
  conditions?: string;
  seedListNotice?: string;
}

export interface VendorEvaluationCell {
  requirementId: string;
  requirementLabel: string;
  vendorId: string;
  status: SemanticStatus;
  requiredDisplay: string;
  offeredDisplay: string;
  marginDisplay: string;
  reasonCode: string;
  explanation: string;
  consequence?: string;
  clauseTag: string;
  sourceDoc: string;
  sourceQuote: string;
  isBestInClass?: boolean;
  minComplianceAction?: string;
  remediationCostUsd?: number;
  remediationWeeks?: number;
}

export interface ScoringWeights {
  materialCompliance: number;
  hydraulicPerformance: number;
  testingCertification: number;
  deliverySchedule: number;
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR';

export interface TcoSettings {
  tariffPerKwh: number;
  operatingHoursPerYear: number;
  assetLifeYears: number;
  currency?: CurrencyCode;
}

export interface VendorTcoRow {
  vendorId: string;
  vendorName: string;
  shortName: string;
  purchasePrice: number;
  priceLabel: string;
  shaftPowerKw: number | null;
  energyCost10Yr: number | null;
  energyCostNote?: string;
  total10Yr: number | null;
  deltaVsLowestTotal: number | null;
  isCheapestToBuy: boolean;
  isLowest10YrTotal: boolean;
}

export interface VendorTcoSummary {
  rows: VendorTcoRow[];
  summarySentence: string;
  assumptionsNote: string;
  currency: CurrencyCode;
  settings: TcoSettings;
}

export interface VendorScoreSummary {
  vendorId: string;
  vendorName: string;
  shortName?: string;
  totalScore: number;
  rank: number;
  breakdown: {
    material: number;
    hydraulic: number;
    testing: number;
    delivery: number;
  };
  purchasePrice: number;
  priceIsSynthetic?: boolean;
  shaftPowerKw: number | null;
  energyCost10Yr: number | null;
  energyCostNote?: string;
  total10Yr: number | null;
  deltaVsLowestTotal: number | null;
  isCheapestToBuy: boolean;
  isLowest10YrTotal: boolean;
  remediationUsd: number;
}

export interface ClarificationItem {
  id: string;
  vendorId: string;
  vendorName: string;
  requirementId: string;
  mdsTag: string;
  clauseTag: string;
  status: 'Open' | 'Sent' | 'Closed';
  requirementDisplay?: string;
  offeredDisplay?: string;
  cellStatus?: 'unclear' | 'missing' | 'deviating';
  consequence?: string;
  promptText: string;
  closingCondition: string;
  responseNote?: string;
}

export interface VendorClarificationDraftDTO {
  vendorId: string;
  customQuestions: Record<string, string>;
  openingText: string | null;
  closingText: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  updatedAt: string;
}

export type AuditActionCategory =
  | 'approval'
  | 'override'
  | 'conflict'
  | 'ingest'
  | 'rule'
  | 'ripple'
  | 'vendor'
  | 'reference'
  | 'snapshot'
  | 'system';

export interface AuditEntry {
  id: string;
  seq: number;
  timestamp: string;
  actor: string;
  role: UserRole;
  action: AuditActionCategory;
  field: string;
  summary: string;
  beforeValue: string;
  afterValue: string;
  reason: string;
  sourceRef: string;
  ruleId?: string | null;
}

export interface UploadedDocumentDTO {
  id: string;
  projectId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  docKind: string;
  provenance: string;
  dataTier?: DataTierCode | null;
  contentHash?: string | null;
  uploadedBy: string;
  createdAt: string;
}

export interface ProjectSummaryDTO {
  id: string;
  tag: string;
  title: string;
  clientName: string;
  equipmentType: ProjectType;
  revLabel: string;
  mdsApproved: boolean;
}

export interface DecisionMemoryRecord {
  id: string;
  clientName: string;
  pumpTag: string;
  projectId: string;
  field: string;
  fieldLabel: string;
  conflictType: string;
  choiceType: 'table_value' | 'footnote_value' | 'manual_value';
  chosenValue: string;
  reason: string;
  engineerName: string;
  timestamp: string;
  doNotSuggest: boolean;
}

export interface DecisionSuggestion {
  memory: DecisionMemoryRecord;
  canOneClickApply: boolean;
  resolvedOptionId?: string | null;
  resolvedValueDisplay?: string | null;
  bannerText: string;
}

export interface SnapshotInfo {
  exists: boolean;
  snapshotId?: string;
  projectId?: string;
  createdAt?: string;
  createdBy?: string;
  fileHash?: string;
  filename?: string;
  claimCount?: number;
  vendorCount?: number;
}

export interface ReferenceCheckDTO {
  id: string;
  sourceId: string;
  status: ReferenceStatus;
  reviewerId: string;
  reviewerName: string;
  role: string;
  checkedAt: string;
  note: string | null;
  fileHash: string | null;
  fileName: string | null;
}

export interface ReferenceSourceDTO {
  id: string;
  title: string;
  kind: ReferenceKind;
  publisher: string;
  url: string;
  noLinkNote: string | null;
  supports: string;
  caution: string | null;
  vendorClaim: boolean;
  usedIn: Array<{ page: NavPage; label: string }>;
  status: ReferenceStatus;
  version: number;
  lastCheckedAt: string | null;
  lastLinkStatus: LinkCheckStatus | null;
  lastLinkDetail: string | null;
  latestCheck: ReferenceCheckDTO | null;
  history: ReferenceCheckDTO[];
}

export interface TestDocumentDTO {
  id: string;
  title: string;
  sourceId: string;
  offers: string;
  usedFor: string;
  tier: DataTierCode;
  notes: string;
  runCount: number;
  lastRunAt: string | null;
  lastRunDocId: string | null;
}

export interface ClaimEvidenceDTO {
  claimId: string;
  claimText: string;
  strength: EvidenceStrength;
  whereUsed: string;
  sourceIds: string[];
  limits: string;
}

export interface LoadedDocumentTierDTO {
  id: string;
  projectId: string;
  filename: string;
  docKind: string;
  dataTier: DataTierCode | null;
  contentHash: string | null;
  uploadedBy: string;
  createdAt: string;
  provenance: string;
}

export interface ReferencesOverviewPayload {
  sources: ReferenceSourceDTO[];
  documentCatalogue: TestDocumentDTO[];
  claimsEvidence: ClaimEvidenceDTO[];
  loadedDocuments: LoadedDocumentTierDTO[];
  progress: {
    verifiedCount: number;
    totalCount: number;
  };
}

export interface ScorecardMiss {
  id: string;
  label: string;
  expected: string;
  observed: string;
  cause: string;
}

export interface BlindTestScorecardRun {
  runId: string;
  projectId: string;
  runDate: string;
  keyAuthor: string;
  dataTier: string;
  answeredFields: number;
  correctFields: number;
  leftForEngineer: number;
  silentWrongAnswers: number;
  totalFields: number;
  misses: ScorecardMiss[];
}

export interface PlantedTrapDefinition {
  id: string;
  title: string;
  description: string;
  verified: boolean;
}

export interface PlantedTrapResult {
  trapId: string;
  title: string;
  whatChanged: string;
  systemOutcome: 'flagged' | 'left_empty' | 'missed';
  outcomeSummary: string;
  consequence: string;
  flagCode?: string;
}

export interface SystemHealthPayload {
  ok: boolean;
  timestamp: string;
  components: {
    server: { label: string; ok: boolean; detail: string };
    database: { label: string; ok: boolean; detail: string };
    documentReader: { label: string; ok: boolean; detail: string };
    aiReader: { label: string; ok: boolean; enabled: boolean; detail: string };
    cachedMode: { label: string; ok: boolean; enabled: boolean; snapshotDate?: string | null; detail: string };
  };
}
