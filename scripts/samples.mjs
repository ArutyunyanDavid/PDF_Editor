import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir("public/samples", { recursive: true });
for (const [name, title, sections] of [
  ["project-brief", "Project brief", ["Overview", "Deliverables", "Timeline"]],
  ["design-notes", "Design notes", ["Design direction", "Review notes"]],
]) {
  const doc = await PDFDocument.create(),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    regular = await doc.embedFont(StandardFonts.Helvetica);
  for (const [i, section] of sections.entries()) {
    const p = doc.addPage([595, 842]);
    p.drawRectangle({
      x: 0,
      y: 826,
      width: 595,
      height: 16,
      color: rgb(0.96, 0.39, 0.19),
    });
    p.drawText("EDITPDF   /   SAMPLE DOCUMENT", {
      x: 50,
      y: 750,
      size: 11,
      font: bold,
    });
    p.drawText(title, { x: 50, y: 670, size: 42, font: bold });
    p.drawText(section, { x: 50, y: 591, size: 23, font: bold });
    p.drawText(
      [
        "A shared starting point for the next studio project.",
        "Use this sample to review ideas, add notes, and test page edits.",
        "",
        "Project focus",
        "Create a clear, accessible experience for the design team.",
        "",
        "Review checklist",
        "1. Confirm the objectives and audience.",
        "2. Annotate the areas that need a second look.",
        "3. Export the updated document for review.",
      ].join("\n"),
      { x: 50, y: 545, size: 13, lineHeight: 24, font: regular },
    );
    p.drawText(String(i + 1) + " / " + sections.length, {
      x: 500,
      y: 45,
      size: 11,
    });
  }
  await writeFile("public/samples/" + name + ".pdf", await doc.save());
}
