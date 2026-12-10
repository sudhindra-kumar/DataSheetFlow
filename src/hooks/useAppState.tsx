import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { apiFetch, ApiError } from '../lib/api';
import {
  DEMO_USER,
  type AuditEntry,
  type BlindTestScorecardRun,
  type Claim,
  type ClarificationItem,
  type DecisionMemoryRecord,
  type DecisionSuggestion,
  type DemoUser,
  type EngineeringRule,
  type NavPage,
  type PlantedTrapDefinition,
  type PlantedTrapResult,
  type ProjectSummaryDTO,
  type ProjectType,
  type ReferencesOverviewPayload,
  type ScoringWeights,
  type SnapshotInfo,
  type SystemHealthPayload,
  type TcoSettings,
  type UploadedDocumentDTO,
  type VendorClarificationDraftDTO,
  type VendorEvaluationCell,
  type VendorOffer,
  type VendorScoreSummary,
  type VendorTcoSummary,
} from '../types/datasheet';
import type { ApprovalReadinessResult } from '../../shared/approvalGate';
import { DEFAULT_TCO_SETTINGS } from '../../shared/tco';
import type { DataTierCode, ReferenceStatus } from '../../shared/referencesData';
import type { RippleImpactReport } from '../engine/ripple';
import { runAllEngineSelfChecks } from '../engine/selfCheck';
import type { WhyValueTarget } from '../components/WhyValuePopover';

export type ReferencesTabKey = 'sources' | 'documents' | 'claims' | 'tiers';

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'error';
  message: string;
  paused?: boolean;
}

interface ApprovalState {
  approved: boolean;
  approvedBy: string | null;
  approvedRole: string | null;
  approvedAt: string | null;
}

interface ProjectStateResponse {
  project: ProjectSummaryDTO;
  projects: ProjectSummaryDTO[];
  session: DemoUser;
  aiStatus: { enabled: boolean; modeLabel: string };
  documents: UploadedDocumentDTO[];
  claims: Claim[];
  rules: EngineeringRule[];
  vendors: VendorOffer[];
  evaluations: VendorEvaluationCell[];
  scores: VendorScoreSummary[];
  tcoSummary: VendorTcoSummary;
  normalizedWeights: ScoringWeights;
  weights?: ScoringWeights;
  tcoSettings?: TcoSettings;
  queries: ClarificationItem[];
  clarificationDrafts?: Record<string, VendorClarificationDraftDTO>;
  auditTrail: AuditEntry[];
  approval: ApprovalState;
  approvalReadiness: ApprovalReadinessResult;
  decisionSuggestions: Record<string, DecisionSuggestion>;
  snapshotInfo: SnapshotInfo;
  cachedMode: boolean;
  cachedSnapshotDate: string | null;
  rippleReport?: RippleImpactReport | null;
}

const DEFAULT_WEIGHTS: ScoringWeights = {
  materialCompliance: 35,
  hydraulicPerformance: 30,
  testingCertification: 20,
  deliverySchedule: 15,
};

const EMPTY_READINESS: ApprovalReadinessResult = {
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

interface AppContextValue {
  session: DemoUser;
  activeProjectId: string;
  project: ProjectSummaryDTO | null;
  projects: ProjectSummaryDTO[];
  projectType: ProjectType;
  switchProject: (projectId: string) => Promise<void>;
  switchProjectType: (type: ProjectType) => Promise<void>;

  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  highlightedClaimId: string | null;
  setHighlightedClaimId: (id: string | null) => void;

  documents: UploadedDocumentDTO[];
  claims: Claim[];
  rules: EngineeringRule[];
  vendors: VendorOffer[];
  evaluationCells: VendorEvaluationCell[];
  vendorScores: VendorScoreSummary[];
  tcoSummary: VendorTcoSummary | null;
  clarifications: ClarificationItem[];
  clarificationDrafts: Record<string, VendorClarificationDraftDTO>;
  auditTrail: AuditEntry[];
  approval: ApprovalState;
  approvalReadiness: ApprovalReadinessResult;
  completenessScore: number;

  weights: ScoringWeights;
  setWeights: React.Dispatch<React.SetStateAction<ScoringWeights>>;
  tcoSettings: TcoSettings;
  setTcoSettings: React.Dispatch<React.SetStateAction<TcoSettings>>;

  aiMode: string;
  loadingState: boolean;
  actionError: string | null;
  clearActionError: () => void;
  toasts: ToastItem[];
  addToast: (type: ToastItem['type'], message: string) => void;
  dismissToast: (id: string) => void;
  pauseToast: (id: string, paused: boolean) => void;

  // Step 4: Why this value? popover
  whyTarget: WhyValueTarget | null;
  openWhyPopover: (target: WhyValueTarget, triggerEl?: HTMLElement | null) => void;
  closeWhyPopover: () => void;

  // Step 5: Cached Demo Mode
  snapshotInfo: SnapshotInfo;
  cachedMode: boolean;
  cachedSnapshotDate: string | null;
  useCachedPreference: boolean;
  setUseCachedPreference: (val: boolean) => void;
  createSnapshot: () => Promise<SnapshotInfo>;
  restoreSnapshot: () => Promise<void>;
  runLive: () => Promise<void>;

  // Step 6: Decision Memory
  decisionSuggestions: Record<string, DecisionSuggestion>;
  decisionMemories: DecisionMemoryRecord[];
  refreshDecisionMemories: (search?: string) => Promise<void>;
  toggleDecisionDoNotSuggest: (memoryId: string, doNotSuggest: boolean) => Promise<void>;

  // Step 8: Blind-Test Scorecard & Traps
  latestScorecard: BlindTestScorecardRun | null;
  trapDefinitions: PlantedTrapDefinition[];
  refreshScorecard: () => Promise<void>;
  runScorecardTest: () => Promise<BlindTestScorecardRun>;
  runPlantedTrapById: (trapId: string) => Promise<PlantedTrapResult>;

  // Drawers & Modals
  decisionDrawerOpen: boolean;
  setDecisionDrawerOpen: (open: boolean) => void;
  selfCheckOpen: boolean;
  setSelfCheckOpen: (open: boolean) => void;
  selfChecks: ReturnType<typeof runAllEngineSelfChecks>;
  systemStatusOpen: boolean;
  setSystemStatusOpen: (open: boolean) => void;
  systemHealth: SystemHealthPayload | null;
  refreshHealth: () => Promise<void>;
  tourOpen: boolean;
  setTourOpen: (open: boolean) => void;
  tourStep: number;
  setTourStep: (step: number) => void;

  // References & Proof
  referencesData: ReferencesOverviewPayload | null;
  referencesLoading: boolean;
  referencesTab: ReferencesTabKey;
  setReferencesTab: (tab: ReferencesTabKey) => void;
  citationDrawer: { open: boolean; sourceIds: string[]; topic: string };
  openCitationDrawer: (sourceIds: string[], topic: string) => void;
  closeCitationDrawer: () => void;
  submitReferenceCheck: (input: {
    sourceId: string;
    status: ReferenceStatus;
    note: string;
    expectedVersion?: number;
    evidenceFile?: File | null;
  }) => Promise<void>;
  runReferenceLinkCheck: () => Promise<void>;
  updateDocumentTier: (docId: string, dataTier: DataTierCode) => Promise<void>;

  // Project Mutations
  refreshState: (projectId?: string) => Promise<void>;
  loadDemoPackage: (projectId?: string) => Promise<void>;
  resetDemoProject: (projectId?: string) => Promise<void>;
  clearProject: () => Promise<void>;
  uploadDocument: (
    file: File,
    docKind: 'pds' | 'vendor_offer' | 'reference',
    provenance?: string,
    vendorId?: string,
    dataTier?: DataTierCode,
    opts?: { confirmDuplicate?: boolean; confirmMismatch?: boolean }
  ) => Promise<{ filename: string; claimsExtracted?: number; documentId?: string }>;
  deleteDocument: (docId: string) => Promise<void>;
  editClaim: (
    claimId: string,
    payload: {
      value?: string | number | null;
      unit?: string;
      reason: string;
      reasonCategory?: string;
      confirmWarning?: boolean;
      markNotApplicable?: boolean;
      markOpenItem?: boolean;
      expectedVersion?: number;
      clickId?: string;
    }
  ) => Promise<void>;
  revertClaim: (claimId: string, opts?: { expectedVersion?: number; clickId?: string }) => Promise<void>;
  resolveAbstainedClaim: (
    claimId: string,
    chosenValue: string,
    unit: string,
    reason: string,
    opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
  ) => Promise<void>;
  resolveConflict: (
    claimId: string,
    optionId: string,
    reason: string,
    appliedFromMemoryId?: string,
    opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
  ) => Promise<void>;
  selectSealFlush: (
    claimId: string,
    flushPlan: string,
    reason: string,
    opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
  ) => Promise<void>;
  updateRule: (
    ruleId: string,
    patch: { enabled?: boolean; paramValue?: number; clauseVerified?: boolean }
  ) => Promise<void>;
  approveMds: (opts?: { clickId?: string }) => Promise<void>;
  revBApplied: boolean;
  rippleReport: RippleImpactReport | null;
  staleClaimIds: Set<string>;
  applyRevB: () => Promise<void>;
  rerunStaleItemsOnly: () => Promise<void>;
  updateRemediation: (
    vendorId: string,
    requirementId: string,
    costUsd: number,
    weeks: number
  ) => Promise<void>;
  updateClarificationPrompt: (queryId: string, promptText: string) => Promise<void>;
  saveClarificationDraft: (
    vendorId: string,
    patch: {
      customQuestions?: Record<string, string>;
      openingText?: string | null;
      closingText?: string | null;
      reviewed?: boolean;
    }
  ) => Promise<void>;
  simulateVendorCReply: () => Promise<void>;
}

const AppStateContext = createContext<AppContextValue | null>(null);

async function computeFileSha256(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [activeProjectId, setActiveProjectId] = useState<string>('proj-p101a');
  const [project, setProject] = useState<ProjectSummaryDTO | null>(null);
  const [projects, setProjects] = useState<ProjectSummaryDTO[]>([]);
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedClaimId, setHighlightedClaimId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<UploadedDocumentDTO[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [rules, setRules] = useState<EngineeringRule[]>([]);
  const [vendors, setVendors] = useState<VendorOffer[]>([]);
  const [evaluationCells, setEvaluationCells] = useState<VendorEvaluationCell[]>([]);
  const [vendorScores, setVendorScores] = useState<VendorScoreSummary[]>([]);
  const [tcoSummary, setTcoSummary] = useState<VendorTcoSummary | null>(null);
  const [clarifications, setClarifications] = useState<ClarificationItem[]>([]);
  const [clarificationDrafts, setClarificationDrafts] = useState<Record<string, VendorClarificationDraftDTO>>({});
  const [auditTrail, setAuditTrail] = useState<AuditEntry[]>([]);
  const [approval, setApproval] = useState<ApprovalState>({
    approved: false,
    approvedBy: null,
    approvedRole: null,
    approvedAt: null,
  });
  const [approvalReadiness, setApprovalReadiness] = useState<ApprovalReadinessResult>(EMPTY_READINESS);

  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [tcoSettings, setTcoSettings] = useState<TcoSettings>(DEFAULT_TCO_SETTINGS);
  const skipNextScoreSyncRef = useRef<boolean>(true);
  const [aiMode, setAiMode] = useState<string>('Offline mode: one reader');

  const [loadingState, setLoadingState] = useState<boolean>(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Step 4: Why this value? popover + focus restoration
  const [whyTarget, setWhyTarget] = useState<WhyValueTarget | null>(null);
  const whyTriggerRef = useRef<HTMLElement | null>(null);

  // Step 5: Cached Demo Mode
  const [snapshotInfo, setSnapshotInfo] = useState<SnapshotInfo>({ exists: false });
  const [cachedMode, setCachedMode] = useState<boolean>(false);
  const [cachedSnapshotDate, setCachedSnapshotDate] = useState<string | null>(null);
  const [useCachedPreference, setUseCachedPreference] = useState<boolean>(false);

  // Step 6: Decision Memory
  const [decisionSuggestions, setDecisionSuggestions] = useState<Record<string, DecisionSuggestion>>({});
  const [decisionMemories, setDecisionMemories] = useState<DecisionMemoryRecord[]>([]);

  // Step 8: Scorecard & Traps
  const [latestScorecard, setLatestScorecard] = useState<BlindTestScorecardRun | null>(null);
  const [trapDefinitions, setTrapDefinitions] = useState<PlantedTrapDefinition[]>([]);

  // Revisions
  const [revBApplied, setRevBApplied] = useState(false);
  const [rippleReport, setRippleReport] = useState<RippleImpactReport | null>(null);

  // Drawers & Modals
  const [decisionDrawerOpen, setDecisionDrawerOpen] = useState(false);
  const [selfCheckOpen, setSelfCheckOpen] = useState(false);
  const [systemStatusOpen, setSystemStatusOpen] = useState(false);
  const [systemHealth, setSystemHealth] = useState<SystemHealthPayload | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  // References
  const [referencesData, setReferencesData] = useState<ReferencesOverviewPayload | null>(null);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [referencesTab, setReferencesTab] = useState<ReferencesTabKey>('sources');
  const [citationDrawer, setCitationDrawer] = useState<{
    open: boolean;
    sourceIds: string[];
    topic: string;
  }>({ open: false, sourceIds: [], topic: '' });

  const selfChecks = useMemo(() => runAllEngineSelfChecks(), []);

  const addToast = useCallback((type: ToastItem['type'], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => {
        const found = prev.find((t) => t.id === id);
        if (found?.paused) return prev;
        return prev.filter((t) => t.id !== id);
      });
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pauseToast = useCallback((id: string, paused: boolean) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, paused } : t)));
  }, []);

  const applyStatePayload = useCallback((data: ProjectStateResponse) => {
    setProject(data.project);
    setProjects(data.projects ?? []);
    setDocuments(data.documents ?? []);
    setClaims(data.claims ?? []);
    setRules(data.rules ?? []);
    setVendors(data.vendors ?? []);
    setEvaluationCells(data.evaluations ?? []);
    setVendorScores(data.scores ?? []);
    setTcoSummary(data.tcoSummary ?? null);
    setClarifications(data.queries ?? []);
    setClarificationDrafts(data.clarificationDrafts ?? {});
    setAuditTrail(data.auditTrail ?? []);
    setApproval(data.approval);
    setApprovalReadiness(data.approvalReadiness ?? EMPTY_READINESS);
    setDecisionSuggestions(data.decisionSuggestions ?? {});
    setSnapshotInfo(data.snapshotInfo ?? { exists: false });
    setCachedMode(Boolean(data.cachedMode));
    setUseCachedPreference(Boolean(data.cachedMode));
    setCachedSnapshotDate(data.cachedSnapshotDate ?? null);
    if (data.weights) {
      skipNextScoreSyncRef.current = true;
      setWeights(data.weights);
    }
    if (data.tcoSettings) {
      skipNextScoreSyncRef.current = true;
      setTcoSettings(data.tcoSettings);
    }
    if (data.aiStatus?.modeLabel) setAiMode(data.aiStatus.modeLabel);
    setRippleReport(data.rippleReport ?? null);
    setRevBApplied(data.project?.revLabel === 'Rev B');
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const data = await apiFetch<SystemHealthPayload>('/health');
      setSystemHealth(data);
    } catch {
      // keep previous health
    }
  }, []);

  const refreshState = useCallback(
    async (projectId?: string) => {
      const targetId = projectId ?? activeProjectId;
      setLoadingState(true);
      try {
        const data = await apiFetch<ProjectStateResponse>(
          `/api/projects/${encodeURIComponent(targetId)}/state`
        );
        applyStatePayload(data);
        setActionError(null);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to load project state.');
      } finally {
        setLoadingState(false);
      }
    },
    [activeProjectId, applyStatePayload]
  );

  const refreshReferences = useCallback(async () => {
    setReferencesLoading(true);
    try {
      const data = await apiFetch<ReferencesOverviewPayload>('/api/references');
      setReferencesData(data);
    } catch {
      // ignore initial reference load error
    } finally {
      setReferencesLoading(false);
    }
  }, []);

  const refreshDecisionMemories = useCallback(async (search?: string) => {
    try {
      const qs = search && search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const data = await apiFetch<{ memories: DecisionMemoryRecord[] }>(`/api/decision-memory${qs}`);
      setDecisionMemories(data.memories ?? []);
    } catch {
      // ignore
    }
  }, []);

  const refreshScorecard = useCallback(async () => {
    try {
      const data = await apiFetch<{
        latestRun: BlindTestScorecardRun | null;
        traps: PlantedTrapDefinition[];
      }>(`/api/projects/${encodeURIComponent(activeProjectId)}/scorecard`);
      setLatestScorecard(data.latestRun ?? null);
      setTrapDefinitions(data.traps ?? []);
    } catch {
      // ignore
    }
  }, [activeProjectId]);

  const silentRefreshState = useCallback(
    async (projectId?: string) => {
      const targetId = projectId ?? activeProjectId;
      try {
        const data = await apiFetch<ProjectStateResponse>(
          `/api/projects/${encodeURIComponent(targetId)}/state`
        );
        applyStatePayload(data);
      } catch {
        // leave current UI state untouched if background confirmation fails
      }
    },
    [activeProjectId, applyStatePayload]
  );

  // Initial load on mount and when activeProjectId changes
  useEffect(() => {
    void refreshState(activeProjectId);
    void refreshHealth();
    void refreshReferences();
    void refreshDecisionMemories();
    void refreshScorecard();
  }, [activeProjectId, refreshState, refreshHealth, refreshReferences, refreshDecisionMemories, refreshScorecard]);

  // Refetch project state when browser tab regains focus so readiness & versions stay fresh
  useEffect(() => {
    const onFocus = () => {
      void silentRefreshState(activeProjectId);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [activeProjectId, silentRefreshState]);

  // Recalculate and persist vendor scoring & 10-year TCO when weights or TCO settings change
  const scoreDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (claims.length === 0) return;
    if (skipNextScoreSyncRef.current) {
      skipNextScoreSyncRef.current = false;
      return;
    }
    if (scoreDebounceRef.current) clearTimeout(scoreDebounceRef.current);
    scoreDebounceRef.current = setTimeout(() => {
      void apiFetch<{
        scores: VendorScoreSummary[];
        tcoSummary: VendorTcoSummary;
        normalizedWeights: ScoringWeights;
      }>(`/api/projects/${encodeURIComponent(activeProjectId)}/score`, {
        method: 'POST',
        body: JSON.stringify({ weights, tcoSettings }),
      })
        .then((res) => {
          setVendorScores(res.scores ?? []);
          setTcoSummary(res.tcoSummary ?? null);
        })
        .catch(() => {
          // ignore transient score calc error
        });
    }, 150);
    return () => {
      if (scoreDebounceRef.current) clearTimeout(scoreDebounceRef.current);
    };
  }, [activeProjectId, weights, tcoSettings, claims.length]);

  const switchProject = useCallback(async (projectId: string) => {
    setActiveProjectId(projectId);
    setHighlightedClaimId(null);
    setRippleReport(null);
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/state`
    );
    applyStatePayload(data);
  }, [applyStatePayload]);

  const switchProjectType = useCallback(
    async (type: ProjectType) => {
      const target = type === 'heat_exchanger' ? 'proj-e204' : 'proj-p101a';
      await switchProject(target);
    },
    [switchProject]
  );

  // Step 4: Why this value? popover with focus return
  const openWhyPopover = useCallback((target: WhyValueTarget, triggerEl?: HTMLElement | null) => {
    whyTriggerRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
    setWhyTarget(target);
  }, []);

  const closeWhyPopover = useCallback(() => {
    setWhyTarget(null);
    const trigger = whyTriggerRef.current;
    if (trigger && typeof trigger.focus === 'function') {
      window.setTimeout(() => trigger.focus(), 0);
    }
  }, []);

  // Step 5: Snapshot create / restore / live fallback
  const createSnapshot = useCallback(async (): Promise<SnapshotInfo> => {
    const res = await apiFetch<{ ok: boolean; snapshot: SnapshotInfo }>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/snapshot`,
      { method: 'POST' }
    );
    setSnapshotInfo(res.snapshot);
    addToast('success', `Snapshot saved (${res.snapshot.claimCount ?? 0} fields).`);
    await refreshState(activeProjectId);
    return res.snapshot;
  }, [activeProjectId, addToast, refreshState]);

  const restoreSnapshot = useCallback(async () => {
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/snapshot/restore`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    setUseCachedPreference(true);
    addToast('info', 'Loaded cached snapshot.');
    void refreshHealth();
  }, [activeProjectId, applyStatePayload, addToast, refreshHealth]);

  const loadDemoPackage = useCallback(
    async (projectId?: string) => {
      const targetId = projectId ?? activeProjectId;
      if (useCachedPreference) {
        try {
          const snapData = await apiFetch<ProjectStateResponse>(
            `/api/projects/${encodeURIComponent(targetId)}/snapshot/restore`,
            { method: 'POST' }
          );
          applyStatePayload(snapData);
          addToast('info', 'Loaded from cached snapshot.');
          void refreshHealth();
          return;
        } catch (err) {
          if (err instanceof ApiError && err.code === 'SNAPSHOT_MISSING') {
            setActionError(
              'No snapshot exists for this project yet. Turn off "Use cached reading" to run live, or create a snapshot first.'
            );
            throw err;
          }
          throw err;
        }
      }

      try {
        const data = await apiFetch<ProjectStateResponse>(
          `/api/projects/${encodeURIComponent(targetId)}/load-demo`,
          { method: 'POST', timeoutMs: 8000 }
        );
        applyStatePayload(data);
        setRippleReport(null);
        addToast('success', `Loaded demo package for ${data.project.tag}.`);
        void refreshHealth();
        void refreshReferences();
      } catch (err) {
        // Automatic 8s timeout fallback to cached snapshot when available
        if (err instanceof ApiError && (err.status === 408 || err.status >= 500)) {
          try {
            const snapData = await apiFetch<ProjectStateResponse>(
              `/api/projects/${encodeURIComponent(targetId)}/snapshot/restore`,
              { method: 'POST' }
            );
            applyStatePayload(snapData);
            addToast('info', 'Live reading timed out after 8s — switched to cached snapshot.');
            void refreshHealth();
            return;
          } catch {
            // no snapshot available; rethrow original
          }
        }
        const msg = err instanceof Error ? err.message : 'Failed to load demo package.';
        setActionError(msg);
        throw err;
      }
    },
    [activeProjectId, useCachedPreference, applyStatePayload, addToast, refreshHealth, refreshReferences]
  );

  const runLive = useCallback(async () => {
    setUseCachedPreference(false);
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/load-demo`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    addToast('success', 'Switched back to live reading.');
    void refreshHealth();
  }, [activeProjectId, applyStatePayload, addToast, refreshHealth]);

  const resetDemoProject = useCallback(
    async (projectId?: string) => {
      const targetId = projectId ?? activeProjectId;
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(targetId)}/reset-demo`,
        { method: 'POST' }
      );
      applyStatePayload(data);
      setHighlightedClaimId(null);
      addToast('success', `Reset ${data.project.tag} to clean demo baseline.`);
      void refreshHealth();
      void refreshReferences();
    },
    [activeProjectId, applyStatePayload, addToast, refreshHealth, refreshReferences]
  );

  const clearProject = useCallback(async () => {
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/clear`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    setRippleReport(null);
    setHighlightedClaimId(null);
    addToast('info', 'Project workspace cleared.');
  }, [activeProjectId, applyStatePayload, addToast]);

  const uploadDocument = useCallback(
    async (
      file: File,
      docKind: 'pds' | 'vendor_offer' | 'reference',
      provenance = 'User Upload',
      vendorId?: string,
      dataTier?: DataTierCode,
      opts?: { confirmDuplicate?: boolean; confirmMismatch?: boolean }
    ) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('projectId', activeProjectId);
      formData.append('docKind', docKind);
      formData.append('provenance', provenance);
      if (vendorId) formData.append('vendorId', vendorId);
      if (dataTier) formData.append('dataTier', dataTier);
      if (opts?.confirmDuplicate) formData.append('confirmDuplicate', 'true');
      if (opts?.confirmMismatch) formData.append('confirmMismatch', 'true');

      const res = await apiFetch<
        ProjectStateResponse & {
          uploadedDocument?: UploadedDocumentDTO;
          claimsExtracted?: number;
        }
      >('/api/documents', {
        method: 'POST',
        body: formData,
        timeoutMs: 8000,
      });
      applyStatePayload(res);
      void refreshReferences();
      return {
        filename: res.uploadedDocument?.filename ?? file.name,
        claimsExtracted: res.claimsExtracted,
        documentId: res.uploadedDocument?.id,
      };
    },
    [activeProjectId, applyStatePayload, refreshReferences]
  );

  const deleteDocument = useCallback(
    async (docId: string) => {
      await apiFetch(`/api/documents/${encodeURIComponent(docId)}`, { method: 'DELETE' });
      await refreshState(activeProjectId);
      void refreshReferences();
      addToast('info', 'Document removed.');
    },
    [activeProjectId, refreshState, refreshReferences, addToast]
  );

  const editClaim = useCallback(
    async (
      claimId: string,
      payload: {
        value?: string | number | null;
        unit?: string;
        reason: string;
        reasonCategory?: string;
        confirmWarning?: boolean;
        markNotApplicable?: boolean;
        markOpenItem?: boolean;
        expectedVersion?: number;
        clickId?: string;
      }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/claims/${encodeURIComponent(claimId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      void refreshDecisionMemories();
      addToast('success', 'Field updated.');
    },
    [activeProjectId, applyStatePayload, silentRefreshState, refreshDecisionMemories, addToast]
  );

  const revertClaim = useCallback(
    async (claimId: string, opts?: { expectedVersion?: number; clickId?: string }) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/claims/${encodeURIComponent(claimId)}/revert`,
        {
          method: 'POST',
          body: JSON.stringify({
            expectedVersion: opts?.expectedVersion,
            clickId: opts?.clickId,
          }),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      addToast('info', 'Reverted to extracted value.');
    },
    [activeProjectId, applyStatePayload, silentRefreshState, addToast]
  );

  const resolveAbstainedClaim = useCallback(
    async (
      claimId: string,
      chosenValue: string,
      unit: string,
      reason: string,
      opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/claims/${encodeURIComponent(claimId)}/resolve`,
        {
          method: 'POST',
          body: JSON.stringify({
            chosenValue,
            unit,
            reason,
            reasonCategory: opts?.reasonCategory,
            expectedVersion: opts?.expectedVersion,
            clickId: opts?.clickId,
          }),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      void refreshDecisionMemories();
      addToast('success', 'Value confirmed and saved.');
    },
    [activeProjectId, applyStatePayload, silentRefreshState, refreshDecisionMemories, addToast]
  );

  const resolveConflict = useCallback(
    async (
      claimId: string,
      optionId: string,
      reason: string,
      appliedFromMemoryId?: string,
      opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/claims/${encodeURIComponent(claimId)}/resolve-conflict`,
        {
          method: 'POST',
          body: JSON.stringify({
            optionId,
            reason,
            reasonCategory: opts?.reasonCategory,
            appliedFromMemoryId,
            expectedVersion: opts?.expectedVersion,
            clickId: opts?.clickId,
          }),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      void refreshDecisionMemories();
      addToast('success', 'Decision saved and recorded in Decision Memory.');
    },
    [activeProjectId, applyStatePayload, silentRefreshState, refreshDecisionMemories, addToast]
  );

  const selectSealFlush = useCallback(
    async (
      claimId: string,
      flushPlan: string,
      reason: string,
      opts?: { reasonCategory?: string; expectedVersion?: number; clickId?: string }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/claims/${encodeURIComponent(claimId)}/seal-flush`,
        {
          method: 'POST',
          body: JSON.stringify({
            flushPlan,
            reason,
            reasonCategory: opts?.reasonCategory,
            expectedVersion: opts?.expectedVersion,
            clickId: opts?.clickId,
          }),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      void refreshDecisionMemories();
      addToast('success', `Seal flush plan set to ${flushPlan}.`);
    },
    [activeProjectId, applyStatePayload, silentRefreshState, refreshDecisionMemories, addToast]
  );

  const updateRule = useCallback(
    async (
      ruleId: string,
      patch: { enabled?: boolean; paramValue?: number; clauseVerified?: boolean }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/rules/${encodeURIComponent(ruleId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      addToast('info', `Updated rule ${ruleId}.`);
    },
    [activeProjectId, applyStatePayload, silentRefreshState, addToast]
  );

  const approveMds = useCallback(
    async (opts?: { clickId?: string }) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ clickId: opts?.clickId }),
        }
      );
      applyStatePayload(data);
      void silentRefreshState(activeProjectId);
      addToast('success', `MDS approved by ${DEMO_USER.name}.`);
    },
    [activeProjectId, applyStatePayload, silentRefreshState, addToast]
  );

  const applyRevB = useCallback(async () => {
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/rev-b`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    addToast('info', 'PDS Rev B applied — downstream items marked Stale.');
  }, [activeProjectId, applyStatePayload, addToast]);

  const rerunStaleItemsOnly = useCallback(async () => {
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/rerun-stale`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    addToast('success', 'Stale items re-evaluated cleanly.');
  }, [activeProjectId, applyStatePayload, addToast]);

  const updateRemediation = useCallback(
    async (vendorId: string, requirementId: string, costUsd: number, weeks: number) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/remediation`,
        {
          method: 'PATCH',
          body: JSON.stringify({ vendorId, requirementId, costUsd, weeks }),
        }
      );
      applyStatePayload(data);
    },
    [activeProjectId, applyStatePayload]
  );

  const updateClarificationPrompt = useCallback(
    async (queryId: string, promptText: string) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/queries/${encodeURIComponent(queryId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ promptText }),
        }
      );
      applyStatePayload(data);
    },
    [activeProjectId, applyStatePayload]
  );

  const saveClarificationDraft = useCallback(
    async (
      vendorId: string,
      patch: {
        customQuestions?: Record<string, string>;
        openingText?: string | null;
        closingText?: string | null;
        reviewed?: boolean;
      }
    ) => {
      const data = await apiFetch<ProjectStateResponse>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/clarification-drafts/${encodeURIComponent(vendorId)}`,
        {
          method: 'PUT',
          body: JSON.stringify(patch),
        }
      );
      applyStatePayload(data);
    },
    [activeProjectId, applyStatePayload]
  );

  const simulateVendorCReply = useCallback(async () => {
    const data = await apiFetch<ProjectStateResponse>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/simulate-vendor-c-reply`,
      { method: 'POST' }
    );
    applyStatePayload(data);
    addToast('success', 'Vendor C clarification applied (110 °C confirmed).');
  }, [activeProjectId, applyStatePayload, addToast]);

  const toggleDecisionDoNotSuggest = useCallback(
    async (memoryId: string, doNotSuggest: boolean) => {
      await apiFetch(`/api/decision-memory/${encodeURIComponent(memoryId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ doNotSuggest }),
      });
      await refreshDecisionMemories();
      await refreshState(activeProjectId);
      addToast(
        'info',
        doNotSuggest ? 'Decision muted from future suggestions.' : 'Decision re-enabled for suggestions.'
      );
    },
    [activeProjectId, refreshDecisionMemories, refreshState, addToast]
  );

  const runScorecardTest = useCallback(async (): Promise<BlindTestScorecardRun> => {
    const data = await apiFetch<{ run: BlindTestScorecardRun }>(
      `/api/projects/${encodeURIComponent(activeProjectId)}/scorecard/run`,
      { method: 'POST', body: JSON.stringify({}) }
    );
    setLatestScorecard(data.run);
    addToast('success', `Blind-test scorecard completed (${data.run.correctFields}/${data.run.answeredFields} correct).`);
    return data.run;
  }, [activeProjectId, addToast]);

  const runPlantedTrapById = useCallback(
    async (trapId: string): Promise<PlantedTrapResult> => {
      const data = await apiFetch<{ result: PlantedTrapResult }>(
        `/api/projects/${encodeURIComponent(activeProjectId)}/traps/run`,
        { method: 'POST', body: JSON.stringify({ trapId }) }
      );
      return data.result;
    },
    [activeProjectId]
  );

  const openCitationDrawer = useCallback((sourceIds: string[], topic: string) => {
    setCitationDrawer({ open: true, sourceIds, topic });
  }, []);

  const closeCitationDrawer = useCallback(() => {
    setCitationDrawer((prev) => ({ ...prev, open: false }));
  }, []);

  const submitReferenceCheck = useCallback(
    async (input: {
      sourceId: string;
      status: ReferenceStatus;
      note: string;
      expectedVersion?: number;
      evidenceFile?: File | null;
    }) => {
      let fileHash: string | null = null;
      let fileName: string | null = null;
      if (input.evidenceFile) {
        fileHash = await computeFileSha256(input.evidenceFile);
        fileName = input.evidenceFile.name;
      }
      const data = await apiFetch<ReferencesOverviewPayload>(
        `/api/references/${encodeURIComponent(input.sourceId)}/check`,
        {
          method: 'POST',
          body: JSON.stringify({
            status: input.status,
            note: input.note,
            expectedVersion: input.expectedVersion,
            fileName,
            fileHash,
          }),
        }
      );
      setReferencesData(data);
      addToast('success', `Updated ${input.sourceId} to ${input.status}.`);
    },
    [addToast]
  );

  const runReferenceLinkCheck = useCallback(async () => {
    const data = await apiFetch<ReferencesOverviewPayload>('/api/references/check-links', {
      method: 'POST',
    });
    setReferencesData(data);
    addToast('info', 'Reference links checked.');
  }, [addToast]);

  const updateDocumentTier = useCallback(
    async (docId: string, dataTier: DataTierCode) => {
      await apiFetch(`/api/documents/${encodeURIComponent(docId)}/tier`, {
        method: 'PATCH',
        body: JSON.stringify({ dataTier }),
      });
      await refreshReferences();
      await refreshState(activeProjectId);
      addToast('success', `Assigned Data Tier ${dataTier}.`);
    },
    [activeProjectId, refreshReferences, refreshState, addToast]
  );

  const staleClaimIds = useMemo(
    () => new Set(claims.filter((c) => c.state === 'stale' || c.mdsStatus === 'stale').map((c) => c.id)),
    [claims]
  );

  const value: AppContextValue = {
    session: DEMO_USER,
    activeProjectId,
    project,
    projects,
    projectType: project?.equipmentType ?? 'pump',
    switchProject,
    switchProjectType,
    activePage,
    setActivePage,
    searchQuery,
    setSearchQuery,
    highlightedClaimId,
    setHighlightedClaimId,
    documents,
    claims,
    rules,
    vendors,
    evaluationCells,
    vendorScores,
    tcoSummary,
    clarifications,
    clarificationDrafts,
    auditTrail,
    approval,
    approvalReadiness,
    completenessScore: approvalReadiness.readinessScore,
    weights,
    setWeights,
    tcoSettings,
    setTcoSettings,
    aiMode,
    loadingState,
    actionError,
    clearActionError: () => setActionError(null),
    toasts,
    addToast,
    dismissToast,
    pauseToast,
    whyTarget,
    openWhyPopover,
    closeWhyPopover,
    snapshotInfo,
    cachedMode,
    cachedSnapshotDate,
    useCachedPreference,
    setUseCachedPreference,
    createSnapshot,
    restoreSnapshot,
    runLive,
    decisionSuggestions,
    decisionMemories,
    refreshDecisionMemories,
    toggleDecisionDoNotSuggest,
    latestScorecard,
    trapDefinitions,
    refreshScorecard,
    runScorecardTest,
    runPlantedTrapById,
    decisionDrawerOpen,
    setDecisionDrawerOpen,
    selfCheckOpen,
    setSelfCheckOpen,
    selfChecks,
    systemStatusOpen,
    setSystemStatusOpen,
    systemHealth,
    refreshHealth,
    tourOpen,
    setTourOpen,
    tourStep,
    setTourStep,
    referencesData,
    referencesLoading,
    referencesTab,
    setReferencesTab,
    citationDrawer,
    openCitationDrawer,
    closeCitationDrawer,
    submitReferenceCheck,
    runReferenceLinkCheck,
    updateDocumentTier,
    refreshState,
    loadDemoPackage,
    resetDemoProject,
    clearProject,
    uploadDocument,
    deleteDocument,
    editClaim,
    revertClaim,
    resolveAbstainedClaim,
    resolveConflict,
    selectSealFlush,
    updateRule,
    approveMds,
    revBApplied,
    rippleReport,
    staleClaimIds,
    applyRevB,
    rerunStaleItemsOnly,
    updateRemediation,
    updateClarificationPrompt,
    saveClarificationDraft,
    simulateVendorCReply,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
