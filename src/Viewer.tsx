import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { Mark, Point, Sheet } from "./pdf";
pdfjs.GlobalWorkerOptions.workerSrc = worker;
export type Pen = Mark["type"] | "view";
type Props = {
  bytes: Uint8Array;
  sheet: Sheet;
  pen: Pen;
  color: string;
  label: string;
  picture: { url: string; ratio: number } | null;
  zoom: number;
  add: (m: Mark) => void;
  error: (s: string) => void;
};
export default function Viewer({
  bytes,
  sheet,
  pen,
  color,
  label,
  picture,
  zoom,
  add,
  error,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    group = useRef<SVGGElement>(null),
    [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null),
    [dims, setDims] = useState<[number, number]>([595, 842]),
    [ready, setReady] = useState(false),
    [draft, setDraft] = useState<Mark | null>(null),
    stroke = useRef<Mark | null>(null);
  useEffect(() => {
    let live = true;
    setDoc(null);
    const task = pdfjs.getDocument({
      data: bytes.slice(),
      cMapUrl: "/pdf-assets/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/pdf-assets/standard_fonts/",
      wasmUrl: "/pdf-assets/wasm/",
    });
    task.promise
      .then((d) => {
        if (live) setDoc(d);
      })
      .catch(() => {
        if (live) error("Could not display this PDF.");
      });
    return () => {
      live = false;
      void task.destroy();
    };
  }, [bytes, error]);
  useEffect(() => {
    let live = true,
      render: pdfjs.RenderTask | undefined;
    setReady(false);
    stroke.current = null;
    setDraft(null);
    if (doc)
      doc
        .getPage(sheet.source + 1)
        .then(async (page) => {
          if (!live) return;
          const base = page.getViewport({ scale: 1 });
          setDims([base.width, base.height]);
          const scale = Math.min(
            (2 * zoom) / 100,
            2400 / Math.max(base.width, base.height),
          );
          const view = page.getViewport({
            scale,
            rotation: page.rotate + sheet.rotation,
          });
          const c = canvas.current!;
          c.width = Math.ceil(view.width);
          c.height = Math.ceil(view.height);
          render = page.render({ canvas: c, viewport: view });
          await render.promise;
          if (live) setReady(true);
        })
        .catch(() => {
          if (live) error("The page could not be rendered.");
        });
    return () => {
      live = false;
      render?.cancel();
    };
  }, [doc, sheet.source, sheet.rotation, zoom, error]);
  const [w, h] = dims,
    r = sheet.rotation % 360,
    rot =
      r === 90
        ? "translate(" + h + " 0) rotate(90)"
        : r === 180
          ? "translate(" + w + " " + h + ") rotate(180)"
          : r === 270
            ? "translate(0 " + w + ") rotate(270)"
            : undefined;
  function point(e: PointerEvent<SVGSVGElement>): Point {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      group.current!.getScreenCTM()!.inverse(),
    );
    return {
      x: Math.max(0, Math.min(1, p.x / w)),
      y: Math.max(0, Math.min(1, p.y / h)),
    };
  }
  function down(e: PointerEvent<SVGSVGElement>) {
    if (!ready || pen === "view" || !e.isPrimary || e.button !== 0) return;
    const p = point(e);
    if (pen === "text" && !label.trim()) {
      error("Enter text in the toolbar, then click the page.");
      return;
    }
    if (pen === "image" && !picture) {
      error("Choose an image in the toolbar first.");
      return;
    }
    const m: Mark = {
      type: pen,
      points: [p],
      color: pen === "highlight" ? "#ffcb30" : color,
      size: pen === "text" ? 0.028 : pen === "image" ? 0.25 : 0.004,
      text: label,
      image: pen === "image" ? picture?.url : undefined,
      ratio: picture?.ratio,
    };
    if (pen === "text" || pen === "image") {
      add(m);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    stroke.current = m;
    setDraft(m);
  }
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!stroke.current || !e.isPrimary) return;
    const m = {
      ...stroke.current,
      points: [...stroke.current.points, point(e)],
    };
    stroke.current = m;
    setDraft(m);
  }
  function up(e: PointerEvent<SVGSVGElement>) {
    if (stroke.current && e.isPrimary) {
      const m = {
        ...stroke.current,
        points: [...stroke.current.points, point(e)],
      };
      stroke.current = null;
      setDraft(null);
      add(m);
    }
  }
  const rw = r % 180 ? h : w,
    rh = r % 180 ? w : h;
  return (
    <div className="viewer-scroll">
      <div
        className="sheet"
        style={{ width: zoom + "%", aspectRatio: rw + "/" + rh }}
      >
        <canvas ref={canvas} />
        <svg
          className={"overlay " + (pen === "view" ? "pan" : "")}
          viewBox={"0 0 " + rw + " " + rh}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            stroke.current = null;
            setDraft(null);
          }}
        >
          <g ref={group} transform={rot}>
            {[...sheet.marks, ...(draft ? [draft] : [])].map((m, i) => {
              const a = m.points[0],
                b = m.points.at(-1)!,
                x = a.x * w,
                y = a.y * h;
              if (m.type === "text")
                return (
                  <text
                    key={i}
                    x={x}
                    y={y}
                    fill={m.color}
                    fontSize={m.size * w}
                    fontFamily="Arial"
                  >
                    {m.text}
                  </text>
                );
              if (m.type === "image")
                return (
                  <image
                    key={i}
                    href={m.image}
                    x={x}
                    y={y}
                    width={m.size * w}
                    height={(m.size * w) / (m.ratio || 1)}
                  />
                );
              if (m.type === "highlight")
                return (
                  <rect
                    key={i}
                    x={Math.min(a.x, b.x) * w}
                    y={Math.min(a.y, b.y) * h}
                    width={Math.abs(a.x - b.x) * w}
                    height={Math.abs(a.y - b.y) * h}
                    fill={m.color}
                    opacity=".4"
                  />
                );
              return (
                <polyline
                  key={i}
                  points={m.points
                    .map((p) => p.x * w + "," + p.y * h)
                    .join(" ")}
                  fill="none"
                  stroke={m.color}
                  strokeWidth={m.size * w}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              );
            })}
          </g>
        </svg>
        {!ready && <span className="loading-page">Rendering page…</span>}
      </div>
    </div>
  );
}
