import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { combine, inspect, exportPdf, parseRange } from "../src/pdf";
const sample = () => readFile("public/samples/project-brief.pdf");
test("merge sample documents locally", async () => {
  const input = await sample();
  assert.equal(await inspect(await combine([input, input])), 6);
});
test("extract, reorder, rotate and annotate", async () => {
  const input = await sample();
  const bytes = await exportPdf(
    input,
    parseRange("3, 1", 3).map((source) => ({
      source,
      rotation: 90,
      marks: [
        {
          type: "text",
          points: [{ x: 0.4, y: 0.2 }],
          color: "#000000",
          size: 0.02,
          text: "Reviewed",
        },
      ],
    })),
  );
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 2);
  assert.equal(pdf.getPages()[0].getRotation().angle, 90);
  assert.equal(await inspect(input), 3);
});
test("ranges reject invalid pages and preserve selected order", () => {
  assert.deepEqual(parseRange("3, 1-2, 3", 3), [2, 0, 1]);
  for (const s of ["", "0", "3-1", "4", "1.2"])
    assert.throws(() => parseRange(s, 3));
});
