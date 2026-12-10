import fs from 'fs';
import path from 'path';
import PDFDocument from '../lib/pdfkit.ts';

export const SEED_FILES_DIR = path.resolve(process.cwd(), 'server', 'seed', 'files');

function writePdfFile(
  filePath: string,
  buildFn: (doc: InstanceType<typeof PDFDocument>) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    buildFn(doc);
    doc.end();
    stream.on('finish', () => resolve());
    stream.on('error', reject);
  });
}

function drawPumpPdsPdf(
  doc: InstanceType<typeof PDFDocument>,
  rev: 'Rev A' | 'Rev B',
  upsetTemp: number
) {
  doc.fontSize(9).fillColor('#475569').text('SYNTHETIC DATA: SANITIZED FOR DEMONSTRATION', 42, 36);
  doc.fontSize(16).fillColor('#0B2545').text(`Process Data Sheet — Centrifugal Pump P-101A (${rev})`, 42, 54);
  doc.fontSize(10).fillColor('#334155').text('Service: Acidic Wastewater Transfer | Tag: P-101A | Page 1 of 1', 42, 76);

  doc.moveTo(42, 96).lineTo(552, 96).strokeColor('#0B2545').lineWidth(1.5).stroke();

  // Table header
  const startY = 108;
  doc.fontSize(9).fillColor('#0F172A');
  doc.text('Row', 44, startY);
  doc.text('Parameter', 88, startY);
  doc.text('Value', 330, startY);
  doc.text('Unit', 450, startY);
  doc.moveTo(42, startY + 14).lineTo(552, startY + 14).strokeColor('#CBD5E1').lineWidth(1).stroke();

  const rows: Array<[string, string, string, string]> = [
    ['Row 1', 'Service / Fluid Name', 'Acidic Wastewater', 'Liquid'],
    ['Row 2', 'Fluid Density (Normal)', '1000', 'kg/m3'],
    ['Row 3', 'Acidity / pH', '3.5', 'pH'],
    ['Row 4', 'Normal Flow Rate', '500', 'GPM (US)'],
    ['Row 5', 'Operating Discharge Pressure', '4.0', 'bar(g)'],
    ['Row 6', 'Operating Temperature', '85', '°C'],
    ['Row 7', 'Differential Head (Normal)', '40', 'm'],
    ['Row 8', 'NPSH Available (NPSHa)', '6.2', 'm'],
    ['Row 9', 'Dynamic Viscosity (Operating)', '1.2 / 1.8?', 'cP'],
    ['Row 10', 'Mechanical Seal Flush Plan', '', ''],
  ];

  rows.forEach(([rNum, param, val, unit], idx) => {
    const y = startY + 24 + idx * 32;
    doc.fontSize(9.5).fillColor('#475569').text(rNum, 44, y);
    doc.fillColor('#0F172A').text(param, 88, y);
    doc.fillColor('#0B2545').text(val || '(blank)', 330, y);
    doc.fillColor('#475569').text(unit || '-', 450, y);
    doc.moveTo(42, y + 20).lineTo(552, y + 20).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
  });

  const noteY = startY + 24 + rows.length * 32 + 16;
  doc
    .fontSize(9.5)
    .fillColor('#991B1B')
    .text(
      `Footnote 1 (${rev}): Maximum upset operating temperature during steam-out / acid regeneration reaches ${upsetTemp} °C.`,
      42,
      noteY,
      { width: 510 }
    );
  doc
    .fontSize(8.5)
    .fillColor('#64748B')
    .text('Note: Shut-off head approx 52 m; Rated point at 110% of normal flow.', 42, noteY + 28, {
      width: 510,
    });
}

function drawVendorPdf(
  doc: InstanceType<typeof PDFDocument>,
  opts: {
    vendorTitle: string;
    shortName: string;
    price: number;
    deliveryWeeks: number;
    casingRaw: string;
    ratedHead: number;
    ratedFlow: number;
    efficiency: number;
    motorKw: number;
    npshRequired: number;
    bepFlow: number;
    maxTemp: string;
    flange: string;
    sealScope: string;
    hydroCert: string;
    curveText: string;
    coverLetter: string;
  }
) {
  doc.fontSize(9).fillColor('#475569').text('TECHNICAL BID SUBMISSION — PUMP P-101A (SYNTHETIC)', 42, 36);
  doc.fontSize(15).fillColor('#0B2545').text(opts.vendorTitle, 42, 54);
  doc.fontSize(10).fillColor('#334155').text(`Bid Ref: ${opts.shortName}-2026 | Commercial Base: $${opts.price} | Delivery: ${opts.deliveryWeeks} weeks`, 42, 76);
  doc.moveTo(42, 96).lineTo(552, 96).strokeColor('#0B2545').lineWidth(1.2).stroke();

  const lines: Array<[string, string]> = [
    ['Casing Material', opts.casingRaw],
    ['Differential Head at Rated Duty', `${opts.ratedHead} m at ${opts.ratedFlow} m3/h`],
    ['Hydraulic Efficiency', `${opts.efficiency} %`],
    ['Electric Motor Rating', `${opts.motorKw} kW`],
    ['NPSH Required (NPSHr)', `${opts.npshRequired} m`],
    ['Best Efficiency Point (BEP Flow)', `${opts.bepFlow} m3/h`],
    ['Max Allowable Working Temperature', opts.maxTemp],
    ['Nozzle Flange Rating', opts.flange],
    ['Mechanical Seal & Flush Scope', opts.sealScope],
    ['Hydrostatic Test Certificate', opts.hydroCert],
    ['Pump H-Q Curve Points (m3/h, m)', opts.curveText],
  ];

  lines.forEach(([k, v], i) => {
    const y = 112 + i * 26;
    doc.fontSize(9.5).fillColor('#475569').text(k, 44, y);
    doc.fillColor('#0F172A').text(v, 250, y, { width: 300 });
    doc.moveTo(42, y + 18).lineTo(552, y + 18).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
  });

  const letterY = 112 + lines.length * 26 + 18;
  doc.fontSize(11).fillColor('#0B2545').text('Exceptions and Clarifications', 42, letterY);
  doc.fontSize(9.5).fillColor('#1E293B').text(opts.coverLetter, 42, letterY + 18, { width: 510 });
}

function drawHeatExchangerPdf(doc: InstanceType<typeof PDFDocument>) {
  doc.fontSize(9).fillColor('#475569').text('SYNTHETIC DATA: SANITIZED FOR DEMONSTRATION', 42, 36);
  doc.fontSize(15).fillColor('#0B2545').text('Process Data Sheet — Shell & Tube Heat Exchanger E-204 (Rev A)', 42, 54);
  doc.moveTo(42, 82).lineTo(552, 82).strokeColor('#0B2545').lineWidth(1.2).stroke();

  const rows: Array<[string, string, string, string]> = [
    ['Row 1', 'Tube-Side Fluid', 'Acidic Brine Effluent', 'Liquid'],
    ['Row 2', 'Acidity / pH', '3.8', 'pH'],
    ['Row 3', 'Operating Pressure', '8.5', 'bar(g)'],
    ['Row 4', 'Hot-Side Upset Temp', '140', '°C'],
  ];
  rows.forEach(([rNum, param, val, unit], idx) => {
    const y = 100 + idx * 32;
    doc.fontSize(9.5).fillColor('#475569').text(rNum, 44, y);
    doc.fillColor('#0F172A').text(param, 88, y);
    doc.fillColor('#0B2545').text(val, 330, y);
    doc.fillColor('#475569').text(unit, 450, y);
  });
}

function drawPumpP102PdsPdf(doc: InstanceType<typeof PDFDocument>) {
  doc.fontSize(9).fillColor('#475569').text('SYNTHETIC DATA: SANITIZED FOR DEMONSTRATION (CLIENT: CLEARWATER CHEMICAL WORKS)', 42, 36);
  doc.fontSize(16).fillColor('#0B2545').text('Process Data Sheet — Centrifugal Pump P-102 (Rev A)', 42, 54);
  doc.fontSize(10).fillColor('#334155').text('Client: Clearwater Chemical Works | Service: Acidic Neutralization Feed | Tag: P-102 | Page 1 of 1', 42, 76);

  doc.moveTo(42, 96).lineTo(552, 96).strokeColor('#0B2545').lineWidth(1.5).stroke();

  const startY = 108;
  doc.fontSize(9).fillColor('#0F172A');
  doc.text('Row', 44, startY);
  doc.text('Parameter', 88, startY);
  doc.text('Value', 330, startY);
  doc.text('Unit', 450, startY);
  doc.moveTo(42, startY + 14).lineTo(552, startY + 14).strokeColor('#CBD5E1').lineWidth(1).stroke();

  const rows: Array<[string, string, string, string]> = [
    ['Row 1', 'Service / Fluid Name', 'Acidic Neutralization Feed', 'Liquid'],
    ['Row 2', 'Fluid Density (Normal)', '1020', 'kg/m3'],
    ['Row 3', 'Acidity / pH', '3.9', 'pH'],
    ['Row 4', 'Normal Flow Rate', '380', 'GPM (US)'],
    ['Row 5', 'Operating Discharge Pressure', '3.6', 'bar(g)'],
    ['Row 6', 'Operating Temperature', '80', '°C'],
    ['Row 7', 'Differential Head (Normal)', '36', 'm'],
    ['Row 8', 'NPSH Available (NPSHa)', '5.8', 'm'],
    ['Row 9', 'Dynamic Viscosity (Operating)', '1.4', 'cP'],
    ['Row 10', 'Mechanical Seal Flush Plan', '', ''],
  ];

  rows.forEach(([rNum, param, val, unit], idx) => {
    const y = startY + 24 + idx * 32;
    doc.fontSize(9.5).fillColor('#475569').text(rNum, 44, y);
    doc.fillColor('#0F172A').text(param, 88, y);
    doc.fillColor('#0B2545').text(val || '(blank)', 330, y);
    doc.fillColor('#475569').text(unit || '-', 450, y);
    doc.moveTo(42, y + 20).lineTo(552, y + 20).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
  });

  const noteY = startY + 24 + rows.length * 32 + 16;
  doc
    .fontSize(9.5)
    .fillColor('#991B1B')
    .text(
      'Footnote 1 (Rev A): Maximum upset operating temperature during acid flush / neutralization cycle reaches 105 °C.',
      42,
      noteY,
      { width: 510 }
    );
}

export async function ensureDemoSeedFiles(): Promise<Record<string, string>> {
  if (!fs.existsSync(SEED_FILES_DIR)) {
    fs.mkdirSync(SEED_FILES_DIR, { recursive: true });
  }

  const paths = {
    pdsRevA: path.join(SEED_FILES_DIR, 'P-101A_PDS_RevA.pdf'),
    pdsRevB: path.join(SEED_FILES_DIR, 'P-101A_PDS_RevB.pdf'),
    pdsP102: path.join(SEED_FILES_DIR, 'P-102_PDS_RevA.pdf'),
    pdsCsv: path.join(SEED_FILES_DIR, 'P-101A_PDS_RevA.csv'),
    vendorA: path.join(SEED_FILES_DIR, 'Vendor_A_Apex_Offer.pdf'),
    vendorB: path.join(SEED_FILES_DIR, 'Vendor_B_Vortex_Offer.pdf'),
    vendorC: path.join(SEED_FILES_DIR, 'Vendor_C_Meridian_Offer.pdf'),
    hxPds: path.join(SEED_FILES_DIR, 'E-204_HX_PDS.pdf'),
  };

  if (!fs.existsSync(paths.pdsRevA)) {
    await writePdfFile(paths.pdsRevA, (doc) => drawPumpPdsPdf(doc, 'Rev A', 110));
  }
  if (!fs.existsSync(paths.pdsRevB)) {
    await writePdfFile(paths.pdsRevB, (doc) => drawPumpPdsPdf(doc, 'Rev B', 125));
  }
  if (!fs.existsSync(paths.pdsP102)) {
    await writePdfFile(paths.pdsP102, drawPumpP102PdsPdf);
  }
  if (!fs.existsSync(paths.pdsCsv)) {
    const csvContent = [
      'Parameter,Value,Unit,Notes',
      'Service / Fluid Name,Acidic Wastewater,Liquid,Continuous transfer',
      'Fluid Density,1000,kg/m3,',
      'Acidity / pH,3.5,pH,',
      'Normal Flow Rate,500,GPM (US),Mixed imperial flow',
      'Operating Discharge Pressure,4.0,bar(g),',
      'Operating Temperature,85,°C,Footnote upset: 110 °C',
      'Differential Head,40,m,Shut-off 52 m',
      'NPSH Available,6.2,m,',
      'Mechanical Seal Flush Plan,,,Left blank intentionally',
    ].join('\n');
    fs.writeFileSync(paths.pdsCsv, csvContent, 'utf-8');
  }
  if (!fs.existsSync(paths.vendorA)) {
    await writePdfFile(paths.vendorA, (doc) =>
      drawVendorPdf(doc, {
        vendorTitle: 'Vendor A · Apex Fluid Systems Offer',
        shortName: 'Vendor A',
        price: 28400,
        deliveryWeeks: 14,
        casingRaw: '316L (Wrought / Plate 316L SS)',
        ratedHead: 40.2,
        ratedFlow: 113.5,
        efficiency: 74,
        motorKw: 22,
        npshRequired: 3.4,
        bepFlow: 120,
        maxTemp: '150 °C',
        flange: 'ASME B16.5 Class 300',
        sealScope: 'API Plan 53A (Mounted)',
        hydroCert: 'Included (API 610 witnessed hydro-test certificate attached)',
        curveText: '(0, 52.0) (60, 48.0) (113.5, 40.2) (150, 31.0)',
        coverLetter: 'Fully compliant with API 610 11th Edition. No technical exceptions taken.',
      })
    );
  }
  if (!fs.existsSync(paths.vendorB)) {
    await writePdfFile(paths.vendorB, (doc) =>
      drawVendorPdf(doc, {
        vendorTitle: 'Vendor B · Vortex Process Pumps Offer',
        shortName: 'Vendor B',
        price: 23900,
        deliveryWeeks: 10,
        casingRaw: '304 SS (AISI 304 Stainless Steel)',
        ratedHead: 40.0,
        ratedFlow: 113.5,
        efficiency: 70,
        motorKw: 18.5,
        npshRequired: 3.8,
        bepFlow: 125,
        maxTemp: '140 °C',
        flange: 'ASME B16.5 Class 300',
        sealScope: 'Seal flush by others (excluded)',
        hydroCert: 'Included (Hydro-test certificate attached)',
        curveText: '(0, 50.0) (60, 46.5) (113.5, 40.0) (150, 30.5)',
        coverLetter:
          'Exceptions and Clarifications: Casing in 304 SS; seal flush by others. Fast-track 10 week delivery ex-works.',
      })
    );
  }
  if (!fs.existsSync(paths.vendorC)) {
    await writePdfFile(paths.vendorC, (doc) =>
      drawVendorPdf(doc, {
        vendorTitle: 'Vendor C · Meridian Rotating Eq. Offer',
        shortName: 'Vendor C',
        price: 24800,
        deliveryWeeks: 12,
        casingRaw: 'CF3M (ASTM A351 CF3M equivalent material subject to confirmation)',
        ratedHead: 40.0,
        ratedFlow: 113.5,
        efficiency: 72,
        motorKw: 15,
        npshRequired: 4.1,
        bepFlow: 118,
        maxTemp: 'Omitted',
        flange: 'ASME B16.5 Class 300',
        sealScope: 'API Plan 53A (Included)',
        hydroCert: 'Missing (not attached in bid package)',
        curveText: '(0, 49.5) (60, 46.0) (113.5, 40.0) (150, 29.0)',
        coverLetter:
          'Casing offered in cast ASTM A351 CF3M equivalent material subject to confirmation. Temperature rating omitted pending elastomer confirmation.',
      })
    );
  }
  if (!fs.existsSync(paths.hxPds)) {
    await writePdfFile(paths.hxPds, drawHeatExchangerPdf);
  }

  return paths;
}
