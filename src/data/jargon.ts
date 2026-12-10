export interface GlossaryEntry {
  term: string;
  fullName: string;
  definition: string;
}

export const ENGINEERING_GLOSSARY: Record<string, GlossaryEntry> = {
  PDS: {
    term: 'PDS',
    fullName: 'Process Data Sheet',
    definition: 'The initial specification from process engineers describing what the fluid is and the flow, pressure, and temperature needed.',
  },
  MDS: {
    term: 'MDS',
    fullName: 'Mechanical Data Sheet',
    definition: 'The equipment specification sent to vendors, adding mechanical design margins, materials, flanges, and safety rules.',
  },
  TBE: {
    term: 'TBE',
    fullName: 'Technical Bid Evaluation',
    definition: 'A side-by-side engineering audit comparing vendor offers against every approved MDS requirement.',
  },
  NPSH: {
    term: 'NPSH',
    fullName: 'Net Positive Suction Head',
    definition: 'Available suction pressure margin above the liquid vapour pressure so the pump does not cavitate or damage its impeller.',
  },
  BEP: {
    term: 'BEP',
    fullName: 'Best Efficiency Point',
    definition: 'The flow rate where a centrifugal pump runs with peak hydraulic efficiency and minimal vibration.',
  },
  TQ: {
    term: 'TQ',
    fullName: 'Technical Query',
    definition: 'A formal numbered question sent to a vendor to resolve missing, unclear, or conflicting bid details before purchase.',
  },
  'Deviation Register': {
    term: 'Deviation Register',
    fullName: 'Deviation Register',
    definition: 'A tracked list of every place where a vendor offer falls short of or differs from the approved MDS.',
  },
  'Calibrated Abstention': {
    term: 'Calibrated Abstention',
    fullName: 'Calibrated Abstention',
    definition: 'Refusing to auto-fill a field when two document readers disagree or units are ambiguous, leaving it for human sign-off.',
  },
};
