import { MAX_PDF_UPLOAD_BYTES } from "../fixtures/constants.js";

export function createSelectablePdf(
  text = "KnowledgeBaseChat refund policy allows returns within 30 days.",
): Buffer {
  const escaped = text
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    "1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n",
    "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n",
    "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n",
    `4 0 obj<< /Length ${stream.length} >>stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n",
  ];

  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += object;
  }

  const xrefStart = Buffer.byteLength(body, "utf8");
  let xref = `xref\n0 ${objects.length + 1}\n`;
  xref += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += xref;
  body += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  body += `startxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, "utf8");
}

export function createEmptyBuffer(): Buffer {
  return Buffer.alloc(0);
}

export function createInvalidPdfBytes(): Buffer {
  return Buffer.from("this is not a pdf file", "utf8");
}

export function createInvalidPdfWithHeader(): Buffer {
  return Buffer.from("%PDF-1.4\nthis is not a valid pdf body", "utf8");
}

export function createPdfOfExactSize(
  byteLength: number,
  text = "Boundary size refund policy allows returns within 30 days.",
): Buffer {
  const base = createSelectablePdf(text);
  if (base.length > byteLength) {
    throw new Error(
      `Base PDF is ${base.length} bytes; cannot fit into ${byteLength}`,
    );
  }
  const padded = Buffer.alloc(byteLength, 0x20);
  base.copy(padded, 0);
  return padded;
}

export function createOversizedPdfBytes(
  maxBytes = MAX_PDF_UPLOAD_BYTES,
): Buffer {
  return createPdfOfExactSize(maxBytes + 1);
}
