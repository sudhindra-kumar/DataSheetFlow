import PDFDocument from './pdfkit.ts';
import type Database from 'better-sqlite3';
import { type ClaimRecord, deriveMdsStatus, getProjectRules } from './rules.ts';
import { evaluateProjectVendorsDb, scoreProjectVendorsServer, type TcoSettings, type ScoringWeights } from './scoring.ts';
import { type AuditRecord } from './audit.ts';
import { formatSourcePointer } from '../../shared/messages.ts';
import { DEFAULT_TCO_SETTINGS, formatCurrencyAmount } from '../../shared/tco.ts';

export function buildExportCsv(db: Database.Database, projectId: string): string {
  const rows = db
    .prepare('SELECT * FROM evaluations WHERE project_id = ? ORDER BY requirement_id, vendor_id')
    .all(projectId) as Array<Record<string, unknown>>;

  const headers = [
    'Vendor',
    'Requirement',
    'Clause',
    'Status',
    'Required',
    'Offered',
    'Margin',
    'ReasonCode',
    'PossibleConsequence',
    'RemediationCostUSD',
    'RemediationWeeks',
  ];

  const lines = rows.map((r) =>
    [
      r.vendor_id,
      r.requirement_label,
      r.clause_tag,
      r.status,
      r.required_display,
      r.offered_display,
      r.margin_display,
      r.reason_code,
      r.consequence ?? '',
      r.remediation_cost_usd,
      r.remediation_weeks,
    ]
      .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
      .join(',')
  );

  return [headers.join(','), ...lines].join('\n');
}

export function buildExportMarkdown(
  db: Database.Database,
  projectId: string,
  weights: ScoringWeights = {
    materialCompliance: 35,
    hydraulicPerformance: 30,
    testingCertification: 20,
    deliverySchedule: 15,
  },
  tco: TcoSettings = DEFAULT_TCO_SETTINGS
): string {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown>;
  const claims = db.prepare('SELECT * FROM claims WHERE project_id = ? ORDER BY kind, id').all(projectId) as ClaimRecord[];
  const rules = getProjectRules(db, projectId);
  const evals = evaluateProjectVendorsDb(db, projectId);
  const { scores, tcoSummary } = scoreProjectVendorsServer(db, projectId, weights, tco);
  const queries = db.prepare('SELECT * FROM queries WHERE project_id = ? ORDER BY id').all(projectId) as Array<Record<string, unknown>>;
  const audit = db.prepare('SELECT * FROM audit_log WHERE project_id = ? ORDER BY seq ASC').all(projectId) as AuditRecord[];
  const cur = tcoSummary.currency;

  const deviations = evals.filter(
    (c) => c.status === 'deviating' || c.status === 'unclear' || c.status === 'missing'
  );

  return [
    `# DataSheetFlow — Engineering & Technical Bid Evaluation Pack (${project?.tag ?? projectId})`,
    '',
    `- **Project**: ${project?.title ?? projectId}`,
    `- **Client**: ${project?.client_name ?? '—'}`,
    `- **Revision**: ${project?.rev_label ?? 'Rev A'}`,
    `- **Approved By**: ${project?.approved_by ?? '—'} (${project?.approved_role ?? '—'}) at ${project?.approved_at ?? '—'}`,
    `- **Data Provenance**: Synthetic / Uploaded Engineering Documents`,
    '',
    '## 1. Approved Mechanical Data Sheet & Source Citations',
    ...claims.map((c) => {
      const src = JSON.parse(c.source_json || '{}') as { doc?: string; row?: string; page?: number };
      const mdsStatus = deriveMdsStatus(c);
      const ptr = formatSourcePointer(src).title;
      const valText =
        c.is_not_applicable === 1
          ? 'Not applicable'
          : c.is_open_item === 1
            ? `Open item (Approved by ${c.open_item_approver ?? 'Engineer'}: ${c.open_item_reason ?? 'Accepted'})`
            : `${c.normalized_value ?? c.value ?? '—'} ${c.normalized_unit || c.unit}`.trim();
      const note = c.manual_override_reason ? ` · Reason: ${c.manual_override_reason}` : '';
      return `- **${c.label}** (\`${c.id}\`, Status: ${mdsStatus}): ${valText} — Source: ${ptr}${note}`;
    }),
    '',
    '## 2. Weighted Vendor Scores & Lifetime Energy Cost (10-Year TCO)',
    tcoSummary.summarySentence,
    `_${tcoSummary.assumptionsNote} (${tcoSummary.settings.operatingHoursPerYear} h/yr, ${tcoSummary.settings.assetLifeYears} yrs, ${cur} ${tcoSummary.settings.tariffPerKwh}/kWh)._`,
    ...scores.map((s) => {
      const energyStr = s.energyCost10Yr !== null ? formatCurrencyAmount(s.energyCost10Yr, cur) : 'Not enough data';
      const totalStr = s.total10Yr !== null ? formatCurrencyAmount(s.total10Yr, cur) : 'Not enough data';
      return `- **#${s.rank} ${s.vendorName}**: Score **${s.totalScore}/100** · Purchase **${formatCurrencyAmount(s.purchasePrice, cur)}** (Synthetic demo price) · 10-Yr Energy **${energyStr}** · 10-Yr Total **${totalStr}**`;
    }),
    '',
    '## 3. Deviation Register',
    ...deviations.map(
      (d) =>
        `- **${String(d.vendorId).toUpperCase()} · ${d.requirementLabel}** (\`${d.reasonCode}\`, Status: ${d.status}): Required ${d.requiredDisplay} vs Offered ${d.offeredDisplay}. ${d.consequence ? `Possible consequence: ${d.consequence} ` : ''}${d.minComplianceAction ?? d.explanation}`
    ),
    '',
    '## 4. Technical Clarifications',
    ...queries.map(
      (q) => `- **${q.id}** (${q.status}) [${q.vendor_name} · ${q.clause_tag}]: ${q.prompt_text}`
    ),
    '',
    '## 5. Active Engineering Rules',
    ...rules.map(
      (r) =>
        `- **${r.id} (${r.name})** [${r.enabled ? 'Enabled' : 'Disabled'} · ${r.clauseVerified ? r.clauseTag : 'Project assumption'}]: \`${r.expression}\``
    ),
    '',
    '## 6. Decision Trail (Append-Only History)',
    ...audit.map(
      (a) =>
        `- \`${a.id}\` ${a.timestamp} · ${a.actor} (${a.role}) · [${a.action}] ${a.field}: ${a.summary} · Before: \`${a.before_value}\` → After: \`${a.after_value}\`${a.reason ? ` · Reason: ${a.reason}` : ''}`
    ),
  ].join('\n');
}

export function buildExportPdfBuffer(
  db: Database.Database,
  projectId: string,
  weights: ScoringWeights = {
    materialCompliance: 35,
    hydraulicPerformance: 30,
    testingCertification: 20,
    deliverySchedule: 15,
  },
  tco: TcoSettings = DEFAULT_TCO_SETTINGS
): Promise<Buffer> {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown>;
  const claims = db.prepare('SELECT * FROM claims WHERE project_id = ? ORDER BY kind, id').all(projectId) as ClaimRecord[];
  const rules = getProjectRules(db, projectId);
  const evals = evaluateProjectVendorsDb(db, projectId);
  const { scores, tcoSummary } = scoreProjectVendorsServer(db, projectId, weights, tco);
  const queries = db.prepare('SELECT * FROM queries WHERE project_id = ? ORDER BY id').all(projectId) as Array<Record<string, unknown>>;
  const audit = db.prepare('SELECT * FROM audit_log WHERE project_id = ? ORDER BY seq ASC').all(projectId) as AuditRecord[];
  const cur = tcoSummary.currency;

  const deviations = evals.filter(
    (c) => c.status === 'deviating' || c.status === 'unclear' || c.status === 'missing'
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(9).fillColor('#0F8B8D').text('DATASHEETFLOW · ENGINEERING VERIFICATION & TBE PACK');
    doc.moveDown(0.3);
    doc.fontSize(17).fillColor('#0B2545').text(`${project?.title ?? projectId} (${project?.rev_label ?? 'Rev A'})`);
    doc
      .fontSize(9.5)
      .fillColor('#334155')
      .text(
        `Client: ${project?.client_name ?? '—'} · MDS Approval: ${project?.approved_by ?? 'Unapproved'} (${project?.approved_role ?? '—'}) · Timestamp: ${project?.approved_at ?? '—'}`
      );
    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(555, doc.y).strokeColor('#0B2545').lineWidth(1.2).stroke();
    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0B2545').text('1. Approved Mechanical Data Sheet & Source Citations');
    doc.moveDown(0.3);
    for (const c of claims) {
      const src = JSON.parse(c.source_json || '{}') as { doc?: string; row?: string; page?: number };
      const mdsStatus = deriveMdsStatus(c);
      const ptr = formatSourcePointer(src).title;
      const valDisplay =
        c.is_not_applicable === 1
          ? 'Not applicable'
          : c.is_open_item === 1
            ? `Open item (${c.open_item_approver ?? 'Engineer'}: ${c.open_item_reason ?? 'Accepted'})`
            : c.normalized_value !== null && c.normalized_value !== ''
              ? `${c.normalized_value} ${c.normalized_unit || c.unit}`.trim()
              : `${c.value ?? '—'} ${c.unit}`.trim();
      doc
        .fontSize(9)
        .fillColor('#0F172A')
        .text(`• ${c.label}: `, { continued: true })
        .fillColor('#0B2545')
        .text(`${valDisplay}`, { continued: true })
        .fillColor('#64748B')
        .text(`  [Source: ${ptr} | Status: ${mdsStatus}]`);
    }

    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0B2545').text('2. Vendor Ranking & 10-Year Lifetime Energy Cost');
    doc.moveDown(0.2);
    doc.fontSize(8.5).fillColor('#334155').text(tcoSummary.summarySentence);
    doc.moveDown(0.2);
    for (const s of scores) {
      const energyStr = s.energyCost10Yr !== null ? formatCurrencyAmount(s.energyCost10Yr, cur) : 'Not enough data';
      const totalStr = s.total10Yr !== null ? formatCurrencyAmount(s.total10Yr, cur) : 'Not enough data';
      doc
        .fontSize(9)
        .fillColor('#0F172A')
        .text(
          `#${s.rank} ${s.vendorName} — Score: ${s.totalScore}/100 | Price: ${formatCurrencyAmount(s.purchasePrice, cur)} | 10-Yr Energy: ${energyStr} | 10-Yr Total: ${totalStr}`
        );
    }

    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0B2545').text('3. Deviation Register');
    doc.moveDown(0.3);
    if (deviations.length === 0) {
      doc.fontSize(9).fillColor('#059669').text('No open deviations across evaluated vendors.');
    } else {
      for (const d of deviations) {
        doc
          .fontSize(9)
          .fillColor('#991B1B')
          .text(
            `• ${String(d.vendorId).toUpperCase()} — ${d.requirementLabel} (${d.reasonCode}): Req ${d.requiredDisplay} vs Off ${d.offeredDisplay}`
          );
        if (d.consequence) {
          doc.fontSize(8).fillColor('#475569').text(`   Possible consequence: ${d.consequence}`);
        }
      }
    }

    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0B2545').text('4. Technical Clarifications');
    doc.moveDown(0.3);
    for (const q of queries) {
      doc
        .fontSize(9)
        .fillColor('#0F172A')
        .text(`• ${q.id} [${q.status}] (${q.vendor_name} · ${q.clause_tag}): ${q.prompt_text}`);
    }

    doc.addPage();

    doc.fontSize(12).fillColor('#0B2545').text('5. Active Engineering Rules');
    doc.moveDown(0.3);
    for (const r of rules) {
      doc
        .fontSize(9)
        .fillColor('#0F172A')
        .text(
          `• ${r.id} — ${r.name} [${r.enabled ? 'Enabled' : 'Disabled'} · ${r.clauseVerified ? r.clauseTag : 'Project assumption'}]: ${r.expression}`
        );
    }

    doc.moveDown(0.8);

    doc.fontSize(12).fillColor('#0B2545').text('6. Decision Trail (Append-Only History)');
    doc.moveDown(0.3);
    for (const a of audit) {
      doc
        .fontSize(8.5)
        .fillColor('#0F172A')
        .text(`${a.id} | ${a.timestamp} | ${a.actor} (${a.role}) | [${a.action}] ${a.field}: ${a.summary}`);
      doc
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(`   Before: ${a.before_value} -> After: ${a.after_value}${a.reason ? ` | Reason: ${a.reason}` : ''} | Source: ${a.source_ref}`);
    }

    doc.end();
  });
}
