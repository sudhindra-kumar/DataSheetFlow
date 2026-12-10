import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { SnapshotInfo } from '../../src/types/datasheet.ts';
import { appendAuditEntry } from './audit.ts';
import { evaluateProjectVendorsDb } from './scoring.ts';

export const SNAPSHOTS_DIR = path.resolve(process.cwd(), 'server', 'snapshots');

export interface ProjectSnapshotFile {
  snapshotId: string;
  projectId: string;
  createdAt: string;
  createdBy: string;
  fileHash: string;
  filename: string;
  projectMeta: {
    tag: string;
    title: string;
    clientName: string;
    equipmentType: string;
    revLabel: string;
  };
  documents: Array<Record<string, unknown>>;
  claims: Array<Record<string, unknown>>;
  rules: Array<Record<string, unknown>>;
  vendors: Array<Record<string, unknown>>;
  vendorOffers: Array<Record<string, unknown>>;
  evaluations: Array<Record<string, unknown>>;
  queries: Array<Record<string, unknown>>;
  clarificationDrafts?: Array<Record<string, unknown>>;
  weightsJson?: string | null;
  tcoSettingsJson?: string | null;
}

export function getSnapshotPath(projectId: string): string {
  const safe = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safe) {
    throw new Error('Invalid project ID for snapshot path.');
  }
  const resolved = path.resolve(SNAPSHOTS_DIR, `${safe}.json`);
  if (!resolved.startsWith(SNAPSHOTS_DIR + path.sep)) {
    throw new Error('Snapshot path escapes snapshots directory.');
  }
  return resolved;
}

export function getSnapshotInfo(projectId: string): SnapshotInfo {
  const filePath = getSnapshotPath(projectId);
  if (!fs.existsSync(filePath)) {
    return { exists: false, projectId };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ProjectSnapshotFile;
    return {
      exists: true,
      snapshotId: raw.snapshotId,
      projectId: raw.projectId,
      createdAt: raw.createdAt,
      createdBy: raw.createdBy,
      fileHash: raw.fileHash,
      filename: raw.filename,
      claimCount: raw.claims?.length ?? 0,
      vendorCount: raw.vendors?.length ?? 0,
    };
  } catch {
    return { exists: false, projectId };
  }
}

export function loadProjectSnapshot(projectId: string): ProjectSnapshotFile | null {
  const filePath = getSnapshotPath(projectId);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as ProjectSnapshotFile;
}

export function createProjectSnapshot(
  db: Database.Database,
  projectId: string,
  createdBy: string
): SnapshotInfo {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, unknown> | undefined;
  if (!project) {
    throw new Error(`Project "${projectId}" not found.`);
  }
  const claims = db.prepare('SELECT * FROM claims WHERE project_id = ? ORDER BY kind, id').all(projectId) as Array<Record<string, unknown>>;
  if (claims.length === 0) {
    throw new Error('Cannot create a snapshot before loading or uploading a Process Data Sheet.');
  }

  const documents = db.prepare('SELECT * FROM documents WHERE project_id = ? ORDER BY created_at ASC').all(projectId) as Array<Record<string, unknown>>;
  const rules = db.prepare('SELECT * FROM rules WHERE project_id = ? ORDER BY id ASC').all(projectId) as Array<Record<string, unknown>>;
  const vendors = db.prepare('SELECT * FROM vendors WHERE project_id = ? ORDER BY id ASC').all(projectId) as Array<Record<string, unknown>>;
  const vendorOffers = db.prepare('SELECT * FROM vendor_offers WHERE project_id = ? ORDER BY vendor_id ASC').all(projectId) as Array<Record<string, unknown>>;
  const evaluations = db.prepare('SELECT * FROM evaluations WHERE project_id = ? ORDER BY vendor_id, requirement_id').all(projectId) as Array<Record<string, unknown>>;
  const queries = db.prepare('SELECT * FROM queries WHERE project_id = ? ORDER BY id ASC').all(projectId) as Array<Record<string, unknown>>;
  const clarificationDrafts = db
    .prepare('SELECT * FROM clarification_drafts WHERE project_id = ? ORDER BY vendor_id ASC')
    .all(projectId) as Array<Record<string, unknown>>;

  const createdAt = new Date().toISOString();
  const payloadHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ claims, vendors, vendorOffers, documents: documents.map((d) => d.content_hash ?? d.filename) }))
    .digest('hex');

  const snapshot: ProjectSnapshotFile = {
    snapshotId: `SNAP-${projectId}-${Date.now()}`,
    projectId,
    createdAt,
    createdBy,
    fileHash: payloadHash,
    filename: `${projectId}.json`,
    projectMeta: {
      tag: String(project.tag ?? projectId),
      title: String(project.title ?? projectId),
      clientName: String(project.client_name ?? 'Clearwater Chemical Works'),
      equipmentType: String(project.equipment_type ?? 'pump'),
      revLabel: String(project.rev_label ?? 'Rev A'),
    },
    documents,
    claims,
    rules,
    vendors,
    vendorOffers,
    evaluations,
    queries,
    clarificationDrafts,
    weightsJson: project.weights_json ? String(project.weights_json) : null,
    tcoSettingsJson: project.tco_settings_json ? String(project.tco_settings_json) : null,
  };

  if (!fs.existsSync(SNAPSHOTS_DIR)) {
    fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });
  }
  fs.writeFileSync(getSnapshotPath(projectId), JSON.stringify(snapshot, null, 2), 'utf-8');

  appendAuditEntry(db, {
    projectId,
    actionKey: `snapshot:create:${projectId}:${payloadHash}`,
    actor: createdBy,
    role: 'Process Engineer',
    action: 'snapshot',
    field: 'Cached Snapshot',
    summary: `Created verified offline snapshot (${claims.length} claims, ${vendors.length} vendors)`,
    beforeValue: 'Live workspace',
    afterValue: `Snapshot ${payloadHash}`,
    reason: 'Saved human-verified reading for offline/cached demo mode',
    sourceRef: `server/snapshots/${projectId}.json`,
  });

  return getSnapshotInfo(projectId);
}

export function restoreSnapshotIntoDb(
  db: Database.Database,
  projectId: string,
  actor = 'Elena Vance'
): SnapshotInfo {
  const snapshot = loadProjectSnapshot(projectId);
  if (!snapshot) {
    throw new Error(
      `No cached snapshot found for ${projectId}. Load the live package, verify readings, and click "Create snapshot" first.`
    );
  }

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM claims WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM documents WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM vendors WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM vendor_offers WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM evaluations WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM queries WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM clarification_drafts WHERE project_id = ?').run(projectId);

    db.prepare(
      `UPDATE projects
       SET mds_approved = 0, approved_by = NULL, approved_role = NULL, approved_at = NULL,
           rev_label = ?, cached_mode = 1, cached_snapshot_date = ?, last_ripple_json = NULL,
           weights_json = COALESCE(?, weights_json),
           tco_settings_json = COALESCE(?, tco_settings_json)
       WHERE id = ?`
    ).run(
      snapshot.projectMeta.revLabel,
      snapshot.createdAt,
      snapshot.weightsJson ?? null,
      snapshot.tcoSettingsJson ?? null,
      projectId
    );

    const ALLOWED_TABLES = new Set([
      'documents',
      'claims',
      'rules',
      'vendors',
      'vendor_offers',
      'queries',
      'clarification_drafts',
    ]);
    const insertRow = (table: string, row: Record<string, unknown>) => {
      if (!ALLOWED_TABLES.has(table)) return;
      const cols = Object.keys(row).filter((c) => /^[a-z0-9_]+$/i.test(c));
      if (cols.length === 0) return;
      const placeholders = cols.map(() => '?').join(', ');
      db.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`).run(
        ...cols.map((c) => row[c] ?? null)
      );
    };

    for (const d of snapshot.documents) insertRow('documents', d);
    for (const c of snapshot.claims) insertRow('claims', c);
    for (const r of snapshot.rules) insertRow('rules', r);
    for (const v of snapshot.vendors) insertRow('vendors', v);
    for (const vo of snapshot.vendorOffers) insertRow('vendor_offers', vo);
    for (const q of snapshot.queries) insertRow('queries', q);
    for (const cd of snapshot.clarificationDrafts ?? []) insertRow('clarification_drafts', cd);
  });

  tx();
  evaluateProjectVendorsDb(db, projectId);

  appendAuditEntry(db, {
    projectId,
    actionKey: `snapshot:restore:${projectId}:${snapshot.fileHash}`,
    actor,
    role: 'Process Engineer',
    action: 'snapshot',
    field: 'Cached Snapshot',
    summary: `Loaded cached reading from snapshot (${snapshot.createdAt.slice(0, 10)})`,
    beforeValue: 'Live reading',
    afterValue: `Cached snapshot ${snapshot.fileHash}`,
    reason: 'Switched workspace to cached demo snapshot (zero external calls)',
    sourceRef: `server/snapshots/${projectId}.json`,
  });

  return getSnapshotInfo(projectId);
}
