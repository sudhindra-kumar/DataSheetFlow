import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import {
  CLAIMS_EVIDENCE,
  REFERENCE_SOURCES,
  TEST_DOCUMENTS,
} from '../../shared/referencesData.ts';

const dbCache = new Map<string, Database.Database>();

function loadRulePackJson(filename: string): Array<Record<string, unknown>> {
  const packPath = path.resolve(process.cwd(), 'server', 'seed', 'rule_packs', filename);
  if (!fs.existsSync(packPath)) return [];
  return JSON.parse(fs.readFileSync(packPath, 'utf-8')) as Array<Record<string, unknown>>;
}

function tableHasColumn(db: Database.Database, table: string, col: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some((r) => r.name === col);
}

function initializeSchema(db: Database.Database): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      tag TEXT NOT NULL,
      title TEXT NOT NULL,
      client_name TEXT NOT NULL DEFAULT 'Clearwater Chemical Works',
      equipment_type TEXT NOT NULL DEFAULT 'pump',
      rev_label TEXT NOT NULL DEFAULT 'Rev A',
      mds_approved INTEGER NOT NULL DEFAULT 0,
      approved_by TEXT,
      approved_role TEXT,
      approved_at TEXT,
      weights_json TEXT,
      tco_settings_json TEXT,
      cached_mode INTEGER NOT NULL DEFAULT 0,
      cached_snapshot_date TEXT,
      last_ripple_json TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      stored_path TEXT,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      doc_kind TEXT NOT NULL DEFAULT 'pds',
      provenance TEXT NOT NULL DEFAULT 'Synthetic',
      data_tier TEXT,
      content_hash TEXT,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      label TEXT NOT NULL,
      section TEXT NOT NULL,
      kind TEXT NOT NULL,
      dimension TEXT NOT NULL,
      value TEXT,
      unit TEXT NOT NULL DEFAULT '',
      raw_text TEXT,
      normalized_value TEXT,
      normalized_unit TEXT NOT NULL DEFAULT '',
      converted INTEGER NOT NULL DEFAULT 0,
      converted_from TEXT,
      conversion_factor TEXT,
      display_decimals INTEGER DEFAULT 1,
      source_json TEXT NOT NULL DEFAULT '{}',
      readers_json TEXT NOT NULL DEFAULT '[]',
      agreement TEXT NOT NULL DEFAULT 'single_reader',
      confidence REAL NOT NULL DEFAULT 1.0,
      derived_by_json TEXT NOT NULL DEFAULT '[]',
      depends_on_json TEXT NOT NULL DEFAULT '[]',
      state TEXT NOT NULL DEFAULT 'draft',
      status TEXT NOT NULL DEFAULT 'compliant',
      mds_status TEXT NOT NULL DEFAULT 'draft',
      requires_engineer_input INTEGER NOT NULL DEFAULT 0,
      unit_missing INTEGER NOT NULL DEFAULT 0,
      warning TEXT,
      warning_confirmed INTEGER NOT NULL DEFAULT 0,
      is_not_applicable INTEGER NOT NULL DEFAULT 0,
      is_open_item INTEGER NOT NULL DEFAULT 0,
      open_item_approver TEXT,
      open_item_reason TEXT,
      empty_reason_code TEXT,
      empty_reason_text TEXT,
      candidates_json TEXT,
      consequence TEXT,
      conflict_type TEXT,
      conflict_options_json TEXT,
      selected_conflict_id TEXT,
      plain_explanation TEXT NOT NULL DEFAULT '',
      expert_explanation TEXT NOT NULL DEFAULT '',
      manual_override_reason TEXT,
      approved_by TEXT,
      approved_at TEXT,
      original_snapshot_json TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      history_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );

    CREATE TABLE IF NOT EXISTS claim_edges (
      project_id TEXT NOT NULL,
      from_claim_id TEXT NOT NULL,
      to_claim_id TEXT NOT NULL,
      rule_id TEXT NOT NULL,
      PRIMARY KEY (project_id, from_claim_id, to_claim_id, rule_id)
    );

    CREATE TABLE IF NOT EXISTS rules (
      project_id TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      expression TEXT NOT NULL,
      clause_tag TEXT NOT NULL,
      label_type TEXT NOT NULL DEFAULT 'assumption',
      label_note TEXT NOT NULL DEFAULT '',
      clause_verified INTEGER NOT NULL DEFAULT 0,
      clause_verified_by TEXT,
      enabled INTEGER NOT NULL DEFAULT 1,
      param_key TEXT,
      param_label TEXT,
      param_value REAL,
      param_unit TEXT,
      min_param REAL,
      max_param REAL,
      step_param REAL,
      target_claim_id TEXT NOT NULL,
      source_claim_ids_json TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (project_id, id)
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      base_price_usd REAL NOT NULL DEFAULT 0,
      price_is_synthetic INTEGER NOT NULL DEFAULT 1,
      delivery_weeks INTEGER NOT NULL DEFAULT 12,
      created_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );

    CREATE TABLE IF NOT EXISTS vendor_offers (
      id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      vendor_id TEXT NOT NULL,
      document_id TEXT,
      casing_material TEXT NOT NULL,
      casing_grade_raw TEXT NOT NULL,
      rated_head_m REAL NOT NULL,
      rated_flow_m3h REAL NOT NULL,
      efficiency_pct REAL,
      motor_rating_kw REAL NOT NULL,
      npsh_required_m REAL NOT NULL,
      bep_flow_m3h REAL NOT NULL,
      max_temp_c REAL,
      flange_class TEXT NOT NULL,
      seal_flush_scope TEXT NOT NULL,
      hydro_test_cert INTEGER NOT NULL DEFAULT 0,
      curve_points_json TEXT NOT NULL DEFAULT '[]',
      cover_letter_notes TEXT NOT NULL DEFAULT '',
      exceptions_json TEXT NOT NULL DEFAULT '[]',
      clarification_resolved INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (project_id, id)
    );

    CREATE TABLE IF NOT EXISTS evaluations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      vendor_id TEXT NOT NULL,
      requirement_id TEXT NOT NULL,
      requirement_label TEXT NOT NULL,
      status TEXT NOT NULL,
      required_display TEXT NOT NULL,
      offered_display TEXT NOT NULL,
      margin_display TEXT NOT NULL,
      reason_code TEXT NOT NULL,
      explanation TEXT NOT NULL,
      consequence TEXT,
      clause_tag TEXT NOT NULL,
      source_doc TEXT NOT NULL,
      source_quote TEXT NOT NULL,
      is_best_in_class INTEGER NOT NULL DEFAULT 0,
      min_compliance_action TEXT,
      remediation_cost_usd REAL NOT NULL DEFAULT 0,
      remediation_weeks INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS queries (
      id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      vendor_id TEXT NOT NULL,
      vendor_name TEXT NOT NULL,
      requirement_id TEXT NOT NULL,
      mds_tag TEXT NOT NULL,
      clause_tag TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      prompt_text TEXT NOT NULL,
      closing_condition TEXT NOT NULL,
      response_note TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (project_id, id)
    );

    CREATE TABLE IF NOT EXISTS materials_ontology (
      id TEXT PRIMARY KEY,
      canonical TEXT NOT NULL,
      aliases_json TEXT NOT NULL,
      grade_type TEXT NOT NULL,
      corrosion_rank INTEGER NOT NULL DEFAULT 0,
      standard TEXT NOT NULL,
      notes TEXT NOT NULL,
      is_seed_list INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id TEXT PRIMARY KEY,
      seq INTEGER NOT NULL,
      project_id TEXT NOT NULL,
      action_key TEXT UNIQUE,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      field TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      before_value TEXT NOT NULL DEFAULT '',
      after_value TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      source_ref TEXT NOT NULL DEFAULT '',
      rule_id TEXT
    );

    CREATE TABLE IF NOT EXISTS reference_sources (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      publisher TEXT NOT NULL,
      url TEXT NOT NULL,
      no_link_note TEXT,
      supports TEXT NOT NULL,
      caution TEXT,
      vendor_claim INTEGER NOT NULL DEFAULT 0,
      used_in_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Unverified',
      version INTEGER NOT NULL DEFAULT 1,
      last_checked_at TEXT,
      last_link_status TEXT,
      last_link_detail TEXT
    );

    CREATE TABLE IF NOT EXISTS reference_checks (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      status TEXT NOT NULL,
      reviewer_id TEXT NOT NULL,
      reviewer_name TEXT NOT NULL,
      role TEXT NOT NULL,
      checked_at TEXT NOT NULL,
      note TEXT,
      file_hash TEXT,
      file_name TEXT
    );

    CREATE TABLE IF NOT EXISTS document_catalogue (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      source_id TEXT NOT NULL,
      offers TEXT NOT NULL,
      used_for TEXT NOT NULL,
      tier TEXT NOT NULL,
      notes TEXT NOT NULL,
      run_count INTEGER NOT NULL DEFAULT 0,
      last_run_at TEXT,
      last_run_doc_id TEXT
    );

    CREATE TABLE IF NOT EXISTS claims_evidence (
      claim_id TEXT PRIMARY KEY,
      claim_text TEXT NOT NULL,
      strength TEXT NOT NULL,
      where_used TEXT NOT NULL,
      source_ids_json TEXT NOT NULL,
      limits TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS decision_memory (
      id TEXT PRIMARY KEY,
      client_name TEXT NOT NULL,
      pump_tag TEXT NOT NULL,
      project_id TEXT NOT NULL,
      field TEXT NOT NULL,
      field_label TEXT NOT NULL,
      conflict_type TEXT NOT NULL,
      choice_type TEXT NOT NULL,
      chosen_value TEXT NOT NULL,
      reason TEXT NOT NULL,
      engineer_name TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      do_not_suggest INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS scorecard_runs (
      run_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      run_date TEXT NOT NULL,
      key_author TEXT NOT NULL,
      data_tier TEXT NOT NULL,
      answered_fields INTEGER NOT NULL,
      correct_fields INTEGER NOT NULL,
      left_for_engineer INTEGER NOT NULL,
      silent_wrong_answers INTEGER NOT NULL,
      total_fields INTEGER NOT NULL,
      misses_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS clarification_drafts (
      project_id TEXT NOT NULL,
      vendor_id TEXT NOT NULL,
      custom_questions_json TEXT NOT NULL DEFAULT '{}',
      opening_text TEXT,
      closing_text TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (project_id, vendor_id)
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      key TEXT PRIMARY KEY,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Graceful migration for existing DB files created with legacy columns
  const projectMigrations: Array<[string, string]> = [
    ['client_name', `TEXT NOT NULL DEFAULT 'Clearwater Chemical Works'`],
    ['weights_json', 'TEXT'],
    ['tco_settings_json', 'TEXT'],
    ['cached_mode', 'INTEGER NOT NULL DEFAULT 0'],
    ['cached_snapshot_date', 'TEXT'],
    ['last_ripple_json', 'TEXT'],
  ];
  for (const [col, def] of projectMigrations) {
    if (!tableHasColumn(db, 'projects', col)) {
      db.exec(`ALTER TABLE projects ADD COLUMN ${col} ${def}`);
    }
  }
  if (tableHasColumn(db, 'audit_log', 'prev_hash') || !tableHasColumn(db, 'audit_log', 'action_key')) {
    // Migrate legacy hash-chained audit_log to clean append-only history table
    db.exec(`
      CREATE TABLE IF NOT EXISTS audit_log_v2 (
        id TEXT PRIMARY KEY,
        seq INTEGER NOT NULL,
        project_id TEXT NOT NULL,
        action_key TEXT UNIQUE,
        timestamp TEXT NOT NULL,
        actor TEXT NOT NULL,
        role TEXT NOT NULL,
        action TEXT NOT NULL,
        field TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL,
        before_value TEXT NOT NULL DEFAULT '',
        after_value TEXT NOT NULL DEFAULT '',
        reason TEXT NOT NULL DEFAULT '',
        source_ref TEXT NOT NULL DEFAULT '',
        rule_id TEXT
      );
      INSERT OR IGNORE INTO audit_log_v2 (id, seq, project_id, timestamp, actor, role, action, field, summary, before_value, after_value, reason, source_ref, rule_id)
      SELECT id, seq, project_id, timestamp, actor, role,
        CASE WHEN category IN ('approval','override','conflict','ingest','rule','ripple','vendor','reference','snapshot','system') THEN category ELSE 'override' END,
        source_ref, summary, before_value, after_value, '', source_ref, rule_id
      FROM audit_log;
      DROP TABLE audit_log;
      ALTER TABLE audit_log_v2 RENAME TO audit_log;
    `);
  }

  const claimMigrations: Array<[string, string]> = [
    ['raw_text', 'TEXT'],
    ['converted', 'INTEGER NOT NULL DEFAULT 0'],
    ['converted_from', 'TEXT'],
    ['conversion_factor', 'TEXT'],
    ['empty_reason_code', 'TEXT'],
    ['empty_reason_text', 'TEXT'],
    ['candidates_json', 'TEXT'],
    ['consequence', 'TEXT'],
    ['conflict_type', 'TEXT'],
    ['approved_by', 'TEXT'],
    ['approved_at', 'TEXT'],
    ['original_snapshot_json', 'TEXT'],
    ['version', 'INTEGER NOT NULL DEFAULT 1'],
    ['history_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['mds_status', `TEXT NOT NULL DEFAULT 'draft'`],
    ['requires_engineer_input', 'INTEGER NOT NULL DEFAULT 0'],
    ['unit_missing', 'INTEGER NOT NULL DEFAULT 0'],
    ['warning', 'TEXT'],
    ['warning_confirmed', 'INTEGER NOT NULL DEFAULT 0'],
    ['is_not_applicable', 'INTEGER NOT NULL DEFAULT 0'],
    ['is_open_item', 'INTEGER NOT NULL DEFAULT 0'],
    ['open_item_approver', 'TEXT'],
    ['open_item_reason', 'TEXT'],
  ];
  for (const [col, def] of claimMigrations) {
    if (!tableHasColumn(db, 'claims', col)) {
      db.exec(`ALTER TABLE claims ADD COLUMN ${col} ${def}`);
    }
  }
  if (!tableHasColumn(db, 'evaluations', 'consequence')) {
    db.exec(`ALTER TABLE evaluations ADD COLUMN consequence TEXT`);
  }
  if (!tableHasColumn(db, 'rules', 'clause_verified')) {
    db.exec(`ALTER TABLE rules ADD COLUMN clause_verified INTEGER NOT NULL DEFAULT 0`);
  }
  if (!tableHasColumn(db, 'rules', 'clause_verified_by')) {
    db.exec(`ALTER TABLE rules ADD COLUMN clause_verified_by TEXT`);
  }
  if (!tableHasColumn(db, 'vendors', 'price_is_synthetic')) {
    db.exec(`ALTER TABLE vendors ADD COLUMN price_is_synthetic INTEGER NOT NULL DEFAULT 1`);
  }
  if (!tableHasColumn(db, 'materials_ontology', 'corrosion_rank')) {
    db.exec(`ALTER TABLE materials_ontology ADD COLUMN corrosion_rank INTEGER NOT NULL DEFAULT 0`);
  }
  if (!tableHasColumn(db, 'materials_ontology', 'is_seed_list')) {
    db.exec(`ALTER TABLE materials_ontology ADD COLUMN is_seed_list INTEGER NOT NULL DEFAULT 1`);
  }

  seedCoreData(db);
}

function seedCoreData(db: Database.Database): void {
  const now = new Date().toISOString();

  // Single demo engineer user (Elena Vance, Process Engineer)
  db.prepare(
    `INSERT OR IGNORE INTO users (id, name, title, role, email) VALUES (?, ?, ?, ?, ?)`
  ).run('u-elena', 'Elena Vance', 'Process Engineer', 'Process Engineer', 'elena.vance@datasheetflow.demo');

  // Seed projects: P-101A & P-102 share the same client for Decision Memory, plus E-204 heat exchanger
  const insertProject = db.prepare(
    `INSERT OR IGNORE INTO projects (id, tag, title, client_name, equipment_type, rev_label, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insertProject.run(
    'proj-p101a',
    'P-101A',
    'Centrifugal Pump P-101A — Acidic Wastewater',
    'Clearwater Chemical Works',
    'pump',
    'Rev A',
    now
  );
  insertProject.run(
    'proj-p102',
    'P-102',
    'Centrifugal Pump P-102 — Acidic Neutralization Feed',
    'Clearwater Chemical Works',
    'pump',
    'Rev A',
    now
  );
  insertProject.run(
    'proj-e204',
    'E-204',
    'Shell & Tube Heat Exchanger E-204 — Acidic Brine',
    'Northshore Desalination Plant',
    'heat_exchanger',
    'Rev A',
    now
  );

  // Seed rules per project
  const pumpRules = loadRulePackJson('pump.json');
  const hxRules = loadRulePackJson('heat_exchanger.json');
  const insertRule = db.prepare(
    `INSERT OR IGNORE INTO rules (
      project_id, id, name, description, expression, clause_tag, label_type, label_note,
      clause_verified, enabled, param_key, param_label, param_value, param_unit,
      min_param, max_param, step_param, target_claim_id, source_claim_ids_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const pid of ['proj-p101a', 'proj-p102']) {
    for (const r of pumpRules) {
      insertRule.run(
        pid,
        String(r.id),
        String(r.name),
        String(r.description),
        String(r.expression),
        String(r.clauseTag),
        String(r.labelType ?? 'assumption'),
        String(r.labelNote ?? ''),
        r.enabled === false ? 0 : 1,
        r.paramKey ? String(r.paramKey) : null,
        r.paramLabel ? String(r.paramLabel) : null,
        typeof r.paramValue === 'number' ? r.paramValue : null,
        r.paramUnit ? String(r.paramUnit) : null,
        typeof r.minParam === 'number' ? r.minParam : null,
        typeof r.maxParam === 'number' ? r.maxParam : null,
        typeof r.stepParam === 'number' ? r.stepParam : null,
        String(r.targetClaimId),
        JSON.stringify(r.sourceClaimIds ?? [])
      );
    }
  }

  for (const r of hxRules) {
    insertRule.run(
      'proj-e204',
      String(r.id),
      String(r.name),
      String(r.description),
      String(r.expression),
      String(r.clauseTag),
      String(r.labelType ?? 'assumption'),
      String(r.labelNote ?? ''),
      r.enabled === false ? 0 : 1,
      r.paramKey ? String(r.paramKey) : null,
      r.paramLabel ? String(r.paramLabel) : null,
      typeof r.paramValue === 'number' ? r.paramValue : null,
      r.paramUnit ? String(r.paramUnit) : null,
      typeof r.minParam === 'number' ? r.minParam : null,
      typeof r.maxParam === 'number' ? r.maxParam : null,
      typeof r.stepParam === 'number' ? r.stepParam : null,
      String(r.targetClaimId),
      JSON.stringify(r.sourceClaimIds ?? [])
    );
  }

  // Seed reduced materials ontology (Step 0.7: seed list, NOT a standard)
  db.exec(`DELETE FROM materials_ontology`);
  const insertMat = db.prepare(
    `INSERT INTO materials_ontology (id, canonical, aliases_json, grade_type, corrosion_rank, standard, notes, is_seed_list)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertMat.run(
    'mat-316l',
    '316L',
    JSON.stringify(['316l', 'aisi 316l', 'ss 316l', '316l ss', 'uns s31603', '1.4404']),
    'wrought',
    3,
    'Seed list — not a standard (Wrought 316L)',
    'Wrought low-carbon molybdenum-bearing stainless steel. Higher corrosion resistance than 304L and 304.'
  );
  insertMat.run(
    'mat-cf3m',
    'CF3M',
    JSON.stringify(['cf3m', 'astm a351 cf3m', 'a743 cf3m', 'cf-3m', 'cf3m (cast 316l)']),
    'cast',
    3,
    'Seed list — not a standard (Cast CF3M)',
    'Cast counterpart to wrought 316L; equivalent with conditions: certificate required.'
  );
  insertMat.run(
    'mat-304l',
    '304L',
    JSON.stringify(['304l', 'aisi 304l', 'ss 304l', '304l ss', 'uns s30403']),
    'wrought',
    2,
    'Seed list — not a standard (Wrought 304L)',
    'Low-carbon 304 stainless steel (no molybdenum). Lower corrosion resistance than 316L.'
  );
  insertMat.run(
    'mat-304',
    '304',
    JSON.stringify(['304', '304 ss', 'aisi 304', 'ss 304', 'type 304', 'cf8']),
    'wrought',
    1,
    'Seed list — not a standard (Wrought 304)',
    'Standard 304 stainless steel (0% Mo, higher carbon than 304L). Rejected for 304L or better and 316L.'
  );

  // Seed References & Proof tables (34 sources, 14 test docs, 9 claims evidence)
  const insertRef = db.prepare(
    `INSERT OR IGNORE INTO reference_sources
     (id, title, kind, publisher, url, no_link_note, supports, caution, vendor_claim, used_in_json, status, version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unverified', 1)`
  );
  for (const s of REFERENCE_SOURCES) {
    insertRef.run(
      s.id,
      s.title,
      s.kind,
      s.publisher,
      s.url,
      s.noLinkNote ?? null,
      s.supports,
      s.caution ?? null,
      s.vendorClaim ? 1 : 0,
      JSON.stringify(s.usedIn)
    );
  }

  const insertDocCat = db.prepare(
    `INSERT OR IGNORE INTO document_catalogue (id, title, source_id, offers, used_for, tier, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  for (const d of TEST_DOCUMENTS) {
    insertDocCat.run(d.id, d.title, d.sourceId, d.offers, d.usedFor, d.tier, d.notes);
  }

  const insertClaimEv = db.prepare(
    `INSERT OR IGNORE INTO claims_evidence (claim_id, claim_text, strength, where_used, source_ids_json, limits)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const ce of CLAIMS_EVIDENCE) {
    insertClaimEv.run(
      ce.claimId,
      ce.claimText,
      ce.strength,
      ce.whereUsed,
      JSON.stringify(ce.sourceIds),
      ce.limits
    );
  }
}

export function getDb(customPath?: string): Database.Database {
  const dbPath =
    customPath ??
    process.env.SQLITE_PATH ??
    path.resolve(process.cwd(), 'data', 'datasheetflow.db');

  if (dbPath === ':memory:') {
    const mem = new Database(':memory:');
    initializeSchema(mem);
    return mem;
  }

  const cached = dbCache.get(dbPath);
  if (cached && cached.open) return cached;

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  initializeSchema(db);
  dbCache.set(dbPath, db);
  return db;
}

export function closeAllDbs(): void {
  for (const db of dbCache.values()) {
    try {
      if (db.open) db.close();
    } catch {
      // ignore
    }
  }
  dbCache.clear();
}
