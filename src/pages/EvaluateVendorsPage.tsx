import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ExternalLink,
  Info,
  Lock,
  ShieldAlert,
  Star,
  Upload,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppState } from '../hooks/useAppState';
import { useTheme } from '../hooks/useTheme';
import { StatusBadge } from '../components/StatusBadge';
import { WhyCitationLink } from '../components/WhyCitationLink';
import { JargonTooltip } from '../components/JargonTooltip';
import { buildPumpDesignBasis } from '../engine/scoring';
import { evaluatePumpPhysics } from '../engine/physics';
import {
  CURRENCY_OPTIONS,
  TCO_ASSUMPTIONS_NOTE,
  TCO_TARIFF_PLACEHOLDER_LABEL,
  formatCurrencyAmount,
} from '../../shared/tco';
import { CONSEQUENCE_TOOLTIP_NOTE } from '../../shared/consequences';
import type { CurrencyCode, PumpCurvePoint, VendorException } from '../types/datasheet';

type MatrixFilter = 'all' | 'deviations' | 'missing';

function interpolateHead(points: PumpCurvePoint[], flow: number): number | undefined {
  if (!points || points.length === 0) return undefined;
  const sorted = [...points].sort((a, b) => a.flowM3h - b.flowM3h);
  const exact = sorted.find((p) => Math.abs(p.flowM3h - flow) < 0.05);
  if (exact) return Number(exact.headM.toFixed(2));
  if (flow <= sorted[0].flowM3h) return sorted[0].headM;
  if (flow >= sorted[sorted.length - 1].flowM3h) return sorted[sorted.length - 1].headM;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (flow >= a.flowM3h && flow <= b.flowM3h && b.flowM3h > a.flowM3h) {
      const t = (flow - a.flowM3h) / (b.flowM3h - a.flowM3h);
      return Number((a.headM + t * (b.headM - a.headM)).toFixed(2));
    }
  }
  return undefined;
}

export function EvaluateVendorsPage() {
  const {
    approval,
    approvalReadiness,
    claims,
    rules,
    vendors,
    evaluationCells,
    vendorScores,
    tcoSummary,
    weights,
    setWeights,
    tcoSettings,
    setTcoSettings,
    updateRemediation,
    uploadDocument,
    setActivePage,
    setHighlightedClaimId,
    openWhyPopover,
    searchQuery,
  } = useAppState();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [filter, setFilter] = useState<MatrixFilter>('all');
  const [selectedException, setSelectedException] = useState<VendorException | null>(null);
  const [uploadVendorId, setUploadVendorId] = useState<string>('vendor-a');
  const [uploadingBid, setUploadingBid] = useState<boolean>(false);
  const [bidUploadMsg, setBidUploadMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  const motorRule = rules.find((r) => r.id === 'R-05');
  const bepRule = rules.find((r) => r.id === 'R-06');
  const basis = useMemo(
    () => buildPumpDesignBasis(claims, motorRule?.paramValue ?? 15, bepRule?.paramValue ?? 70),
    [claims, motorRule?.paramValue, bepRule?.paramValue]
  );

  const physicsResults = useMemo(
    () => vendors.map((v) => evaluatePumpPhysics(v, basis)),
    [vendors, basis]
  );

  const curveChartData = useMemo(() => {
    const flowSet = new Set<number>([
      0,
      Number(basis.normalFlowM3h.toFixed(1)),
      Number(basis.ratedFlowM3h.toFixed(1)),
    ]);
    vendors.forEach((v) => v.curvePoints.forEach((p) => flowSet.add(Number(p.flowM3h.toFixed(1)))));
    const flows = Array.from(flowSet).sort((a, b) => a - b);
    return flows.map((q) => {
      const point: Record<string, number> = { flowM3h: q };
      vendors.forEach((v) => {
        const h = interpolateHead(v.curvePoints, q);
        if (h !== undefined) point[v.id] = h;
      });
      return point;
    });
  }, [vendors, basis.normalFlowM3h, basis.ratedFlowM3h]);

  if (!approval.approved) {
    return (
      <div className="dsf-surface-card p-10 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[2px] bg-[var(--accent-soft)] text-[var(--accent)]">
          <Lock className="h-7 w-7" />
        </div>
        <div>
          <h2 className="font-serif-editorial text-3xl text-[var(--text)]">
            Vendor evaluation <em>locked.</em>
          </h2>
          <p className="mt-2 mx-auto max-w-lg text-sm text-[var(--text-muted)] leading-relaxed">
            DataSheetFlow enforces a mandatory engineer sign-off gate. Resolve every blocker in Step 2 and approve the Mechanical Data Sheet before evaluating vendor bids.
          </p>
        </div>

        {approvalReadiness.blockers.length > 0 && (
          <div className="mx-auto max-w-xl text-left rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 space-y-2">
            <div className="text-xs font-semibold text-[var(--text)]">
              Remaining approval blockers ({approvalReadiness.blockers.length}):
            </div>
            {approvalReadiness.blockers.slice(0, 5).map((b, i) => (
              <button
                key={`${b.claimId}-${i}`}
                type="button"
                onClick={() => {
                  if (b.claimId) setHighlightedClaimId(b.claimId);
                  setActivePage('review');
                }}
                className="flex w-full items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs hover:border-[var(--accent)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--status-unclear)' }} />
                <span className="font-semibold text-[var(--text)]">{b.label}:</span>
                <span className="text-[var(--text-muted)] truncate">{b.message}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setActivePage('review')}
          className="dsf-btn-primary inline-flex items-center gap-2 rounded-[2px] px-6 py-2.5 text-xs"
        >
          <span>Go to Step 2: Review &amp; Approve</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const requirementIds = Array.from(new Set(evaluationCells.map((c) => c.requirementId)));
  const visibleRequirementIds = requirementIds.filter((reqId) => {
    const rowCells = evaluationCells.filter((c) => c.requirementId === reqId);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchesText = rowCells.some(
        (c) =>
          c.requirementLabel.toLowerCase().includes(q) ||
          c.offeredDisplay.toLowerCase().includes(q) ||
          c.reasonCode.toLowerCase().includes(q)
      );
      if (!matchesText) return false;
    }
    if (filter === 'deviations') return rowCells.some((c) => c.status === 'deviating' || c.status === 'unclear');
    if (filter === 'missing') return rowCells.some((c) => c.status === 'missing' || c.status === 'unclear');
    return true;
  });

  const allDeviatingCells = evaluationCells.filter(
    (c) => c.status === 'deviating' || c.status === 'unclear' || c.status === 'missing'
  );

  const leadVendorBep = vendors[0]?.bepFlowM3h ?? basis.ratedFlowM3h;
  const bepSafeMin = leadVendorBep * ((bepRule?.paramValue ?? 70) / 100);
  const bepSafeMax = leadVendorBep * 1.2;
  const maxFlowDomain = Math.max(160, Math.ceil(basis.ratedFlowM3h * 1.35));
  const ratedHeadDot =
    interpolateHead(vendors[0]?.curvePoints ?? [], basis.ratedFlowM3h) ?? Math.max(basis.diffHeadM - 3, 25);
  const shutoffHead = vendors[0]?.curvePoints.find((p) => p.flowM3h === 0)?.headM;

  const weightSum =
    weights.materialCompliance +
    weights.hydraulicPerformance +
    weights.testingCertification +
    weights.deliverySchedule;

  const normalizeWeights = () => {
    if (weightSum === 0) return;
    const mat = Math.round((weights.materialCompliance / weightSum) * 100);
    const hyd = Math.round((weights.hydraulicPerformance / weightSum) * 100);
    const tst = Math.round((weights.testingCertification / weightSum) * 100);
    const del = Math.max(0, 100 - mat - hyd - tst);
    setWeights({
      materialCompliance: mat,
      hydraulicPerformance: hyd,
      testingCertification: tst,
      deliverySchedule: del,
    });
  };

  const currency: CurrencyCode = tcoSettings.currency ?? 'USD';

  const gridStroke = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(148, 163, 184, 0.25)';
  const axisTickColor = isDark ? '#9BA195' : '#64748B';
  const accentColor = isDark ? '#C8F135' : '#0F8B8D';
  const secondaryCurveColor = isDark ? '#F4F5EE' : '#E8A33D';
  const tertiaryCurveColor = isDark ? '#9BA195' : '#6366F1';
  const dutyColor = isDark ? '#FF6B6B' : '#DC2626';
  const dotStroke = isDark ? '#0A0C08' : '#FFFFFF';
  const ratedDotColor = isDark ? '#F4F5EE' : '#0B2545';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h2 className="font-serif-editorial text-4xl sm:text-5xl text-[var(--text)]">
            3. Evaluate <em>vendors.</em>
          </h2>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Side-by-side <JargonTooltip term="TBE" inlineLabel="TBE" /> compliance matrix, 10-year lifetime energy cost comparison, cover-letter exceptions, hydraulic physics checks, and weighted scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="dsf-btn-secondary inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs">
            <select
              value={uploadVendorId}
              onChange={(e) => setUploadVendorId(e.target.value)}
              aria-label="Select vendor for offer upload"
              className="bg-transparent text-xs font-medium text-[var(--text)] focus:outline-none"
            >
              <option value="vendor-a">Vendor A (Apex)</option>
              <option value="vendor-b">Vendor B (Vortex)</option>
              <option value="vendor-c">Vendor C (Meridian)</option>
            </select>
            <label className="cursor-pointer inline-flex items-center gap-1 rounded-[2px] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)] hover:opacity-90">
              <Upload className="h-3 w-3" />
              <span>{uploadingBid ? 'Parsing...' : 'Upload Offer'}</span>
              <input
                type="file"
                accept=".pdf,.csv,.xlsx,.xls"
                className="sr-only"
                disabled={uploadingBid}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.currentTarget.value = '';
                  if (!f) return;
                  setUploadingBid(true);
                  setBidUploadMsg(null);
                  try {
                    const summary = await uploadDocument(f, 'vendor_offer', 'Synthetic', uploadVendorId, 'D', {
                      confirmMismatch: true,
                    });
                    setBidUploadMsg({
                      text: `Parsed ${summary.filename} into ${uploadVendorId.toUpperCase()} and re-evaluated TBE.`,
                    });
                  } catch (err) {
                    setBidUploadMsg({
                      text: err instanceof Error ? err.message : 'Vendor upload failed.',
                      isError: true,
                    });
                  } finally {
                    setUploadingBid(false);
                  }
                }}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => setActivePage('export')}
            className="dsf-btn-primary inline-flex items-center gap-1.5 rounded-[2px] px-5 py-2.5 text-xs shrink-0"
          >
            <span>Next step: Export &amp; Clarify</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {bidUploadMsg && (
        <div
          role={bidUploadMsg.isError ? 'alert' : 'status'}
          className="rounded-[2px] border px-4 py-2.5 text-xs"
          style={
            bidUploadMsg.isError
              ? {
                  color: 'var(--status-deviating)',
                  backgroundColor: 'var(--status-deviating-bg)',
                  borderColor: 'var(--status-deviating-border)',
                }
              : {
                  color: 'var(--status-compliant)',
                  backgroundColor: 'var(--status-compliant-bg)',
                  borderColor: 'var(--status-compliant-border)',
                }
          }
        >
          {bidUploadMsg.text}
        </div>
      )}

      {/* STEP 1: Lifetime Energy Cost (10-Year TCO) Summary Card + Editable Assumptions + Comparison Table */}
      <section className="dsf-surface-card p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Zap className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-base font-semibold text-[var(--text)]">
                Lifetime Energy Cost ({tcoSettings.assetLifeYears}-Year TCO)
              </h3>
              <span className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)]">
                {TCO_ASSUMPTIONS_NOTE}
              </span>
            </div>
            <p className="text-sm font-medium text-[var(--text)]">
              {tcoSummary?.summarySentence ?? 'Computing lifetime energy costs from vendor efficiencies...'}
            </p>
            <p className="text-[11px] font-mono text-[var(--text-muted)]">
              energy_cost = power_kW × operating_hours_per_year × years × tariff_per_kWh (basis: shaft power at duty point)
            </p>
          </div>

          {/* Editable Assumptions Panel */}
          <div className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs lg:min-w-[440px]">
            <div>
              <label htmlFor="tco-hours" className="block text-[10px] font-semibold text-[var(--text-muted)]">
                Operating hours/yr
              </label>
              <input
                id="tco-hours"
                type="number"
                step="100"
                min="100"
                max="8760"
                value={tcoSettings.operatingHoursPerYear}
                onChange={(e) =>
                  setTcoSettings((p) => ({
                    ...p,
                    operatingHoursPerYear: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text)]"
              />
            </div>

            <div>
              <label htmlFor="tco-years" className="block text-[10px] font-semibold text-[var(--text-muted)]">
                Years
              </label>
              <input
                id="tco-years"
                type="number"
                min="1"
                max="30"
                value={tcoSettings.assetLifeYears}
                onChange={(e) =>
                  setTcoSettings((p) => ({
                    ...p,
                    assetLifeYears: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text)]"
              />
            </div>

            <div>
              <label
                htmlFor="tco-tariff"
                title={TCO_TARIFF_PLACEHOLDER_LABEL}
                className="block text-[10px] font-semibold text-[var(--text-muted)]"
              >
                Tariff / kWh
              </label>
              <input
                id="tco-tariff"
                type="number"
                step="0.5"
                min="0"
                value={tcoSettings.tariffPerKwh}
                onChange={(e) =>
                  setTcoSettings((p) => ({
                    ...p,
                    tariffPerKwh: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text)]"
              />
              <span className="mt-0.5 block text-[9px] text-[var(--status-unclear)] leading-tight">
                {TCO_TARIFF_PLACEHOLDER_LABEL}
              </span>
            </div>

            <div>
              <label htmlFor="tco-currency" className="block text-[10px] font-semibold text-[var(--text-muted)]">
                Currency
              </label>
              <select
                id="tco-currency"
                value={currency}
                onChange={(e) =>
                  setTcoSettings((p) => ({
                    ...p,
                    currency: e.target.value as CurrencyCode,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text)]"
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 3-Column TCO Vendor Comparison Table */}
        <div className="overflow-x-auto rounded-[2px] border border-[var(--border)]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)]">
              <tr className="border-b border-[var(--border)]">
                <th className="py-2.5 px-4 font-semibold">Vendor</th>
                <th className="py-2.5 px-3 font-semibold">
                  Purchase Price
                  <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                    Synthetic demo price
                  </span>
                </th>
                <th
                  className="py-2.5 px-3 font-semibold"
                  title="shaft power at duty point"
                >
                  <span className="inline-flex items-center gap-1">
                    <span>{tcoSettings.assetLifeYears}-Year Energy Cost</span>
                    <Info className="h-3 w-3 text-[var(--accent)]" />
                  </span>
                  <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                    Shaft power at duty point
                  </span>
                </th>
                <th className="py-2.5 px-4 font-semibold">
                  {tcoSettings.assetLifeYears}-Year Total (Price + Energy)
                  <span className="block text-[10px] font-normal text-[var(--text-muted)]">
                    Difference vs. lowest total
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {vendorScores.map((vs) => (
                <tr key={vs.vendorId} className="hover:bg-[var(--surface-subtle)]/50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--text)]">{vs.vendorName}</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {vs.isCheapestToBuy && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: 'var(--status-unclear)',
                            backgroundColor: 'var(--status-unclear-bg)',
                            borderColor: 'var(--status-unclear-border)',
                          }}
                        >
                          Cheapest to buy
                        </span>
                      )}
                      {vs.isLowest10YrTotal && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: 'var(--status-compliant)',
                            backgroundColor: 'var(--status-compliant-bg)',
                            borderColor: 'var(--status-compliant-border)',
                          }}
                        >
                          <Award className="h-3 w-3" />
                          <span>Lowest 10-year total</span>
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3 font-mono">
                    <div className="font-semibold text-[var(--text)]">
                      {formatCurrencyAmount(vs.purchasePrice, currency)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">Synthetic demo price</div>
                  </td>

                  <td className="py-3 px-3 font-mono" title="shaft power at duty point">
                    {vs.energyCost10Yr !== null ? (
                      <>
                        <div className="font-semibold text-[var(--text)]">
                          {formatCurrencyAmount(vs.energyCost10Yr, currency)}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {vs.shaftPowerKw?.toFixed(2)} kW shaft power
                        </div>
                      </>
                    ) : (
                      <div>
                        <span className="font-semibold text-[var(--status-unclear)]">
                          Not enough data
                        </span>
                        <div className="text-[10px] text-[var(--text-muted)] font-sans">
                          {vs.energyCostNote ?? 'Vendor efficiency not stated; never estimated.'}
                        </div>
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-4 font-mono">
                    {vs.total10Yr !== null ? (
                      <>
                        <div className="font-semibold text-sm text-[var(--accent)]">
                          {formatCurrencyAmount(vs.total10Yr, currency)}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {vs.deltaVsLowestTotal === 0
                            ? 'Lowest 10-year total'
                            : vs.deltaVsLowestTotal !== null
                              ? `+${formatCurrencyAmount(vs.deltaVsLowestTotal, currency)} vs. lowest`
                              : ''}
                        </div>
                      </>
                    ) : (
                      <span className="text-[var(--status-unclear)] font-semibold">
                        Not enough data
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Compliance Matrix */}
      <section className="dsf-surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-[var(--text)]">
              Vendor Compliance Matrix
            </h3>
            <WhyCitationLink sourceIds={['S15', 'S16', 'S18', 'S27']} topic="Vendor Standards & Metallurgy" />
            <span className="text-[11px] text-[var(--text-muted)]">
              Click any cell for &ldquo;Why this value?&rdquo;
            </span>
          </div>
          <div className="flex items-center gap-1 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            {(
              [
                { id: 'all', label: 'All Rows' },
                { id: 'deviations', label: 'Deviations Only' },
                { id: 'missing', label: 'Missing / Unclear' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-[2px] px-3 py-1 text-xs font-medium transition-colors ${
                  filter === f.id
                    ? 'bg-[var(--surface-strong)] text-[var(--text)] border border-[var(--border-strong)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                <th className="py-3 px-4 font-semibold min-w-[180px]">Requirement</th>
                <th className="py-3 px-3 font-semibold min-w-[140px]">Approved MDS</th>
                {vendors.map((v) => (
                  <th key={v.id} className="py-3 px-4 font-semibold min-w-[210px] text-[var(--text)]">
                    <div>{v.shortName}</div>
                    <div className="text-[10px] font-normal text-[var(--text-muted)] truncate">
                      {v.name.split('·')[1]?.trim()} · {formatCurrencyAmount(v.basePriceUsd, currency)} · {v.deliveryWeeks} wks
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {visibleRequirementIds.map((reqId) => {
                const first = evaluationCells.find((c) => c.requirementId === reqId)!;
                return (
                  <tr key={reqId} className="hover:bg-[var(--surface-subtle)] transition-colors">
                    <td className="py-3 px-4 font-medium text-[var(--text)] align-top">
                      <div>{first.requirementLabel}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                        {first.clauseTag}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[var(--text-muted)] align-top">
                      {first.requiredDisplay}
                    </td>
                    {vendors.map((v) => {
                      const cell = evaluationCells.find(
                        (c) => c.requirementId === reqId && c.vendorId === v.id
                      )!;
                      return (
                        <td key={v.id} className="py-2.5 px-3 align-top">
                          <button
                            type="button"
                            onClick={(e) =>
                              openWhyPopover(
                                { kind: 'vendor_cell', cell, vendorName: v.shortName },
                                e.currentTarget
                              )
                            }
                            className="dsf-surface-card-interactive w-full rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 text-left transition-colors space-y-1"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <StatusBadge status={cell.status} compact />
                              {cell.isBestInClass && (
                                <span
                                  title="Best in class for this row"
                                  className="inline-flex items-center gap-0.5 text-[10px] font-medium"
                                  style={{ color: 'var(--amber-highlight)' }}
                                >
                                  <Star className="h-3 w-3 fill-current" />
                                  <span>Best</span>
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] font-semibold text-[var(--text)] truncate">
                              {cell.offeredDisplay}
                            </div>
                            <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                              <span>{cell.marginDisplay}</span>
                              <span>{cell.reasonCode}</span>
                            </div>
                            {cell.consequence && cell.status !== 'compliant' && (
                              <div
                                title={CONSEQUENCE_TOOLTIP_NOTE}
                                className="pt-1 border-t border-[var(--border)] text-[10px] text-[var(--text-muted)] leading-snug"
                              >
                                <strong className="text-[var(--status-unclear)]">
                                  Possible consequence:
                                </strong>{' '}
                                {cell.consequence}
                              </div>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pump Curve Overlay + Physics Sanity Checks */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 dsf-surface-card p-5">
          <div className="mb-3">
            <h3 className="text-base font-semibold text-[var(--text)]">
              Pump H-Q Curve &amp; Operating Point Overlay
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Shaded band shows {bepRule?.paramValue ?? 70}–120% <JargonTooltip term="BEP" inlineLabel="BEP" /> safe operating zone ({bepSafeMin.toFixed(0)}–{bepSafeMax.toFixed(0)} m3/h).
            </p>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curveChartData} margin={{ top: 16, right: 20, bottom: 16, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis
                  dataKey="flowM3h"
                  type="number"
                  domain={[0, maxFlowDomain]}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  stroke={gridStroke}
                  label={{
                    value: 'Flow Q (m3/h)',
                    position: 'insideBottom',
                    offset: -8,
                    fontSize: 11,
                    fill: axisTickColor,
                  }}
                />
                <YAxis
                  domain={[20, 'auto']}
                  tick={{ fontSize: 11, fill: axisTickColor }}
                  stroke={gridStroke}
                  label={{
                    value: 'Head H (m)',
                    angle: -90,
                    position: 'insideLeft',
                    fontSize: 11,
                    fill: axisTickColor,
                  }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    fontSize: '12px',
                    backgroundColor: isDark ? '#171B11' : '#FFFFFF',
                    borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#CBD5E1',
                    color: isDark ? '#F4F5EE' : '#1F2933',
                  }}
                />
                <Legend
                  wrapperStyle={{
                    fontSize: '12px',
                    paddingTop: '8px',
                    color: isDark ? '#F4F5EE' : '#1F2933',
                  }}
                />

                <ReferenceArea
                  x1={bepSafeMin}
                  x2={bepSafeMax}
                  fill={accentColor}
                  fillOpacity={isDark ? 0.08 : 0.12}
                  label={{
                    value: `${bepRule?.paramValue ?? 70}-120% BEP Safe Zone`,
                    position: 'insideTop',
                    fontSize: 10,
                    fill: accentColor,
                  }}
                />

                {vendors.map((v, idx) => {
                  const color = idx === 0 ? accentColor : idx === 1 ? secondaryCurveColor : tertiaryCurveColor;
                  return (
                    <Line
                      key={v.id}
                      type="monotone"
                      dataKey={v.id}
                      name={`${v.shortName} (${v.casingMaterial}, ${v.efficiencyPct ?? 'N/A'}%)`}
                      stroke={color}
                      strokeWidth={idx === 0 ? 2.5 : 2}
                      strokeDasharray={idx === 1 ? '5 3' : undefined}
                      dot={{ r: idx === 0 ? 4 : 3.5, fill: color }}
                      isAnimationActive
                    />
                  );
                })}

                <ReferenceDot
                  x={Number(basis.normalFlowM3h.toFixed(1))}
                  y={Number(basis.diffHeadM.toFixed(1))}
                  r={6}
                  fill={dutyColor}
                  stroke={dotStroke}
                  strokeWidth={2}
                  label={{
                    value: `Duty (${basis.normalFlowM3h.toFixed(1)}, ${basis.diffHeadM.toFixed(0)}m)`,
                    position: 'top',
                    fontSize: 10,
                    fill: dutyColor,
                  }}
                />
                <ReferenceDot
                  x={Number(basis.ratedFlowM3h.toFixed(1))}
                  y={Number(ratedHeadDot.toFixed(1))}
                  r={4.5}
                  fill={ratedDotColor}
                  stroke={dotStroke}
                  strokeWidth={1.5}
                  label={{ value: 'Rated Q', position: 'bottom', fontSize: 10, fill: axisTickColor }}
                />
                {shutoffHead !== undefined && (
                  <ReferenceDot
                    x={0}
                    y={shutoffHead}
                    r={4.5}
                    fill={accentColor}
                    stroke={dotStroke}
                    strokeWidth={1.5}
                    label={{ value: `Shut-off ${shutoffHead}m`, position: 'right', fontSize: 10, fill: accentColor }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Physics & Standard Sanity Checks */}
        <section className="xl:col-span-5 dsf-surface-card p-5 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-[var(--text)]">
              Physics &amp; Standard Sanity Checks
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Hydraulic power = ρ × g × Q × H; Absorbed shaft power = P_hyd / η; checked against{' '}
              <JargonTooltip term="NPSH" inlineLabel="NPSHa" /> = {basis.npshAvailableM.toFixed(1)} m.
            </p>
          </div>

          <div className="space-y-3">
            {physicsResults.map((p) => (
              <div
                key={p.vendorId}
                className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text)]">{p.vendorName}</span>
                  {p.selfContradiction ? (
                    <StatusBadge status="deviating" labelOverride="Self-Contradiction" compact />
                  ) : p.missingEfficiency ? (
                    <StatusBadge status="missing" labelOverride="Efficiency Missing" compact />
                  ) : p.motorPass && p.npshPass && p.bepPass ? (
                    <StatusBadge status="compliant" compact />
                  ) : (
                    <StatusBadge status="unclear" labelOverride="Margin Warning" compact />
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="text-[var(--text-muted)] text-[10px]">P_hyd / P_abs</div>
                    <div className="text-[var(--text)]">
                      {p.hydraulicPowerKw.toFixed(1)} /{' '}
                      {p.absorbedPowerKw !== null ? `${p.absorbedPowerKw.toFixed(1)} kW` : 'N/A'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)] text-[10px]">Motor Margin</div>
                    <div
                      style={{
                        color: p.motorPass ? 'var(--status-compliant)' : 'var(--status-deviating)',
                      }}
                    >
                      {p.motorMarginPct !== null
                        ? `${p.motorMarginPct >= 0 ? '+' : ''}${p.motorMarginPct.toFixed(1)}% (${p.motorRatingKw} kW)`
                        : `Not enough data (${p.motorRatingKw} kW)`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)] text-[10px]">NPSH / BEP</div>
                    <div className="text-[var(--text)]">
                      +{p.npshMarginM.toFixed(1)}m · {p.bepRatioPct.toFixed(0)}%
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    {p.motorPass ? (
                      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-compliant)' }} />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-deviating)' }} />
                    )}
                    <span>R-05 Motor ({motorRule?.labelNote ?? 'Project assumption'})</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    {p.bepPass ? (
                      <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-compliant)' }} />
                    ) : (
                      <XCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-deviating)' }} />
                    )}
                    <span>R-06 BEP ({bepRule?.labelNote ?? 'Project assumption'})</span>
                  </span>
                </div>

                {p.consequence && (
                  <div
                    title={CONSEQUENCE_TOOLTIP_NOTE}
                    className="rounded-lg border px-2.5 py-1.5 text-[11px] text-[var(--text)]"
                    style={{
                      backgroundColor: 'var(--status-unclear-bg)',
                      borderColor: 'var(--status-unclear-border)',
                    }}
                  >
                    <strong style={{ color: 'var(--status-unclear)' }}>Possible consequence:</strong>{' '}
                    {p.consequence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Vendor Cross-Examination (Hidden Exceptions & Self-Contradictions) */}
      <section className="dsf-surface-card p-5">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4" style={{ color: 'var(--status-deviating)' }} />
          <h3 className="text-base font-semibold text-[var(--text)]">
            Vendor Cross-Examination (Cover-Letter Exceptions &amp; Self-Contradictions)
          </h3>
        </div>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {vendors.map((v) => (
            <div
              key={v.id}
              className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-[var(--text)]">{v.shortName}</span>
                  <StatusBadge
                    status={v.exceptions.length === 0 ? 'compliant' : 'deviating'}
                    labelOverride={
                      v.exceptions.length === 0 ? 'Clean Offer' : `${v.exceptions.length} Findings`
                    }
                    compact
                  />
                </div>
                {v.exceptions.length === 0 ? (
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    No cover-letter exclusions or datasheet physics contradictions detected.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {v.exceptions.map((ex) => (
                      <div
                        key={ex.id}
                        className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 space-y-1.5"
                      >
                        <div className="font-semibold" style={{ color: 'var(--status-deviating)' }}>
                          {ex.type === 'self_contradiction'
                            ? 'Physics Self-Contradiction'
                            : 'Cover Letter Exception'}
                        </div>
                        <p className="text-[var(--text)]">{ex.summary}</p>
                        <blockquote className="italic text-[11px] text-[var(--text-muted)]">
                          {ex.quotedText}
                        </blockquote>
                        {ex.consequence && (
                          <div
                            title={CONSEQUENCE_TOOLTIP_NOTE}
                            className="text-[11px] text-[var(--text-muted)]"
                          >
                            <strong className="text-[var(--status-unclear)]">
                              Possible consequence:
                            </strong>{' '}
                            {ex.consequence}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedException(ex)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline"
                        >
                          <span>View source ({ex.sourceDoc})</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Step 0.4: Simple Weighted Bid Scoring (No Dirichlet / Rank Stability) + Minimum Compliance Path */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-7 dsf-surface-card p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-semibold text-[var(--text)]">
                  Weighted Bid Scoring
                </h3>
                <WhyCitationLink sourceIds={['S7', 'S28', 'S29', 'S30']} topic="Scoring & LCC" />
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Adjust criteria weights below; scores and ranks update live and normalize to 100%.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="rounded-[2px] border px-2.5 py-0.5 font-mono text-[11px] font-semibold"
                style={
                  weightSum === 100
                    ? {
                        color: 'var(--status-compliant)',
                        backgroundColor: 'var(--status-compliant-bg)',
                        borderColor: 'var(--status-compliant-border)',
                      }
                    : {
                        color: 'var(--status-unclear)',
                        backgroundColor: 'var(--status-unclear-bg)',
                        borderColor: 'var(--status-unclear-border)',
                      }
                }
              >
                Sum: {weightSum}%
              </span>
              {weightSum !== 100 && (
                <button
                  type="button"
                  onClick={normalizeWeights}
                  className="dsf-btn-secondary rounded-[2px] px-2.5 py-0.5 text-[11px] font-medium"
                >
                  Normalize to 100%
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                { key: 'materialCompliance', label: 'Material & Scope Compliance' },
                { key: 'hydraulicPerformance', label: 'Hydraulic Performance' },
                { key: 'testingCertification', label: 'Testing & Certification' },
                { key: 'deliverySchedule', label: 'Delivery Schedule' },
              ] as const
            ).map((item) => (
              <div key={item.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[var(--text-muted)]">{item.label}</span>
                  <span className="font-mono font-semibold text-[var(--accent)]">
                    {weights[item.key]}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={weights[item.key]}
                  onChange={(e) =>
                    setWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--accent)]"
                />
              </div>
            ))}
          </div>

          {/* Live Score Bars */}
          <div className="space-y-3 pt-2 border-t border-[var(--border)]">
            {vendorScores.map((vs) => (
              <div key={vs.vendorId} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[var(--accent)]">#{vs.rank}</span>
                    <span className="font-semibold text-[var(--text)]">{vs.vendorName}</span>
                  </div>
                  <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
                    {vs.totalScore} / 100
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-[2px] bg-[var(--surface-subtle)] border border-[var(--border)] overflow-hidden">
                  <div
                    className="h-full rounded-[2px] transition-all duration-300"
                    style={{
                      width: `${vs.totalScore}%`,
                      backgroundColor:
                        vs.rank === 1
                          ? 'var(--accent)'
                          : vs.rank === 2
                            ? 'var(--amber-highlight)'
                            : 'var(--text-muted)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Minimum Compliance Path */}
        <section className="xl:col-span-5 dsf-surface-card p-5 space-y-4">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
            <Wrench className="h-4 w-4 text-[var(--accent)]" />
            <span>Minimum Compliance Path (Editable Impacts)</span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Adjust estimated remediation cost and schedule impact for each deviating or unclear vendor item.
          </p>
          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {allDeviatingCells.map((cell) => (
              <div
                key={`${cell.vendorId}-${cell.requirementId}`}
                className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 text-[11px]"
              >
                <div className="font-semibold text-[var(--text)]">
                  {cell.vendorId.toUpperCase()} · {cell.requirementLabel}
                </div>
                <div className="text-[var(--text-muted)] mt-0.5">{cell.minComplianceAction}</div>
                <div className="mt-1.5 flex items-center gap-2">
                  <label className="text-[var(--text-muted)]">Cost:</label>
                  <input
                    type="number"
                    step="100"
                    value={cell.remediationCostUsd ?? 0}
                    onChange={(e) =>
                      void updateRemediation(
                        cell.vendorId,
                        cell.requirementId,
                        Number(e.target.value) || 0,
                        cell.remediationWeeks ?? 0
                      )
                    }
                    className="w-20 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[var(--text)]"
                  />
                  <label className="text-[var(--text-muted)]">+Weeks:</label>
                  <input
                    type="number"
                    min="0"
                    value={cell.remediationWeeks ?? 0}
                    onChange={(e) =>
                      void updateRemediation(
                        cell.vendorId,
                        cell.requirementId,
                        cell.remediationCostUsd ?? 0,
                        Number(e.target.value) || 0
                      )
                    }
                    className="w-14 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[var(--text)]"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Exception Source Quote Modal */}
      {selectedException && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Vendor exception source"
          onClick={() => setSelectedException(null)}
        >
          <div
            className="dsf-surface-strong w-full max-w-md p-5 space-y-3 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] text-[var(--accent)]">
                  {selectedException.sourceDoc} · Page {selectedException.page}
                </div>
                <h3 className="text-base font-semibold text-[var(--text)] mt-0.5">
                  {selectedException.type === 'self_contradiction'
                    ? 'Physics Self-Contradiction'
                    : 'Cover Letter Exception'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedException(null)}
                aria-label="Close exception source"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[var(--text)]">{selectedException.summary}</p>
            <blockquote className="rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 font-mono text-[11px] text-[var(--text-muted)]">
              &ldquo;{selectedException.quotedText}&rdquo;
            </blockquote>
            {selectedException.consequence && (
              <div
                title={CONSEQUENCE_TOOLTIP_NOTE}
                className="rounded-[2px] border px-3 py-2 text-[11px]"
                style={{
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                <strong style={{ color: 'var(--status-unclear)' }}>Possible consequence:</strong>{' '}
                {selectedException.consequence}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
