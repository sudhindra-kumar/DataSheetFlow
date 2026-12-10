import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';

// Isolate E2E DB in temp dir before importing server
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsf-e2e-'));
const dbPath = path.join(tmpDir, 'e2e.db');
process.env.SQLITE_PATH = dbPath;
process.env.NODE_ENV = 'test';
process.env.PORT = '0';

async function startTestServer(
  createAppServer: (opts?: { dbPath?: string }) => Promise<import('express').Express>
) {
  const app = await createAppServer({ dbPath });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 3199;
  const baseUrl = `http://127.0.0.1:${port}`;
  const api = async (urlPath: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set('X-Requested-With', 'DataSheetFlow');
    return fetch(`${baseUrl}${urlPath}`, { ...init, headers });
  };
  return { server, baseUrl, api };
}

async function runE2E() {
  const { createAppServer } = await import('../server.ts');
  const { closeAllDbs } = await import('../server/db/schema.ts');

  const results: Array<{ name: string; pass: boolean; detail: string }> = [];
  const record = (name: string, cond: boolean, detail: string) => {
    results.push({ name, pass: cond, detail });
    if (!cond) {
      console.error(`FAIL: ${name} -> ${detail}`);
    } else {
      console.log(`PASS: ${name} -> ${detail}`);
    }
  };

  let instance = await startTestServer(createAppServer);
  let { api } = instance;

  try {
    // 1. Health check (5 components only)
    const hRes = await api('/health');
    const hJson = (await hRes.json()) as {
      ok: boolean;
      components: {
        server: { ok: boolean };
        database: { ok: boolean };
        documentReader: { ok: boolean };
        aiReader: { enabled: boolean };
        cachedMode: { enabled: boolean };
      };
    };
    record(
      'Health endpoint (5 components)',
      hRes.status === 200 &&
        hJson.ok &&
        hJson.components.server.ok &&
        hJson.components.database.ok &&
        hJson.components.documentReader.ok,
      `status=${hRes.status}`
    );

    // 2. Idempotent demo seeding (loading twice creates zero duplicates)
    const demoRes1 = await api('/api/projects/proj-p101a/load-demo', { method: 'POST' });
    const demo1 = (await demoRes1.json()) as {
      claims: Array<{ id: string; normalizedValue: string | number | null }>;
      documents: unknown[];
      vendors: unknown[];
      queries: unknown[];
      auditTrail: unknown[];
    };
    const demoRes2 = await api('/api/projects/proj-p101a/load-demo', { method: 'POST' });
    const demo2 = (await demoRes2.json()) as typeof demo1;
    const flow = demo2.claims?.find((c) => c.id === 'pds-flow');
    record(
      'Idempotent demo seeding (zero duplicates on 2x load)',
      demoRes1.status === 200 &&
        demoRes2.status === 200 &&
        Math.abs(Number(flow?.normalizedValue) - 113.56) < 0.5 &&
        demo1.claims.length === demo2.claims.length &&
        demo1.documents.length === demo2.documents.length &&
        demo1.vendors.length === demo2.vendors.length &&
        demo1.queries.length === demo2.queries.length &&
        demo1.auditTrail.length === demo2.auditTrail.length,
      `claims=${demo2.claims.length}, docs=${demo2.documents.length}, vendors=${demo2.vendors.length}, audit=${demo2.auditTrail.length}`
    );

    // 3. Resolve P-101A blockers step by step and assert exact readiness progression
    const initReadiness = (demo2 as unknown as {
      approvalReadiness: { readiness: number; resolved: number; required: number; blockers: unknown[] };
    }).approvalReadiness;
    record(
      'Initial readiness gate before resolution (75%, 12/16, 4 blockers)',
      initReadiness.readiness === 75 &&
        initReadiness.resolved === 12 &&
        initReadiness.required === 16 &&
        initReadiness.blockers.length === 4,
      `readiness=${initReadiness.readiness}%, ${initReadiness.resolved}/${initReadiness.required}, blockers=${initReadiness.blockers.length}`
    );

    const tempClaim = demo2.claims?.find((c) => c.id === 'pds-temp') as
      | { conflictOptions?: Array<{ id: string; choiceType?: string }>; version?: number }
      | undefined;
    const footnoteOptId =
      tempClaim?.conflictOptions?.find((o) => o.choiceType === 'footnote_value')?.id ?? 'opt-footnote';

    const confRes = await api('/api/projects/proj-p101a/claims/pds-temp/resolve-conflict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        optionId: footnoteOptId,
        reasonCategory: 'Source checked',
        reason: 'Footnote gives the upset condition, so it governs',
        expectedVersion: tempClaim?.version ?? 1,
        clickId: crypto.randomUUID(),
      }),
    });
    const confJson = (await confRes.json()) as {
      approvalSummary: { readiness: number; resolved: number; blockers: unknown[] };
    };
    record(
      'Resolve P-101A temperature conflict raises readiness (75% -> 87%) and drops blockers (4 -> 2)',
      confRes.status === 200 &&
        confJson.approvalSummary.readiness === 87 &&
        confJson.approvalSummary.resolved === 14 &&
        confJson.approvalSummary.blockers.length === 2,
      `status=${confRes.status}, readiness=${confJson.approvalSummary.readiness}%, blockers=${confJson.approvalSummary.blockers.length}`
    );

    const viscRes = await api('/api/projects/proj-p101a/claims/pds-viscosity/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chosenValue: '1.8',
        unit: 'cP',
        reasonCategory: 'Source checked',
        reason: 'Confirmed viscosity value with process laboratory analysis',
        clickId: crypto.randomUUID(),
      }),
    });
    const viscJson = (await viscRes.json()) as {
      approvalSummary: { readiness: number; resolved: number; blockers: unknown[] };
    };
    record(
      'Resolve viscosity ambiguity raises readiness (87% -> 93%) and drops blockers (2 -> 1)',
      viscRes.status === 200 &&
        viscJson.approvalSummary.readiness === 93 &&
        viscJson.approvalSummary.blockers.length === 1,
      `readiness=${viscJson.approvalSummary.readiness}%, blockers=${viscJson.approvalSummary.blockers.length}`
    );

    const flushRes = await api('/api/projects/proj-p101a/claims/pds-seal-flush/seal-flush', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        flushPlan: 'API Plan 53A',
        reasonCategory: 'Standard requires',
        reason: 'Pressurized barrier fluid required for acidic service',
        clickId: crypto.randomUUID(),
      }),
    });
    const flushJson = (await flushRes.json()) as {
      approvalSummary: { readiness: number; blockers: unknown[]; canApprove: boolean };
    };
    record(
      'Fill seal flush reaches 100% readiness with 0 blockers and enables Approve',
      flushRes.status === 200 &&
        flushJson.approvalSummary.readiness === 100 &&
        flushJson.approvalSummary.blockers.length === 0 &&
        flushJson.approvalSummary.canApprove === true,
      `readiness=${flushJson.approvalSummary.readiness}%, canApprove=${flushJson.approvalSummary.canApprove}`
    );

    // 4. Double-click Approve MDS creates only ONE approval entry & unlocks Evaluate
    const approveClickId = crypto.randomUUID();
    const appRes1 = await api('/api/projects/proj-p101a/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clickId: approveClickId }),
    });
    const appJson1 = (await appRes1.json()) as {
      approval: { approved: boolean; approvedBy: string };
      auditTrail: Array<{ action: string }>;
    };
    const appRes2 = await api('/api/projects/proj-p101a/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clickId: approveClickId }),
    });
    const appJson2 = (await appRes2.json()) as {
      approval: { approved: boolean };
      auditTrail: Array<{ action: string; field?: string }>;
      idempotentReplay?: boolean;
    };
    const approvalAuditCount = appJson2.auditTrail.filter(
      (a) => a.action === 'approval' && a.field === 'MDS Baseline'
    ).length;
    record(
      'Double-click Approve MDS records exactly 1 approval entry',
      appRes1.status === 200 &&
        appRes2.status === 200 &&
        appJson1.approval.approved === true &&
        appJson2.idempotentReplay === true &&
        approvalAuditCount === 1,
      `approvalsInAudit=${approvalAuditCount}, approvedBy=${appJson1.approval.approvedBy}`
    );

    // 4b. Editing a resolved value AFTER approval clears approval, marks downstream stale, and drops readiness
    const postEditRes = await api('/api/projects/proj-p101a/claims/pds-flow', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        value: '520',
        unit: 'GPM',
        reasonCategory: 'Client confirmed',
        reason: 'Client increased normal flow rate after initial MDS sign-off',
        clickId: crypto.randomUUID(),
      }),
    });
    const postEditJson = (await postEditRes.json()) as {
      approval: { approved: boolean };
      approvalSummary: { readiness: number; blockers: Array<{ code: string }> };
      rippleReport: { staleClaimIds: string[] } | null;
    };
    const hasStaleAfterPostEdit =
      postEditRes.status === 200 &&
      postEditJson.approval.approved === false &&
      postEditJson.approvalSummary.readiness < 100 &&
      (postEditJson.rippleReport?.staleClaimIds.length ?? 0) > 0;
    record(
      'Post-approval edit marks downstream items Stale, clears approval, and drops readiness',
      hasStaleAfterPostEdit,
      `approved=${postEditJson.approval.approved}, readiness=${postEditJson.approvalSummary.readiness}%, staleCount=${postEditJson.rippleReport?.staleClaimIds.length}`
    );

    // Re-evaluate stale items & re-approve so subsequent vendor scoring & export steps run cleanly
    const rerunRes = await api('/api/projects/proj-p101a/rerun-stale', { method: 'POST' });
    const rerunJson = (await rerunRes.json()) as {
      approvalReadiness: { readiness: number; canApprove: boolean };
    };
    const reApproveRes = await api('/api/projects/proj-p101a/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clickId: crypto.randomUUID() }),
    });
    record(
      'Re-run stale items restores 100% readiness and allows re-approval',
      rerunRes.status === 200 &&
        rerunJson.approvalReadiness.readiness === 100 &&
        reApproveRes.status === 200,
      `readiness=${rerunJson.approvalReadiness.readiness}%, reApproveStatus=${reApproveRes.status}`
    );

    const customWeights = {
      materialCompliance: 50,
      hydraulicPerformance: 25,
      testingCertification: 15,
      deliverySchedule: 10,
    };
    const customTco = {
      operatingHoursPerYear: 7500,
      assetLifeYears: 12,
      tariffPerKwh: 0.14,
      currency: 'EUR' as const,
    };
    const scoreRes = await api('/api/projects/proj-p101a/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weights: customWeights, tcoSettings: customTco }),
    });
    const scoreJson = (await scoreRes.json()) as {
      scores: Array<{ vendorId: string; energyCost10Yr: number | null; total10Yr: number | null }>;
    };
    record(
      'Score vendors with custom weights & 10-year TCO',
      scoreRes.status === 200 && scoreJson.scores.length === 3 && scoreJson.scores[0].total10Yr !== null,
      `vendors=${scoreJson.scores.length}`
    );

    // 5. Persist vendor clarification email draft & engineer sign-off
    const draftRes = await api('/api/projects/proj-p101a/clarification-drafts/vendor-c', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        openingText: 'Dear Vendor C Team — persisted opening check.',
        closingText: 'Regards, Elena Vance (persisted).',
        customQuestions: { 'vendor-c:temp': 'Please send signed 140 C temperature datasheet.' },
        reviewed: true,
      }),
    });
    const draftJson = (await draftRes.json()) as {
      clarificationDrafts?: Record<
        string,
        { openingText: string | null; reviewedBy: string | null; reviewedAt: string | null }
      >;
    };
    record(
      'Persist clarification email draft & sign-off',
      draftRes.status === 200 &&
        draftJson.clarificationDrafts?.['vendor-c']?.openingText ===
          'Dear Vendor C Team — persisted opening check.' &&
        draftJson.clarificationDrafts?.['vendor-c']?.reviewedBy === 'Elena Vance' &&
        Boolean(draftJson.clarificationDrafts?.['vendor-c']?.reviewedAt),
      `reviewedBy=${draftJson.clarificationDrafts?.['vendor-c']?.reviewedBy}`
    );

    // 6. Export PDF, CSV, Markdown TBE packs (while approved)
    const [pdfRes, csvRes, mdRes] = await Promise.all([
      api('/api/projects/proj-p101a/export?format=pdf'),
      api('/api/projects/proj-p101a/export?format=csv'),
      api('/api/projects/proj-p101a/export?format=md'),
    ]);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    const csvText = await csvRes.text();
    const mdText = await mdRes.text();
    record(
      'Export TBE packs (PDF, CSV, Markdown)',
      pdfRes.status === 200 &&
        pdfBuf.subarray(0, 5).toString('latin1') === '%PDF-' &&
        csvRes.status === 200 &&
        csvText.includes('Vendor') &&
        mdRes.status === 200 &&
        mdText.includes('#'),
      `pdf=${pdfBuf.length}B, csv=${csvText.length}B, md=${mdText.length}B`
    );

    // 7. Load P-102 (same client), verify Decision Memory suggests 105 °C, and create + restore snapshot
    const p102Res = await api('/api/projects/proj-p102/load-demo', { method: 'POST' });
    const p102Json = (await p102Res.json()) as {
      decisionSuggestions?: Record<string, { resolvedValueDisplay?: string }>;
    };
    record(
      'Decision Memory suggests P-102 own 105 °C candidate',
      p102Res.status === 200 && p102Json.decisionSuggestions?.['pds-temp']?.resolvedValueDisplay === '105 °C',
      `suggested=${p102Json.decisionSuggestions?.['pds-temp']?.resolvedValueDisplay}`
    );

    const snapCreateRes = await api('/api/projects/proj-p102/snapshot', { method: 'POST' });
    const snapRestoreRes = await api('/api/projects/proj-p102/snapshot/restore', { method: 'POST' });
    const snapRestoreJson = (await snapRestoreRes.json()) as { cachedMode?: boolean };
    record(
      'Snapshot create & restore enables cachedMode',
      snapCreateRes.status === 200 && snapRestoreRes.status === 200 && snapRestoreJson.cachedMode === true,
      `cachedMode=${snapRestoreJson.cachedMode}`
    );

    // 8. Apply Rev B on P-101A so rippleReport persists across restart
    const revBRes = await api('/api/projects/proj-p101a/rev-b', { method: 'POST' });
    const revBJson = (await revBRes.json()) as {
      project?: { revLabel?: string };
      rippleReport?: { staleClaimIds?: string[] } | null;
    };
    record(
      'Apply Rev B and generate ripple report',
      revBRes.status === 200 &&
        revBJson.project?.revLabel === 'Rev B' &&
        (revBJson.rippleReport?.staleClaimIds?.length ?? 0) > 0,
      `rev=${revBJson.project?.revLabel}, stale=${revBJson.rippleReport?.staleClaimIds?.length}`
    );

    // 9. References export formats (CSV, MD, BibTeX, PDF) & reference check with fileHash + expectedVersion
    const [refCsvRes, refMdRes, refBibRes, refPdfRes] = await Promise.all([
      api('/api/references/export?format=csv'),
      api('/api/references/export?format=md'),
      api('/api/references/export?format=bib'),
      api('/api/references/export?format=pdf'),
    ]);
    const refCsv = await refCsvRes.text();
    const refMd = await refMdRes.text();
    const refBib = await refBibRes.text();
    const refPdfBuf = Buffer.from(await refPdfRes.arrayBuffer());
    record(
      'References export supports CSV, Markdown, BibTeX, and PDF',
      refCsvRes.status === 200 &&
        refCsv.startsWith('ID,Title,Kind') &&
        refMdRes.status === 200 &&
        refMd.includes('# DataSheetFlow') &&
        refBibRes.status === 200 &&
        refBib.includes('@') &&
        refPdfRes.status === 200 &&
        refPdfBuf.subarray(0, 5).toString('latin1') === '%PDF-',
      `csv=${refCsv.length}B, md=${refMd.length}B, bib=${refBib.length}B, pdf=${refPdfBuf.length}B`
    );

    const fakeHash = crypto.createHash('sha256').update('verified-copy-evidence').digest('hex');
    const refCheckRes = await api('/api/references/S1/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'Opened',
        note: 'Reviewed S1 primary source in E2E test.',
        expectedVersion: 1,
        fileName: 's1-copy.pdf',
        fileHash: fakeHash,
      }),
    });
    const refCheckJson = (await refCheckRes.json()) as {
      sources: Array<{ id: string; version: number; latestCheck?: { fileHash: string | null; fileName: string | null } }>;
    };
    const s1After = refCheckJson.sources?.find((s) => s.id === 'S1');
    const staleVersionRes = await api('/api/references/S1/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'Opened',
        note: 'Stale version write must return 409',
        expectedVersion: 1,
      }),
    });
    record(
      'Reference check persists fileHash and enforces expectedVersion (409)',
      refCheckRes.status === 200 &&
        s1After?.latestCheck?.fileHash === fakeHash &&
        s1After?.latestCheck?.fileName === 's1-copy.pdf' &&
        staleVersionRes.status === 409,
      `hashMatch=${s1After?.latestCheck?.fileHash === fakeHash}, staleStatus=${staleVersionRes.status}`
    );

    // 10. REAL SERVER RESTART PERSISTENCE VERIFICATION
    instance.server.closeAllConnections?.();
    await new Promise<void>((resolve) => instance.server.close(() => resolve()));
    closeAllDbs();

    instance = await startTestServer(createAppServer);
    api = instance.api;

    const afterStateRes = await api('/api/projects/proj-p101a/state');
    const afterState = (await afterStateRes.json()) as {
      project: { revLabel: string };
      claims: unknown[];
      documents: unknown[];
      vendors: unknown[];
      weights: typeof customWeights;
      tcoSettings: typeof customTco;
      clarificationDrafts: Record<
        string,
        {
          openingText: string | null;
          closingText: string | null;
          customQuestions: Record<string, string>;
          reviewedBy: string | null;
          reviewedAt: string | null;
        }
      >;
      rippleReport: { staleClaimIds: string[] } | null;
      auditTrail: unknown[];
    };
    const afterHealthRes = await api('/health');
    const afterHealth = (await afterHealthRes.json()) as {
      components: { cachedMode: { enabled: boolean } };
    };
    const afterSnapRes = await api('/api/projects/proj-p102/snapshot');
    const afterSnap = (await afterSnapRes.json()) as { cachedMode: boolean };
    const afterMemRes = await api('/api/decision-memory');
    const afterMem = (await afterMemRes.json()) as { memories: unknown[] };

    const persistedOk =
      afterStateRes.status === 200 &&
      afterState.claims.length > 0 &&
      afterState.documents.length > 0 &&
      afterState.vendors.length === 3 &&
      afterState.auditTrail.length > 0 &&
      afterState.weights.materialCompliance === 50 &&
      afterState.tcoSettings.currency === 'EUR' &&
      afterState.tcoSettings.assetLifeYears === 12 &&
      afterState.clarificationDrafts['vendor-c']?.openingText ===
        'Dear Vendor C Team — persisted opening check.' &&
      afterState.clarificationDrafts['vendor-c']?.reviewedBy === 'Elena Vance' &&
      Boolean(afterState.clarificationDrafts['vendor-c']?.reviewedAt) &&
      afterState.project.revLabel === 'Rev B' &&
      (afterState.rippleReport?.staleClaimIds?.length ?? 0) > 0 &&
      afterSnap.cachedMode === true &&
      afterHealth.components.cachedMode.enabled === true &&
      afterMem.memories.length > 0;

    record(
      'Server restart preserves all SQLite state (weights, TCO, drafts, sign-offs, ripple, cachedMode, memory, audit)',
      persistedOk,
      `weights=${afterState.weights.materialCompliance}, tco=${afterState.tcoSettings.currency}/${afterState.tcoSettings.assetLifeYears}y, draftReviewed=${afterState.clarificationDrafts['vendor-c']?.reviewedBy}, rev=${afterState.project.revLabel}, cached=${afterSnap.cachedMode}, memories=${afterMem.memories.length}`
    );

    // 11. Reset demo project restores clean Rev A baseline idempotently
    const resetRes1 = await api('/api/projects/proj-p101a/reset-demo', { method: 'POST' });
    const reset1 = (await resetRes1.json()) as {
      project: { revLabel: string; mdsApproved: boolean };
      claims: unknown[];
      weights: { materialCompliance: number };
      clarificationDrafts: Record<string, unknown>;
      rippleReport: unknown;
      auditTrail: unknown[];
    };
    const resetRes2 = await api('/api/projects/proj-p101a/reset-demo', { method: 'POST' });
    const reset2 = (await resetRes2.json()) as typeof reset1;
    record(
      'Reset demo project restores clean baseline idempotently',
      resetRes1.status === 200 &&
        resetRes2.status === 200 &&
        reset2.project.revLabel === 'Rev A' &&
        reset2.project.mdsApproved === false &&
        reset2.weights.materialCompliance === 35 &&
        Object.keys(reset2.clarificationDrafts).length === 0 &&
        reset2.rippleReport === null &&
        reset1.claims.length === reset2.claims.length &&
        reset1.auditTrail.length === reset2.auditTrail.length,
      `rev=${reset2.project.revLabel}, weights=${reset2.weights.materialCompliance}, drafts=${Object.keys(reset2.clarificationDrafts).length}`
    );

    // 12. Blind-Test Scorecard & Plant a Trap
    const scRes = await api('/api/projects/proj-p101a/scorecard/run', { method: 'POST' });
    const scJson = (await scRes.json()) as { run?: { answeredFields: number; silentWrongAnswers: number } };
    const trapRes = await api('/api/projects/proj-p101a/traps/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trapId: 'unit-swap-flow' }),
    });
    const trapJson = (await trapRes.json()) as { result?: { systemOutcome: string } };
    record(
      'Blind-test scorecard & planted trap',
      scRes.status === 200 &&
        (scJson.run?.answeredFields ?? 0) > 0 &&
        trapRes.status === 200 &&
        (trapJson.result?.systemOutcome === 'flagged' || trapJson.result?.systemOutcome === 'left_empty'),
      `answered=${scJson.run?.answeredFields}, silentWrong=${scJson.run?.silentWrongAnswers}, trap=${trapJson.result?.systemOutcome}`
    );
  } finally {
    instance.server.closeAllConnections?.();
    instance.server.close();
    closeAllDbs();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    // Clean up temporary P-102 snapshot created during E2E test
    const p102SnapPath = path.resolve(process.cwd(), 'server', 'snapshots', 'proj-p102.json');
    if (fs.existsSync(p102SnapPath)) {
      try {
        fs.unlinkSync(p102SnapPath);
      } catch {
        // ignore
      }
    }
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`\nE2E Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

runE2E().catch((err) => {
  console.error(err);
  process.exit(1);
});
