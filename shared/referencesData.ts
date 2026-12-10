export type ReferenceKind =
  | 'Government report'
  | 'Peer-reviewed or preprint'
  | 'Standard or reference'
  | 'Public tender document'
  | 'Open dataset'
  | 'Vendor page'
  | 'Industry article';

export type ReferenceStatus = 'Unverified' | 'Opened' | 'Verified' | 'Rejected';

export type LinkCheckStatus = 'OK' | 'Redirected' | 'Blocked' | 'Not found' | 'Timeout';

export type EvidenceStrength = 'Strong' | 'Moderate' | 'Weak' | 'Vendor statement';

export type DataTierCode = 'A' | 'B' | 'C' | 'D';

export interface ReferenceModuleUsage {
  label: string;
  page: 'dashboard' | 'ingest' | 'review' | 'revisions' | 'evaluate' | 'export' | 'prooflab' | 'references';
}

export interface ReferenceSourceSeed {
  id: string;
  title: string;
  kind: ReferenceKind;
  publisher: string;
  url: string; // Starts with "https://" or equals "No link retrieved"
  noLinkNote?: string;
  supports: string;
  caution?: string;
  vendorClaim: boolean;
  usedIn: ReferenceModuleUsage[];
}

export interface TestDocumentSeed {
  id: string;
  title: string;
  sourceId: string;
  offers: string;
  usedFor: string;
  tier: DataTierCode;
  notes: string;
}

export interface ClaimEvidenceSeed {
  claimId: string;
  claimText: string;
  strength: EvidenceStrength;
  whereUsed: string;
  sourceIds: string[];
  limits: string;
}

export interface DataTierDefinition {
  tier: DataTierCode;
  title: string;
  shortLabel: string;
  description: string;
}

export const REFERENCE_KINDS: ReferenceKind[] = [
  'Government report',
  'Peer-reviewed or preprint',
  'Standard or reference',
  'Public tender document',
  'Open dataset',
  'Vendor page',
  'Industry article',
];

export const DATA_TIERS: DataTierDefinition[] = [
  {
    tier: 'A',
    title: 'Tier A · Published original',
    shortLabel: 'Published original',
    description:
      'Unmodified public datasheet, standard page, procurement guidance, or tender document downloaded directly from its publisher.',
  },
  {
    tier: 'B',
    title: 'Tier B · Modified copy',
    shortLabel: 'Modified copy',
    description:
      'Published baseline document with one explicitly labelled change planted to reproduce a known verification failure mode.',
  },
  {
    tier: 'C',
    title: 'Tier C · Open dataset or reference',
    shortLabel: 'Open dataset / reference',
    description:
      'Public research dataset, test benchmark, or engineering calculation guide (e.g., TU Darmstadt pump catalogue, DOE/HI LCC guide).',
  },
  {
    tier: 'D',
    title: 'Tier D · Synthetic, minimal, mentor-approved',
    shortLabel: 'Synthetic, minimal, mentor-approved',
    description:
      'Minimal synthetic engineering package created specifically to exercise rules, abstention, and TBE gates safely offline.',
  },
];

export const REFERENCE_SOURCES: ReferenceSourceSeed[] = [
  {
    id: 'S1',
    title: 'Mars Climate Orbiter Mishap Investigation Board Phase I Report (1999)',
    kind: 'Government report',
    publisher: 'NASA',
    url: 'https://llis.nasa.gov/llis_lib/pdf/1009464main1_0641-mr.pdf',
    supports: 'Illustrates how unverified unit mismatches between software modules cause catastrophic system failures.',
    caution: 'Spaceflight software incident; cited strictly as a well-documented unit-confusion failure mode.',
    vendorClaim: false,
    usedIn: [
      { label: 'Unit Normalization', page: 'ingest' },
      { label: 'Landing Pitch', page: 'dashboard' },
    ],
  },
  {
    id: 'S2',
    title: 'Mars Climate Orbiter team finds likely cause of loss',
    kind: 'Government report',
    publisher: 'JPL / NASA News',
    url: 'https://www.jpl.nasa.gov/news/mars-climate-orbiter-team-finds-likely-cause-of-loss/',
    supports: 'Documents the pound-force seconds vs. newton-seconds unit interface mismatch in spacecraft navigation.',
    caution: 'Spacecraft navigation case; demonstrates failure mode rather than industrial pump rework cost.',
    vendorClaim: false,
    usedIn: [
      { label: 'Unit Normalization', page: 'ingest' },
      { label: 'Landing Pitch', page: 'dashboard' },
    ],
  },
  {
    id: 'S3',
    title: 'Costs of Quality Deviations in Design and Construction, Pub 10-1 (1989, NIST record)',
    kind: 'Government report',
    publisher: 'Construction Industry Institute (NIST record)',
    url: 'https://firedoc.nist.gov/article/nHcyXYQBWEcjUZEYo6tQ',
    supports: 'Provides historical benchmark evidence on quality deviation costs in industrial design and construction.',
    caution: 'Historical 1989 study; deviation accounting definitions vary across projects.',
    vendorClaim: false,
    usedIn: [{ label: 'Landing Pitch', page: 'dashboard' }],
  },
  {
    id: 'S4',
    title: 'Inspection and Other Strategies for Assuring Quality in Government Construction (1991)',
    kind: 'Government report',
    publisher: 'National Academies',
    url: 'https://www.nationalacademies.org/read/1847/chapter/3',
    supports: 'Summarizes government construction rework percentages and inspection bottlenecks.',
    caution: '1991 report; definitions of rework differ across agencies.',
    vendorClaim: false,
    usedIn: [{ label: 'Landing Pitch', page: 'dashboard' }],
  },
  {
    id: 'S5',
    title: 'How much does field rework in construction actually cost (22 Jan 2026)',
    kind: 'Industry article',
    publisher: 'ASCE Civil Engineering Source',
    url: 'https://www.asce.org/publications-and-news/civil-engineering-source/article/2026/01/22/how-much-does-field-rework-in-construction-actually-cost',
    supports: 'Reviews reported field rework percentages across capital projects and compares study definitions.',
    caution: 'Secondary summary article; underlying project definitions of rework vary.',
    vendorClaim: false,
    usedIn: [{ label: 'Landing Pitch', page: 'dashboard' }],
  },
  {
    id: 'S6',
    title: 'Measuring the Impact of Rework on Construction Cost Performance, J. Constr. Eng. Manage. 135(3) (2009)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'ASCE / TRID record',
    url: 'https://trid.trb.org/view/884832',
    supports: 'Empirical journal analysis linking design/documentation rework to construction cost growth.',
    caution: '2009 construction dataset; project scope differs from single equipment procurement.',
    vendorClaim: false,
    usedIn: [{ label: 'Landing Pitch', page: 'dashboard' }],
  },
  {
    id: 'S7',
    title: 'Pump Life Cycle Costs: A Guide to LCC Analysis for Pumping Systems (summary, 2001)',
    kind: 'Standard or reference',
    publisher: 'Hydraulic Institute, Europump & US DOE',
    url: 'https://www1.eere.energy.gov/manufacturing/tech_assistance/pdfs/pumplcc_1001.pdf',
    supports: 'Establishes the life-cycle cost methodology comparing purchase price against operating energy and maintenance.',
    caution: 'Published in 2001; relative energy share depends on operating hours and local tariff.',
    vendorClaim: false,
    usedIn: [{ label: 'Evaluate Vendors (TCO)', page: 'evaluate' }],
  },
  {
    id: 'S8',
    title: 'Rahul et al., Automatic Information Extraction from Piping and Instrumentation Diagrams (arXiv 1901.11383, 2019)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'arXiv',
    url: 'https://arxiv.org/abs/1901.11383',
    supports: 'Demonstrates error modes in automated extraction from engineering diagrams requiring human verification.',
    vendorClaim: false,
    usedIn: [
      { label: 'Ingest & Normalize', page: 'ingest' },
      { label: 'Trust & Proof Lab', page: 'prooflab' },
    ],
  },
  {
    id: 'S9',
    title: 'Gutenbrain: An Architecture for Equipment Technical Attributes Extraction from P&IDs (SCITEPRESS 2022)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'SCITEPRESS',
    url: 'https://scitepress.org/publishedPapers/2022/115285/pdf/index.html',
    supports: 'Evaluates dual/structured attribute extraction from engineering documents and highlights ambiguity handling.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S10',
    title: 'From text to meaning: Semantic interpretation of non-standardized metadata in P&IDs',
    kind: 'Peer-reviewed or preprint',
    publisher: 'TU Eindhoven',
    url: 'https://research.tue.nl/en/publications/from-text-to-meaning-semantic-interpretation-of-non-standardized-/',
    supports: 'Supports pairing deterministic semantic rules with extracted technical text across varying sheet formats.',
    vendorClaim: false,
    usedIn: [{ label: 'Review & Approve', page: 'review' }],
  },
  {
    id: 'S11',
    title: 'Active Learning with Tabular Language Models (arXiv 2211.04128)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'arXiv',
    url: 'https://arxiv.org/pdf/2211.04128',
    supports: 'Motivates selective human-in-the-loop review on uncertain tabular extractions.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S12',
    title: 'AAS-RAIL: Improving Information Extraction for Asset Administration Shells (arXiv 2609.07334)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'arXiv',
    url: 'https://arxiv.org/pdf/2609.07334',
    supports: 'Discusses structured industrial asset data extraction into standardized schemas.',
    caution: 'Caution: recent preprint, verify.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S13',
    title: 'Geifman & El-Yaniv, Selective Classification for Deep Neural Networks (NeurIPS 2017, arXiv 1705.08500)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'NeurIPS / arXiv',
    url: 'https://arxiv.org/abs/1705.08500',
    supports: 'Foundational risk-coverage formulation for calibrated abstention when reader confidence is low.',
    vendorClaim: false,
    usedIn: [
      { label: 'Ingest & Normalize', page: 'ingest' },
      { label: 'Trust & Proof Lab', page: 'prooflab' },
    ],
  },
  {
    id: 'S14',
    title: 'Geifman & El-Yaniv, SelectiveNet (ICML 2019, arXiv 1901.09192)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'ICML / arXiv',
    url: 'https://arxiv.org/abs/1901.09192',
    supports: 'Establishes coverage-vs-accuracy trade-offs used in the abstention scorecard.',
    vendorClaim: false,
    usedIn: [{ label: 'Trust & Proof Lab', page: 'prooflab' }],
  },
  {
    id: 'S15',
    title: 'CF3M Alloy Page (cast and wrought stainless designations)',
    kind: 'Industry article',
    publisher: 'Metaltek',
    url: 'https://metaltek.com/alloy/stainless-steel-austenitic-mtek-316l',
    supports: 'Explains relationship and differences between cast CF3M and wrought 316L stainless grades.',
    caution: 'Caution: confirm against the standard or primary source.',
    vendorClaim: false,
    usedIn: [
      { label: 'Evaluate Vendors (Materials)', page: 'evaluate' },
      { label: 'Review & Approve', page: 'review' },
    ],
  },
  {
    id: 'S16',
    title: 'US NRC Correspondence ML17313A844 (Material equivalence & ASME/ASTM cast-wrought grades)',
    kind: 'Government report',
    publisher: 'US Nuclear Regulatory Commission',
    url: 'https://www.nrc.gov/docs/ML1731/ML17313A844.pdf',
    supports: 'Regulatory material correspondence addressing cast CF3M/CF8M vs. wrought 316L/316 requirements.',
    vendorClaim: false,
    usedIn: [
      { label: 'Evaluate Vendors (Materials)', page: 'evaluate' },
      { label: 'Review & Approve', page: 'review' },
    ],
  },
  {
    id: 'S17',
    title: 'Grundfos eCademy, About pump curves, Module 4',
    kind: 'Vendor page',
    publisher: 'Grundfos',
    url: 'https://www.grundfos.com/content/dam/global/page-assets/learn/ecademy/pdfs/us-course-36-about-pump-curves-module-4.pdf',
    supports: 'Explains H-Q curve behavior, Best Efficiency Point (BEP), and pump acceptance tolerance bands.',
    caution: 'Caution: confirm against the standard or primary source.',
    vendorClaim: true,
    usedIn: [{ label: 'Evaluate Vendors (Curves & Tolerance)', page: 'evaluate' }],
  },
  {
    id: 'S18',
    title: 'Pump System Test Instances and Electronical Pump Catalogues (296 pump types)',
    kind: 'Open dataset',
    publisher: 'TU Darmstadt (TUdatalib)',
    url: 'https://tudatalib.ulb.tu-darmstadt.de/bitstreams/17ce0b91-c878-4c6b-82c9-16d1894377b7/download',
    supports: 'Provides open benchmark pump curve datasets for verifying H-Q curve physics and BEP zones.',
    vendorClaim: false,
    usedIn: [{ label: 'Evaluate Vendors (H-Q Curves)', page: 'evaluate' }],
  },
  {
    id: 'S19',
    title: 'ASME B73.1-2012 Page noting the free ASME B73 fillable pump data sheet',
    kind: 'Standard or reference',
    publisher: 'ANSI / ASME Webstore',
    url: 'https://webstore.ansi.org/standards/asme/asmeb732012',
    supports: 'Defines standard chemical horizontal centrifugal pump datasheet field structure for MDS templates.',
    vendorClaim: false,
    usedIn: [{ label: 'Review & Approve', page: 'review' }],
  },
  {
    id: 'S20',
    title: 'BHEL Tender 2731100015 Technical Document (Stainless steel pump with VVVF drive)',
    kind: 'Public tender document',
    publisher: 'Bharat Heavy Electricals Limited (BHEL)',
    url: 'https://tenders.bhel.com/sites/default/files/2731100015_Tech_doc.pdf',
    supports: 'Real public tender specifying three pump duties (40, 12, 160 m3/hr at 50, 40, 50 m) and 304L+ metallurgy.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S21',
    title: 'BHEL Specification FP60317 R04 (Absorber slurry recirculation pump)',
    kind: 'Public tender document',
    publisher: 'BHEL',
    url: 'https://tenders.bhel.com/sites/default/files/FP60317-R04.pdf',
    supports: 'Real public revisioned specification demonstrating cross-revision engineering attribute comparison.',
    vendorClaim: false,
    usedIn: [{ label: 'Revision Ripple', page: 'revisions' }],
  },
  {
    id: 'S22',
    title: 'BHEL Enquiry 500990551 Pump Data Sheet (.doc)',
    kind: 'Public tender document',
    publisher: 'BHEL',
    url: 'https://tenders.bhel.com/sites/default/files/BHEL%20Enq%20500990551%20Pump%20Data%20Sheet.doc',
    supports: 'Real enquiry pump datasheet illustrating tabular layout and revision block parsing.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S23',
    title: 'Moldova Public Procurement Storage Technical Data Sheet (250 m3/h @ 125 m)',
    kind: 'Public tender document',
    publisher: 'Moldova Public Procurement (mtender.gov.md)',
    url: 'https://storage.mtender.gov.md/get/aad58b91-0afa-4349-9ed4-123466d49b59-1723127887820',
    supports: 'Vendor-style tender datasheet test target at 250 m3/h and 125 m head.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S24',
    title: 'Horizontal Centrifugal Pump Data Sheet Template (.docx)',
    kind: 'Public tender document',
    publisher: 'Saudi Expenditure & Projects Efficiency Authority (expro.gov.sa)',
    url: 'https://expro.gov.sa/api/uploads/Horizontal%20Centrifugal%20Pump%20Data%20Sheet%20Template.docx',
    supports: 'Public government datasheet template used as a missing-field baseline.',
    vendorClaim: false,
    usedIn: [{ label: 'Ingest & Normalize', page: 'ingest' }],
  },
  {
    id: 'S25',
    title: 'State Bank of Pakistan Technical Evaluation Report (13 Feb 2024)',
    kind: 'Public tender document',
    publisher: 'State Bank of Pakistan',
    url: 'https://www.sbp.org.pk/tenders/EvalReport/2024/Eva-13-Feb-24.pdf',
    supports: 'Illustrates multi-bidder requirement-by-requirement TBE compliance matrix format.',
    vendorClaim: false,
    usedIn: [{ label: 'Evaluate Vendors', page: 'evaluate' }],
  },
  {
    id: 'S26',
    title: 'IIT Kanpur CSP-06 Technical Evaluation Committee Report Form',
    kind: 'Public tender document',
    publisher: 'IIT Kanpur',
    url: 'https://www.iitk.ac.in/centralstores/data/CSP-06.pdf',
    supports: 'Provides public committee evaluation sign-off and deviation summary report structure.',
    vendorClaim: false,
    usedIn: [{ label: 'Export & Clarify', page: 'export' }],
  },
  {
    id: 'S27',
    title: 'Bid Evaluation Procurement Guidance Note',
    kind: 'Standard or reference',
    publisher: 'Asian Development Bank (ADB)',
    url: 'https://www.adb.org/sites/default/files/bid-evaluation-procurement-guidance-note.pdf',
    supports: 'Establishes standard treatment of minor vs. material deviations and post-bid technical clarifications.',
    vendorClaim: false,
    usedIn: [
      { label: 'Export & Clarify', page: 'export' },
      { label: 'Evaluate Vendors', page: 'evaluate' },
    ],
  },
  {
    id: 'S28',
    title: 'IISc Tender Text on Justified Deviations (Vacuum Furnace Tender)',
    kind: 'Public tender document',
    publisher: 'Indian Institute of Science (IISc)',
    url: 'https://www.iisc.ac.in/wp-content/uploads/2021/09/Pramod_Kumar_Vacuum_furnace-20-09-2021.pdf',
    supports: 'Illustrates formal tender language permitting justified technical deviations when documented.',
    caution: 'Caution: different equipment, used only for deviation wording.',
    vendorClaim: false,
    usedIn: [{ label: 'Export & Clarify', page: 'export' }],
  },
  {
    id: 'S29',
    title: 'Technical Bid Evaluation Guide',
    kind: 'Vendor page',
    publisher: 'OdysseyGPT',
    url: 'https://odysseygpt.ai/resources/guides/technical-bid-evaluation',
    supports: 'Documents existing commercial tooling workflows for technical bid comparison.',
    caution: 'Vendor marketing/product statement; not independently verified.',
    vendorClaim: true,
    usedIn: [{ label: 'References and Proof', page: 'references' }],
  },
  {
    id: 'S30',
    title: 'TBE Automation Solution Page',
    kind: 'Vendor page',
    publisher: 'Pathnovo',
    url: 'https://pathnovo.com/solutions/procurement-intelligence/tbe-automation',
    supports: 'Shows commercial positioning of automated procurement technical bid evaluation tools.',
    caution: 'Vendor marketing/product statement; not independently verified.',
    vendorClaim: true,
    usedIn: [{ label: 'References and Proof', page: 'references' }],
  },
  {
    id: 'S31',
    title: 'RFP Presales Abstraction Case Study',
    kind: 'Vendor page',
    publisher: 'Botminds',
    url: 'https://www.botminds.ai/usecase/rfp-presales-abstraction',
    supports: 'Illustrates vendor-reported extraction workflows for RFP/datasheet specification checks.',
    caution: 'Vendor case study; not independently verified.',
    vendorClaim: true,
    usedIn: [{ label: 'References and Proof', page: 'references' }],
  },
  {
    id: 'S32',
    title: 'CM-PE-510 Procedure for Technical Evaluation of Quotations',
    kind: 'Industry article',
    publisher: 'Red Bag',
    url: 'https://www.red-bag.com/general-procedures/67-cm-pe-510-procedure-for-technical-evaluation-of-quotations.html',
    supports: 'Outlines EPC engineering workflow for issuing technical clarifications (TQs) before award.',
    vendorClaim: false,
    usedIn: [{ label: 'Export & Clarify', page: 'export' }],
  },
  {
    id: 'S33',
    title: 'Chen et al., Metamorphic Testing: A Review of Challenges and Opportunities (ACM Computing Surveys, 2018)',
    kind: 'Peer-reviewed or preprint',
    publisher: 'ACM Computing Surveys',
    url: 'No link retrieved',
    noLinkNote: 'No link retrieved; look up the DOI before citing.',
    supports: 'Defines metamorphic invariance relations used in the Metamorphic Self-Audit suite.',
    caution: 'No link retrieved; look up the DOI before citing.',
    vendorClaim: false,
    usedIn: [{ label: 'Trust & Proof Lab', page: 'prooflab' }],
  },
  {
    id: 'S34',
    title: 'NIST Special Publication 811: Guide for the Use of the International System of Units (SI)',
    kind: 'Standard or reference',
    publisher: 'NIST',
    url: 'No link retrieved',
    noLinkNote: 'No link retrieved; look up the current edition before citing.',
    supports: 'Authoritative SI conversion factors and unit formatting conventions.',
    caution: 'No link retrieved; look up the current edition before citing.',
    vendorClaim: false,
    usedIn: [
      { label: 'Unit Normalization', page: 'ingest' },
      { label: 'Trust & Proof Lab', page: 'prooflab' },
    ],
  },
];

export const TEST_DOCUMENTS: TestDocumentSeed[] = [
  {
    id: 'D-01',
    title: 'ASME B73 free fillable pump data sheet',
    sourceId: 'S19',
    offers: '1 template',
    usedFor: 'Master field list for the MDS template',
    tier: 'A',
    notes: 'Published ASME B73.1 datasheet form reference',
  },
  {
    id: 'D-02',
    title: 'BHEL enquiry pump data sheet (Word .doc)',
    sourceId: 'S22',
    offers: 'Enquiry 500990551',
    usedFor: 'Layout and revision table parsing',
    tier: 'A',
    notes: 'Public enquiry document showing revision table formatting',
  },
  {
    id: 'D-03',
    title: 'BHEL tender 2731100015, stainless steel pump with VVVF drive',
    sourceId: 'S20',
    offers: '3 duties (40, 12, 160 m3/hr; heads 50, 40, 50 m)',
    usedFor: 'Three-pump table (flows 40, 12, 160 m3/hr, heads 50, 40, 50 m), material 304L or better',
    tier: 'A',
    notes: 'Public multi-pump technical specification',
  },
  {
    id: 'D-04',
    title: 'BHEL specification FP60317 R04, absorber slurry recirculation pump',
    sourceId: 'S21',
    offers: 'Revision R04 spec',
    usedFor: 'Revision comparison',
    tier: 'A',
    notes: 'Slurry recirculation pump revisioned specification',
  },
  {
    id: 'D-05',
    title: 'Technical data sheet attached to Moldovan public tender (250 m3/h @ 125 m)',
    sourceId: 'S23',
    offers: '1 offer (250 m3/h at 125 m)',
    usedFor: 'Vendor-style datasheet parsing',
    tier: 'A',
    notes: 'Public procurement storage attachment',
  },
  {
    id: 'D-06',
    title: 'Horizontal centrifugal pump data sheet template (Saudi government domain)',
    sourceId: 'S24',
    offers: '1 blank template (.docx)',
    usedFor: 'Missing-field baseline',
    tier: 'A',
    notes: 'Exercises blank/missing parameter detection without guessing',
  },
  {
    id: 'D-07',
    title: 'State Bank of Pakistan technical evaluation report',
    sourceId: 'S25',
    offers: 'TBE report format',
    usedFor: 'Matrix format',
    tier: 'A',
    notes: 'Public multi-bidder evaluation report layout',
  },
  {
    id: 'D-08',
    title: 'IIT Kanpur technical evaluation committee report form',
    sourceId: 'S26',
    offers: 'Committee form CSP-06',
    usedFor: 'Report format',
    tier: 'A',
    notes: 'Public committee TBE summary structure',
  },
  {
    id: 'D-09',
    title: 'Tender text on justified deviations (IISc)',
    sourceId: 'S28',
    offers: '1 tender PDF',
    usedFor: 'Deviation rules',
    tier: 'A',
    notes: 'Equipment is a vacuum furnace, not a pump; used strictly for deviation wording',
  },
  {
    id: 'D-10',
    title: 'TU Darmstadt open pump catalogue dataset (296 pump types)',
    sourceId: 'S18',
    offers: '296 pump types',
    usedFor: 'Curves and physics tests',
    tier: 'C',
    notes: 'Open research dataset for pump H-Q curves and hydraulics',
  },
  {
    id: 'D-11',
    title: 'Grundfos pump curve module (Module 4)',
    sourceId: 'S17',
    offers: 'Training module 4',
    usedFor: 'Tolerance bands',
    tier: 'C',
    notes: 'Vendor training material; confirm final acceptance bands against ISO 9906',
  },
  {
    id: 'D-12',
    title: 'DOE, Hydraulic Institute and Europump life-cycle cost guide',
    sourceId: 'S7',
    offers: 'LCC summary guide',
    usedFor: 'Cost adjuster',
    tier: 'C',
    notes: '2001 guide basis for transparent TCO energy + maintenance adjustment',
  },
  {
    id: 'D-13',
    title: 'NASA Mars Climate Orbiter report',
    sourceId: 'S1',
    offers: 'Phase I report',
    usedFor: 'Unit-error motivation',
    tier: 'A',
    notes: 'Motivates strict dimensional analysis and SI conversion',
  },
  {
    id: 'D-14',
    title: 'Cast and wrought stainless mapping (CF3M / 316L)',
    sourceId: 'S15, S16',
    offers: 'Alloy equivalence seed',
    usedFor: 'Materials seed list',
    tier: 'C',
    notes: 'Confirm final material acceptance against ASTM primary standards',
  },
];

export const CLAIMS_EVIDENCE: ClaimEvidenceSeed[] = [
  {
    claimId: 'CE-01',
    claimText: 'Unit confusion has caused a documented, costly failure',
    strength: 'Strong',
    whereUsed: 'Landing Pitch, Unit Normalization',
    sourceIds: ['S1', 'S2'],
    limits: 'Space software incident; demonstrates the failure mode only.',
  },
  {
    claimId: 'CE-02',
    claimText:
      'Published estimates of construction rework range from under 1 percent to over 12 percent of project cost',
    strength: 'Moderate',
    whereUsed: 'Landing Pitch, Problem Framing',
    sourceIds: ['S3', 'S4', 'S5', 'S6'],
    limits: 'Studies use different definitions of rework and include older historical datasets.',
  },
  {
    claimId: 'CE-03',
    claimText: 'For high-use pumps, lifetime energy and maintenance often exceed purchase price',
    strength: 'Moderate',
    whereUsed: 'Evaluate Vendors (Transparent TCO Adjuster)',
    sourceIds: ['S7'],
    limits: '2001 industry guide; actual ratio depends on duty hours, efficiency delta, and power tariff.',
  },
  {
    claimId: 'CE-04',
    claimText: 'Automatic extraction needs human review and abstention',
    strength: 'Strong',
    whereUsed: 'Ingest & Normalize, Proof Lab Abstention Scorecard',
    sourceIds: ['S8', 'S9', 'S11', 'S13', 'S14'],
    limits: 'Most benchmark studies target P&IDs or general tables rather than process pump datasheets.',
  },
  {
    claimId: 'CE-05',
    claimText: 'Deterministic rules around machine reading help in new formats',
    strength: 'Moderate',
    whereUsed: 'Review & Approve (Rule Studio)',
    sourceIds: ['S10'],
    limits: 'Demonstrated on non-standardized P&ID metadata; format coverage still requires validation.',
  },
  {
    claimId: 'CE-06',
    claimText: 'Cast and wrought stainless grades are related but not identical',
    strength: 'Moderate',
    whereUsed: 'Evaluate Vendors (Materials Ontology)',
    sourceIds: ['S15', 'S16'],
    limits: 'Confirm chemistry, carbon limits, and ferrite number requirements against ASTM A351 / A240.',
  },
  {
    claimId: 'CE-07',
    claimText: 'Pump performance tolerance classes exist',
    strength: 'Vendor statement',
    whereUsed: 'Evaluate Vendors (H-Q Curves & Tolerance Bands)',
    sourceIds: ['S17'],
    limits: 'Vendor training document; confirm acceptance grade tolerances directly in ISO 9906.',
  },
  {
    claimId: 'CE-08',
    claimText: 'Buyers allow justified deviations; evaluators issue clarifications',
    strength: 'Moderate',
    whereUsed: 'Export & Clarify (Deviation Register & TQs)',
    sourceIds: ['S28', 'S32', 'S27'],
    limits: 'S28 covers different equipment (vacuum furnace); used only for deviation wording alongside procurement guides.',
  },
  {
    claimId: 'CE-09',
    claimText: 'Similar bid-evaluation tools exist',
    strength: 'Vendor statement',
    whereUsed: 'References and Proof (Competitive Context)',
    sourceIds: ['S29', 'S30', 'S31'],
    limits: 'Self-reported vendor marketing statements; not independently verified.',
  },
];

export function isLinkableUrl(url: string | null | undefined): boolean {
  return typeof url === 'string' && url.trim().toLowerCase().startsWith('https://');
}

export function isValidReferenceSourceId(id: string): boolean {
  return REFERENCE_SOURCES.some((s) => s.id.toUpperCase() === id.trim().toUpperCase());
}

export function findReferenceById(id: string): ReferenceSourceSeed | undefined {
  const norm = id.trim().toUpperCase();
  return REFERENCE_SOURCES.find((s) => s.id === norm);
}
