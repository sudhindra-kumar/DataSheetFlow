import path from 'path';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { normalizeUnitValueServer, type PhysicalDimension } from './units.ts';
import { mineExceptionsFromText } from './scoring.ts';
import { normalizeNumericString, parseAmbiguousCandidatePair } from '../../shared/numberParser.ts';
import { buildConsequenceSentence } from '../../shared/consequences.ts';
import { buildEmptyReason } from '../../shared/reasonLabels.ts';
import { getParamDef } from '../../shared/parameterRegistry.ts';
import type { BoundingBox, ConflictOption, EmptyReasonCode, ReaderResult } from '../../src/types/datasheet.ts';

export const SCANNED_PDF_UNSUPPORTED_MESSAGE =
  'This looks like a scanned document. Scanned files are not supported in this version.';

function checkNumericBounds(
  claimId: string,
  normalizedValue: number
): { hardError?: string; warning?: string } {
  const def = getParamDef(claimId);
  if (def.hardMin !== undefined) {
    const belowMin = def.exclusiveMin ? normalizedValue <= def.hardMin : normalizedValue < def.hardMin;
    if (belowMin) {
      return {
        hardError: `${def.label} (${normalizedValue} ${def.canonicalUnit}) is below the physical minimum (${def.hardMin} ${def.canonicalUnit}).`,
      };
    }
  }
  if (def.hardMax !== undefined && normalizedValue > def.hardMax) {
    return {
      hardError: `${def.label} (${normalizedValue} ${def.canonicalUnit}) exceeds the physical maximum (${def.hardMax} ${def.canonicalUnit}).`,
    };
  }
  if (
    (def.plausibleMin !== undefined && normalizedValue < def.plausibleMin) ||
    (def.plausibleMax !== undefined && normalizedValue > def.plausibleMax)
  ) {
    return {
      warning: `${def.label} (${normalizedValue} ${def.canonicalUnit}) is outside the usual range (${def.plausibleMin ?? '—'} to ${def.plausibleMax ?? '—'} ${def.canonicalUnit}).`,
    };
  }
  return {};
}

export interface ParsedClaimDraft {
  id: string;
  subject: string;
  label: string;
  section: string;
  kind: 'input' | 'derived';
  dimension: PhysicalDimension;
  value: string | null;
  unit: string;
  rawText: string;
  normalizedValue: string | null;
  normalizedUnit: string;
  converted: boolean;
  convertedFrom?: string;
  conversionFactor?: string;
  displayDecimals: number;
  source: {
    doc: string;
    page: number;
    section?: string;
    row?: string;
    hasBbox: boolean;
    bbox?: BoundingBox;
    rawText?: string;
  };
  readers: ReaderResult[];
  agreement: 'agreed' | 'disagreed' | 'single_reader';
  confidence: number;
  state: 'draft' | 'flagged' | 'abstained' | 'approved' | 'stale';
  status: string;
  requiresEngineerInput: boolean;
  unitMissing: boolean;
  warning?: string | null;
  emptyReasonCode?: EmptyReasonCode | null;
  emptyReasonText?: string | null;
  candidates?: string[];
  consequence?: string | null;
  conflictType?: string | null;
  conflictOptions?: ConflictOption[];
  plainExplanation: string;
  expertExplanation: string;
}

export interface ParsedPdsResult {
  ok: boolean;
  isScannedPdf?: boolean;
  scannedMessage?: string;
  wrongDocType?: boolean;
  detectedType?: string;
  wrongDocReason?: string;
  rawText: string;
  equipmentType: 'pump' | 'heat_exchanger';
  claims: ParsedClaimDraft[];
}

export interface ParsedVendorOfferResult {
  ok: boolean;
  isScannedPdf?: boolean;
  scannedMessage?: string;
  vendorName: string;
  shortName: string;
  basePriceUsd: number;
  priceIsSynthetic: boolean;
  deliveryWeeks: number;
  casingMaterial: string;
  casingGradeRaw: string;
  ratedHeadM: number;
  ratedFlowM3h: number;
  efficiencyPct: number | null;
  motorRatingKw: number;
  npshRequiredM: number;
  bepFlowM3h: number;
  maxTempC: number | null;
  flangeClass: string;
  sealFlushScope: string;
  hydroTestCert: boolean;
  curvePoints: Array<{ flowM3h: number; headM: number }>;
  coverLetterNotes: string;
  exceptions: ReturnType<typeof mineExceptionsFromText>;
}

/**
 * Validates file content magic bytes against the claimed file extension.
 */
export function validateFileMagicBytes(
  buffer: Buffer,
  extRaw: string
): { ok: boolean; error?: string } {
  const ext = extRaw.toLowerCase().replace(/^\./, '');
  if (!buffer || buffer.length === 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }

  if (ext === 'pdf') {
    const header = buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      return {
        ok: false,
        error: 'File content does not match PDF format (%PDF- header missing).',
      };
    }
    return { ok: true };
  }

  if (ext === 'xlsx' || ext === 'xls') {
    // ZIP header for XLSX (PK\x03\x04) or OLE2 for legacy XLS (D0 CF 11 E0)
    const isZip =
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      buffer[2] === 0x03 &&
      buffer[3] === 0x04;
    const isOle =
      buffer.length >= 4 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;
    if (!isZip && !isOle) {
      return {
        ok: false,
        error: 'File content does not match Excel (.xlsx / .xls) format.',
      };
    }
    return { ok: true };
  }

  if (ext === 'csv' || ext === 'txt') {
    // Reject obvious binary files containing NUL bytes
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
    for (let i = 0; i < sample.length; i++) {
      if (sample[i] === 0x00) {
        return {
          ok: false,
          error: 'Binary content detected in a CSV/text upload.',
        };
      }
    }
    return { ok: true };
  }

  return {
    ok: false,
    error: `Unsupported file extension ".${ext}". Supported formats: PDF, XLSX, CSV.`,
  };
}

interface ExtractedPdfLine {
  text: string;
  page: number;
  bbox: BoundingBox;
}

async function extractPdfTextWithLines(buffer: Buffer): Promise<{
  fullText: string;
  lines: ExtractedPdfLine[];
  pageCount: number;
}> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
  });
  const pdf = await loadingTask.promise;
  const allLines: ExtractedPdfLine[] = [];
  const textParts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    type RawItem = { str: string; x: number; y: number; w: number; h: number };
    const items: RawItem[] = [];
    for (const raw of content.items) {
      if (!('str' in raw)) continue;
      const str = String(raw.str ?? '').trim();
      if (!str) continue;
      const tx = raw.transform;
      const x = Number(tx?.[4] ?? 0);
      const yFromBottom = Number(tx?.[5] ?? 0);
      const h = Math.max(8, Math.abs(Number(tx?.[3] ?? raw.height ?? 10)));
      const w = Math.max(10, Number(raw.width ?? str.length * 5));
      const yTop = viewport.height - yFromBottom - h;
      items.push({ str, x, y: yTop, w, h });
    }

    // Group items by similar Y coordinate into rows
    items.sort((a, b) => a.y - b.y || a.x - b.x);
    const grouped: RawItem[][] = [];
    for (const item of items) {
      const lastGroup = grouped[grouped.length - 1];
      if (lastGroup && Math.abs(lastGroup[0].y - item.y) <= 8) {
        lastGroup.push(item);
      } else {
        grouped.push([item]);
      }
    }

    for (const grp of grouped) {
      grp.sort((a, b) => a.x - b.x);
      const lineText = grp.map((g) => g.str).join('  ').trim();
      if (!lineText) continue;
      textParts.push(lineText);

      const minX = Math.min(...grp.map((g) => g.x));
      const minY = Math.min(...grp.map((g) => g.y));
      const maxX = Math.max(...grp.map((g) => g.x + g.w));
      const maxY = Math.max(...grp.map((g) => g.y + g.h));

      allLines.push({
        text: lineText,
        page: pageNum,
        bbox: {
          x: Math.max(2, Math.min(95, (minX / viewport.width) * 100)),
          y: Math.max(2, Math.min(95, (minY / viewport.height) * 100)),
          w: Math.max(10, Math.min(96, ((maxX - minX) / viewport.width) * 100)),
          h: Math.max(2.2, Math.min(18, ((maxY - minY) / viewport.height) * 100)),
        },
      });
    }
  }

  return {
    fullText: textParts.join('\n'),
    lines: allLines,
    pageCount: pdf.numPages,
  };
}

interface TableRowInput {
  rowLabel: string;
  parameter: string;
  value: string;
  unit: string;
  notes?: string;
  page: number;
  bbox?: BoundingBox;
  hasBbox: boolean;
}

function extractRowsFromCsv(buffer: Buffer): { rows: TableRowInput[]; fullText: string } {
  const text = buffer.toString('utf-8');
  const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
  const rows: TableRowInput[] = [];
  const data = parsed.data || [];
  const startIdx = data.length > 0 && /parameter|field|item/i.test(data[0].join(' ')) ? 1 : 0;

  for (let i = startIdx; i < data.length; i++) {
    const cols = data[i];
    if (!cols || cols.length === 0) continue;
    rows.push({
      rowLabel: `Row ${i + 1}`,
      parameter: String(cols[0] ?? '').trim(),
      value: String(cols[1] ?? '').trim(),
      unit: String(cols[2] ?? '').trim(),
      notes: String(cols[3] ?? '').trim(),
      page: 1,
      hasBbox: false,
    });
  }
  return { rows, fullText: text };
}

function extractRowsFromXlsx(buffer: Buffer): { rows: TableRowInput[]; fullText: string } {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0] || 'Sheet1';
  const sheet = wb.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  const rows: TableRowInput[] = [];
  const textLines: string[] = [];
  const startIdx = aoa.length > 0 && /parameter|field|item/i.test(String(aoa[0]?.[0] ?? '')) ? 1 : 0;

  for (let i = startIdx; i < aoa.length; i++) {
    const cols = aoa[i] || [];
    const param = String(cols[0] ?? '').trim();
    const val = String(cols[1] ?? '').trim();
    const unit = String(cols[2] ?? '').trim();
    const notes = String(cols[3] ?? '').trim();
    if (!param && !val) continue;
    textLines.push(`${param} ${val} ${unit} ${notes}`.trim());
    rows.push({
      rowLabel: `${sheetName}!B${i + 1}`,
      parameter: param,
      value: val,
      unit,
      notes,
      page: 1,
      hasBbox: false,
    });
  }
  return { rows, fullText: textLines.join('\n') };
}

function extractRowsFromPdfLines(lines: ExtractedPdfLine[]): TableRowInput[] {
  const rows: TableRowInput[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = line.text.split(/\s{2,}/).map((p) => p.trim()).filter(Boolean);
    const rowMatch = line.text.match(/^(Row\s+\d+)\s+(.+)$/i);

    if (rowMatch && parts.length >= 2) {
      const rowLabel = parts[0];
      const param = parts[1] ?? '';
      const val = parts[2] && parts[2] !== '(blank)' && parts[2] !== '-' ? parts[2] : '';
      const unit = parts[3] && parts[3] !== '-' ? parts[3] : '';
      rows.push({
        rowLabel,
        parameter: param,
        value: val,
        unit,
        page: line.page,
        bbox: line.bbox,
        hasBbox: true,
      });
    } else if (parts.length >= 2) {
      rows.push({
        rowLabel: `Line ${i + 1}`,
        parameter: parts[0],
        value: parts[1] === '(blank)' ? '' : parts[1],
        unit: parts[2] && parts[2] !== '-' ? parts[2] : '',
        page: line.page,
        bbox: line.bbox,
        hasBbox: true,
      });
    }
  }
  return rows;
}

interface FieldSpec {
  id: string;
  label: string;
  section: string;
  dimension: PhysicalDimension;
  decimals: number;
  patterns: RegExp[];
  defaultUnit: string;
  isText?: boolean;
}

const PUMP_FIELDS: FieldSpec[] = [
  {
    id: 'pds-fluid',
    label: 'Service / Fluid Name',
    section: 'Fluid Properties',
    dimension: 'text',
    decimals: 0,
    patterns: [/service|fluid\s*name/i],
    defaultUnit: 'Liquid',
    isText: true,
  },
  {
    id: 'pds-density',
    label: 'Fluid Density (Normal)',
    section: 'Fluid Properties',
    dimension: 'density',
    decimals: 0,
    patterns: [/density/i],
    defaultUnit: 'kg/m3',
  },
  {
    id: 'pds-ph',
    label: 'Acidity / pH',
    section: 'Fluid Properties',
    dimension: 'ph',
    decimals: 1,
    patterns: [/\bph\b|acidity/i],
    defaultUnit: 'pH',
  },
  {
    id: 'pds-flow',
    label: 'Normal Flow Rate',
    section: 'Hydraulic Duty',
    dimension: 'flow',
    decimals: 2,
    patterns: [/normal\s*flow|flow\s*rate/i],
    defaultUnit: 'm3/h',
  },
  {
    id: 'pds-pressure',
    label: 'Operating Discharge Pressure',
    section: 'Operating Conditions',
    dimension: 'pressure',
    decimals: 2,
    patterns: [/discharge\s*pressure|operating.*pressure/i],
    defaultUnit: 'bar',
  },
  {
    id: 'pds-temp',
    label: 'Operating Temperature',
    section: 'Operating Conditions',
    dimension: 'temperature',
    decimals: 1,
    patterns: [/operating\s*temp/i],
    defaultUnit: '°C',
  },
  {
    id: 'pds-head',
    label: 'Differential Head (Normal)',
    section: 'Hydraulic Duty',
    dimension: 'head',
    decimals: 1,
    patterns: [/differential\s*head|\bhead\b/i],
    defaultUnit: 'm',
  },
  {
    id: 'pds-npsh',
    label: 'NPSH Available (NPSHa)',
    section: 'Hydraulic Duty',
    dimension: 'head',
    decimals: 1,
    patterns: [/npsh/i],
    defaultUnit: 'm',
  },
  {
    id: 'pds-viscosity',
    label: 'Dynamic Viscosity (Operating)',
    section: 'Fluid Properties',
    dimension: 'viscosity',
    decimals: 2,
    patterns: [/viscosity/i],
    defaultUnit: 'cP',
  },
  {
    id: 'pds-seal-flush',
    label: 'Mechanical Seal Flush Plan',
    section: 'Sealing & Auxiliaries',
    dimension: 'text',
    decimals: 0,
    patterns: [/seal\s*flush|mechanical\s*seal/i],
    defaultUnit: '',
    isText: true,
  },
];

const HX_FIELDS: FieldSpec[] = [
  {
    id: 'hx-fluid',
    label: 'Tube-Side Fluid',
    section: 'Fluid Properties',
    dimension: 'text',
    decimals: 0,
    patterns: [/tube-?side\s*fluid|fluid/i],
    defaultUnit: 'Liquid',
    isText: true,
  },
  {
    id: 'hx-ph',
    label: 'Acidity / pH',
    section: 'Fluid Properties',
    dimension: 'ph',
    decimals: 1,
    patterns: [/\bph\b|acidity/i],
    defaultUnit: 'pH',
  },
  {
    id: 'hx-pressure',
    label: 'Operating Pressure',
    section: 'Operating Conditions',
    dimension: 'pressure',
    decimals: 2,
    patterns: [/pressure/i],
    defaultUnit: 'bar',
  },
  {
    id: 'hx-temp',
    label: 'Hot-Side Upset Temp',
    section: 'Operating Conditions',
    dimension: 'temperature',
    decimals: 1,
    patterns: [/temp/i],
    defaultUnit: '°C',
  },
];

function detectWrongDocType(fullText: string, expectedKind: 'pds' | 'vendor_offer'): {
  wrong: boolean;
  detectedType?: string;
  reason?: string;
} {
  const lower = fullText.toLowerCase();
  if (expectedKind === 'pds') {
    const looksLikeVendorOffer =
      /technical bid submission|exceptions and clarifications|commercial base:|bid ref:|motor rating.*efficiency/i.test(
        fullText
      );
    if (looksLikeVendorOffer) {
      return {
        wrong: true,
        detectedType: 'Vendor Technical Bid / Quotation',
        reason: 'This file looks like a Vendor Offer PDF rather than a Process Data Sheet (PDS). Upload vendor bids in Step 3: Evaluate Vendors.',
      };
    }

    const hasAnyEngineeringTerm =
      /flow|pressure|temperature|head|npsh|density|viscosity|ph|heat\s*exchanger|pump|process\s*data/i.test(
        lower
      );
    if (!hasAnyEngineeringTerm) {
      return {
        wrong: true,
        detectedType: 'General prose / non-datasheet document',
        reason: 'No process datasheet parameters (flow, pressure, temperature, head, density) were detected in this file.',
      };
    }
  }
  return { wrong: false };
}

function extractFootnoteUpsetTemp(fullText: string, lines: ExtractedPdfLine[]): {
  value: number;
  rawLine: string;
  page: number;
  bbox?: BoundingBox;
} | null {
  const match = fullText.match(/footnote[^\n]*?(\d+(?:\.\d+)?)\s*°?\s*c\b/i);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return null;
  const foundLine = lines.find((l) => /footnote/i.test(l.text) && l.text.includes(match[1]));
  return {
    value: val,
    rawLine: foundLine?.text ?? match[0],
    page: foundLine?.page ?? 1,
    bbox: foundLine?.bbox,
  };
}

export async function parsePdsBuffer(
  buffer: Buffer,
  filename: string,
  options: { confirmMismatch?: boolean; expectedEquipment?: 'pump' | 'heat_exchanger'; aiEnabled?: boolean } = {}
): Promise<ParsedPdsResult> {
  const ext = path.extname(filename).toLowerCase().replace(/^\./, '');
  let fullText = '';
  let rows: TableRowInput[] = [];
  let pdfLines: ExtractedPdfLine[] = [];

  if (ext === 'pdf') {
    const pdfData = await extractPdfTextWithLines(buffer);
    fullText = pdfData.fullText;
    pdfLines = pdfData.lines;
    // Step 0.6: No OCR — scanned PDFs with no text layer are rejected cleanly
    const meaningfulChars = fullText.replace(/\s+/g, '').length;
    if (meaningfulChars < 20) {
      return {
        ok: false,
        isScannedPdf: true,
        scannedMessage: SCANNED_PDF_UNSUPPORTED_MESSAGE,
        rawText: '',
        equipmentType: options.expectedEquipment ?? 'pump',
        claims: [],
      };
    }
    rows = extractRowsFromPdfLines(pdfLines);
  } else if (ext === 'csv' || ext === 'txt') {
    const csvData = extractRowsFromCsv(buffer);
    rows = csvData.rows;
    fullText = csvData.fullText;
  } else if (ext === 'xlsx' || ext === 'xls') {
    const xlsData = extractRowsFromXlsx(buffer);
    rows = xlsData.rows;
    fullText = xlsData.fullText;
  } else {
    throw new Error(`Unsupported file extension: .${ext}`);
  }

  if (!options.confirmMismatch) {
    const check = detectWrongDocType(fullText, 'pds');
    if (check.wrong) {
      return {
        ok: false,
        wrongDocType: true,
        detectedType: check.detectedType,
        wrongDocReason: check.reason,
        rawText: fullText,
        equipmentType: options.expectedEquipment ?? 'pump',
        claims: [],
      };
    }
  }

  const isHx =
    options.expectedEquipment === 'heat_exchanger' ||
    /heat\s*exchanger|e-204|tube-side/i.test(fullText);
  const equipmentType: 'pump' | 'heat_exchanger' = isHx ? 'heat_exchanger' : 'pump';
  const specs = isHx ? HX_FIELDS : PUMP_FIELDS;
  const footnoteTemp = !isHx ? extractFootnoteUpsetTemp(fullText, pdfLines) : null;

  const claims: ParsedClaimDraft[] = [];

  for (const spec of specs) {
    const matchedRow = rows.find((r) => spec.patterns.some((re) => re.test(r.parameter)));
    const sourceBase = {
      doc: filename,
      page: matchedRow?.page ?? 1,
      section: spec.section,
      row: matchedRow?.rowLabel ?? undefined,
      hasBbox: Boolean(matchedRow?.hasBbox && matchedRow?.bbox),
      bbox: matchedRow?.bbox,
      rawText: matchedRow
        ? `${matchedRow.parameter}: ${matchedRow.value || '(blank)'} ${matchedRow.unit}`.trim()
        : undefined,
    };

    // Field not found in document at all
    if (!matchedRow) {
      const reason = buildEmptyReason('NOT_FOUND', {
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: spec.defaultUnit,
        rawText: '',
        normalizedValue: null,
        normalizedUnit: spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: { ...sourceBase, hasBbox: false },
        readers: [{ reader: 'Deterministic Parser', value: null, confidence: 0, notes: reason.sentence }],
        agreement: 'single_reader',
        confidence: 0,
        state: 'flagged',
        status: 'missing',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        consequence: reason.consequence,
        plainExplanation: reason.sentence,
        expertExplanation: `NOT_FOUND: ${spec.label} absent from ${filename}.`,
      });
      continue;
    }

    const rawVal = matchedRow.value.trim();
    const rawUnit = matchedRow.unit.trim();
    const rawCombined = [rawVal, rawUnit].filter(Boolean).join(' ').trim();

    // Case 1: Blank in source
    if (!rawVal || rawVal === '(blank)' || rawVal === '-') {
      const reason = buildEmptyReason('BLANK_IN_SOURCE', {
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: rawUnit || spec.defaultUnit,
        rawText: '(blank)',
        normalizedValue: null,
        normalizedUnit: rawUnit || spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: null, confidence: 1, notes: reason.sentence }],
        agreement: 'single_reader',
        confidence: 1,
        state: 'flagged',
        status: 'missing',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        consequence: reason.consequence,
        plainExplanation: reason.sentence,
        expertExplanation: `BLANK_IN_SOURCE at ${matchedRow.rowLabel}.`,
      });
      continue;
    }

    // Case 2: Text parameter
    if (spec.isText) {
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: rawVal,
        unit: rawUnit || spec.defaultUnit,
        rawText: rawCombined,
        normalizedValue: rawVal,
        normalizedUnit: rawUnit || spec.defaultUnit,
        converted: false,
        displayDecimals: 0,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: rawVal, unit: rawUnit, confidence: 0.99 }],
        agreement: 'single_reader',
        confidence: 0.99,
        state: 'draft',
        status: 'compliant',
        requiresEngineerInput: false,
        unitMissing: false,
        plainExplanation: `Extracted "${rawVal}" from ${filename} (${matchedRow.rowLabel}).`,
        expertExplanation: `Text claim extracted verbatim from ${matchedRow.rowLabel}.`,
      });
      continue;
    }

    // Case 3: Ambiguous candidate pair (e.g. "1.2 / 1.8?")
    const ambiguousPair = parseAmbiguousCandidatePair(rawVal);
    if (ambiguousPair.isAmbiguous && ambiguousPair.candidateA && ambiguousPair.candidateB) {
      const candA = ambiguousPair.candidateA;
      const candB = ambiguousPair.candidateB;
      const candUnit = rawUnit || ambiguousPair.trailingUnit || spec.defaultUnit;
      const candidates = [candA, candB];
      const reasonCode: EmptyReasonCode = options.aiEnabled ? 'READERS_DISAGREE' : 'AMBIGUOUS_VALUE';
      const reason = buildEmptyReason(reasonCode, {
        reader1Value: `${candA} ${candUnit}`.trim(),
        reader2Value: `${candB} ${candUnit}`.trim(),
        candidates,
        unit: candUnit,
        fieldId: spec.id,
        label: spec.label,
      });

      const readers: ReaderResult[] = [
        {
          reader: 'Deterministic Parser',
          value: candA,
          unit: candUnit,
          confidence: 0.52,
          notes: `Ambiguous cell "${rawVal}"`,
        },
      ];
      if (options.aiEnabled) {
        readers.push({
          reader: 'Gemini AI Reader',
          value: candB,
          unit: candUnit,
          confidence: 0.48,
          notes: 'Second candidate in ambiguous source text',
        });
      }

      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: rawUnit || spec.defaultUnit,
        rawText: rawCombined,
        normalizedValue: null,
        normalizedUnit: rawUnit || spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers,
        agreement: options.aiEnabled ? 'disagreed' : 'single_reader',
        confidence: 0.5,
        state: 'abstained',
        status: 'unclear',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        candidates,
        consequence: reason.consequence,
        plainExplanation: reason.sentence,
        expertExplanation: `Abstained on ambiguous token "${rawVal}" (${candidates.join(' vs ')}).`,
      });
      continue;
    }

    // Case 4: Parse numeric value (handle unit embedded in value token like "500 GPM (US)")
    let numText = rawVal;
    let effectiveUnit = rawUnit;
    if (!effectiveUnit) {
      const splitMatch = rawVal.match(/^([+-]?\d[\d.,]*)\s+(.+)$/);
      if (splitMatch) {
        numText = splitMatch[1];
        effectiveUnit = splitMatch[2].trim();
      }
    }

    const parsedNumVal = normalizeNumericString(numText);
    if (parsedNumVal === null) {
      const reason = buildEmptyReason('ONE_READER_ONLY', {
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: effectiveUnit || spec.defaultUnit,
        rawText: rawCombined,
        normalizedValue: null,
        normalizedUnit: spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: rawVal, confidence: 0.3, notes: 'Could not parse as number' }],
        agreement: 'single_reader',
        confidence: 0.3,
        state: 'abstained',
        status: 'unclear',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        consequence: reason.consequence,
        plainExplanation: reason.sentence,
        expertExplanation: `Could not parse "${rawVal}" as a numeric value.`,
      });
      continue;
    }

    const numVal = parsedNumVal;

    // Case 5: Missing unit on a dimensional parameter
    const def = getParamDef(spec.id);
    const unitRequired = def.dimension !== 'text' && def.dimension !== 'ph' && def.dimension !== 'none';
    if (unitRequired && !effectiveUnit) {
      const reason = buildEmptyReason('UNIT_MISSING', {
        value: numVal,
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: String(numVal),
        unit: '',
        rawText: rawCombined,
        normalizedValue: null,
        normalizedUnit: spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: String(numVal), confidence: 0.9 }],
        agreement: 'single_reader',
        confidence: 0.9,
        state: 'flagged',
        status: 'unclear',
        requiresEngineerInput: true,
        unitMissing: true,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        consequence: reason.consequence,
        plainExplanation: reason.sentence,
        expertExplanation: `UNIT_MISSING: numeric value ${numVal} without unit.`,
      });
      continue;
    }

    // Case 6: Unit conversion & dimensional check
    const unitToConvert = effectiveUnit || spec.defaultUnit;
    const conv = normalizeUnitValueServer(numVal, unitToConvert, spec.dimension);
    if (!conv.ok || conv.normalizedValue === null) {
      const reason = buildEmptyReason('OUT_OF_RANGE', {
        value: numVal,
        unit: unitToConvert,
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: unitToConvert,
        rawText: rawCombined,
        normalizedValue: null,
        normalizedUnit: spec.defaultUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: rawCombined, confidence: 0.4, notes: conv.plainSentence }],
        agreement: 'single_reader',
        confidence: 0.4,
        state: 'abstained',
        status: 'deviating',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: 'OUT_OF_RANGE',
        emptyReasonText: conv.plainSentence,
        consequence: buildConsequenceSentence('plausibility_warning', {
          fieldId: spec.id,
          label: spec.label,
          value: numVal,
          unit: unitToConvert,
        }),
        plainExplanation: conv.plainSentence,
        expertExplanation: `${conv.error ?? 'UNIT_ERROR'}: ${conv.plainSentence}`,
      });
      continue;
    }

    // Case 7: Numeric plausibility & hard bounds check
    const bounds = checkNumericBounds(spec.id, conv.normalizedValue);
    if (bounds.hardError) {
      const reason = buildEmptyReason('OUT_OF_RANGE', {
        value: conv.normalizedValue.toFixed(spec.decimals),
        unit: conv.normalizedUnit,
        fieldId: spec.id,
        label: spec.label,
      });
      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: null,
        unit: unitToConvert,
        rawText: rawCombined,
        normalizedValue: null,
        normalizedUnit: conv.normalizedUnit,
        converted: false,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [{ reader: 'Deterministic Parser', value: rawCombined, confidence: 0.5 }],
        agreement: 'single_reader',
        confidence: 0.5,
        state: 'abstained',
        status: 'deviating',
        requiresEngineerInput: true,
        unitMissing: false,
        emptyReasonCode: reason.code,
        emptyReasonText: reason.sentence,
        consequence: reason.consequence,
        plainExplanation: bounds.hardError,
        expertExplanation: `Hard bound violated: ${bounds.hardError}`,
      });
      continue;
    }

    // Case 8: Footnote conflict on operating temperature
    const hasTempConflict =
      spec.id === 'pds-temp' &&
      footnoteTemp !== null &&
      Math.abs(footnoteTemp.value - conv.normalizedValue) > 0.5;

    const unitChanged =
      unitToConvert.toLowerCase().replace(/[^a-z0-9]/g, '') !==
      conv.normalizedUnit.toLowerCase().replace(/[^a-z0-9]/g, '');

    if (hasTempConflict && footnoteTemp) {
      const optionsList: ConflictOption[] = [
        {
          id: 'opt-table',
          label: `Table ${matchedRow.rowLabel} (${conv.normalizedValue.toFixed(0)} °C Normal)`,
          value: Number(conv.normalizedValue.toFixed(1)),
          unit: '°C',
          source: `${filename} · ${matchedRow.rowLabel}`,
          choiceType: 'table_value',
          bbox: matchedRow.bbox,
        },
        {
          id: 'opt-footnote',
          label: `Footnote 1 (${footnoteTemp.value} °C Upset)`,
          value: footnoteTemp.value,
          unit: '°C',
          source: `${filename} · Footnote 1`,
          choiceType: 'footnote_value',
          bbox: footnoteTemp.bbox,
          recommended: true,
        },
      ];

      claims.push({
        id: spec.id,
        subject: spec.label,
        label: spec.label,
        section: spec.section,
        kind: 'input',
        dimension: spec.dimension,
        value: String(conv.normalizedValue),
        unit: conv.normalizedUnit,
        rawText: `${rawCombined} (Footnote: ${footnoteTemp.value} °C)`,
        normalizedValue: String(conv.normalizedValue),
        normalizedUnit: conv.normalizedUnit,
        converted: unitChanged,
        convertedFrom: unitChanged ? `${numVal} ${unitToConvert}` : undefined,
        conversionFactor: unitChanged ? conv.formulaText : undefined,
        displayDecimals: spec.decimals,
        source: sourceBase,
        readers: [
          {
            reader: 'Deterministic Parser',
            value: `${conv.normalizedValue} °C (table) / ${footnoteTemp.value} °C (footnote)`,
            unit: '°C',
            confidence: 0.99,
          },
        ],
        agreement: 'single_reader',
        confidence: 0.99,
        state: 'flagged',
        status: 'deviating',
        requiresEngineerInput: true,
        unitMissing: false,
        consequence: buildConsequenceSentence('conflict', {
          fieldId: spec.id,
          label: spec.label,
          value: footnoteTemp.value,
          unit: '°C',
        }),
        conflictType: 'table_vs_footnote',
        conflictOptions: optionsList,
        plainExplanation: `Table ${matchedRow.rowLabel} states ${conv.normalizedValue} °C, while Footnote 1 states ${footnoteTemp.value} °C upset temperature. Choose the governing value.`,
        expertExplanation: `Conflict (table_vs_footnote): ${conv.normalizedValue} °C vs ${footnoteTemp.value} °C.`,
      });
      continue;
    }

    const hasWarning = Boolean(bounds.warning);
    claims.push({
      id: spec.id,
      subject: spec.label,
      label: spec.label,
      section: spec.section,
      kind: 'input',
      dimension: spec.dimension,
      value: String(numVal),
      unit: unitToConvert,
      rawText: rawCombined,
      normalizedValue: conv.normalizedValue.toFixed(spec.decimals),
      normalizedUnit: conv.normalizedUnit,
      converted: unitChanged,
      convertedFrom: unitChanged ? `${numVal} ${unitToConvert}` : undefined,
      conversionFactor: unitChanged ? conv.formulaText : undefined,
      displayDecimals: spec.decimals,
      source: sourceBase,
      readers: [
        {
          reader: 'Deterministic Parser',
          value: String(numVal),
          unit: unitToConvert,
          confidence: 0.99,
        },
      ],
      agreement: 'single_reader',
      confidence: 0.99,
      state: hasWarning ? 'flagged' : 'draft',
      status: hasWarning ? 'unclear' : 'compliant',
      requiresEngineerInput: hasWarning,
      unitMissing: false,
      warning: bounds.warning ?? null,
      consequence: hasWarning
        ? buildConsequenceSentence('plausibility_warning', {
            fieldId: spec.id,
            label: spec.label,
            value: conv.normalizedValue.toFixed(spec.decimals),
            unit: conv.normalizedUnit,
          })
        : null,
      plainExplanation: unitChanged
        ? `Converted ${numVal} ${unitToConvert} to ${conv.normalizedValue.toFixed(spec.decimals)} ${conv.normalizedUnit} (${conv.formulaText}).`
        : `Extracted ${numVal} ${unitToConvert} from ${filename} (${matchedRow.rowLabel}).`,
      expertExplanation: `${conv.formulaText} · Source: ${matchedRow.rowLabel}`,
    });
  }

  return {
    ok: true,
    rawText: fullText,
    equipmentType,
    claims,
  };
}

export async function parseVendorOfferBuffer(
  buffer: Buffer,
  filename: string,
  vendorId: string
): Promise<ParsedVendorOfferResult> {
  const ext = path.extname(filename).toLowerCase().replace(/^\./, '');
  let fullText = '';

  if (ext === 'pdf') {
    const pdfData = await extractPdfTextWithLines(buffer);
    fullText = pdfData.fullText;
    if (fullText.replace(/\s+/g, '').length < 20) {
      return {
        ok: false,
        isScannedPdf: true,
        scannedMessage: SCANNED_PDF_UNSUPPORTED_MESSAGE,
        vendorName: vendorId,
        shortName: vendorId,
        basePriceUsd: 0,
        priceIsSynthetic: true,
        deliveryWeeks: 12,
        casingMaterial: 'Unknown',
        casingGradeRaw: 'Unknown',
        ratedHeadM: 0,
        ratedFlowM3h: 0,
        efficiencyPct: null,
        motorRatingKw: 0,
        npshRequiredM: 0,
        bepFlowM3h: 0,
        maxTempC: null,
        flangeClass: 'Unknown',
        sealFlushScope: 'Not stated',
        hydroTestCert: false,
        curvePoints: [],
        coverLetterNotes: '',
        exceptions: [],
      };
    }
  } else {
    fullText = buffer.toString('utf-8');
  }

  const pickNumber = (re: RegExp): number | null => {
    const m = fullText.match(re);
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  };

  const titleMatch = fullText.match(/(Vendor\s+[A-Z][^|\n]+)/i);
  const shortMatch = fullText.match(/Bid Ref:\s*([A-Za-z0-9\s-]+?)(?:-20\d\d|\|)/i);
  const shortName = shortMatch
    ? shortMatch[1].trim()
    : vendorId.replace('vendor-', 'Vendor ').toUpperCase();
  const vendorName = titleMatch ? titleMatch[1].replace(/Offer$/i, '').trim() : shortName;

  const price = pickNumber(/Commercial Base:\s*\$?([\d,]+(?:\.\d+)?)/i) ?? 25000;
  const deliveryWeeks = pickNumber(/Delivery:\s*(\d+)\s*weeks/i) ?? 12;

  const casingLine = fullText.match(/Casing Material\s+([^\n]+)/i)?.[1]?.trim() ?? '316L';
  const casingMaterial = /cf-?3m/i.test(casingLine)
    ? 'CF3M'
    : /316l/i.test(casingLine)
      ? '316L'
      : /304l/i.test(casingLine)
        ? '304L'
        : /304/i.test(casingLine)
          ? '304 SS'
          : casingLine.split(/\s+/)[0] ?? 'Unknown';

  const headMatch = fullText.match(/Differential Head[^\n]*?([\d.]+)\s*m\s*at\s*([\d.]+)/i);
  const ratedHeadM = headMatch ? Number(headMatch[1]) : (pickNumber(/Head[^\n]*?([\d.]+)\s*m/i) ?? 40);
  const ratedFlowM3h = headMatch ? Number(headMatch[2]) : (pickNumber(/Flow[^\n]*?([\d.]+)\s*m3\/h/i) ?? 113.5);

  const effOmitted = /Hydraulic Efficiency[^\n]*(?:omitted|not stated|n\/a|blank)/i.test(fullText);
  const efficiencyPct = effOmitted ? null : pickNumber(/Hydraulic Efficiency[^\n]*?([\d.]+)\s*%/i);

  const motorRatingKw = pickNumber(/Electric Motor Rating[^\n]*?([\d.]+)\s*kW/i) ?? 22;
  const npshRequiredM = pickNumber(/NPSH Required[^\n]*?([\d.]+)\s*m/i) ?? 3.5;
  const bepFlowM3h = pickNumber(/BEP Flow[^\n]*?([\d.]+)\s*m3\/h/i) ?? 120;

  const tempLine = fullText.match(/Max Allowable Working Temperature[^\n]*?([^\n]+)/i)?.[1] ?? '';
  const maxTempC = /omitted|not stated|blank/i.test(tempLine)
    ? null
    : pickNumber(/Max Allowable Working Temperature[^\n]*?([\d.]+)\s*°?C/i);

  const flangeClass =
    fullText.match(/Nozzle Flange Rating\s+([^\n]+)/i)?.[1]?.trim() ?? 'ASME B16.5 Class 300';
  const sealFlushScope =
    fullText.match(/Mechanical Seal & Flush Scope\s+([^\n]+)/i)?.[1]?.trim() ?? 'API Plan 53A';
  const hydroLine = fullText.match(/Hydrostatic Test Certificate\s+([^\n]+)/i)?.[1] ?? '';
  const hydroTestCert = /included|enclosed|attached/i.test(hydroLine) && !/missing|not attached/i.test(hydroLine);

  const curvePoints: Array<{ flowM3h: number; headM: number }> = [];
  const curveLine = fullText.match(/Curve Points[^\n]*?\((.+)\)/i)?.[0] ?? '';
  const ptRegex = /\(\s*([\d.]+)\s*,\s*([\d.]+)\s*\)/g;
  let pt: RegExpExecArray | null;
  while ((pt = ptRegex.exec(curveLine)) !== null) {
    curvePoints.push({ flowM3h: Number(pt[1]), headM: Number(pt[2]) });
  }
  if (curvePoints.length === 0) {
    curvePoints.push(
      { flowM3h: 0, headM: ratedHeadM * 1.25 },
      { flowM3h: ratedFlowM3h, headM: ratedHeadM }
    );
  }

  const coverIdx = fullText.search(/Exceptions and Clarifications/i);
  const coverLetterNotes =
    coverIdx >= 0 ? fullText.slice(coverIdx).replace(/Exceptions and Clarifications\s*/i, '').trim() : '';

  const exceptions = mineExceptionsFromText(coverLetterNotes || fullText, vendorId, shortName);

  return {
    ok: true,
    vendorName,
    shortName,
    basePriceUsd: price,
    priceIsSynthetic: true,
    deliveryWeeks,
    casingMaterial,
    casingGradeRaw: casingLine,
    ratedHeadM,
    ratedFlowM3h,
    efficiencyPct,
    motorRatingKw,
    npshRequiredM,
    bepFlowM3h,
    maxTempC,
    flangeClass,
    sealFlushScope,
    hydroTestCert,
    curvePoints,
    coverLetterNotes,
    exceptions,
  };
}
