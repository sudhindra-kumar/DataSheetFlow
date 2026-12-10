import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  MapPinOff,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { computeHighlightPixelRect } from '../../shared/sourceOverlay';
import type { Claim, UploadedDocumentDTO } from '../types/datasheet';

interface SourceDocumentViewerProps {
  documents: UploadedDocumentDTO[];
  claims: Claim[];
  highlightedClaim: Claim | null;
  onSelectClaim?: (claimId: string) => void;
}

export function SourceDocumentViewer({
  documents,
  claims,
  highlightedClaim,
  onSelectClaim,
}: SourceDocumentViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [zoom, setZoom] = useState(1.1);
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [renderError, setRenderError] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);

  const activeDoc = useMemo(() => {
    if (highlightedClaim?.source?.documentId) {
      const exact = documents.find((d) => d.id === highlightedClaim.source.documentId);
      if (exact) return exact;
    }
    if (highlightedClaim?.source?.doc) {
      const byName = documents.find(
        (d) => d.filename.toLowerCase() === highlightedClaim.source.doc.toLowerCase()
      );
      if (byName) return byName;
    }
    return documents.find((d) => d.docKind === 'pds') ?? documents[0] ?? null;
  }, [documents, highlightedClaim]);

  const isPdf = Boolean(
    activeDoc &&
      (activeDoc.mimeType.includes('pdf') || activeDoc.filename.toLowerCase().endsWith('.pdf'))
  );

  // Sync page number to highlighted claim's source page
  useEffect(() => {
    if (highlightedClaim?.source?.page && highlightedClaim.source.page >= 1) {
      setPageNumber(highlightedClaim.source.page);
    }
  }, [highlightedClaim?.id, highlightedClaim?.source?.page]);

  // Render real PDF page via pdfjs-dist when a PDF document is present
  useEffect(() => {
    let cancelled = false;
    if (!activeDoc || !isPdf) {
      setCanvasDims({ width: 0, height: 0 });
      setRenderError(null);
      return;
    }

    const renderPage = async () => {
      setLoadingPdf(true);
      setRenderError(null);
      try {
        const pdfjs = await import('pdfjs-dist');
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            'pdfjs-dist/build/pdf.worker.min.mjs',
            import.meta.url
          ).toString();
        }
        const loadingTask = pdfjs.getDocument({
          url: `/api/documents/${encodeURIComponent(activeDoc.id)}/file`,
          withCredentials: true,
        });
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        setNumPages(pdf.numPages);
        const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages));
        const page = await pdf.getPage(safePage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        setCanvasDims({ width: canvas.width, height: canvas.height });

        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch {
        if (!cancelled) {
          setRenderError('PDF preview could not be rendered; showing extracted source text below.');
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [activeDoc, isPdf, pageNumber, zoom]);

  const highlightRect = useMemo(() => {
    if (!highlightedClaim?.source?.bbox || highlightedClaim.source.hasBbox === false) return null;
    if (highlightedClaim.source.page && highlightedClaim.source.page !== pageNumber) return null;
    if (canvasDims.width <= 0 || canvasDims.height <= 0) return null;
    return computeHighlightPixelRect(
      highlightedClaim.source.bbox,
      canvasDims.width,
      canvasDims.height
    );
  }, [highlightedClaim, pageNumber, canvasDims.width, canvasDims.height]);

  const hasExactPosition = Boolean(
    highlightedClaim?.source?.bbox && highlightedClaim.source.hasBbox !== false
  );

  return (
    <div className="dsf-surface-card flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text)] truncate">
              {activeDoc?.filename ?? highlightedClaim?.source?.doc ?? 'No source document loaded'}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              {highlightedClaim
                ? `${highlightedClaim.label} · Page ${highlightedClaim.source.page}${highlightedClaim.source.row ? ` · ${highlightedClaim.source.row}` : ''}`
                : 'Select any field to trace its source location.'}
            </div>
          </div>
        </div>

        {isPdf && (
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              disabled={pageNumber <= 1}
              aria-label="Previous page"
              className="rounded-lg border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-[11px] text-[var(--text-muted)] px-1">
              {pageNumber}/{numPages}
            </span>
            <button
              type="button"
              onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
              disabled={pageNumber >= numPages}
              aria-label="Next page"
              className="rounded-lg border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)] disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="rounded-lg border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="rounded-lg border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Exact position notice when no bbox exists */}
      {highlightedClaim && !hasExactPosition && (
        <div
          className="flex items-center gap-2 border-b px-4 py-2 text-xs"
          style={{
            color: 'var(--status-unclear)',
            backgroundColor: 'var(--status-unclear-bg)',
            borderColor: 'var(--status-unclear-border)',
          }}
        >
          <MapPinOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            No exact position available for <strong>{highlightedClaim.label}</strong>
            {highlightedClaim.source.pointer ? ` (${highlightedClaim.source.pointer})` : ''}.
          </span>
        </div>
      )}

      {/* Main canvas or structured fallback */}
      <div className="relative flex-1 overflow-auto bg-[var(--surface-subtle)] p-4 min-h-[420px] max-h-[640px]">
        {isPdf && activeDoc && !renderError ? (
          <div className="relative inline-block mx-auto shadow-md rounded-lg overflow-hidden bg-white">
            <canvas ref={canvasRef} className="block max-w-full h-auto" />
            {loadingPdf && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/20 text-xs font-medium text-white">
                Rendering PDF page...
              </div>
            )}
            {/* Single highlighted bounding box with label strictly outside the box */}
            {highlightRect && highlightedClaim && (
              <>
                <div
                  data-testid="source-highlight-box"
                  style={{
                    left: `${highlightRect.left}px`,
                    top: `${highlightRect.top}px`,
                    width: `${highlightRect.width}px`,
                    height: `${highlightRect.height}px`,
                    borderColor: 'var(--accent)',
                    backgroundColor: 'rgba(200, 241, 53, 0.22)',
                  }}
                  className="pointer-events-none absolute border-2 rounded-xs transition-all duration-200"
                />
                <div
                  data-testid="source-highlight-label"
                  style={{
                    left: `${highlightRect.labelLeft}px`,
                    top: `${highlightRect.labelTop}px`,
                    backgroundColor: 'var(--primary)',
                    color: 'var(--accent-contrast)',
                  }}
                  className="pointer-events-none absolute rounded-md px-2 py-0.5 text-[10px] font-semibold shadow-sm whitespace-nowrap"
                >
                  {highlightedClaim.label}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 text-xs">
            {renderError && (
              <div className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 text-[var(--text-muted)]">
                {renderError}
              </div>
            )}
            {claims.length === 0 ? (
              <div className="rounded-[2px] border border-dashed border-[var(--border-strong)] p-8 text-center text-[var(--text-muted)]">
                Upload a Process Data Sheet (PDF, CSV, or XLSX) or load the demo package to view source provenance.
              </div>
            ) : (
              claims.map((c) => {
                const isSelected = highlightedClaim?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectClaim?.(c.id)}
                    className={`w-full rounded-[2px] border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text)]">{c.label}</span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {c.source.doc} · p.{c.source.page}
                        {c.source.row ? ` · ${c.source.row}` : ''}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                      Raw: {c.rawText || c.source.rawText || (c.value !== null ? `${c.value} ${c.unit}` : 'Blank in source')}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Extracted snippet footer for active claim */}
      {highlightedClaim && (
        <div className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text)]">Source excerpt</span>
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {highlightedClaim.source.doc} · p.{highlightedClaim.source.page}
              {highlightedClaim.source.row ? ` · ${highlightedClaim.source.row}` : ''}
            </span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
            {highlightedClaim.rawText ||
              highlightedClaim.source.rawText ||
              (highlightedClaim.value !== null
                ? `${highlightedClaim.value} ${highlightedClaim.unit}`
                : 'No raw value present in source.')}
          </p>
        </div>
      )}
    </div>
  );
}
