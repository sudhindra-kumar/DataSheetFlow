import { createRequire } from 'module';
import type PDFDocumentType from 'pdfkit';

const require = createRequire(import.meta.url);

// pdfkit@0.21.0's package.json ESM "import" condition points to a missing ./js/pdfkit.node.mjs;
// loading via CJS require resolves ./js/pdfkit.js reliably.
const PDFDocument = require('pdfkit') as typeof PDFDocumentType;

export default PDFDocument;
