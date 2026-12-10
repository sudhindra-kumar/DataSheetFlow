import type { BoundingBox } from '../src/types/datasheet.ts';

export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
  labelTop: number;
  labelLeft: number;
  labelPlacement: 'above' | 'below';
}

/**
 * Converts a stored normalized region (either 0..1 page fractions or 0..100 percentages)
 * into exact pixel coordinates for the rendered document canvas, placing the label
 * cleanly outside the highlight box (never occluding the highlighted text).
 */
export function computeHighlightPixelRect(
  bbox: BoundingBox | undefined | null,
  pageWidthPx: number,
  pageHeightPx: number,
  labelHeightPx = 22
): PixelRect | null {
  if (!bbox || !Number.isFinite(pageWidthPx) || !Number.isFinite(pageHeightPx)) return null;
  if (pageWidthPx <= 0 || pageHeightPx <= 0) return null;
  if (bbox.w <= 0 || bbox.h <= 0) return null;

  // Detect whether coordinates are 0..1 fractions or 0..100 percentages
  const isFraction =
    bbox.x <= 1 && bbox.y <= 1 && bbox.w <= 1 && bbox.h <= 1 && (bbox.w < 1 || bbox.h < 1);
  const scale = isFraction ? 1 : 0.01;

  const fx = Math.max(0, Math.min(1, bbox.x * scale));
  const fy = Math.max(0, Math.min(1, bbox.y * scale));
  const fw = Math.max(0.01, Math.min(1 - fx, bbox.w * scale));
  const fh = Math.max(0.01, Math.min(1 - fy, bbox.h * scale));

  const left = Math.round(fx * pageWidthPx);
  const top = Math.round(fy * pageHeightPx);
  const width = Math.max(12, Math.round(fw * pageWidthPx));
  const height = Math.max(12, Math.round(fh * pageHeightPx));

  const gap = 6;
  const fitsAbove = top >= labelHeightPx + gap + 4;
  const labelPlacement: 'above' | 'below' = fitsAbove ? 'above' : 'below';
  const labelTop = fitsAbove
    ? Math.max(2, top - labelHeightPx - gap)
    : Math.min(pageHeightPx - labelHeightPx - 2, top + height + gap);
  const labelLeft = Math.max(4, Math.min(pageWidthPx - 160, left));

  return {
    left,
    top,
    width,
    height,
    labelTop,
    labelLeft,
    labelPlacement,
  };
}
