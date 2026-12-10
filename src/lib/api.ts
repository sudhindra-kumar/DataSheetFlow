export interface ApiErrorDetails {
  error?: string;
  code?: string;
  hint?: string;
  requestId?: string;
  fieldError?: string;
  warning?: string;
  needsWarningConfirmation?: boolean;
  detectedType?: string;
  reason?: string;
  existingDocId?: string;
  existingFilename?: string;
  blockers?: Array<{ claimId: string; label: string; section: string; kind: string; message: string }>;
  currentVersion?: number;
  expectedVersion?: number;
  [key: string]: unknown;
}

export class ApiError extends Error {
  code?: string;
  status: number;
  requestId?: string;
  details: ApiErrorDetails;

  constructor(message: string, status: number, details: ApiErrorDetails = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = details.code;
    this.requestId = details.requestId;
    this.details = details;
  }
}

export interface RecentApiCall {
  id: string;
  time: string;
  timestampMs: number;
  method: string;
  url: string;
  status: number;
  ok: boolean;
  durationMs: number;
  requestId: string;
  error?: string;
}

const MAX_API_LOG_ENTRIES = 20;
let recentApiCalls: RecentApiCall[] = [];
const apiLogListeners = new Set<() => void>();

function notifyApiLogListeners() {
  for (const listener of apiLogListeners) {
    try {
      listener();
    } catch {
      // ignore listener errors
    }
  }
}

function recordApiCall(entry: RecentApiCall) {
  recentApiCalls = [entry, ...recentApiCalls].slice(0, MAX_API_LOG_ENTRIES);
  notifyApiLogListeners();
}

export function getRecentApiCalls(): RecentApiCall[] {
  return recentApiCalls;
}

export function clearRecentApiCalls(): void {
  recentApiCalls = [];
  notifyApiLogListeners();
}

export function subscribeRecentApiCalls(listener: () => void): () => void {
  apiLogListeners.add(listener);
  return () => {
    apiLogListeners.delete(listener);
  };
}

export function hasRecentApiFailure(windowMs = 60_000): boolean {
  const cutoff = Date.now() - windowMs;
  return recentApiCalls.some((c) => !c.ok && c.timestampMs >= cutoff);
}

export function createClientRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cli-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { timeoutMs, ...fetchOptions } = options;
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const clientRequestId = createClientRequestId();
  const headers = new Headers(fetchOptions.headers || {});
  headers.set('X-Requested-With', 'DataSheetFlow');
  if (!headers.has('X-Request-Id')) {
    headers.set('X-Request-Id', clientRequestId);
  }
  if (
    !(fetchOptions.body instanceof FormData) &&
    !headers.has('Content-Type') &&
    fetchOptions.body !== undefined
  ) {
    headers.set('Content-Type', 'application/json');
  }

  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (timeoutMs && timeoutMs > 0 && !fetchOptions.signal) {
    controller = new AbortController();
    timer = setTimeout(() => controller?.abort(), timeoutMs);
  }

  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nowMs = Date.now();

  try {
    const res = await fetch(url, {
      ...fetchOptions,
      headers,
      credentials: 'include',
      signal: controller ? controller.signal : fetchOptions.signal,
    });

    const durationMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    const serverRequestId = res.headers.get('X-Request-Id') || clientRequestId;

    if (!res.ok) {
      let errBody: ApiErrorDetails = {};
      try {
        errBody = (await res.json()) as ApiErrorDetails;
      } catch {
        // ignore non-json error body
      }

      const finalRequestId = errBody.requestId || serverRequestId;
      errBody.requestId = finalRequestId;
      const msg = errBody.error || `Request failed (${res.status})`;
      const fullMsg = errBody.hint && !msg.includes(errBody.hint) ? `${msg} (${errBody.hint})` : msg;

      recordApiCall({
        id: `${nowMs}-${finalRequestId}`,
        time: new Date(nowMs).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        timestampMs: nowMs,
        method,
        url,
        status: res.status,
        ok: false,
        durationMs,
        requestId: finalRequestId,
        error: fullMsg,
      });

      console.error(
        `[DataSheetFlow API ${res.status}] ${method} ${url} (requestId=${finalRequestId}): ${fullMsg}`
      );
      throw new ApiError(fullMsg, res.status, errBody);
    }

    const data = (await res.json()) as T;
    recordApiCall({
      id: `${nowMs}-${serverRequestId}`,
      time: new Date(nowMs).toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      timestampMs: nowMs,
      method,
      url,
      status: res.status,
      ok: true,
      durationMs,
      requestId: serverRequestId,
    });
    return data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    const durationMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );

    if (err instanceof DOMException && err.name === 'AbortError') {
      const timeoutErr = new ApiError('Request timed out.', 408, {
        code: 'REQUEST_TIMEOUT',
        requestId: clientRequestId,
      });
      recordApiCall({
        id: `${nowMs}-${clientRequestId}`,
        time: new Date(nowMs).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        timestampMs: nowMs,
        method,
        url,
        status: 408,
        ok: false,
        durationMs,
        requestId: clientRequestId,
        error: 'Request timed out.',
      });
      console.error(`[DataSheetFlow API 408] ${method} ${url} (requestId=${clientRequestId}): Request timed out.`);
      throw timeoutErr;
    }

    const networkMsg =
      err instanceof Error && err.message
        ? `Network error: ${err.message}. Check your connection and try again.`
        : 'Network error. Check your connection and try again.';
    recordApiCall({
      id: `${nowMs}-${clientRequestId}`,
      time: new Date(nowMs).toLocaleTimeString([], {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      timestampMs: nowMs,
      method,
      url,
      status: 0,
      ok: false,
      durationMs,
      requestId: clientRequestId,
      error: networkMsg,
    });
    console.error(`[DataSheetFlow API NET] ${method} ${url} (requestId=${clientRequestId}): ${networkMsg}`);
    throw new ApiError(networkMsg, 0, {
      code: 'NETWORK_ERROR',
      requestId: clientRequestId,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}
