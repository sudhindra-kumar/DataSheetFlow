import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeAllDbs } from '../../server/db/schema.ts';
import {
  apiFetch,
  ApiError,
  clearRecentApiCalls,
  getRecentApiCalls,
  hasRecentApiFailure,
} from '../../src/lib/api.ts';

let tmpDir: string;
let dbPath: string;
let server: http.Server;
let baseUrl: string;

async function apiJson<T = Record<string, unknown>>(
  urlPath: string,
  init: RequestInit = {}
): Promise<{ status: number; data: T; requestId: string | null }> {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'DataSheetFlow');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { ...init, headers });
  const data = (await res.json()) as T;
  return { status: res.status, data, requestId: res.headers.get('x-request-id') };
}

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsf-resolve-api-'));
  dbPath = path.join(tmpDir, 'resolve.db');
  process.env.NODE_ENV = 'test';
  process.env.PORT = '0';
  const { createAppServer } = await import('../../server.ts');
  const app = await createAppServer({ dbPath });
  // Attach a test-only 500 endpoint for negative testing without touching production routes
  app.post('/api/_test/fail-500', (_req, res) => {
    const requestId = String(res.getHeader('x-request-id') ?? '');
    res.status(500).json({
      error: 'Simulated unexpected database fault',
      code: 'INTERNAL_SERVER_ERROR',
      requestId,
    });
  });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 3299;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeAllDbs();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Step 6.2 & 6.4: Resolve API, Validation, Idempotency, Concurrency & Negative Tests', () => {
  it('loads P-101A demo with initial 75% readiness (12/16, 4 blockers)', async () => {
    const res = await apiJson<{
      approvalReadiness: {
        readiness: number | null;
        resolved: number;
        required: number;
        blockers: Array<{ claimId: string }>;
        canApprove: boolean;
      };
      claims: Array<{ id: string; version: number }>;
    }>('/api/projects/proj-p101a/load-demo', { method: 'POST' });

    expect(res.status).toBe(200);
    expect(res.data.approvalReadiness.resolved).toBe(12);
    expect(res.data.approvalReadiness.required).toBe(16);
    expect(res.data.approvalReadiness.readiness).toBe(75);
    expect(res.data.approvalReadiness.blockers.length).toBe(4);
    expect(res.data.approvalReadiness.canApprove).toBe(false);
  });

  it('rejects missing choice (400) and bad reasons ("done", "ok", "asdf", "aaaaaaaaaa") with clear messages and leaves readiness unchanged', async () => {
    const before = await apiJson<{ approvalReadiness: { readiness: number; resolved: number } }>(
      '/api/projects/proj-p101a/state'
    );

    const missingChoice = await apiJson<{ error: string; requestId: string }>(
      '/api/projects/proj-p101a/claims/pds-temp/resolve-conflict',
      {
        method: 'POST',
        body: JSON.stringify({
          optionId: '',
          reason: 'Footnote gives the upset condition, so it governs',
        }),
      }
    );
    expect(missingChoice.status).toBe(400);
    expect(missingChoice.data.error).toMatch(/Choose a value/i);
    expect(missingChoice.data.requestId).toBeTruthy();

    for (const badReason of ['done', 'ok', 'asdf', 'aaaaaaaaaa', 'short']) {
      const badRes = await apiJson<{ error: string; requestId: string }>(
        '/api/projects/proj-p101a/claims/pds-temp/resolve-conflict',
        {
          method: 'POST',
          body: JSON.stringify({
            optionId: 'opt-footnote',
            reasonCategory: 'Source checked',
            reason: badReason,
          }),
        }
      );
      expect(badRes.status, `Reason "${badReason}" must return 400`).toBe(400);
      expect(badRes.data.error.length).toBeGreaterThan(10);
      expect(badRes.data.requestId).toBeTruthy();
    }

    const after = await apiJson<{ approvalReadiness: { readiness: number; resolved: number } }>(
      '/api/projects/proj-p101a/state'
    );
    expect(after.data.approvalReadiness.readiness).toBe(before.data.approvalReadiness.readiness);
    expect(after.data.approvalReadiness.resolved).toBe(before.data.approvalReadiness.resolved);
  });

  it('resolves temperature conflict in one transaction, enforces idempotency per clickId, rejects stale version (409), and allows changing decision with a fresh clickId', async () => {
    const initial = await apiJson<{
      claims: Array<{ id: string; version: number }>;
      auditTrail: Array<{ id: string; action: string }>;
    }>('/api/projects/proj-p101a/state');
    const tempBefore = initial.data.claims.find((c) => c.id === 'pds-temp')!;
    const auditCountBefore = initial.data.auditTrail.length;
    const firstClickId = crypto.randomUUID();

    // 1. Valid resolution
    const res1 = await apiJson<{
      updatedClaim: { id: string; value: string; version: number; selectedConflictId: string };
      approvalSummary: { readiness: number; resolved: number; required: number; blockers: unknown[] };
      auditTrail: Array<{ id: string }>;
      idempotentReplay?: boolean;
    }>('/api/projects/proj-p101a/claims/pds-temp/resolve-conflict', {
      method: 'POST',
      body: JSON.stringify({
        optionId: 'opt-footnote',
        reasonCategory: 'Source checked',
        reason: 'Footnote gives the upset condition, so it governs',
        expectedVersion: tempBefore.version,
        clickId: firstClickId,
      }),
    });

    expect(res1.status).toBe(200);
    expect(res1.data.updatedClaim.value).toBe('110');
    expect(res1.data.updatedClaim.selectedConflictId).toBe('opt-footnote');
    expect(res1.data.updatedClaim.version).toBe(tempBefore.version + 1);
    expect(res1.data.approvalSummary.resolved).toBe(14);
    expect(res1.data.approvalSummary.required).toBe(16);
    expect(res1.data.approvalSummary.readiness).toBe(87); // floor(14/16 * 100) = 87, NOT 88
    expect(res1.data.approvalSummary.blockers.length).toBe(2);
    expect(res1.data.auditTrail.length).toBe(auditCountBefore + 1);

    // 2. Exact retry with SAME clickId -> 200 idempotent replay, ZERO duplicate audit entries
    const retry = await apiJson<{
      idempotentReplay?: boolean;
      auditTrail: Array<{ id: string }>;
      approvalSummary: { readiness: number };
    }>('/api/projects/proj-p101a/claims/pds-temp/resolve-conflict', {
      method: 'POST',
      body: JSON.stringify({
        optionId: 'opt-footnote',
        reasonCategory: 'Source checked',
        reason: 'Footnote gives the upset condition, so it governs',
        expectedVersion: tempBefore.version,
        clickId: firstClickId,
      }),
    });
    expect(retry.status).toBe(200);
    expect(retry.data.idempotentReplay).toBe(true);
    expect(retry.data.auditTrail.length).toBe(auditCountBefore + 1);

    // 3. Stale expectedVersion with a NEW clickId -> 409 VERSION_CONFLICT
    const stale = await apiJson<{ code: string; error: string; currentVersion: number }>(
      '/api/projects/proj-p101a/claims/pds-temp/resolve-conflict',
      {
        method: 'POST',
        body: JSON.stringify({
          optionId: 'opt-table',
          reasonCategory: 'Source checked',
          reason: 'Attempting stale overwrite with old version',
          expectedVersion: tempBefore.version, // stale!
          clickId: crypto.randomUUID(),
        }),
      }
    );
    expect(stale.status).toBe(409);
    expect(stale.data.code).toBe('VERSION_CONFLICT');
    expect(stale.data.error).toMatch(/reload to continue/i);
    expect(stale.data.currentVersion).toBe(tempBefore.version + 1);

    // 4. Change decision with CURRENT version and NEW clickId -> 200 updates cleanly
    const changeToTable = await apiJson<{
      updatedClaim: { value: string; version: number; selectedConflictId: string };
      auditTrail: Array<{ id: string }>;
    }>('/api/projects/proj-p101a/claims/pds-temp/resolve-conflict', {
      method: 'POST',
      body: JSON.stringify({
        optionId: 'opt-table',
        reasonCategory: 'Client confirmed',
        reason: 'Switching temporarily to normal operating temperature table value',
        expectedVersion: res1.data.updatedClaim.version,
        clickId: crypto.randomUUID(),
      }),
    });
    expect(changeToTable.status).toBe(200);
    expect(changeToTable.data.updatedClaim.value).toBe('85');
    expect(changeToTable.data.updatedClaim.selectedConflictId).toBe('opt-table');
    expect(changeToTable.data.auditTrail.length).toBe(auditCountBefore + 2);

    // Switch back to footnote 110 °C for remaining tests
    const changeBack = await apiJson<{ updatedClaim: { value: string } }>(
      '/api/projects/proj-p101a/claims/pds-temp/resolve-conflict',
      {
        method: 'POST',
        body: JSON.stringify({
          optionId: 'opt-footnote',
          reasonCategory: 'Source checked',
          reason: 'Footnote gives the upset condition, so it governs',
          expectedVersion: changeToTable.data.updatedClaim.version,
          clickId: crypto.randomUUID(),
        }),
      }
    );
    expect(changeBack.status).toBe(200);
    expect(changeBack.data.updatedClaim.value).toBe('110');
  });

  it('updates readiness after viscosity resolve, seal flush fill, N/A, open item, revert, and clearing docs (null)', async () => {
    const viscRes = await apiJson<{
      approvalSummary: { readiness: number; resolved: number; blockers: unknown[] };
    }>('/api/projects/proj-p101a/claims/pds-viscosity/resolve', {
      method: 'POST',
      body: JSON.stringify({
        chosenValue: '3.2',
        unit: 'cP',
        reasonCategory: 'Source checked',
        reason: 'Confirmed operating viscosity from process lab report',
        clickId: crypto.randomUUID(),
      }),
    });
    expect(viscRes.status).toBe(200);
    expect(viscRes.data.approvalSummary.resolved).toBe(15);
    expect(viscRes.data.approvalSummary.readiness).toBe(93); // floor(15/16 * 100)
    expect(viscRes.data.approvalSummary.blockers.length).toBe(1);

    const flushRes = await apiJson<{
      approvalSummary: { readiness: number; resolved: number; blockers: unknown[]; canApprove: boolean };
    }>('/api/projects/proj-p101a/claims/pds-seal-flush/seal-flush', {
      method: 'POST',
      body: JSON.stringify({
        flushPlan: 'API Plan 32',
        reasonCategory: 'Standard requires',
        reason: 'External clean flush selected for acidic slurry service',
        clickId: crypto.randomUUID(),
      }),
    });
    expect(flushRes.status).toBe(200);
    // Filling pds-seal-flush also derives mds-seal-flush, so resolved === required (17/17) -> 100%
    expect(flushRes.data.approvalSummary.resolved).toBe(17);
    expect(flushRes.data.approvalSummary.readiness).toBe(100);
    expect(flushRes.data.approvalSummary.blockers.length).toBe(0);
    expect(flushRes.data.approvalSummary.canApprove).toBe(true);

    // Revert seal flush removes derived mds-seal-flush and drops readiness back to 93% (15/16)
    const revertRes = await apiJson<{
      approvalSummary: { readiness: number; resolved: number; canApprove: boolean };
    }>('/api/projects/proj-p101a/claims/pds-seal-flush/revert', {
      method: 'POST',
      body: JSON.stringify({ clickId: crypto.randomUUID() }),
    });
    expect(revertRes.status).toBe(200);
    expect(revertRes.data.approvalSummary.resolved).toBe(15);
    expect(revertRes.data.approvalSummary.readiness).toBe(93);
    expect(revertRes.data.approvalSummary.canApprove).toBe(false);

    // Mark seal flush as Open Item restores 100% (16/16)
    const openRes = await apiJson<{
      approvalSummary: { readiness: number; resolved: number; canApprove: boolean };
    }>('/api/projects/proj-p101a/claims/pds-seal-flush', {
      method: 'PATCH',
      body: JSON.stringify({
        markOpenItem: true,
        reasonCategory: 'Client confirmed',
        reason: 'Leave seal flush plan open for vendor proposal review',
        clickId: crypto.randomUUID(),
      }),
    });
    expect(openRes.status).toBe(200);
    expect(openRes.data.approvalSummary.readiness).toBe(100);
    expect(openRes.data.approvalSummary.canApprove).toBe(true);

    // Simulated 500 server error leaves readiness completely unchanged
    const errRes = await apiJson<{ error: string; requestId: string }>('/api/_test/fail-500', {
      method: 'POST',
    });
    expect(errRes.status).toBe(500);
    expect(errRes.data.requestId).toBeTruthy();

    const after500 = await apiJson<{ approvalReadiness: { readiness: number; resolved: number } }>(
      '/api/projects/proj-p101a/state'
    );
    expect(after500.data.approvalReadiness.readiness).toBe(100);
    expect(after500.data.approvalReadiness.resolved).toBe(16);

    // Clearing project removes all claims -> readiness becomes null ("No items yet")
    const clearRes = await apiJson<{
      approvalReadiness: { readiness: number | null; required: number; canApprove: boolean };
    }>('/api/projects/proj-p101a/clear', { method: 'POST' });
    expect(clearRes.status).toBe(200);
    expect(clearRes.data.approvalReadiness.required).toBe(0);
    expect(clearRes.data.approvalReadiness.readiness).toBeNull();
    expect(clearRes.data.approvalReadiness.canApprove).toBe(false);
  });

  it('tracks recent API calls via apiFetch and flags failures in the last 60s', async () => {
    clearRecentApiCalls();
    expect(getRecentApiCalls()).toHaveLength(0);
    expect(hasRecentApiFailure()).toBe(false);

    await apiFetch(`${baseUrl}/health`);
    expect(getRecentApiCalls()).toHaveLength(1);
    expect(getRecentApiCalls()[0].ok).toBe(true);
    expect(hasRecentApiFailure()).toBe(false);

    let caught: unknown = null;
    try {
      await apiFetch(`${baseUrl}/api/_test/fail-500`, { method: 'POST' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(500);
    expect((caught as ApiError).requestId).toBeTruthy();

    const calls = getRecentApiCalls();
    expect(calls).toHaveLength(2);
    expect(calls[0].status).toBe(500);
    expect(calls[0].ok).toBe(false);
    expect(calls[0].requestId).toBeTruthy();
    expect(hasRecentApiFailure()).toBe(true);
  });
});
