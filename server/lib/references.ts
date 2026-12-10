import crypto from 'crypto';
import type Database from 'better-sqlite3';
import PDFDocument from './pdfkit.ts';
import {
  isLinkableUrl,
  type LinkCheckStatus,
  type ReferenceStatus,
} from '../../shared/referencesData.ts';
import { sanitizePlainText } from '../../shared/validation.ts';
import { appendAuditEntry } from './audit.ts';
import type {
  ClaimEvidenceDTO,
  LoadedDocumentTierDTO,
  ReferenceCheckDTO,
  ReferenceSourceDTO,
  ReferencesOverviewPayload,
  TestDocumentDTO,
} from '../../src/types/datasheet.ts';

export class ReferenceServiceError extends Error {
  httpStatus: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(httpStatus: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ReferenceServiceError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.details = details;
  }
}

interface RawReferenceRow {
  id: string;
  title: string;
  kind: string;
  publisher: string;
  url: string;
  no_link_note: string | null;
  supports: string;
  caution: string | null;
  vendor_claim: number;
  used_in_json: string;
  status: ReferenceStatus;
  version: number;
  last_checked_at: string | null;
  last_link_status: LinkCheckStatus | null;
  last_link_detail: string | null;
}

interface RawCheckRow {
  id: string;
  source_id: string;
  status: ReferenceStatus;
  reviewer_id: string;
  reviewer_name: string;
  role: string;
  checked_at: string;
  note: string | null;
  file_hash: string | null;
  file_name: string | null;
}

function mapCheckRow(r: RawCheckRow): ReferenceCheckDTO {
  return {
    id: r.id,
    sourceId: r.source_id,
    status: r.status,
    reviewerId: r.reviewer_id,
    reviewerName: r.reviewer_name,
    role: r.role,
    checkedAt: r.checked_at,
    note: r.note,
    fileHash: r.file_hash,
    fileName: r.file_name,
  };
}

function sortSourceId(a: string, b: string): number {
  const na = Number(a.replace(/^S/i, ''));
  const nb = Number(b.replace(/^S/i, ''));
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.localeCompare(b);
}

export function getReferencesOverview(db: Database.Database): ReferencesOverviewPayload {
  const rawSources = db.prepare('SELECT * FROM reference_sources').all() as RawReferenceRow[];
  rawSources.sort((a, b) => sortSourceId(a.id, b.id));

  const allChecks = (
    db
      .prepare('SELECT * FROM reference_checks ORDER BY checked_at DESC, rowid DESC')
      .all() as RawCheckRow[]
  ).map(mapCheckRow);

  const checksBySource = new Map<string, ReferenceCheckDTO[]>();
  for (const chk of allChecks) {
    const arr = checksBySource.get(chk.sourceId) ?? [];
    arr.push(chk);
    checksBySource.set(chk.sourceId, arr);
  }

  let verifiedCount = 0;
  const sources: ReferenceSourceDTO[] = rawSources.map((s) => {
    const history = checksBySource.get(s.id) ?? [];
    if (s.status === 'Verified') verifiedCount += 1;
    let usedIn: ReferenceSourceDTO['usedIn'] = [];
    try {
      usedIn = JSON.parse(s.used_in_json || '[]');
    } catch {
      usedIn = [];
    }
    return {
      id: s.id,
      title: s.title,
      kind: s.kind as ReferenceSourceDTO['kind'],
      publisher: s.publisher,
      url: s.url,
      noLinkNote: s.no_link_note,
      supports: s.supports,
      caution: s.caution,
      vendorClaim: Boolean(s.vendor_claim),
      usedIn,
      status: s.status,
      version: s.version ?? 1,
      lastCheckedAt: s.last_checked_at,
      lastLinkStatus: s.last_link_status,
      lastLinkDetail: s.last_link_detail,
      latestCheck: history[0] ?? null,
      history,
    };
  });

  const rawDocs = db
    .prepare('SELECT * FROM document_catalogue ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  const documentCatalogue: TestDocumentDTO[] = rawDocs.map((d) => ({
    id: String(d.id),
    title: String(d.title),
    sourceId: String(d.source_id),
    offers: String(d.offers),
    usedFor: String(d.used_for),
    tier: String(d.tier) as TestDocumentDTO['tier'],
    notes: String(d.notes),
    runCount: Number(d.run_count ?? 0),
    lastRunAt: d.last_run_at ? String(d.last_run_at) : null,
    lastRunDocId: d.last_run_doc_id ? String(d.last_run_doc_id) : null,
  }));

  const rawClaims = db
    .prepare('SELECT * FROM claims_evidence ORDER BY claim_id ASC')
    .all() as Array<Record<string, unknown>>;
  const claimsEvidence: ClaimEvidenceDTO[] = rawClaims.map((c) => ({
    claimId: String(c.claim_id),
    claimText: String(c.claim_text),
    strength: String(c.strength) as ClaimEvidenceDTO['strength'],
    whereUsed: String(c.where_used),
    sourceIds: JSON.parse(String(c.source_ids_json || '[]')) as string[],
    limits: String(c.limits),
  }));

  const loadedDocsRaw = db
    .prepare(
      'SELECT id, project_id, filename, doc_kind, data_tier, content_hash, uploaded_by, created_at, provenance FROM documents ORDER BY created_at DESC'
    )
    .all() as Array<Record<string, unknown>>;
  const loadedDocuments: LoadedDocumentTierDTO[] = loadedDocsRaw.map((d) => ({
    id: String(d.id),
    projectId: String(d.project_id),
    filename: String(d.filename),
    docKind: String(d.doc_kind),
    dataTier: d.data_tier ? (String(d.data_tier) as LoadedDocumentTierDTO['dataTier']) : null,
    contentHash: d.content_hash ? String(d.content_hash) : null,
    uploadedBy: String(d.uploaded_by),
    createdAt: String(d.created_at),
    provenance: String(d.provenance),
  }));

  return {
    sources,
    documentCatalogue,
    claimsEvidence,
    loadedDocuments,
    progress: {
      verifiedCount,
      totalCount: sources.length,
    },
  };
}

export function getReferenceById(db: Database.Database, sourceId: string): ReferenceSourceDTO | null {
  const overview = getReferencesOverview(db);
  return overview.sources.find((s) => s.id === sourceId) ?? null;
}

export function recordReferenceCheck(
  db: Database.Database,
  opts: {
    sourceId: string;
    status: ReferenceStatus;
    reviewerId: string;
    reviewerName: string;
    role: string;
    note?: string;
    expectedVersion?: number;
    fileBuffer?: Buffer;
    fileHash?: string;
    fileName?: string;
  }
): ReferenceSourceDTO {
  const existing = db
    .prepare('SELECT * FROM reference_sources WHERE id = ?')
    .get(opts.sourceId) as RawReferenceRow | undefined;

  if (!existing) {
    throw new ReferenceServiceError(404, 'SOURCE_NOT_FOUND', `Source "${opts.sourceId}" is not in the reference list.`);
  }

  if (opts.expectedVersion !== undefined && opts.expectedVersion !== existing.version) {
    throw new ReferenceServiceError(
      409,
      'VERSION_CONFLICT',
      `Source ${opts.sourceId} was updated by another reviewer. Refresh before saving.`,
      { currentVersion: existing.version }
    );
  }

  // HONESTY RULE: Sources without a retrieved link cannot be marked Verified
  if (opts.status === 'Verified' && !isLinkableUrl(existing.url)) {
    throw new ReferenceServiceError(
      400,
      'NO_LINK_CANNOT_VERIFY',
      `Source ${opts.sourceId} has no retrieved link ("No link retrieved"). Look up and supply the primary document before marking Verified.`
    );
  }

  const cleanNote = sanitizePlainText(opts.note ?? '');
  if (opts.status === 'Rejected' && cleanNote.length < 10) {
    throw new ReferenceServiceError(
      400,
      'REJECT_NOTE_TOO_SHORT',
      'Provide a note of at least 10 characters explaining why this source was rejected.'
    );
  }

  let fileHash: string | null = null;
  let cleanFileName: string | null = null;
  if (opts.fileBuffer && opts.fileBuffer.length > 0) {
    fileHash = crypto.createHash('sha256').update(opts.fileBuffer).digest('hex');
    cleanFileName = sanitizePlainText(opts.fileName || 'downloaded-copy').slice(0, 120);
  } else if (opts.fileHash && /^[a-f0-9]{64}$/i.test(opts.fileHash.trim())) {
    fileHash = opts.fileHash.trim().toLowerCase();
    cleanFileName = sanitizePlainText(opts.fileName || 'downloaded-copy').slice(0, 120);
  } else if (opts.fileName && opts.fileName.trim()) {
    cleanFileName = sanitizePlainText(opts.fileName).slice(0, 120);
  }

  const now = new Date().toISOString();
  const checkId = `chk-${crypto.randomUUID().slice(0, 10)}`;

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO reference_checks (id, source_id, status, reviewer_id, reviewer_name, role, checked_at, note, file_hash, file_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      checkId,
      opts.sourceId,
      opts.status,
      opts.reviewerId,
      opts.reviewerName,
      opts.role,
      now,
      cleanNote || null,
      fileHash,
      cleanFileName
    );

    db.prepare('UPDATE reference_sources SET status = ?, version = version + 1 WHERE id = ?').run(
      opts.status,
      opts.sourceId
    );

    appendAuditEntry(db, {
      projectId: 'proj-p101a',
      actor: opts.reviewerName,
      role: opts.role,
      category: 'reference',
      summary: `Marked reference ${opts.sourceId} as ${opts.status}${cleanFileName ? ` (attached ${cleanFileName})` : ''}`,
      beforeValue: existing.status,
      afterValue: cleanNote ? `${opts.status} — ${cleanNote}` : opts.status,
      sourceRef: `Reference ${opts.sourceId}`,
      timestamp: now,
    });
  });

  tx.immediate();

  const updated = getReferenceById(db, opts.sourceId);
  if (!updated) {
    throw new ReferenceServiceError(500, 'UPDATE_FAILED', 'Unable to reload updated source.');
  }
  return updated;
}

function isDisallowedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h === '169.254.169.254' ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

async function probeSeededUrl(rawUrl: string): Promise<{
  status: LinkCheckStatus;
  detail: string;
}> {
  if (!isLinkableUrl(rawUrl)) {
    return { status: 'Not found', detail: 'No link retrieved' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { status: 'Not found', detail: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:' || isDisallowedHostname(parsed.hostname)) {
    return { status: 'Blocked', detail: 'Disallowed target host or protocol' };
  }

  const runProbe = async (method: 'HEAD' | 'GET') => {
    const res = await fetch(parsed.toString(), {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'DataSheetFlow-LinkChecker/1.0 (+reference-audit)',
        Accept: 'text/html,application/pdf,*/*;q=0.8',
      },
    });
    return res;
  };

  try {
    let res = await runProbe('HEAD');
    if (res.status === 405 || res.status === 501 || res.status === 403 || res.status === 400) {
      try {
        res = await runProbe('GET');
      } catch (err) {
        if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
          return { status: 'Timeout', detail: 'Timed out after 5s — open manually in browser' };
        }
        return { status: 'Blocked', detail: 'Automated request blocked or unreachable — open manually' };
      }
    }

    // Drain body cleanly to avoid socket leaks
    try {
      await res.body?.cancel();
    } catch {
      // ignore
    }

    if (res.status === 404 || res.status === 410) {
      return { status: 'Not found', detail: `HTTP ${res.status}` };
    }
    if (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500) {
      return { status: 'Blocked', detail: `HTTP ${res.status} — automated request blocked or unavailable` };
    }
    if (res.redirected) {
      return { status: 'Redirected', detail: `HTTP ${res.status} (redirected)` };
    }
    if (res.ok) {
      return { status: 'OK', detail: `HTTP ${res.status}` };
    }
    return { status: 'Blocked', detail: `HTTP ${res.status}` };
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return { status: 'Timeout', detail: 'Timed out after 5s — could not verify automatically' };
    }
    return { status: 'Blocked', detail: 'Could not reach host automatically — open manually' };
  }
}

export async function checkAllReferenceLinks(
  db: Database.Database,
  actor: { name: string; role: string }
): Promise<{
  checkedCount: number;
  results: Array<{ id: string; status: LinkCheckStatus; detail: string; checkedAt: string }>;
}> {
  const rows = db
    .prepare('SELECT id, url FROM reference_sources')
    .all() as Array<{ id: string; url: string }>;
  rows.sort((a, b) => sortSourceId(a.id, b.id));

  const linkable = rows.filter((r) => isLinkableUrl(r.url));
  const results: Array<{ id: string; status: LinkCheckStatus; detail: string; checkedAt: string }> = [];

  // Concurrency limit = 4
  const CONCURRENCY = 4;
  let idx = 0;

  const worker = async () => {
    while (idx < linkable.length) {
      const current = linkable[idx++];
      if (!current) break;
      const probe = await probeSeededUrl(current.url);
      const now = new Date().toISOString();
      db.prepare(
        'UPDATE reference_sources SET last_checked_at = ?, last_link_status = ?, last_link_detail = ? WHERE id = ?'
      ).run(now, probe.status, probe.detail, current.id);
      results.push({ id: current.id, status: probe.status, detail: probe.detail, checkedAt: now });
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, linkable.length) }, () => worker()));

  appendAuditEntry(db, {
    projectId: 'proj-p101a',
    actor: actor.name,
    role: actor.role,
    category: 'reference',
    summary: `Checked ${results.length} external reference links (HEAD/GET, 5s timeout, does not auto-verify)`,
    beforeValue: 'Previous link check timestamps',
    afterValue: `${results.filter((r) => r.status === 'OK' || r.status === 'Redirected').length}/${results.length} responded OK/Redirected`,
    sourceRef: 'References Link Checker',
  });

  return { checkedCount: results.length, results };
}

export function markCatalogueDocumentRun(
  db: Database.Database,
  filename: string,
  uploadedDocId: string
): void {
  const lower = filename.toLowerCase();
  const matches: string[] = [];

  if (lower.includes('d-01') || lower.includes('b73')) matches.push('D-01');
  if (lower.includes('d-02') || lower.includes('500990551')) matches.push('D-02');
  if (lower.includes('d-03') || lower.includes('2731100015')) matches.push('D-03');
  if (lower.includes('d-04') || lower.includes('fp60317')) matches.push('D-04');
  if (lower.includes('d-05') || lower.includes('aad58b91')) matches.push('D-05');
  if (lower.includes('d-06') || lower.includes('horizontal centrifugal pump data sheet template')) matches.push('D-06');
  if (lower.includes('d-07') || lower.includes('eva-13-feb-24')) matches.push('D-07');
  if (lower.includes('d-08') || lower.includes('csp-06')) matches.push('D-08');
  if (lower.includes('d-09') || lower.includes('vacuum_furnace')) matches.push('D-09');
  if (lower.includes('d-10') || lower.includes('tudatalib') || lower.includes('17ce0b91')) matches.push('D-10');
  if (lower.includes('d-11') || lower.includes('about-pump-curves')) matches.push('D-11');
  if (lower.includes('d-12') || lower.includes('pumplcc')) matches.push('D-12');
  if (lower.includes('d-13') || lower.includes('1009464main1')) matches.push('D-13');
  if (lower.includes('d-14') || lower.includes('ml17313a844')) matches.push('D-14');

  if (matches.length === 0) return;

  const now = new Date().toISOString();
  const stmt = db.prepare(
    'UPDATE document_catalogue SET run_count = run_count + 1, last_run_at = ?, last_run_doc_id = ? WHERE id = ?'
  );
  for (const catId of matches) {
    stmt.run(now, uploadedDocId, catId);
  }
}

export function updateDocumentTier(
  db: Database.Database,
  docId: string,
  dataTier: 'A' | 'B' | 'C' | 'D',
  actorName: string,
  actorRole: string
): boolean {
  const existing = db
    .prepare('SELECT id, project_id, filename, data_tier FROM documents WHERE id = ?')
    .get(docId) as { id: string; project_id: string; filename: string; data_tier: string | null } | undefined;
  if (!existing) return false;

  db.prepare('UPDATE documents SET data_tier = ? WHERE id = ?').run(dataTier, docId);
  appendAuditEntry(db, {
    projectId: existing.project_id,
    actionKey: `tier:${docId}:${dataTier}`,
    actor: actorName,
    role: actorRole,
    action: 'reference',
    field: 'Document Data Tier',
    summary: `Assigned Data Tier ${dataTier} to ${existing.filename}`,
    beforeValue: existing.data_tier ?? 'Unassigned',
    afterValue: `Tier ${dataTier}`,
    reason: 'Document data provenance tier updated on References & Proof page',
    sourceRef: existing.filename,
  });
  return true;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export function exportReferencesCsv(db: Database.Database): string {
  const { sources } = getReferencesOverview(db);
  const headers = [
    'ID',
    'Title',
    'Kind',
    'Publisher',
    'URL',
    'Status',
    'VendorClaim',
    'Supports',
    'Caution',
    'UsedIn',
    'LinkLastChecked',
    'LinkResult',
    'Reviewer',
    'ReviewerRole',
    'CheckedAt',
    'Note',
    'UploadedCopySHA256',
  ];
  const lines = [headers.join(',')];
  for (const s of sources) {
    lines.push(
      [
        s.id,
        s.title,
        s.kind,
        s.publisher,
        s.url,
        s.status,
        s.vendorClaim ? 'Yes' : 'No',
        s.supports,
        s.caution ?? '',
        s.usedIn.map((u) => u.label).join('; '),
        s.lastCheckedAt ?? '',
        s.lastLinkStatus ?? '',
        s.latestCheck?.reviewerName ?? '',
        s.latestCheck?.role ?? '',
        s.latestCheck?.checkedAt ?? '',
        s.latestCheck?.note ?? '',
        s.latestCheck?.fileHash ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function exportReferencesMarkdown(db: Database.Database): string {
  const { sources, progress } = getReferencesOverview(db);
  const groups = new Map<string, ReferenceSourceDTO[]>();
  for (const s of sources) {
    const arr = groups.get(s.kind) ?? [];
    arr.push(s);
    groups.set(s.kind, arr);
  }

  const lines: string[] = [
    '# DataSheetFlow — References and Proof Catalogue',
    '',
    `Verified by team: **${progress.verifiedCount} of ${progress.totalCount}** sources.`,
    '',
    '> Honesty policy: Sources remain **Unverified** until a named team member opens the source and records verification.',
    '',
  ];

  for (const [kind, items] of groups.entries()) {
    lines.push(`## ${kind}`);
    lines.push('');
    for (const s of items) {
      const linkPart = isLinkableUrl(s.url) ? s.url : `No link retrieved (${s.noLinkNote || 'look up before citing'})`;
      const badges = [
        `Status: **${s.status}**`,
        s.vendorClaim ? 'Vendor claim (not independently verified)' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      lines.push(`- **${s.id}** — ${s.title} (${s.publisher})`);
      lines.push(`  - Link: ${linkPart}`);
      lines.push(`  - ${badges}`);
      lines.push(`  - Supports: ${s.supports}`);
      if (s.caution) lines.push(`  - Caution: ${s.caution}`);
      if (s.latestCheck) {
        lines.push(
          `  - Last check: ${s.latestCheck.reviewerName} (${s.latestCheck.role}) on ${s.latestCheck.checkedAt}${
            s.latestCheck.note ? ` — "${s.latestCheck.note}"` : ''
          }`
        );
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

export function exportReferencesBibtex(db: Database.Database): string {
  const { sources } = getReferencesOverview(db);
  const entries: string[] = [];

  for (const s of sources) {
    const bibType =
      s.kind === 'Peer-reviewed or preprint'
        ? 'article'
        : s.kind === 'Government report' || s.kind === 'Standard or reference'
          ? 'techreport'
          : 'misc';
    const urlField = isLinkableUrl(s.url)
      ? `  url          = {${s.url}},`
      : `  note         = {${s.noLinkNote || 'No link retrieved; look up before citing'}},`;
    const reviewerLine = s.latestCheck
      ? `${s.status} by ${s.latestCheck.reviewerName} (${s.latestCheck.role}) on ${s.latestCheck.checkedAt}`
      : s.status;

    entries.push(
      [
        `@${bibType}{datasheetflow_${s.id.toLowerCase()},`,
        `  title        = {${s.title.replace(/[{}]/g, '')}},`,
        `  institution  = {${s.publisher.replace(/[{}]/g, '')}},`,
        `  type         = {${s.kind}},`,
        urlField,
        `  annote       = {Status: ${reviewerLine}${s.vendorClaim ? '; Vendor claim, not independently verified' : ''}}`,
        `}`,
      ].join('\n')
    );
  }
  return entries.join('\n\n');
}

export async function generateReferencesCitationPdf(db: Database.Database): Promise<Buffer> {
  const { sources, progress } = getReferencesOverview(db);

  return await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(17).fillColor('#0B2545').text('DataSheetFlow — Citation & Source Verification Sheet');
    doc.moveDown(0.25);
    doc
      .fontSize(9.5)
      .fillColor('#475569')
      .text(
        `Team Verification Progress: ${progress.verifiedCount} of ${progress.totalCount} verified   |   Generated: ${new Date().toISOString()}`
      );
    doc
      .fontSize(8.5)
      .fillColor('#B45309')
      .text(
        'Honesty Notice: Status stays Unverified until a signed-in team member opens the source and records review.'
      );
    doc.moveDown(0.6);

    for (const s of sources) {
      if (doc.y > 725) {
        doc.addPage();
      }
      doc.fontSize(9.5).fillColor('#0B2545').text(`${s.id}  |  ${s.title}`, { continued: false });
      doc
        .fontSize(8)
        .fillColor('#334155')
        .text(
          `Type: ${s.kind}   ·   Publisher: ${s.publisher}   ·   Status: ${s.status}${
            s.vendorClaim ? '   ·   [Vendor claim, not independently verified]' : ''
          }`
        );
      doc
        .fontSize(8)
        .fillColor(isLinkableUrl(s.url) ? '#0F766E' : '#B45309')
        .text(
          isLinkableUrl(s.url)
            ? `URL: ${s.url}`
            : `URL: ${s.noLinkNote || 'No link retrieved, look up before citing'}`
        );
      doc
        .fontSize(8)
        .fillColor('#475569')
        .text(
          s.latestCheck
            ? `Reviewer: ${s.latestCheck.reviewerName} (${s.latestCheck.role})   ·   Date: ${s.latestCheck.checkedAt.slice(0, 10)}${
                s.latestCheck.note ? `   ·   Note: ${s.latestCheck.note}` : ''
              }`
            : 'Reviewer: None yet   ·   Date: —'
        );
      if (s.caution) {
        doc.fontSize(8).fillColor('#B45309').text(`Caution: ${s.caution}`);
      }
      doc.moveDown(0.45);
    }

    doc.end();
  });
}
