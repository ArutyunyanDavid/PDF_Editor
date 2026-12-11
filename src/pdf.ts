import { FontNames } from "@pdf-lib/standard-fonts";
import {
  PDFDocument,
  StandardFontEmbedder,
  StandardFonts,
  rgb,
  degrees,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
} from "pdf-lib";
export type Point = { x: number; y: number };
export type Mark = {
  type: "text" | "image" | "sign" | "draw" | "highlight";
  points: Point[];
  text?: string;
  image?: string;
  ratio?: number;
  color: string;
  size: number;
};
export type Sheet = { source: number; rotation: number; marks: Mark[] };
const annotationFont = StandardFontEmbedder.for(FontNames.Helvetica);
export function canEncodeText(value: string) {
  try {
    annotationFont.encodeText(value);
    return true;
  } catch {
    return false;
  }
}
export async function inspect(bytes: Uint8Array) {
  return (await PDFDocument.load(bytes)).getPageCount();
}
export async function combine(inputs: Uint8Array[]) {
  const out = await PDFDocument.create();
  for (const input of inputs) {
    const src = await PDFDocument.load(input);
    for (const page of await out.copyPages(src, src.getPageIndices()))
      out.addPage(page);
  }
  return out.save();
}
export async function fromImages(files: File[]) {
  const doc = await PDFDocument.create();
  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const pic = await doc.embedPng(canvas.toDataURL());
      doc
        .addPage([pic.width, pic.height])
        .drawImage(pic, { x: 0, y: 0, width: pic.width, height: pic.height });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return doc.save();
}
export function parseRange(input: string, count: number) {
  const pages: number[] = [];
  for (const raw of input.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(raw);
    if (!m)
      throw Error("Use page numbers or ranges such as 1, 3–5 (with a hyphen).");
    const a = Number(m[1]),
      b = Number(m[2] || a);
    if (a < 1 || b > count || a > b)
      throw Error("Choose pages between 1 and " + count + ".");
    for (let i = a; i <= b; i++) if (!pages.includes(i - 1)) pages.push(i - 1);
  }
  return pages;
}
export async function exportPdf(input: Uint8Array, sheets: Sheet[]) {
  const src = await PDFDocument.load(input),
    out = await PDFDocument.create(),
    font = await out.embedFont(StandardFonts.Helvetica);
  for (const sheet of sheets) {
    const [page] = await out.copyPages(src, [sheet.source]);
    out.addPage(page);
    const base = ((page.getRotation().angle % 360) + 360) % 360,
      box = page.getCropBox(),
      { width: w, height: h, x, y } = box,
      side = base % 180 !== 0,
      W = side ? h : w,
      H = side ? w : h;
    page.setRotation(degrees((base + sheet.rotation) % 360));
    const matrix: [number, number, number, number, number, number] =
      base === 90
        ? [0, 1, -1, 0, x + w, y]
        : base === 180
          ? [-1, 0, 0, -1, x + w, y + h]
          : base === 270
            ? [0, -1, 1, 0, x, y + h]
            : [1, 0, 0, 1, x, y];
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...matrix),
    );
    for (const mark of sheet.marks) {
      const pt = (p: Point) => ({ x: p.x * W, y: (1 - p.y) * H });
      const a = pt(mark.points[0]);
      const hex = parseInt(mark.color.slice(1), 16),
        color = rgb(
          (hex >> 16) / 255,
          ((hex >> 8) & 255) / 255,
          (hex & 255) / 255,
        );
      if (mark.type === "text") {
        page.drawText(mark.text || "", {
          ...a,
          font,
          size: mark.size * W,
          color,
        });
      } else if (mark.type === "image" && mark.image) {
        const pic = await out.embedPng(mark.image);
        const width = mark.size * W,
          height = width / (mark.ratio || 1);
        page.drawImage(pic, { x: a.x, y: a.y - height, width, height });
      } else if (mark.type === "highlight") {
        const b = pt(mark.points.at(-1)!);
        page.drawRectangle({
          x: Math.min(a.x, b.x),
          y: Math.min(a.y, b.y),
          width: Math.abs(a.x - b.x),
          height: Math.abs(a.y - b.y),
          color,
          opacity: 0.4,
        });
      } else
        for (let i = 1; i < mark.points.length; i++)
          page.drawLine({
            start: pt(mark.points[i - 1]),
            end: pt(mark.points[i]),
            thickness: mark.size * W,
            color,
          });
    }
    page.pushOperators(popGraphicsState());
  }
  return out.save();
}
