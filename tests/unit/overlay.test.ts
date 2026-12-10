import { describe, expect, it } from 'vitest';
import { computeHighlightPixelRect } from '../../shared/sourceOverlay.ts';

describe('Step 4: Source Document Highlight Overlay Geometry', () => {
  it('converts percentage (0..100) bounding boxes to exact pixels with label strictly outside box', () => {
    const rect = computeHighlightPixelRect({ x: 10, y: 20, w: 40, h: 5 }, 1000, 1400);
    expect(rect).not.toBeNull();
    expect(rect!.left).toBe(100);
    expect(rect!.top).toBe(280);
    expect(rect!.width).toBe(400);
    expect(rect!.height).toBe(70);
    // Label placed above box with clear gap, never overlapping text inside box
    expect(rect!.labelPlacement).toBe('above');
    expect(rect!.labelTop + 22).toBeLessThanOrEqual(rect!.top);
  });

  it('converts fractional (0..1) bounding boxes and places label below when near top edge', () => {
    const rect = computeHighlightPixelRect({ x: 0.1, y: 0.005, w: 0.3, h: 0.04 }, 1000, 1000);
    expect(rect).not.toBeNull();
    expect(rect!.labelPlacement).toBe('below');
    expect(rect!.labelTop).toBeGreaterThanOrEqual(rect!.top + rect!.height);
  });

  it('returns null cleanly when no exact position (bbox) is available', () => {
    expect(computeHighlightPixelRect(undefined, 1000, 1400)).toBeNull();
    expect(computeHighlightPixelRect(null, 1000, 1400)).toBeNull();
    expect(computeHighlightPixelRect({ x: 10, y: 10, w: 0, h: 5 }, 1000, 1400)).toBeNull();
  });
});
