import type { VendorEvaluationCell, VendorOffer } from '../src/types/datasheet.ts';

export interface ClarificationEmailRow {
  rowKey: string;
  vendorId: string;
  requirementId: string;
  mdsTag: string;
  requirement: string;
  offerSays: string;
  question: string;
  status: 'unclear' | 'missing';
  consequence?: string;
}

/**
 * Step 7: Gathers every Unclear and Missing cell for a single vendor only.
 * Never includes rows from another vendor and never puts internal consequences into the question.
 */
export function buildVendorClarificationRows(
  vendor: VendorOffer,
  evaluationCells: VendorEvaluationCell[],
  customQuestions: Record<string, string> = {}
): ClarificationEmailRow[] {
  const vendorCells = evaluationCells.filter(
    (c) => c.vendorId === vendor.id && (c.status === 'unclear' || c.status === 'missing')
  );

  return vendorCells.map((cell) => {
    const rowKey = `${vendor.id}:${cell.requirementId}`;
    const isBlankOffer =
      cell.status === 'missing' ||
      !cell.offeredDisplay ||
      /not stated|missing|blank|n\/a|—/i.test(cell.offeredDisplay);

    const offerSays = isBlankOffer ? 'not stated' : cell.offeredDisplay;
    const defaultQuestion =
      cell.status === 'missing'
        ? `Please state your offered value and documentation for ${cell.requirementLabel} against MDS requirement ${cell.requiredDisplay}.`
        : `Please clarify ${cell.requirementLabel}: your offer states "${cell.offeredDisplay}" against MDS requirement ${cell.requiredDisplay}. Confirm full compliance or supply required certification.`;

    return {
      rowKey,
      vendorId: vendor.id,
      requirementId: cell.requirementId,
      mdsTag: cell.clauseTag || cell.requirementId,
      requirement: `${cell.requirementLabel}: ${cell.requiredDisplay}`,
      offerSays,
      question: customQuestions[rowKey] ?? defaultQuestion,
      status: cell.status as 'unclear' | 'missing',
      consequence: cell.consequence,
    };
  });
}

/**
 * Builds the plain-text vendor clarification email body.
 * Explicitly excludes internal consequences and internal app links.
 */
export function buildVendorClarificationEmailText(params: {
  projectTag: string;
  vendor: VendorOffer;
  rows: ClarificationEmailRow[];
  engineerName: string;
  opening?: string;
  closing?: string;
}): { subject: string; body: string } {
  const { projectTag, vendor, rows, engineerName } = params;
  const subject = `Technical Clarification Request — ${projectTag} — ${vendor.shortName}`;

  const opening =
    params.opening ??
    `Dear ${vendor.name} Engineering Team,\n\nDuring our technical evaluation of your proposal for ${projectTag}, please clarify the following ${rows.length} item(s) where information is unclear or not stated against our Mechanical Data Sheet:`;

  const closing =
    params.closing ??
    `Please reply with written confirmation and supporting certificates referencing each MDS tag above.\n\nBest regards,\n${engineerName}\nProcess Engineer`;

  if (rows.length === 0) {
    return {
      subject,
      body: `Dear ${vendor.name} Engineering Team,\n\nThere are currently no Unclear or Missing technical items requiring clarification for ${projectTag}.\n\nBest regards,\n${engineerName}\nProcess Engineer`,
    };
  }

  const tableLines = rows.map(
    (r, idx) =>
      `${idx + 1}. MDS Tag: ${r.mdsTag}\n` +
      `   Requirement: ${r.requirement}\n` +
      `   Offer says: ${r.offerSays}\n` +
      `   Question: ${r.question}`
  );

  return {
    subject,
    body: `${opening}\n\n${tableLines.join('\n\n')}\n\n${closing}`,
  };
}
