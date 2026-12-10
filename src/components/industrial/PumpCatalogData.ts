export type PumpDutyCategory =
  | 'All'
  | 'Centrifugal Process'
  | 'Multistage'
  | 'Slurry'
  | 'Submersible'
  | 'Chemical Process';

export interface PumpSeriesSpec {
  id: string;
  index: string;
  code: string;
  name: string;
  category: Exclude<PumpDutyCategory, 'All'>;
  standard: string;
  metallurgy: string;
  summary: string;
  maxFlow: string;
  maxHead: string;
  npshr: string;
  tempRange: string;
  efficiencyBep: string;
  image: string;
  imageAlt: string;
  targetPage: 'dashboard' | 'ingest' | 'review' | 'evaluate';
}

export const PUMP_DUTY_CATEGORIES: PumpDutyCategory[] = [
  'All',
  'Centrifugal Process',
  'Multistage',
  'Slurry',
  'Submersible',
  'Chemical Process',
];

export const PUMP_SERIES_CATALOG: PumpSeriesSpec[] = [
  {
    id: 'oh2-process',
    index: '01',
    code: 'DSF-OH2 // P-101A',
    name: 'Centerline-Mounted Heavy Process Pump',
    category: 'Centrifugal Process',
    standard: 'API 610 (OH2)',
    metallurgy: 'ASTM A351 CF3M / 316L SS',
    summary:
      'Single-stage overhung centerline-supported pump engineered for high-temperature hydrocarbon, acidic wastewater, and continuous refinery duty.',
    maxFlow: '2,400 m³/h',
    maxHead: '180 m',
    npshr: '3.2 m',
    tempRange: '-40 to +260 °C',
    efficiencyBep: '84.5%',
    image: '/src/assets/images/pump-centrifugal-oh2.jpg',
    imageAlt: 'API 610 OH2 centerline-mounted stainless steel centrifugal process pump',
    targetPage: 'review',
  },
  {
    id: 'bb4-multistage',
    index: '02',
    code: 'DSF-BB4 // MS-400',
    name: 'Ring-Section High-Pressure Multistage',
    category: 'Multistage',
    standard: 'API 610 (BB4) / ISO 5199',
    metallurgy: 'Duplex SS 2205 / 1.4462',
    summary:
      'Between-bearings segmental multistage architecture for boiler feedwater, RO desalination energy recovery, and high-head pipeline boosting.',
    maxFlow: '850 m³/h',
    maxHead: '640 m',
    npshr: '4.1 m',
    tempRange: '0 to +180 °C',
    efficiencyBep: '82.0%',
    image: '/src/assets/images/pump-multistage-bb4.jpg',
    imageAlt: 'API 610 BB4 high-pressure horizontal ring-section multistage pump',
    targetPage: 'evaluate',
  },
  {
    id: 'hd-slurry',
    index: '03',
    code: 'DSF-SL // HD-220',
    name: 'Heavy-Duty Abrasive Slurry Centrifugal',
    category: 'Slurry',
    standard: 'HI 12.1–12.6 / ISO 5199',
    metallurgy: 'Ni-Hard 4 / 27% Cr-Iron',
    summary:
      'Thick-walled sacrificial casing and wide-passage shrouded impeller designed for dense tailings, cyclone feed, and coarse mineral transport.',
    maxFlow: '3,100 m³/h',
    maxHead: '95 m',
    npshr: '4.8 m',
    tempRange: '0 to +110 °C',
    efficiencyBep: '76.5%',
    image: '/src/assets/images/pump-slurry-hd.jpg',
    imageAlt: 'Heavy-duty mining abrasive slurry centrifugal pump with bolted casing',
    targetPage: 'evaluate',
  },
  {
    id: 'vs4-submersible',
    index: '04',
    code: 'DSF-VS4 // SUB-90',
    name: 'Vertical Sump & Wet-Pit Submersible',
    category: 'Submersible',
    standard: 'ISO 5199 / EN 12050',
    metallurgy: 'Super Duplex 2507 / SiC Seal',
    summary:
      'Hermetically sealed twin-mechanical-seal wet-pit unit with thermal stator probes for stormwater lift stations, brine sumps, and raw intake.',
    maxFlow: '1,650 m³/h',
    maxHead: '72 m',
    npshr: '2.4 m',
    tempRange: '0 to +65 °C',
    efficiencyBep: '79.0%',
    image: '/src/assets/images/pump-submersible-vs4.jpg',
    imageAlt: 'Vertical submersible wet-pit industrial sump pump in super duplex steel',
    targetPage: 'ingest',
  },
  {
    id: 'iso-chemical',
    index: '05',
    code: 'DSF-CP // P-102',
    name: 'Back-Pull-Out Chemical Transfer Pump',
    category: 'Chemical Process',
    standard: 'ISO 5199 / DIN EN 22858',
    metallurgy: 'Hastelloy C-276 / CF8M',
    summary:
      'Modular chemical process pump featuring API 682 Plan 53A pressurized dual seals and low-NPSHr investment-cast open impeller.',
    maxFlow: '1,120 m³/h',
    maxHead: '145 m',
    npshr: '2.1 m',
    tempRange: '-30 to +190 °C',
    efficiencyBep: '81.2%',
    image: '/src/assets/images/pump-chemical-iso.jpg',
    imageAlt: 'ISO 5199 back-pull-out chemical process pump with API 682 mechanical seal',
    targetPage: 'dashboard',
  },
];

export interface MetallurgySubsystem {
  id: 'impeller' | 'sealing' | 'hydraulics';
  index: string;
  callout: string;
  title: string;
  standard: string;
  description: string;
  specs: Array<{ label: string; value: string; unit?: string }>;
}

export const METALLURGY_SUBSYSTEMS: MetallurgySubsystem[] = [
  {
    id: 'impeller',
    index: '01',
    callout: 'ZONE A · WETTED END',
    title: 'Precision-Cast Impeller & Casing Metallurgy',
    standard: 'ASTM A351 CF3M / EN 1.4404',
    description:
      'Every wetted pressure boundary is verified against fluid pH, chloride concentration, and corrosion allowance before vendor evaluation. Material substitutions (e.g., 304 SS vs. 316L) are flagged automatically.',
    specs: [
      { label: 'Casing Material', value: 'ASTM A351 CF3M', unit: '(316L)' },
      { label: 'Corrosion Allowance', value: '3.0', unit: 'mm' },
      { label: 'Dynamic Balance Grade', value: 'ISO 1940 G2.5', unit: '' },
      { label: 'Hydrostatic Test', value: '1.5 × MAWP', unit: '(bar g)' },
    ],
  },
  {
    id: 'sealing',
    index: '02',
    callout: 'ZONE B · SHAFT SEALING',
    title: 'API 682 Cartridge Mechanical Seal & Flush Plans',
    standard: 'API 682 4th Ed. · Plan 11 / 53A',
    description:
      'Silicon carbide vs. carbon-graphite seal faces paired with verified flush piping scope. Missing seal flush plans block MDS release until an engineer confirms API 682 compliance.',
    specs: [
      { label: 'Seal Chamber', value: 'API 610 Big Bore', unit: '' },
      { label: 'Primary / Mating Ring', value: 'SiC / Carbon', unit: '' },
      { label: 'Flush Arrangement', value: 'Plan 11 / 53A', unit: '' },
      { label: 'Bearing L10h Life', value: '> 40,000', unit: 'hrs' },
    ],
  },
  {
    id: 'hydraulics',
    index: '03',
    callout: 'ZONE C · HYDRAULIC ENVELOPE',
    title: 'H-Q Curve, NPSHa Margin & Motor Sizing Check',
    standard: 'API 610 §6.1.2 · HI 9.6.1',
    description:
      'Deterministic hydraulic power equations verify absorbed shaft power against nameplate motor rating plus API 610 margin—exposing undersized vendor driver bids immediately.',
    specs: [
      { label: 'BEP Operating Window', value: '70% – 120%', unit: 'Q_BEP' },
      { label: 'NPSH Margin (NPSHa/NPSHr)', value: '>= 1.30', unit: 'ratio' },
      { label: 'Motor Driver Margin', value: '110% – 125%', unit: 'P_shaft' },
      { label: 'Evaluation Horizon', value: '8,000 h/yr × 10', unit: 'yrs' },
    ],
  },
];

export interface MaterialMatrixRow {
  grade: string;
  standard: string;
  tensileMpa: string;
  maxTempC: string;
  serviceProfile: string;
}

export const MATERIAL_MATRIX: MaterialMatrixRow[] = [
  {
    grade: '316L / CF3M',
    standard: 'ASTM A351',
    tensileMpa: '485 MPa',
    maxTempC: '260 °C',
    serviceProfile: 'Acidic process, chlorides < 200 ppm',
  },
  {
    grade: 'Duplex 2205',
    standard: 'ASTM A890 4A',
    tensileMpa: '655 MPa',
    maxTempC: '280 °C',
    serviceProfile: 'Brine, seawater, high-pressure RO',
  },
  {
    grade: 'Ni-Hard 4',
    standard: 'ASTM A532 II-D',
    tensileMpa: '450 MPa',
    maxTempC: '110 °C',
    serviceProfile: 'Coarse abrasive mineral slurry',
  },
  {
    grade: 'Carbon Steel WCB',
    standard: 'ASTM A216',
    tensileMpa: '485 MPa',
    maxTempC: '400 °C',
    serviceProfile: 'Non-corrosive hydrocarbon & BFW',
  },
];

export interface IndustryApplication {
  index: string;
  sector: string;
  duty: string;
  standards: string;
  envelope: string;
}

export const INDUSTRY_APPLICATIONS: IndustryApplication[] = [
  {
    index: '01',
    sector: 'Petrochemical & Refining',
    duty: 'Hydrocarbon bottoms, sour water stripping, and acidic transfer loops under continuous 24/7 duty.',
    standards: 'API 610 / API 682',
    envelope: 'Q <= 2,400 m³/h · T <= 260 °C',
  },
  {
    index: '02',
    sector: 'Mining & Mineral Processing',
    duty: 'High-solids mill discharge, hydrocyclone feed, and tailings transport with sacrificial wear liners.',
    standards: 'HI 12.1 / ASTM A532',
    envelope: 'Q <= 3,100 m³/h · SG <= 1.65',
  },
  {
    index: '03',
    sector: 'Desalination & Water Treatment',
    duty: 'High-pressure SWRO feed, brine reject boosting, and raw seawater intake wet-pit stations.',
    standards: 'ISO 5199 / Duplex 2205',
    envelope: 'TDH <= 640 m · 84% BEP',
  },
  {
    index: '04',
    sector: 'Power Generation & Steam',
    duty: 'Multistage boiler feedwater, condensate extraction, and closed-loop auxiliary cooling water.',
    standards: 'API 610 BB4 / ASME B73.1',
    envelope: 'P <= 100 bar · L10h > 40k h',
  },
  {
    index: '05',
    sector: 'Industrial HVAC & District Cooling',
    duty: 'Primary chilled-water circulation and condenser loops optimized for 10-year lifetime kWh cost.',
    standards: 'ISO 5199 / IE4 Drive',
    envelope: '8,000 h/yr TCO Verified',
  },
];
