import { writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSelectablePdf } from "../../../backend/tests/helpers/pdf";

export { createSelectablePdf };

export function writeTempPdf(filename = "e2e-sample.pdf"): string {
  const target = path.join(os.tmpdir(), `kbc-${filename}`);
  writeFileSync(target, createSelectablePdf());
  return target;
}
